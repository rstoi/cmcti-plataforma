'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const crypto = require('node:crypto');
const { abrir } = require('../src/lib/db');
const { criarApp } = require('../src/app');
const { situacaoEfetiva } = require('../src/routes/gestao');

let srv, base, app;
test.before(async () => {
  app = criarApp({ db: abrir(':memory:'), env: { CMCTI_CHAVE_DADOS: crypto.randomBytes(32).toString('hex'), CMCTI_SEGREDO_SESSAO: 'z'.repeat(40), CMCTI_URL_PUBLICA: 'http://teste.local' } });
  srv = http.createServer((q, s) => app.tratar(q, s));
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${srv.address().port}`;
});
test.after(() => srv.close());
const get = (p) => fetch(base + p);

test('módulos de gestão respondem e estão no menu', async () => {
  for (const p of ['/painel', '/deliberacoes', '/deliberacoes?reuniao=reuniao-086', '/propostas', '/propostas/pecti-2026-2028', '/memoria', '/memoria?categoria=decisao&q=ata', '/documentacao', '/participar?tipo=proposta']) {
    const r = await get(p);
    assert.equal(r.status, 200, p);
    assert.match(await r.text(), /<a href="\/painel"[^>]*>Painel<\/a>/, p);
  }
  assert.equal((await get('/propostas/nao-existe')).status, 404);
});

test('quadro de encaminhamentos e deliberações das atas', async () => {
  const t = await (await get('/deliberacoes')).text();
  assert.match(t, /class="kanban"/);
  for (const col of ['Atrasados', 'Pendentes', 'Em andamento', 'Concluídos']) assert.ok(t.includes(col), col);
  assert.match(t, /Eleição da Diretoria Executiva 2026-2028/);
  const r = await (await get('/reunioes/reuniao-086')).text();
  assert.match(r, /Lançar o PECTI 2026-2028 no primeiro dia da SNE/);
});

test('atraso é calculado pelo prazo; informes e concluídos não atrasam', () => {
  assert.equal(situacaoEfetiva({ tipo: 'encaminhamento', situacao: 'pendente', prazo: '2026-01-01' }, '2026-12-06'), 'atrasada');
  assert.equal(situacaoEfetiva({ tipo: 'encaminhamento', situacao: 'concluida', prazo: '2026-01-01' }, '2026-12-06'), 'concluida');
  assert.equal(situacaoEfetiva({ tipo: 'encaminhamento', situacao: 'em_andamento', prazo: '2027-01-01' }, '2026-12-06'), 'em_andamento');
  assert.equal(situacaoEfetiva({ tipo: 'informe', situacao: 'nao_se_aplica' }, '2026-12-06'), 'nao_se_aplica');
});

test('painel e memória em JSON são coerentes com os dados', async () => {
  const p = await (await get('/painel.json')).json();
  const enc = (await (await get('/api/v1/deliberacoes.json')).json()).filter((x) => x.tipo === 'encaminhamento');
  assert.equal(p.check.encaminhamentos, enc.length);
  assert.equal(Object.values(p.check.encaminhamentos_por_situacao).reduce((a, b) => a + b, 0), enc.length);
  assert.ok(p.plan.projetos_estrategicos >= 15);
  const m = await (await get('/memoria.json')).json();
  assert.ok(m.itens.length > 20);
  for (let i = 1; i < m.itens.length; i++) assert.ok(m.itens[i - 1].data >= m.itens[i].data, 'ordem decrescente');
  assert.ok(m.itens.some((i) => i.categoria === 'decisao') && m.itens.some((i) => i.categoria === 'reuniao'));
});

test('proposta pública entra como rascunho, com ciência e filtro LGPD', async () => {
  const enviar = (campos) => fetch(base + '/participar', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(campos), redirect: 'manual' });
  const ok = await enviar({ tipo: 'proposta', titulo: 'Laboratório aberto de dados urbanos', proponente: 'Instituição exemplo', gt: 'integracao-rede', problema: 'Dados urbanos dispersos.', descricao: 'Criar um laboratório aberto.', ciente: '1' });
  assert.equal(ok.status, 201);
  const pii = await enviar({ tipo: 'proposta', titulo: 'Proposta', problema: 'x', descricao: 'Fale comigo no (19) 99876-5432', ciente: '1' });
  assert.equal(pii.status, 422);
  const pend = app.repo ? app.repo.listarContribuicoes() : null;
  if (pend) assert.ok(pend.some((c) => c.tipo === 'proposta' && c.dados.situacao === 'rascunho'));
});

test('busca geral encontra itens de várias coleções e escapa a consulta', async () => {
  const t = await (await get('/busca?q=sandbox')).text();
  assert.match(t, /Projetos do PECTI/);
  assert.match(t, /href="\/pecti#sandbox-regulatorio"/);
  assert.match(await (await get('/busca?q=xyzinexistente')).text(), /Nada encontrado/);
  const x = await (await get('/busca?q=%3Cscript%3Ealert(1)%3C%2Fscript%3E')).text();
  assert.ok(!x.includes('<script>alert(1)'));
  assert.match(await (await get('/')).text(), /action="\/busca"/);
});

test('cabeçalho tem menu recolhível e documentação tem título principal', async () => {
  const t = await (await get('/documentacao')).text();
  assert.match(t, /<h1>Documentação da plataforma<\/h1>/);
  assert.match(t, /class="abre-menu"[^>]*aria-controls="menu-principal"/);
  assert.match(t, /<script src="\/static\/menu\.js\?v=/);
  assert.equal((await get('/static/menu.js')).status, 200);
});

test('navegação: todas as páginas têm um título principal, filtros mantêm o termo e o protocolo aparece na consulta', async () => {
  for (const p of ['/privacidade', '/termos', '/documentacao', '/lgpd', '/memoria', '/busca']) {
    const t = await (await get(p)).text();
    assert.equal((t.match(/<h1[\s>]/g) || []).length, 1, `${p} deve ter exatamente um h1`);
  }
  const m = await (await get('/memoria?q=PECTI')).text();
  assert.match(m, /name="q" value="PECTI"/);
  const p = await (await get('/protocolo?p=XX-0000-NAOEXISTE')).text();
  assert.match(p, /Protocolo não encontrado/);
  // arquivos estáticos não consomem o limite de requisições
  for (let lote = 0; lote < 8; lote++) {
    const r = await Promise.all(Array.from({ length: 40 }, () => get('/static/estilo.css').then(async (x) => { await x.arrayBuffer(); return x.status; })));
    assert.ok(r.every((s) => s === 200));
  }
  assert.equal((await get('/')).status, 200);
});

test('fichas do PECTI mostram marcos, recursos e indicadores do levantamento', async () => {
  const t = await (await get('/pecti')).text();
  assert.match(t, /Marcos e andamento \(\d+\)/);
  assert.match(t, /Frente 1, Calendário e agenda integrada/);
  assert.match(t, /Problema, público, recursos e indicadores/);
  assert.match(t, /Objetivo do eixo: Ampliar a presença global de Campinas/);
  const d = await (await get('/deliberacoes')).text();
  assert.match(d, /Consolidar os planos de trabalho dos GTs/);
  assert.equal((await get('/propostas/escritorio-de-projetos')).status, 200);
});
