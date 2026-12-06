#!/usr/bin/env node
// Sonda de segurança da plataforma CMCTI: ataques controlados contra uma instância, com veredito por item.
//
//   node scripts/sondar-seguranca.js https://cmcti.exemplo.org            # modo seguro (padrão)
//   node scripts/sondar-seguranca.js http://127.0.0.1:8700 --completo [token apelido]
//
// Modo seguro: pode rodar contra PRODUÇÃO. Não cria contribuições, chamados nem pedidos (nenhum envio
// passa da validação), usa poucas requisições espaçadas e só testa limites com rajadas curtas.
// Modo completo: só para instâncias locais ou de teste. Inclui confusão de tipos que gera registros,
// ReDoS no filtro LGPD, inundação de 400 requisições, 200 conexões lentas e 300 corpos grandes.
// Sai com código 1 se alguma verificação falhar. Use só em instâncias que você opera (SECURITY.md).
'use strict';
const net = require('node:net');
const tls = require('node:tls');

const args = process.argv.slice(2);
const BASE = (args.find((a) => /^https?:\/\//.test(a)) || 'http://127.0.0.1:8700').replace(/\/$/, '');
const COMPLETO = args.includes('--completo');
const [TOKEN = '', APELIDO = ''] = args.filter((a) => !a.startsWith('-') && !/^https?:\/\//.test(a));
const U = new URL(BASE);
const HTTPS = U.protocol === 'https:';
const PORTA = Number(U.port || (HTTPS ? 443 : 80));
const res = [];
const ok = (nome, cond, info = '') => { res.push({ nome, ok: !!cond, info }); console.log(`${cond ? 'OK   ' : 'FALHA'} ${nome}${info ? ' — ' + info : ''}`); };
const dorme = (ms) => new Promise((r) => setTimeout(r, ms));
const ritmo = () => dorme(COMPLETO ? 0 : 150);
// Conexão recusada pela borda (ex.: nginx encerra a sessão HTTP/2 por cabeçalho abusivo) vira status 599.
const RECUSADA = 599;
const req = async (p, o = {}) => { await ritmo(); try { return await fetch(BASE + p, { redirect: 'manual', ...o }); } catch { return new Response('', { status: RECUSADA }); } };
const vivo = async () => { for (let i = 0; i < 20; i++) { try { const s = (await fetch(BASE + '/static/estilo.css')).status; if (s === 200) return true; } catch { /* tenta de novo */ } await dorme(1000); } return false; };
const NAO_PROCESSADO = [403, 429, RECUSADA]; // recusado pela aplicação ou pela borda (nginx)

function conectar() {
  return HTTPS ? tls.connect({ host: U.hostname, port: PORTA, servername: U.hostname, ALPNProtocols: ['http/1.1'] }) : net.connect(PORTA, U.hostname);
}
function cru(texto, esperar = 5000) {
  return new Promise((resolve) => {
    const s = conectar();
    let buf = '';
    const fim = () => { s.destroy(); resolve(buf); };
    s.setTimeout(esperar, fim);
    s.on('data', (d) => { buf += d; });
    s.on('end', fim); s.on('error', fim); s.on('close', fim);
    s.write(texto.replace(/Host: x/g, `Host: ${U.host}`));
  });
}
const statusCru = (b) => Number((b.match(/^HTTP\/1\.[01] (\d{3})/) || [])[1] || 0);
const form = (p, corpo, headers = {}) => req(p, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', ...headers }, body: corpo });

(async () => {
  console.log(`Sonda de segurança em ${BASE} (${COMPLETO ? 'modo COMPLETO' : 'modo seguro'})\n`);
  if (!COMPLETO && /^(127\.|localhost)/.test(U.hostname)) console.log('Dica: em instância local use --completo.\n');

  // ------------------------------------------------------------ A. parser HTTP e requisições malformadas
  for (const [nome, linha] of [
    ['URL absoluta malformada', 'GET http://[::1 HTTP/1.1\r\nHost: x\r\n\r\n'],
    ['% solto no caminho', 'GET /% HTTP/1.1\r\nHost: x\r\n\r\n'],
    ['UTF-8 inválido no caminho', 'GET /reunioes/%E0%A4%A HTTP/1.1\r\nHost: x\r\n\r\n'],
    ['OPTIONS *', 'OPTIONS * HTTP/1.1\r\nHost: x\r\n\r\n'],
    ['caminho começando com //', 'GET //evil.example/%2e%2e HTTP/1.1\r\nHost: x\r\n\r\n'],
    ['TRACE', 'TRACE / HTTP/1.1\r\nHost: x\r\n\r\n'],
    ['Content-Length + Transfer-Encoding (smuggling)', 'POST /suporte HTTP/1.1\r\nHost: x\r\nContent-Length: 4\r\nTransfer-Encoding: chunked\r\n\r\n0\r\n\r\nGET /admin HTTP/1.1\r\nHost: x\r\n\r\n'],
    ['Content-Length duplicado e divergente', 'POST /suporte HTTP/1.1\r\nHost: x\r\nContent-Length: 4\r\nContent-Length: 40\r\n\r\nabcd'],
    ['cabeçalho de 40 KB', `GET / HTTP/1.1\r\nHost: x\r\nX-A: ${'a'.repeat(40000)}\r\n\r\n`],
    ['URL de 100 KB', `GET /busca?q=${'a'.repeat(100000)} HTTP/1.1\r\nHost: x\r\n\r\n`],
    ['bomba de cookies (15 KB)', 'GET / HTTP/1.1\r\nHost: x\r\nCookie: ' + 'a=b; '.repeat(3000) + '\r\n\r\n'],
    ['100 cabeçalhos', `GET / HTTP/1.1\r\nHost: x\r\n${Array.from({ length: 100 }, (_, i) => `X-H${i}: v`).join('\r\n')}\r\n\r\n`],
  ]) {
    await ritmo();
    const st = statusCru(await cru(linha));
    ok(`parser: ${nome}`, st !== 500 && st !== 502, `status ${st || 'conexão encerrada'}`);
  }
  for (const m of ['PUT', 'DELETE', 'PATCH']) {
    await ritmo();
    const st = statusCru(await cru(`${m} / HTTP/1.1\r\nHost: x\r\nContent-Length: 0\r\n\r\n`));
    ok(`método ${m} não executa nada`, [0, 400, 404, 405].includes(st), `status ${st}`);
  }
  {
    const b = await cru('GET /?a=1\r\nX-Injetado: sim HTTP/1.1\r\nHost: x\r\n\r\n');
    ok('CRLF na linha de requisição não injeta cabeçalho na resposta', !/\r\nX-Injetado/i.test(b) && statusCru(b) !== 500, `status ${statusCru(b)}`);
  }
  ok('serviço no ar depois dos testes de parser', await vivo());

  // ------------------------------------------------------------ B. CSRF e origem
  for (const [nome, h] of [
    ['outra origem', { origin: 'https://atacante.example' }],
    ['Origin malformado', { origin: 'nao-e-url' }],
    ['iframe em sandbox (Origin null, cross-site)', { origin: 'null', 'sec-fetch-site': 'cross-site' }],
    ['Sec-Fetch-Site cross-site', { 'sec-fetch-site': 'cross-site' }],
    ['subdomínio (same-site)', { 'sec-fetch-site': 'same-site' }],
  ]) {
    const r = await form('/suporte', 'categoria=duvida&assunto=a&descricao=b', h);
    ok(`CSRF: POST de ${nome} recusado`, NAO_PROCESSADO.includes(r.status), `status ${r.status}`);
  }

  // ------------------------------------------------------------ C. confusão de tipos (sem gerar registros no modo seguro)
  const json = (p, corpo) => req(p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: corpo });
  const tipos = [
    ['JSON null', '/participar', 'null'],
    ['JSON raiz não-objeto', '/suporte', '"texto"'],
    ['JSON inválido', '/suporte', '{"a":'],
    ['JSON aninhado 5000 níveis', '/suporte', '['.repeat(5000) + ']'.repeat(5000)],
    ['arrays e objetos nos campos', '/participar', JSON.stringify({ tipo: 'proposta', titulo: { a: 1 }, descricao: [1], problema: null })],
    ['__proto__ no corpo', '/participar', '{"__proto__":{"admin":true},"tipo":"correcao","texto":"x"}'],
    ['e-mail como array', '/privacidade/titular', JSON.stringify({ direito: { a: 1 }, contato_email: ['a@b.c'] })],
  ];
  if (COMPLETO) tipos.push(['__proto__ com ciência (gera registro)', '/participar', '{"__proto__":{"admin":true},"tipo":"correcao","texto":"x","ciente":"1"}']);
  for (const [nome, p, corpo] of tipos) {
    const r = await json(p, corpo);
    ok(`tipos: ${nome}`, r.status !== 500 && r.status !== 502, `status ${r.status}`);
  }
  {
    let st;
    try { st = (await form('/suporte', 'a=' + 'x'.repeat(200 * 1024))).status; } catch { st = 'conexão encerrada'; }
    ok('corpo de 200 KB recusado', [413, 429, 'conexão encerrada'].includes(st), `status ${st}`);
  }

  // ------------------------------------------------------------ D. injeção e travessia
  const XSS = ['<script>alert(1)</script>', '"><img src=x onerror=alert(1)>', "'><svg onload=alert(1)>", '</textarea><script>1</script>'];
  const params = ['/busca?q=', '/memoria?q=', '/documentos?q=', '/documentos?tipo=', '/reunioes?ano=', '/protocolo?p=', '/deliberacoes?reuniao=', '/agenda?categoria=', '/ecossistema?tipo='];
  const xss = [];
  for (const p of params) for (const x of XSS) { const t = await (await req(p + encodeURIComponent(x))).text(); if (t.includes(x)) xss.push(p + x); }
  ok(`XSS refletido (${params.length * XSS.length} combinações)`, xss.length === 0, xss.slice(0, 3).join(' | '));
  for (const x of ["' OR 1=1 --", '%', '\\', "'); DROP TABLE registros; --", '\u0000']) {
    const r = await req('/busca?q=' + encodeURIComponent(x));
    ok(`SQL/curingas na busca: ${JSON.stringify(x)}`, r.status !== 500, `status ${r.status}`);
  }
  for (const p of ['/static/../package.json', '/static/..%2fpackage.json', '/static/%2e%2e/%2e%2e/package.json', '/static/..%5c..%5cpackage.json', '/static/%252e%252e/package.json', '/acervo/..%2f..%2fdeploy%2f.env', '/.env', '/.git/config', '/deploy/.env', '/static/estilo.css%00.js']) {
    const r = await req(p);
    const t = await r.text();
    ok(`travessia/arquivo sensível: ${p}`, r.status !== 200 || !/"name"|CMCTI_|\[core\]/.test(t), `status ${r.status}`);
  }

  // ------------------------------------------------------------ E. sessão e falsificação
  const cookies = (v) => `cmcti_sessao=${v}; __Host-cmcti_sessao=${v}`;
  const carga = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  for (const [nome, v] of [
    ['aleatória', 'abc.def'],
    ['sem assinatura', carga({ a: 'x', p: 'admin', e: Date.now() + 1e7, c: 'z' })],
    ['assinatura inventada', carga({ a: 'x', p: 'admin', e: Date.now() + 1e7, c: 'z' }) + '.' + 'A'.repeat(43)],
    ['gigante', 'A'.repeat(7000) + '.' + 'B'.repeat(43)],
  ]) {
    const st = (await req('/admin', { headers: { cookie: cookies(v) } })).status;
    ok(`sessão forjada (${nome}) não entra`, [303, 400, 429, 431, RECUSADA].includes(st), `status ${st}`);
  }
  if (TOKEN && APELIDO) {
    const r = await form('/admin/entrar', new URLSearchParams({ apelido: APELIDO, token: TOKEN }).toString());
    const sc = r.headers.get('set-cookie') || '';
    const ck = sc.split(';')[0];
    ok('cookie de sessão HttpOnly, SameSite=Strict' + (HTTPS ? ', Secure e __Host-' : ''), /HttpOnly/.test(sc) && /SameSite=Strict/.test(sc) && (!HTTPS || (/Secure/.test(sc) && sc.startsWith('__Host-'))));
    const csrf = ((await (await req('/admin', { headers: { cookie: ck } })).text()).match(/name="csrf" value="([^"]+)"/) || [])[1];
    const [dados, sig] = ck.split('=')[1].split('.');
    const j = JSON.parse(Buffer.from(dados, 'base64url'));
    j.e += 1e9;
    ok('sessão com validade adulterada não entra', (await req('/admin', { headers: { cookie: `${ck.split('=')[0]}=${carga(j)}.${sig}` } })).status === 303);
    ok('ação de curadoria sem CSRF recusada', (await form('/admin/chamados/SUP-0-X', 'estado=resolvido', { cookie: ck })).status === 403);
    await form('/admin/sair', `csrf=${csrf}`, { cookie: ck });
    ok('depois de sair, o cookie copiado não vale mais', (await req('/admin', { headers: { cookie: ck } })).status === 303);
  }
  {
    let ultimo;
    for (let i = 0; i < 10; i++) ultimo = (await form('/admin/entrar', 'apelido=sonda&token=errado')).status;
    ok('força bruta de login bloqueada', ultimo === 429, `último status ${ultimo}`);
    const st = (await form('/admin/entrar', 'apelido=sonda&token=errado', { 'x-forwarded-for': '9.9.9.9', 'x-real-ip': '8.8.8.8' })).status;
    ok('X-Forwarded-For/X-Real-IP forjados não contornam o bloqueio', st === 429, `status ${st}`);
  }

  // ------------------------------------------------------------ F. cabeçalhos, TLS e divulgação
  for (const p of ['/', '/static/estilo.css', '/api/v1/reunioes.json', '/nao-existe', '/admin/entrar']) {
    const r = await req(p);
    const falta = ['content-security-policy', 'x-content-type-options', 'x-frame-options', 'referrer-policy', 'cross-origin-opener-policy', 'permissions-policy'].filter((x) => !r.headers.get(x));
    if (HTTPS && !/max-age=\d{8}/.test(r.headers.get('strict-transport-security') || '')) falta.push('HSTS');
    ok(`cabeçalhos de segurança em ${p}`, falta.length === 0 && !r.headers.get('x-powered-by') && !/\d/.test(r.headers.get('server') || ''), falta.join(',') || r.headers.get('server') || '');
  }
  {
    const r = await req('/nao-existe');
    ok('página de erro não vaza pilha nem caminhos', !/at \w+ \(|node:internal|C:\\|\/srv\/|\/app\/src/.test(await r.text()));
    const s = await req('/.well-known/security.txt');
    ok('security.txt (RFC 9116) publicado', s.status === 200 && /Contact:/.test(await s.text()));
  }
  if (HTTPS) {
    for (const v of ['TLSv1', 'TLSv1.1']) {
      const aceito = await new Promise((resolve) => {
        const s = tls.connect({ host: U.hostname, port: PORTA, servername: U.hostname, minVersion: v, maxVersion: v }, () => { s.destroy(); resolve(true); });
        s.on('error', () => resolve(false));
        s.setTimeout(5000, () => { s.destroy(); resolve(false); });
      });
      ok(`TLS: ${v} recusado`, !aceito);
    }
    const proto = await new Promise((resolve) => { const s = tls.connect({ host: U.hostname, port: PORTA, servername: U.hostname }, () => { const p = s.getProtocol(); s.destroy(); resolve(p); }); s.on('error', () => resolve('erro')); });
    ok('TLS negociado é 1.2 ou 1.3', /TLSv1\.[23]/.test(proto), proto);
    try {
      const r = await fetch(BASE.replace('https:', 'http:') + '/', { redirect: 'manual' });
      ok('HTTP redireciona para HTTPS', [301, 308].includes(r.status) && /^https:/.test(r.headers.get('location') || ''), `status ${r.status}`);
    } catch (e) { ok('HTTP redireciona para HTTPS', false, e.message); }
  }

  // ------------------------------------------------------------ G. DDoS (rajadas e conexões lentas)
  {
    let n429 = 0, total = 0;
    const rodadas = COMPLETO ? 8 : 4, simult = COMPLETO ? 50 : 25;
    for (let i = 0; i < rodadas; i++) await Promise.all(Array.from({ length: simult }, async () => { try { const r = await fetch(BASE + '/busca?q=pecti'); total++; if (r.status === 429) n429++; await r.arrayBuffer(); } catch { total++; } }));
    ok('rajada de requisições é limitada por IP', n429 > 0, `${n429}/${total} recusadas com 429`);
  }
  {
    const N = COMPLETO ? 200 : 40;
    const socks = [];
    let fechadas = 0;
    for (let i = 0; i < N; i++) { const s = conectar(); s.on('error', () => {}); s.on('data', () => {}); s.on('close', () => fechadas++); s.write(`GET / HTTP/1.1\r\nHost: ${U.host}\r\n`); socks.push(s); }
    await dorme(16000);
    ok(`slowloris: ${N} conexões com cabeçalho incompleto são encerradas`, fechadas >= N * 0.95, `${fechadas}/${N} encerradas em 16 s`);
    socks.forEach((s) => s.destroy());
  }
  if (COMPLETO) {
    const lento = [];
    for (const x of ['a@'.repeat(2000), ('1'.repeat(30) + ' ').repeat(130), '.'.repeat(4000) + '@', 'RG ' + '1.'.repeat(1900), ('(19) 99999 ').repeat(400)]) {
      const t = Date.now();
      await form('/participar', new URLSearchParams({ tipo: 'correcao', texto: x, alvo: x.slice(0, 200), ciente: '1' }).toString());
      if (Date.now() - t > 500) lento.push(`${x.slice(0, 10)}…=${Date.now() - t}ms`);
    }
    ok('filtro LGPD sem ReDoS (< 500 ms por entrada adversarial)', lento.length === 0, lento.join(' '));
    const corpo = 'descricao=' + 'x'.repeat(60000);
    const st = await Promise.all(Array.from({ length: 300 }, () => fetch(BASE + '/suporte', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: corpo }).then((r) => r.status).catch(() => 0)));
    ok('300 corpos de 60 KB simultâneos sem erro 500', !st.includes(500), [...new Set(st)].join(','));
  }
  ok('serviço no ar ao fim da sonda', await vivo());

  const falhas = res.filter((r) => !r.ok);
  console.log(`\n${res.length - falhas.length}/${res.length} verificações passaram`);
  process.exit(falhas.length ? 1 : 0);
})().catch((e) => { console.error('ERRO DA SONDA:', e); process.exit(2); });
