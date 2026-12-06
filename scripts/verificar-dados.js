#!/usr/bin/env node
// Valida data/*.json contra os esquemas, verifica ids únicos, referências cruzadas
// e roda o filtro LGPD em todos os campos textuais. Usado no CI.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { validar, COLECOES } = require('../src/lib/esquemas');
const lgpd = require('../src/lib/lgpd');

const DIR = path.join(__dirname, '..', 'data');
let falhas = 0;
const falha = (m) => { falhas++; console.error('FALHA ' + m); };
const dados = {};
for (const c of COLECOES) {
  const arq = path.join(DIR, `${c}.json`);
  if (!fs.existsSync(arq)) { falha(`${c}.json ausente`); continue; }
  dados[c] = JSON.parse(fs.readFileSync(arq, 'utf8'));
  const ids = new Set();
  for (const it of dados[c]) {
    for (const e of validar(c, it)) falha(`${c}/${it.id}: ${e}`);
    if (ids.has(it.id)) falha(`${c}/${it.id}: id duplicado`);
    ids.add(it.id);
    const v = lgpd.verificarObjeto(it, ['id', 'url', 'site', 'arquivo', 'sha256', 'lgpd_permitidos']);
    for (const p of v.problemas) falha(`${c}/${it.id}.${p.campo}: possível ${p.rotulo} (${lgpd.mascarar(p.trecho)})`);
    for (const k of ['pauta', 'encaminhamentos', 'escopo', 'indicadores', 'marcos', 'historico']) {
      for (const s of it[k] || []) for (const p of [...lgpd.verificarTexto(s).pessoais, ...lgpd.verificarTexto(s).sigilo]) falha(`${c}/${it.id}.${k}: possível ${p.rotulo}`);
    }
  }
}
const ids = (c) => new Set((dados[c] || []).map((x) => x.id));
const docs = ids('documentos'), inst = ids('instituicoes'), reun = ids('reunioes'), gts = ids('gts');
for (const r of dados.reunioes || []) {
  for (const d of r.documentos || []) if (!docs.has(d)) falha(`reunioes/${r.id}: documento inexistente ${d}`);
  if (r.anfitria && !inst.has(r.anfitria)) falha(`reunioes/${r.id}: anfitriã inexistente ${r.anfitria}`);
}
for (const d of dados.documentos || []) {
  if (d.reuniao && !reun.has(d.reuniao)) falha(`documentos/${d.id}: reunião inexistente ${d.reuniao}`);
  if (d.situacao === 'publicado' && !d.arquivo) falha(`documentos/${d.id}: publicado sem arquivo`);
  if (d.situacao === 'somente_link' && !d.url) falha(`documentos/${d.id}: somente_link sem url`);
  if (d.situacao === 'nao_publicado' && !d.motivo) falha(`documentos/${d.id}: nao_publicado sem motivo`);
}
const projs = ids('projetos'), props = ids('propostas');
for (const x of dados.deliberacoes || []) {
  if (!reun.has(x.reuniao)) falha(`deliberacoes/${x.id}: reunião inexistente ${x.reuniao}`);
  if (x.projeto && !projs.has(x.projeto)) falha(`deliberacoes/${x.id}: projeto inexistente ${x.projeto}`);
  if (x.proposta && !props.has(x.proposta)) falha(`deliberacoes/${x.id}: proposta inexistente ${x.proposta}`);
  if (x.tipo === 'informe' && x.situacao !== 'nao_se_aplica') falha(`deliberacoes/${x.id}: informe deve ter situacao nao_se_aplica`);
}
for (const x of dados.propostas || []) {
  if (x.reuniao && !reun.has(x.reuniao)) falha(`propostas/${x.id}: reunião inexistente ${x.reuniao}`);
  if (x.projeto && !projs.has(x.projeto)) falha(`propostas/${x.id}: projeto inexistente ${x.projeto}`);
  if (x.gt && !gts.has(x.gt)) falha(`propostas/${x.id}: GT inexistente ${x.gt}`);
}
for (const p of dados.projetos || []) if (!gts.has(p.gt)) falha(`projetos/${p.id}: GT inexistente ${p.gt}`);
console.log(falhas ? `${falhas} falha(s)` : `dados OK (${COLECOES.map((c) => `${c}=${(dados[c] || []).length}`).join(', ')})`);
process.exitCode = falhas ? 1 : 0;
