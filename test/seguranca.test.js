'use strict';
// Testes de segurança: falsificação de sessão, CSRF, revogação, robustez do parser, limites contra
// abuso (DDoS na camada de aplicação) e integridade da auditoria.
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const net = require('node:net');
const crypto = require('node:crypto');
const { abrir } = require('../src/lib/db');
const { criarApp } = require('../src/app');
const { Repositorio } = require('../src/lib/repositorio');
const web = require('../src/lib/web');

const TOKEN = 'token-de-teste-seguranca-0123456789';
const HASH = crypto.createHash('sha256').update(TOKEN).digest('hex');
const ENV = { CMCTI_CHAVE_DADOS: crypto.randomBytes(32).toString('hex'), CMCTI_SEGREDO_SESSAO: 's'.repeat(40), CMCTI_CURADORES: `cur1:admin:${HASH}`, CMCTI_URL_PUBLICA: 'http://teste.local', CMCTI_FILA_MAX: '3', CMCTI_ENVIOS_HORA: '1000' };

async function subir(env = ENV) {
  const app = criarApp({ db: abrir(':memory:'), env });
  const srv = http.createServer((q, s) => Promise.resolve(app.tratar(q, s)).catch(() => s.destroy()));
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  return { app, srv, base: `http://127.0.0.1:${srv.address().port}`, porta: srv.address().port };
}
const form = (base, p, dados, headers = {}) => fetch(base + p, { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded', ...headers }, body: new URLSearchParams(dados).toString() });
const cru = (porta, texto) => new Promise((resolve) => {
  const s = net.connect(porta, '127.0.0.1');
  let b = '';
  s.on('data', (d) => { b += d; }); s.on('error', () => resolve(b)); s.on('close', () => resolve(b));
  s.setTimeout(3000, () => s.destroy());
  s.write(texto);
});

let S;
test.before(async () => { S = await subir(); });
test.after(() => S.srv.close());

async function entrar() {
  const r = await form(S.base, '/admin/entrar', { apelido: 'cur1', token: TOKEN });
  const ck = (r.headers.get('set-cookie') || '').split(';')[0];
  const csrf = ((await (await fetch(S.base + '/admin', { headers: { cookie: ck } })).text()).match(/name="csrf" value="([^"]+)"/) || [])[1];
  return { ck, csrf };
}

test('URL malformada, alvo absoluto e "*" recebem 400 sem derrubar o servidor', async () => {
  for (const linha of ['GET http://[::1 HTTP/1.1', 'GET http://evil.example/admin HTTP/1.1', 'OPTIONS * HTTP/1.1', 'GET //evil.example/ HTTP/1.1']) {
    const b = await cru(S.porta, `${linha}\r\nHost: x\r\n\r\n`);
    assert.match(b, /^HTTP\/1\.1 400/, linha);
  }
  assert.equal((await fetch(S.base + '/')).status, 200);
});

test('corpo com tipos inesperados nunca gera erro 500 nem polui protótipos', async () => {
  const casos = ['null', '[]', '"x"', '{"tipo":"proposta","titulo":{"a":1},"descricao":[1],"ciente":"1"}', '{"__proto__":{"poluido":1},"tipo":"correcao","texto":"x","ciente":"1"}', '['.repeat(3000) + ']'.repeat(3000)];
  for (const corpo of casos) for (const p of ['/participar', '/suporte', '/privacidade/titular']) {
    const r = await fetch(S.base + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: corpo });
    assert.notEqual(r.status, 500, `${p} ${corpo.slice(0, 30)}`);
  }
  assert.equal({}.poluido, undefined);
  const n = web.normalizarCampos({ a: 'x', b: 1, c: true, d: null, e: [1], f: { g: 1 }, ['__proto__']: 'y' });
  assert.deepEqual({ ...n }, { a: 'x', b: '1', c: 'true' });
  assert.equal(Object.getPrototypeOf(n), null);
});

test('POST de outra origem, de iframe em sandbox (Origin null cross-site) ou de subdomínio é recusado', async () => {
  for (const h of [{ origin: 'https://atacante.example' }, { origin: 'lixo' }, { 'sec-fetch-site': 'cross-site' }, { origin: 'null', 'sec-fetch-site': 'cross-site' }, { 'sec-fetch-site': 'same-site' }, { origin: 'https://atacante.example', 'sec-fetch-site': 'same-origin' }]) {
    const r = await form(S.base, '/suporte', { assunto: 'a' }, h);
    assert.equal(r.status, 403, JSON.stringify(h));
  }
  // mesma origem segue funcionando, inclusive como o Chrome envia com Referrer-Policy no-referrer (Origin "null")
  for (const h of [{ origin: S.base, 'sec-fetch-site': 'same-origin' }, { origin: 'null', 'sec-fetch-site': 'same-origin' }, {}]) {
    const ok = await form(S.base, '/suporte', { assunto: 'a' }, h);
    assert.notEqual(ok.status, 403, JSON.stringify(h));
  }
});

test('sessão: cookies forjados, adulterados ou duplicados não entram; sair revoga o cookie', async () => {
  const payload = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const forjados = ['cmcti_sessao=abc.def', `cmcti_sessao=${payload({ a: 'x', p: 'admin', e: Date.now() + 1e7, c: 'z' })}`, `cmcti_sessao=${payload({ a: 'x', p: 'admin', e: Date.now() + 1e7, c: 'z' })}.${'A'.repeat(43)}`];
  for (const c of forjados) assert.equal((await fetch(S.base + '/admin', { headers: { cookie: c }, redirect: 'manual' })).status, 303, c);
  const s = await entrar();
  assert.ok(s.csrf);
  const [dados, sig] = s.ck.split('=')[1].split('.');
  const j = JSON.parse(Buffer.from(dados, 'base64url'));
  j.e += 1e9;
  assert.equal((await fetch(S.base + '/admin', { headers: { cookie: `cmcti_sessao=${payload(j)}.${sig}` }, redirect: 'manual' })).status, 303);
  assert.equal((await fetch(S.base + '/admin', { headers: { cookie: `${s.ck}; ${s.ck}` }, redirect: 'manual' })).status, 303, 'cookie duplicado');
  assert.equal((await fetch(S.base + '/admin', { headers: { cookie: s.ck }, redirect: 'manual' })).status, 200);
  // página pública vista com sessão não vai para cache
  assert.equal((await fetch(S.base + '/', { headers: { cookie: s.ck } })).headers.get('cache-control'), 'no-store');
  await form(S.base, '/admin/sair', { csrf: s.csrf }, { cookie: s.ck });
  assert.equal((await fetch(S.base + '/admin', { headers: { cookie: s.ck }, redirect: 'manual' })).status, 303, 'cookie revogado');
  const aud = S.app.repo.listarAuditoria(5).map((a) => a.acao);
  assert.ok(aud.includes('logout'));
});

test('CSRF: sem token, com token de outra sessão ou de outra origem, a ação é recusada', async () => {
  const a = await entrar();
  const b = await entrar();
  const alvo = '/admin/chamados/SUP-00000000-ABCDEF';
  assert.equal((await form(S.base, alvo, { estado: 'resolvido' }, { cookie: a.ck })).status, 403);
  assert.equal((await form(S.base, alvo, { estado: 'resolvido', csrf: b.csrf }, { cookie: a.ck })).status, 403);
  assert.equal((await form(S.base, alvo, { estado: 'resolvido', csrf: a.csrf }, { cookie: a.ck, origin: 'https://atacante.example' })).status, 403);
});

test('com HTTPS o cookie usa o prefixo __Host- e Secure; o nome sem prefixo é ignorado', () => {
  const v = web.criarSessao('k'.repeat(40), { apelido: 'c', papel: 'admin' });
  const c = web.cookieSessao(v, true);
  assert.match(c, /^__Host-cmcti_sessao=/);
  assert.match(c, /; Secure/);
  assert.match(c, /Path=\//);
  assert.doesNotMatch(c, /Domain=/i);
  assert.ok(web.lerSessao('k'.repeat(40), { headers: { cookie: `__Host-cmcti_sessao=${v}` } }, { seguro: true }));
  assert.equal(web.lerSessao('k'.repeat(40), { headers: { cookie: `cmcti_sessao=${v}` } }, { seguro: true }), null);
});

test('limitador: IPv6 agrupado por /64 e inundação de IPs não libera quem está bloqueado', () => {
  assert.equal(web.chaveIp('2001:db8:1:2:aaaa::1'), web.chaveIp('2001:db8:1:2:ffff:1:2:3'));
  assert.notEqual(web.chaveIp('2001:db8:1:2::1'), web.chaveIp('2001:db8:1:3::1'));
  assert.equal(web.chaveIp('::ffff:10.0.0.1'), '10.0.0.1');
  const l = new web.Limitador({ janelaMs: 60e3, maximo: 2, limiteChaves: 1000 });
  for (let i = 0; i < 3; i++) l.permitir('9.9.9.9');
  assert.equal(l.permitir('9.9.9.9'), false);
  for (let i = 0; i < 950; i++) l.permitir(`10.0.${i >> 8}.${i & 255}`);
  assert.equal(l.permitir('9.9.9.9'), false, 'continua bloqueado depois da inundação');
  assert.ok(l.mapa.size <= 1000);
});

test('força bruta: login bloqueado após 8 tentativas, e cabeçalhos de IP forjados não contornam', async () => {
  const L = await subir();
  let st;
  for (let i = 0; i < 9; i++) st = (await form(L.base, '/admin/entrar', { apelido: 'cur1', token: 'errado' + i })).status;
  assert.equal(st, 429);
  assert.equal((await form(L.base, '/admin/entrar', { apelido: 'cur1', token: TOKEN }, { 'x-real-ip': '1.2.3.4', 'x-forwarded-for': '5.6.7.8' })).status, 429);
  L.srv.close();
});

test('fila de curadoria tem teto: envios além do limite são recusados com 429', async () => {
  const L = await subir();
  const st = [];
  for (let i = 0; i < 5; i++) st.push((await form(L.base, '/participar', { tipo: 'correcao', alvo: 'pagina ' + i, texto: 'correcao numero ' + i, ciente: '1' })).status);
  assert.deepEqual(st.slice(0, 3), [201, 201, 201]);
  assert.equal(st[3], 429);
  L.srv.close();
});

test('auditoria selada: reescrever a cadeia inteira sem o segredo é detectado', () => {
  const cripto = require('../src/lib/cripto');
  const db = abrir(':memory:');
  const repo = new Repositorio(db, { chaveDados: crypto.randomBytes(32), chaveHmac: 'h'.repeat(40), raiz: require('node:path').resolve(__dirname, '..') });
  repo.auditar('a', 'x', null, null);
  repo.auditar('b', 'y', null, null);
  assert.equal(repo.verificarAuditoria().integra, true);
  assert.equal(repo.verificarAuditoria().selados, 2);
  // atacante com acesso ao banco troca o ator e recalcula toda a cadeia SHA-256
  const linhas = db.prepare('SELECT * FROM auditoria ORDER BY seq').all();
  let ant = '0'.repeat(64);
  for (const l of linhas) {
    const ator = l.seq === 1 ? 'outro' : l.ator;
    const h = cripto.sha256([ant, l.quando, ator, l.acao, l.alvo || '', l.detalhe || ''].join('|'));
    db.prepare('UPDATE auditoria SET ator = ?, hash_ant = ?, hash = ? WHERE seq = ?').run(ator, ant, h, l.seq);
    ant = h;
  }
  assert.equal(repo.verificarAuditoria().integra, false);
  // apagar os selos e o marco também é detectado
  db.prepare('UPDATE auditoria SET selo = NULL WHERE seq = 2').run();
  assert.equal(repo.verificarAuditoria().integra, false);
  db.prepare("DELETE FROM meta WHERE chave = 'auditoria_legado'").run();
  assert.equal(repo.verificarAuditoria().integra, false);
});

test('cabeçalhos de segurança presentes inclusive em erros e arquivos estáticos', async () => {
  for (const p of ['/', '/nao-existe', '/static/estilo.css', '/api/v1/reunioes.json']) {
    const r = await fetch(S.base + p);
    for (const h of ['content-security-policy', 'x-content-type-options', 'x-frame-options', 'referrer-policy', 'cross-origin-opener-policy', 'x-permitted-cross-domain-policies'])
      assert.ok(r.headers.get(h), `${p}: ${h}`);
    assert.match(r.headers.get('content-security-policy'), /frame-ancestors 'none'/);
    assert.equal(r.headers.get('x-powered-by'), null);
  }
});

test('microcache: só páginas públicas anônimas; curadoria, protocolo e quem tem sessão nunca recebem cópia', async () => {
  const r1 = await fetch(S.base + '/pecti'); await r1.text();
  const r2 = await fetch(S.base + '/pecti'); await r2.text();
  assert.equal(r2.headers.get('x-cache'), 'HIT');
  assert.ok(r2.headers.get('content-security-policy'));
  for (const p of ['/protocolo?p=X', '/admin/entrar', '/transparencia']) {
    await (await fetch(S.base + p)).text();
    assert.equal((await fetch(S.base + p)).headers.get('x-cache'), null, p);
  }
  const s = await entrar();
  const comSessao = await fetch(S.base + '/pecti', { headers: { cookie: s.ck } });
  assert.equal(comSessao.headers.get('x-cache'), null);
  assert.match(await comSessao.text(), new RegExp(s.csrf.replace(/[-_]/g, '.')), 'página da sessão traz o próprio token');
  // envio anônimo não esvazia o cache; ação de curadoria esvazia
  await form(S.base, '/suporte', { assunto: 'x' });
  assert.equal((await fetch(S.base + '/pecti')).headers.get('x-cache'), 'HIT');
  await form(S.base, '/admin/chamados/SUP-0-X', { estado: 'resolvido', csrf: s.csrf }, { cookie: s.ck });
  assert.equal((await fetch(S.base + '/pecti')).headers.get('x-cache'), null);
  const c = new web.MicroCache({ maxItens: 3, maxBytes: 100 });
  for (let i = 0; i < 10; i++) c.guardar('k' + i, { corpo: 'x'.repeat(30), tipo: 't', extra: {} });
  assert.ok(c.mapa.size <= 3 && c.bytes <= 100);
});

test('protocolos têm 40 bits aleatórios (enumeração inviável)', () => {
  const { protocolo } = require('../src/lib/cripto');
  assert.match(protocolo('SUP'), /^SUP-\d{8}-[0-9A-F]{10}$/);
});
