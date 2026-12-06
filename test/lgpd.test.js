'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const lgpd = require('../src/lib/lgpd');

test('CPF válido é detectado; sequência inválida não', () => {
  assert.equal(lgpd.cpfValido('529.982.247-25'), true);
  assert.equal(lgpd.cpfValido('111.111.111-11'), false);
  assert.equal(lgpd.verificarTexto('CPF 529.982.247-25').ok, false);
  assert.equal(lgpd.verificarTexto('Processo 123.456.789-00').ok, true);
});

test('telefones, e-mails nominais e RG são bloqueados', () => {
  for (const t of ['ligue (19) 99876-5432', 'whats +55 19 998765432', 'escreva para maria.silva@exemplo.com', 'RG 12.345.678-9']) {
    assert.equal(lgpd.verificarTexto(t).ok, false, t);
  }
});

test('e-mail institucional genérico é permitido', () => {
  assert.equal(lgpd.verificarTexto('contato@cmcti.org.br').ok, true);
  assert.equal(lgpd.verificarTexto('secretaria@campinas.sp.gov.br').ok, true);
});

test('marcas de sigilo e conteúdo proprietário são bloqueadas', () => {
  for (const t of ['Documento CONFIDENCIAL', 'uso interno apenas', 'sob NDA', 'segredo industrial do processo', 'senha: abc123', 'conta corrente 12345-6']) {
    const r = lgpd.verificarTexto(t);
    assert.equal(r.ok, false, t);
    assert.ok(r.sigilo.length, t);
  }
});

test('dados sensíveis são bloqueados', () => {
  assert.equal(lgpd.verificarTexto('ausente por licença médica').ok, false);
  assert.equal(lgpd.verificarTexto('diagnóstico CID 10').ok, false);
});

test('textos institucionais comuns passam (sem falso positivo)', () => {
  for (const t of [
    'Residência Tecnológica', '86ª Reunião Ordinária do CMCTI em 22/05/2026 às 14:00',
    'Av. Anchieta, 200 - Cambuí, Campinas - SP', 'Lei nº 16.165/2021 e Decreto nº 22.946/2023',
    'Hub Nacional de Tecnologias Quânticas', 'Workshop 5 - Como chegaremos aos objetivos?', 'CEP 13015-904',
  ]) assert.equal(lgpd.verificarTexto(t).ok, true, t);
});

test('endereço residencial é detectado só com logradouro', () => {
  assert.equal(lgpd.verificarTexto('residente na Rua das Flores, 10').ok, false);
});

test('mascarar remove dados pessoais', () => {
  const m = lgpd.mascarar('CPF 529.982.247-25, tel (19) 99876-5432, ana.souza@x.com');
  assert.doesNotMatch(m, /529|99876|ana\.souza/);
});

test('verificarObjeto ignora campos técnicos e aponta o campo', () => {
  const r = lgpd.verificarObjeto({ id: 'x', url: 'https://a.b/1999999999', descricao: 'fale com (19) 99876-5432' }, ['id', 'url']);
  assert.equal(r.ok, false);
  assert.equal(r.problemas[0].campo, 'descricao');
  assert.match(lgpd.explicar(r.problemas), /pública e aberta/);
});

test('"diagnóstico" institucional não é dado sensível; diagnóstico médico é', () => {
  const { verificarTexto } = require('../src/lib/lgpd');
  for (const t of ['Diagnóstico (SWOT)', 'análise do diagnóstico do ecossistema', 'Diagnóstico área rural e políticas públicas']) assert.equal(verificarTexto(t).ok, true, t);
  assert.equal(verificarTexto('apresentou diagnóstico médico de afastamento').ok, false);
  assert.equal(verificarTexto('CID 10 F32').ok, false);
});
