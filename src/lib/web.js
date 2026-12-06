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
].join('; ');

function cabecalhosSeguranca(res) {
  res.setHeader('Content-Security-Policy', CSP);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'geolocation=(), camera=(), microphone=(), interest-cohort=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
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
      try {
        if (tipo.includes('application/json')) resolve(bruto ? JSON.parse(bruto) : {});
        else resolve(Object.fromEntries(new URLSearchParams(bruto)));
      } catch {
        reject(Object.assign(new Error('JSON inválido.'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function enviar(res, status, corpo, tipo = 'text/html; charset=utf-8', extra = {}) {
  res.statusCode = status;
  res.setHeader('Content-Type', tipo);
  for (const [k, v] of Object.entries(extra)) res.setHeader(k, v);
  res.end(corpo);
}
const json = (res, status, obj, extra = {}) =>
  enviar(res, status, JSON.stringify(obj, null, 2), 'application/json; charset=utf-8', { 'Access-Control-Allow-Origin': '*', ...extra });
const redirecionar = (res, para) => { res.statusCode = 303; res.setHeader('Location', para); res.end(); };

// Limitador em memória por janela; a chave é um HMAC efêmero do IP (nunca persistido).
class Limitador {
  constructor({ janelaMs, maximo }) {
    this.janelaMs = janelaMs;
    this.maximo = maximo;
    this.mapa = new Map();
    this.sal = crypto.randomBytes(16);
  }
  permitir(ip, grupo = 'geral') {
    const chave = grupo + ':' + crypto.createHmac('sha256', this.sal).update(String(ip)).digest('base64url');
    const agora = Date.now();
    const e = this.mapa.get(chave);
    if (!e || agora - e.inicio > this.janelaMs) {
      this.mapa.set(chave, { inicio: agora, n: 1 });
      if (this.mapa.size > 50000) this.mapa.clear();
      return true;
    }
    e.n++;
    return e.n <= this.maximo;
  }
}

// Sessão sem estado: cookie assinado (HMAC) com papel, apelido e expiração. Só para curadoria.
const NOME_COOKIE = 'cmcti_sessao';
function criarSessao(segredo, { apelido, papel }, horas = 8) {
  const dados = Buffer.from(JSON.stringify({ a: apelido, p: papel, e: Date.now() + horas * 3600e3, c: crypto.randomBytes(12).toString('base64url') })).toString('base64url');
  return `${dados}.${hmac(segredo, dados)}`;
}
function lerSessao(segredo, req) {
  const cookies = Object.fromEntries(
    String(req.headers.cookie || '').split(';').map((c) => c.trim().split('=')).filter((p) => p.length === 2)
  );
  const v = cookies[NOME_COOKIE];
  if (!v) return null;
  const [dados, assinatura] = v.split('.');
  if (!dados || !assinatura || !igualSeguro(hmac(segredo, dados), assinatura)) return null;
  try {
    const s = JSON.parse(Buffer.from(dados, 'base64url').toString('utf8'));
    if (s.e < Date.now()) return null;
    return { apelido: s.a, papel: s.p, csrf: hmac(segredo, 'csrf:' + s.c) };
  } catch {
    return null;
  }
}
function cookieSessao(valor, seguro, apagar = false) {
  return `${NOME_COOKIE}=${apagar ? '' : valor}; Path=/; HttpOnly; SameSite=Strict${seguro ? '; Secure' : ''}; Max-Age=${apagar ? 0 : 8 * 3600}`;
}

module.exports = { cabecalhosSeguranca, lerCorpo, enviar, json, redirecionar, Limitador, criarSessao, lerSessao, cookieSessao, CSP };
