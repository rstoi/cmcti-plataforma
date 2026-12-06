// Utilitários HTTP: corpo da requisição, respostas, cabeçalhos de segurança,
// limitação de taxa (sem guardar IP em disco), sessões e CSRF.
'use strict';
const crypto = require('node:crypto');
const { hmac, igualSeguro } = require('./cripto');

const CSP = [
  "default-src 'self'",
  "img-src 'self' data:",
  "style-src 'self'",
  "script-src 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "object-src 'none'",
  "connect-src 'self'",
  "manifest-src 'self'",
  "worker-src 'none'",
].join('; ');

function cabecalhosSeguranca(res, { hsts = false } = {}) {
  res.setHeader('Content-Security-Policy', CSP);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'geolocation=(), camera=(), microphone=(), interest-cohort=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader('Origin-Agent-Cluster', '?1');
  if (hsts) res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains');
}

function lerCorpo(req, limite = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let tam = 0;
    const partes = [];
    req.on('data', (c) => {
      tam += c.length;
      if (tam > limite) {
        reject(Object.assign(new Error('Corpo da requisição excede o limite.'), { status: 413 }));
        req.destroy();
        return;
      }
      partes.push(c);
    });
    req.on('end', () => {
      const bruto = Buffer.concat(partes).toString('utf8');
      const tipo = String(req.headers['content-type'] || '');
      let entrada;
      try {
        entrada = tipo.includes('application/json') ? (bruto ? JSON.parse(bruto) : {}) : Object.fromEntries(new URLSearchParams(bruto));
      } catch {
        return reject(Object.assign(new Error('JSON inválido.'), { status: 400 }));
      }
      resolve(normalizarCampos(entrada));
    });
    req.on('error', reject);
  });
}

// Todo corpo vira um objeto sem protótipo, só com campos de texto curtos: nada de arrays, objetos,
// null ou "__proto__" chegando às rotas (confusão de tipos e poluição de protótipo).
function normalizarCampos(entrada) {
  const saida = Object.create(null);
  if (!entrada || typeof entrada !== 'object' || Array.isArray(entrada)) return saida;
  let n = 0;
  for (const [k, v] of Object.entries(entrada)) {
    if (++n > 100) break;
    if (k === '__proto__' || k === 'constructor' || k === 'prototype' || k.length > 64) continue;
    if (typeof v === 'string') saida[k] = v.slice(0, 20000);
    else if (typeof v === 'number' || typeof v === 'boolean') saida[k] = String(v);
  }
  return saida;
}

function enviar(res, status, corpo, tipo = 'text/html; charset=utf-8', extra = {}) {
  if (res.guardarNoCache && status === 200) res.guardarNoCache({ corpo, tipo, extra });
  res.statusCode = status;
  res.setHeader('Content-Type', tipo);
  for (const [k, v] of Object.entries(extra)) res.setHeader(k, v);
  res.end(corpo);
}
const json = (res, status, obj, extra = {}) =>
  enviar(res, status, JSON.stringify(obj, null, 2), 'application/json; charset=utf-8', { 'Access-Control-Allow-Origin': '*', ...extra });
const redirecionar = (res, para) => { res.statusCode = 303; res.setHeader('Location', para); res.end(); };

// IPv6: agrupa pelo prefixo /64 (um único cliente costuma controlar o /64 inteiro e trocaria de IP à vontade).
function chaveIp(ip) {
  const s = String(ip || '').replace(/^::ffff:/i, '');
  if (!s.includes(':')) return s;
  const partes = s.split('::');
  const esq = partes[0] ? partes[0].split(':') : [];
  const dir = partes.length > 1 && partes[1] ? partes[1].split(':') : [];
  const cheio = [...esq, ...Array(Math.max(0, 8 - esq.length - dir.length)).fill('0'), ...dir];
  return cheio.slice(0, 4).map((x) => (parseInt(x, 16) || 0).toString(16)).join(':') + '::/64';
}

// Limitador em memória por janela; a chave é um HMAC efêmero do IP (nunca persistido).
class Limitador {
  constructor({ janelaMs, maximo, limiteChaves = 50000 }) {
    this.janelaMs = janelaMs;
    this.maximo = maximo;
    this.mapa = new Map();
    this.sal = crypto.randomBytes(16);
    this.limiteChaves = limiteChaves;
  }
  permitir(ip, grupo = 'geral') {
    const chave = grupo + ':' + crypto.createHmac('sha256', this.sal).update(chaveIp(ip)).digest('base64url');
    const agora = Date.now();
    const e = this.mapa.get(chave);
    if (!e || agora - e.inicio > this.janelaMs) {
      if (e) this.mapa.delete(chave);
      if (this.mapa.size >= this.limiteChaves) this.podar(agora);
      this.mapa.set(chave, { inicio: agora, n: 1 });
      return true;
    }
    e.n++;
    return e.n <= this.maximo;
  }
  // Remove janelas vencidas; se ainda estiver cheio (ataque com muitos IPs), descarta as mais antigas.
  // Nunca zera tudo de uma vez, o que liberaria quem já estava bloqueado.
  podar(agora) {
    for (const [k, v] of this.mapa) if (agora - v.inicio > this.janelaMs) this.mapa.delete(k);
    let excesso = this.mapa.size - Math.floor(this.limiteChaves * 0.9);
    for (const k of this.mapa.keys()) { if (excesso-- <= 0) break; this.mapa.delete(k); }
  }
}

// Microcache de respostas públicas (visitantes sem sessão, GET). Uma página pesada custa ~10 ms de CPU;
// servida do cache, quase nada: inundar páginas caras não esgota o contêiner. Tamanho e validade limitados.
class MicroCache {
  constructor({ ttlMs = 30e3, maxItens = 400, maxBytes = 32 * 1024 * 1024 } = {}) {
    Object.assign(this, { ttlMs, maxItens, maxBytes, bytes: 0, mapa: new Map() });
  }
  obter(chave) {
    const e = this.mapa.get(chave);
    if (!e) return null;
    if (Date.now() - e.t > this.ttlMs) { this.remover(chave); return null; }
    this.mapa.delete(chave); this.mapa.set(chave, e); // LRU
    return e;
  }
  guardar(chave, v) {
    const tam = Buffer.byteLength(v.corpo || '');
    if (tam > 2 * 1024 * 1024) return;
    this.remover(chave);
    this.mapa.set(chave, { ...v, t: Date.now(), tam });
    this.bytes += tam;
    for (const k of this.mapa.keys()) {
      if (this.mapa.size <= this.maxItens && this.bytes <= this.maxBytes) break;
      this.remover(k);
    }
  }
  remover(k) { const e = this.mapa.get(k); if (e) { this.bytes -= e.tam; this.mapa.delete(k); } }
  limpar() { this.mapa.clear(); this.bytes = 0; }
}

// Sessão sem estado: cookie assinado (HMAC) com papel, apelido e expiração. Só para curadoria.
// Com HTTPS o cookie usa o prefixo __Host- (o navegador exige Secure, Path=/ e nenhum Domain),
// o que impede que outro subdomínio plante ou sobrescreva a sessão.
const NOME_COOKIE = 'cmcti_sessao';
const nomeCookie = (seguro) => (seguro ? '__Host-' : '') + NOME_COOKIE;
function criarSessao(segredo, { apelido, papel }, horas = 8) {
  const dados = Buffer.from(JSON.stringify({ a: apelido, p: papel, e: Date.now() + horas * 3600e3, c: crypto.randomBytes(12).toString('base64url') })).toString('base64url');
  return `${dados}.${hmac(segredo, dados)}`;
}
// revogada(nonce) -> true se a sessão foi encerrada (logout) antes de expirar.
function lerSessao(segredo, req, { seguro = false, revogada = () => false } = {}) {
  const bruto = String(req.headers.cookie || '');
  if (bruto.length > 8192) return null;
  const nome = nomeCookie(seguro);
  const valores = bruto.split(';').map((c) => c.trim()).filter((c) => c.startsWith(nome + '=')).map((c) => c.slice(nome.length + 1));
  if (valores.length !== 1) return null; // ausente ou duplicado (tentativa de fixação): ignora
  const v = valores[0];
  if (v.length > 1024 || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/.test(v)) return null;
  const [dados, assinatura] = v.split('.');
  if (!igualSeguro(hmac(segredo, dados), assinatura)) return null;
  try {
    const s = JSON.parse(Buffer.from(dados, 'base64url').toString('utf8'));
    if (typeof s.e !== 'number' || s.e < Date.now() || typeof s.c !== 'string' || typeof s.a !== 'string') return null;
    if (!['curador', 'admin'].includes(s.p) || revogada(s.c)) return null;
    return { apelido: s.a, papel: s.p, nonce: s.c, expira: s.e, csrf: hmac(segredo, 'csrf:' + s.c) };
  } catch {
    return null;
  }
}
function cookieSessao(valor, seguro, apagar = false) {
  return `${nomeCookie(seguro)}=${apagar ? '' : valor}; Path=/; HttpOnly; SameSite=Strict${seguro ? '; Secure' : ''}; Max-Age=${apagar ? 0 : 8 * 3600}`;
}

module.exports = { MicroCache, normalizarCampos, chaveIp, cabecalhosSeguranca, lerCorpo, enviar, json, redirecionar, Limitador, criarSessao, lerSessao, cookieSessao, CSP };
