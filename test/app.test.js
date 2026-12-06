'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const crypto = require('node:crypto');
const { abrir } = require('../src/lib/db');
const { criarApp } = require('../src/app');

const TOKEN = 'token-de-teste-super-secreto';
let srv, base, app;

test.before(async () => {
  app = criarApp({
    db: abrir(':memory:'),
    env: { CMCTI_CHAVE_DADOS: crypto.randomBytes(32).toString('hex'), CMCTI_SEGREDO_SESSAO: 'x'.repeat(40), CMCTI_CURADORES: `cur1:admin:${crypto.createHash('sha256').update(TOKEN).digest('hex')}`, CMCTI_URL_PUBLICA: 'http://teste.local' },
  });
  srv = http.createServer((q, s) => app.tratar(q, s));
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${srv.address().port}`;
});
test.after(() => srv.close());

const get = (p, o = {}) => fetch(base + p, { redirect: 'manual', ...o });
const form = (p, dados, cookie) => fetch(base + p, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...(cookie ? { Cookie: cookie } : {}) }, body: new URLSearchParams(dados).toString() });

test('todas as páginas públicas respondem 200 com aviso de natureza pública', async () => {
  for (const p of ['/', '/sobre', '/reunioes', '/reunioes?ano=2026', '/reunioes/reuniao-086', '/documentos', '/documentos?tipo=ata', '/documentos/ata-083', '/documentos/portaria-106075-2026', '/pecti', '/agenda', '/agenda?categoria=ciw', '/ecossistema', '/ecossistema?tipo=ict&q=cpqd', '/dados', '/skills', '/skills/cmcti-ata', '/agentes', '/skills/cmcti-fontes', '/perguntar', '/perguntar?q=sandbox', '/skills/cmcti-briefing', '/participar', '/participar?tipo=documento', '/suporte', '/privacidade', '/termos', '/privacidade/titular', '/transparencia', '/protocolo', '/admin/entrar']) {
    const r = await get(p);
    assert.equal(r.status, 200, p);
    const t = await r.text();
    assert.match(t, /Plataforma pública e aberta/, p);
    assert.match(t, /<html lang="pt-BR">/, p);
  }
});

test('cabeçalhos de segurança e ausência de cookies para visitantes', async () => {
  const r = await get('/');
  assert.match(r.headers.get('content-security-policy'), /default-src 'self'/);
  assert.match(r.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(r.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(r.headers.get('set-cookie'), null);
  const html = await r.text();
  assert.doesNotMatch(html, /https?:\/\/(fonts\.googleapis|cdn\.|www\.google-analytics|googletagmanager)/);
});

test('404 para página e API inexistentes', async () => {
  assert.equal((await get('/nao-existe')).status, 404);
  assert.equal((await get('/reunioes/nao-existe')).status, 404);
  const r = await get('/api/v1/nada/x');
  assert.equal(r.status, 404);
  assert.equal((await r.json()).erro, 'coleção desconhecida');
});

test('API: JSON, CSV, iCal, esquemas, OpenAPI, datapackage, saúde', async () => {
  const reunioes = await (await get('/api/v1/reunioes.json')).json();
  assert.ok(reunioes.length >= 16);
  assert.equal((await get('/api/v1/reunioes.json')).headers.get('access-control-allow-origin'), '*');
  assert.equal((await (await get('/api/v1/reunioes/reuniao-083')).json()).tipo, 'posse');
  const csvBuf = Buffer.from(await (await get('/api/v1/instituicoes.csv?tipo=ict')).arrayBuffer());
  assert.deepEqual([...csvBuf.subarray(0, 3)], [0xef, 0xbb, 0xbf]);
  assert.match(csvBuf.toString('utf8'), /^﻿id,/);
  const ics = await get('/api/v1/agenda.ics');
  assert.match(ics.headers.get('content-type'), /text\/calendar/);
  assert.match(await ics.text(), /UID:ciw-2026@teste\.local/);
  assert.equal((await (await get('/api/v1/esquemas/eventos')).json()).type, 'array');
  assert.equal((await (await get('/api/v1/openapi.json')).json()).openapi, '3.1.0');
  assert.equal((await (await get('/api/v1/datapackage.json')).json()).resources.length, 8);
  const tudo = await (await get('/api/v1/dados-abertos.json')).json();
  assert.ok(tudo.documentos.length > 20);
  const s = await (await get('/saude')).json();
  assert.equal(s.status, 'ok');
  assert.equal(s.chave_dev, false);
  assert.ok((await (await get('/api/v1/skills')).json()).length >= 10);
  const squad = await (await get('/api/v1/agentes.json')).json();
  assert.ok(squad.agentes.length >= 20);
  const pag = await (await get('/agentes')).text();
  assert.match(pag, /Verificador de fontes/);
  assert.ok(pag.includes('href="/skills/cmcti-fontes"'));
  assert.match(pag, /Assistente do cidadão/);
});

test('acervo: serve só arquivos catalogados como publicados e bloqueia path traversal', async () => {
  const ok = await get('/acervo/atas/ata-086-2026-05-22.pdf');
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('content-type'), 'application/pdf');
  const buf = Buffer.from(await ok.arrayBuffer());
  const doc = (await (await get('/api/v1/documentos/ata-086')).json());
  assert.equal(crypto.createHash('sha256').update(buf).digest('hex'), doc.sha256);
  assert.equal((await get('/acervo/../package.json')).status, 404);
  assert.equal((await get('/acervo/%2e%2e/package.json')).status, 404);
  assert.equal((await get('/static/../src/app.js')).status, 404);
});

test('participar: bloqueia dado pessoal, exige ciência e gera protocolo', async () => {
  const dados = { tipo: 'evento', titulo: 'Meetup de IA', inicio: '2027-04-10T19:00', categoria: 'ecossistema', local: 'Hub X', ciente: '1' };
  const bloqueado = await form('/participar', { ...dados, descricao: 'contato (19) 99876-5432' });
  assert.equal(bloqueado.status, 422);
  assert.match(await bloqueado.text(), /pública e aberta/);
  const semCiencia = await form('/participar', { ...dados, ciente: '' });
  assert.equal(semCiencia.status, 422);
  const ok = await form('/participar', { ...dados, contato_email: 'pessoa@exemplo.org' });
  assert.equal(ok.status, 201);
  const prot = (await ok.text()).match(/CTB-\d{8}-[0-9A-F]{10}/)[0];
  const consulta = await (await get('/protocolo?p=' + prot)).text();
  assert.match(consulta, /Pendente/);
  // nada do e-mail aparece em páginas ou APIs públicas
  for (const p of ['/transparencia', '/api/v1/dados-abertos.json', '/protocolo?p=' + prot]) assert.doesNotMatch(await (await get(p)).text(), /pessoa@exemplo/);
});

test('suporte e direitos do titular geram protocolo; honeypot descarta robôs', async () => {
  const s = await form('/suporte', { categoria: 'duvida', assunto: 'Como cadastrar evento?', descricao: 'Dúvida', contato_email: 'a@b.org' });
  assert.equal(s.status, 201);
  const t = await form('/privacidade/titular', { direito: 'acesso', contato_email: 'a@b.org' });
  assert.equal(t.status, 201);
  assert.match(await t.text(), /LGPD-\d{8}-/);
  const robo = await form('/suporte', { categoria: 'duvida', assunto: 'x', descricao: 'y', contato_email: 'r@b.org', website: 'spam' });
  assert.equal(robo.status, 200);
});

test('POST de outra origem é recusado', async () => {
  const r = await fetch(base + '/suporte', { method: 'POST', headers: { Origin: 'https://atacante.exemplo', 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'categoria=duvida' });
  assert.equal(r.status, 403);
});

test('curadoria: login, CSRF, aprovação publica, auditoria e logout', async () => {
  assert.equal((await get('/admin')).status, 303);
  assert.equal((await form('/admin/entrar', { apelido: 'cur1', token: 'errado' })).status, 401);
  const login = await form('/admin/entrar', { apelido: 'cur1', token: TOKEN });
  assert.equal(login.status, 303);
  const cookie = login.headers.get('set-cookie').split(';')[0];
  assert.match(login.headers.get('set-cookie'), /HttpOnly; SameSite=Strict/);
  const painel = await (await get('/admin', { headers: { Cookie: cookie } })).text();
  const csrf = painel.match(/name="csrf" value="([^"]+)"/)[1];
  const prot = painel.match(/CTB-\d{8}-[0-9A-F]{10}/)[0];
  assert.equal((await form(`/admin/contribuicoes/${prot}`, { acao: 'aprovar', csrf: 'falso' }, cookie)).status, 403);
  assert.equal((await form(`/admin/contribuicoes/${prot}`, { acao: 'aprovar', motivo: 'ok', csrf }, cookie)).status, 303);
  const eventos = await (await get('/api/v1/eventos.json')).json();
  assert.ok(eventos.some((e) => e.titulo === 'Meetup de IA'));
  const exp = await get('/admin/exportar-contribuicoes.json', { headers: { Cookie: cookie } });
  assert.ok((await exp.json()).eventos.length >= 1);
  const painel2 = await (await get('/admin', { headers: { Cookie: cookie } })).text();
  assert.match(painel2, /contribuicao\.aprovar/);
  assert.match(painel2, /login\.falha/);
  assert.match(await (await get('/transparencia')).text(), /íntegra/);
  const sair = await form('/admin/sair', { csrf }, cookie);
  assert.match(sair.headers.get('set-cookie'), /Max-Age=0/);
  // cookie adulterado é rejeitado
  assert.equal((await get('/admin', { headers: { Cookie: cookie.slice(0, -2) + 'xx' } })).status, 303);
});

test('produção exige chaves', () => {
  const { configurar } = require('../src/app');
  assert.throws(() => configurar({ NODE_ENV: 'production' }), /CMCTI_CHAVE_DADOS/);
  assert.throws(() => configurar({ NODE_ENV: 'production', CMCTI_CHAVE_DADOS: 'ab'.repeat(32), CMCTI_SEGREDO_SESSAO: 'curto' }), /SEGREDO/);
});

test('participar: título de 1 caractere ainda gera id válido', async () => {
  const r = await form('/participar', { tipo: 'proposta', titulo: 'T', proponente: 'GT', problema: 'p', descricao: 'd', impacto: 'i', ciente: '1' });
  assert.equal(r.status, 201);
});
