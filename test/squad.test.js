'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const F = require('../src/lib/fontes');
const S = require('../src/lib/squad');
const { abrir } = require('../src/lib/db');
const { criarApp } = require('../src/app');

const raiz = path.join(__dirname, '..');
const ctx = S.carregar(raiz);

test('fontes: confere reunião, data logo após a menção, atos e identificadores', () => {
  const r = F.verificarTexto(ctx.indice, ctx.dados, [
    'Na 91ª reunião, em 04/12/2026, o conselho tratou dos GTs.',
    'A 89ª reunião ocorreu em 03/10/2026.',
    'A convocação da 84ª reunião saiu em 23/03/2026 para a reunião de 27/03/2026.',
    'A 150ª reunião aprovou tudo.',
    'A Lei nº 14.739/2013 criou o conselho. Ver e091-consolidar-planos e e091-inexistente.',
    'O ecossistema tem 300 empresas.',
  ].join('\n'));
  assert.ok(r.confirmadas.some((c) => c.includes('/reunioes/reuniao-091')));
  assert.ok(r.confirmadas.some((c) => c.includes('/documentos/lei-14739-2013')));
  assert.ok(r.erros.some((e) => /data divergente para a 89ª/.test(e)));
  assert.ok(!r.erros.some((e) => /84ª/.test(e)), 'data de outro fato na mesma frase não é da reunião');
  assert.ok(r.erros.some((e) => /150ª reunião não consta/.test(e)));
  assert.ok(r.erros.some((e) => /e091-inexistente/.test(e)));
  assert.ok(r.avisos.some((a) => /número sem fonte/.test(a)));
});

test('fontes: busca tolerante para perguntas e favorece o tipo de documento pedido', () => {
  const { itens } = F.buscar(ctx.indice, 'Onde está a ata da 89ª reunião?', { tolerante: true, limite: 3 });
  assert.equal(itens[0].x.id, 'ata-089');
  assert.equal(F.buscar(ctx.indice, 'zzz inexistente', { tolerante: true }).itens.length, 0);
});

test('squad: guardiões bloqueiam dado pessoal e referência falsa, aceitam reunião planejada', () => {
  assert.equal(S.revisar('Contato do conselheiro: (19) 99876-5432.', ctx).ok, false);
  assert.equal(S.revisar('A 95ª reunião aprovou o plano.', ctx).ok, false);
  assert.equal(S.revisar('A 95ª reunião vai tratar do plano.', ctx, { planejado: { numeros: [95] } }).ok, true);
  assert.equal(S.revisar('A 91ª reunião, em 04/12/2026, tratou do ELI.', ctx).ok, true);
});

test('assistente do cidadão: responde com fonte, não inventa, recusa dados pessoais e não é cacheado', async () => {
  const app = criarApp({ db: abrir(':memory:') });
  const srv = http.createServer(app.tratar).listen(0);
  await new Promise((r) => srv.once('listening', r));
  const base = `http://127.0.0.1:${srv.address().port}`;
  const pergunta = async (q) => { const r = await fetch(`${base}/perguntar?q=${encodeURIComponent(q)}`); return { r, t: await r.text() }; };
  try {
    let { r, t } = await pergunta('O que é o Sandbox Regulatório?');
    assert.equal(r.status, 200);
    assert.match(t, /fonte\(s\) nos dados abertos/);
    assert.match(t, /href="\/pecti#sandbox-regulatorio"/);
    assert.equal(r.headers.get('x-cache'), null);
    ({ t } = await pergunta('Qual o quórum das reuniões?'));
    assert.match(t, /regimento interno/);
    assert.match(t, /Não respondemos regras sem fonte/);
    ({ t } = await pergunta('meu CPF é 529.982.247-25'));
    assert.match(t, /Não processamos esta pergunta/);
    assert.doesNotMatch(t, /529\.982/);
    ({ t } = await pergunta('xyzzy qwerty'));
    assert.match(t, /Não encontrei fonte/);
    ({ t } = await pergunta('<script>alert(1)</script>'));
    assert.doesNotMatch(t, /<script>alert/);
    ({ r, t } = await pergunta(''));
    assert.match(t, /Exemplos/);
    assert.match(t, /3 pergunta\(s\) respondida\(s\) com fonte|pergunta\(s\) respondida/);
    const squad = await (await fetch(`${base}/api/v1/agentes.json`)).json();
    assert.ok(squad.agentes.every((a) => a.situacao === 'ativo'), 'squad completo: todos os agentes ativos');
    assert.equal(squad.agentes.find((a) => a.id === 'assistente-cidadao').pagina, '/perguntar');
  } finally {
    srv.close();
  }
});
