'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const crypto = require('node:crypto');
const { abrir } = require('../src/lib/db');
const { criarApp } = require('../src/app');

let srv, base;
test.before(async () => {
  const app = criarApp({ db: abrir(':memory:'), env: { CMCTI_CHAVE_DADOS: crypto.randomBytes(32).toString('hex'), CMCTI_SEGREDO_SESSAO: 'y'.repeat(40), CMCTI_URL_PUBLICA: 'http://teste.local' } });
  srv = http.createServer((q, s) => app.tratar(q, s));
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${srv.address().port}`;
});
test.after(() => srv.close());
const get = (p) => fetch(base + p);

test('Central LGPD: todas as seções respondem, com aviso público e item no menu', async () => {
  for (const p of ['/lgpd', '/lgpd/declaracoes', '/lgpd/declaracoes/ripd', '/lgpd/declaracoes/incidentes', '/lgpd/atendimento', '/lgpd/checklist', '/lgpd/relatorio', '/lgpd/auditoria']) {
    const r = await get(p);
    assert.equal(r.status, 200, p);
    const t = await r.text();
    assert.match(t, /Plataforma pública e aberta/, p);
    assert.match(t, /<a href="\/lgpd"[^>]*>LGPD<\/a>/, p);
  }
  assert.equal((await get('/lgpd/declaracoes/../../package')).status, 404);
});

test('atendimento lista todos os direitos do art. 18 e traz o formulário', async () => {
  const t = await (await get('/lgpd/atendimento')).text();
  for (const inc of ['18, I)', '18, II)', '18, III)', '18, IV)', '18, V)', '18, VI)', '18, VII)', '18, IX)', '§ 2º']) assert.ok(t.includes(inc), inc);
  assert.match(t, /action="\/privacidade\/titular"/);
});

test('checklist em JSON reflete o estado real e não tem falhas no acervo nem nos dados', async () => {
  const j = await (await get('/lgpd/checklist.json')).json();
  assert.equal(j.resumo.total, j.itens.length);
  const por = Object.fromEntries(j.itens.map((i) => [i.texto, i.estado]));
  assert.equal(por['Chave de cifra de produção configurada'], 'ok');
  assert.equal(por['Dados abertos sem dados pessoais'], 'ok');
  assert.equal(por['Arquivos do acervo com metadados limpos e íntegros'], 'ok');
  assert.equal(por['Encarregado de dados designado'], 'pendente');
  assert.equal(j.resumo.falha, 0, JSON.stringify(j.itens.filter((i) => i.estado === 'falha')));
});

test('pedido de titular aparece no relatório agregado, e a auditoria é verificável', async () => {
  const r = await fetch(base + '/privacidade/titular', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ direito: 'acesso', contato_email: 'titular@exemplo.org' }).toString() });
  assert.equal(r.status, 201);
  const rel = await (await get('/lgpd/relatorio.json')).json();
  assert.equal(rel.solicitacoes.por_direito.acesso.total, 1);
  assert.equal(rel.contatos.por_finalidade.titular, 1);
  for (const p of ['/lgpd/relatorio', '/lgpd/relatorio.json', '/lgpd/auditoria.json', '/lgpd/auditoria']) assert.doesNotMatch(await (await get(p)).text(), /titular@exemplo/, p);
  const aud = await (await get('/lgpd/auditoria.json')).json();
  let ant = '0'.repeat(64);
  for (const l of aud.registros) {
    const h = crypto.createHash('sha256').update([ant, l.quando, l.ator, l.acao, l.alvo || '', l.detalhe || ''].join('|')).digest('hex');
    assert.equal(l.hash, h);
    ant = l.hash;
  }
  assert.equal(aud.verificacao.integra, true);
});
