#!/usr/bin/env node
// Agente de comunicação: textos públicos a partir dos dados abertos, sempre revisados pelos guardiões.
// Uso: comunicacao.js nota    --reuniao <id>            nota pública pós-reunião
//      comunicacao.js simples --reuniao <id>            resumo em linguagem simples
//      comunicacao.js en      --reuniao <id>            meeting summary in English (titles kept in Portuguese)
//      comunicacao.js boletim [--de AAAA-MM-DD] [--dias 30]   boletim da agenda e dos prazos
'use strict';
const path = require('node:path');
const raiz = path.resolve(__dirname, '../../..');
const S = require(path.join(raiz, 'src/lib/squad'));

const [cmd, ...args] = process.argv.slice(2);
const { op, tem } = S.opcoes(args);
const ctx = S.carregar(raiz);
const { reunioes, deliberacoes, eventos } = ctx.dados;
const br = S.F.dataBr;
const RESULTADO = { aprovada_unanimidade: 'aprovada por unanimidade', aprovada: 'aprovada', registrada: 'registrada', rejeitada: 'rejeitada' };
const MESES_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const dataEn = (iso) => `${MESES_EN[Number(iso.slice(5, 7)) - 1]} ${Number(iso.slice(8, 10))}, ${iso.slice(0, 4)}`;
const sai = (texto) => S.entregar(texto, ctx, { agente: 'Comunicação', responsavel: 'Presidência e assessoria de comunicação da PMC', json: tem('json') });

function daReuniao() {
  const id = op('reuniao');
  const r = reunioes.find((x) => x.id === id);
  if (!r) { console.error(`✗ reunião não encontrada: ${id || '(informe --reuniao)'}. Use um id de data/reunioes.json, ex.: reuniao-091.`); process.exit(2); }
  const itens = deliberacoes.filter((x) => x.reuniao === r.id);
  return { r, dec: itens.filter((x) => x.tipo === 'deliberacao'), inf: itens.filter((x) => x.tipo === 'informe'), enc: itens.filter((x) => x.tipo === 'encaminhamento') };
}
const nome = (r) => S.nomeReuniao(r);
const prazo = (x) => (x.prazo ? ` (prazo: ${br(x.prazo)})` : '');

if (cmd === 'nota') {
  const { r, dec, inf, enc } = daReuniao();
  const l = [`# CMCTI realiza a ${nome(r)}`, ''];
  l.push(`O Conselho Municipal de Ciência, Tecnologia e Inovação de Campinas (CMCTI) realizou a ${nome(r)}, em ${br(r.data)}${r.local ? `, em ${r.local}` : ''}.`);
  if (r.pauta && r.pauta.length) l.push('', `A pauta teve ${r.pauta.length} itens: ${r.pauta.join('; ')}.`);
  if (dec.length) l.push('', '## Decisões', ...dec.map((x) => `- ${x.titulo}${x.resultado ? `: ${RESULTADO[x.resultado] || x.resultado}` : ''}.${x.descricao ? ` ${x.descricao}` : ''}`));
  if (inf.length) l.push('', '## Informes', ...inf.map((x) => `- ${x.titulo}.${x.descricao ? ` ${x.descricao}` : ''}`));
  if (enc.length) l.push('', '## Próximos passos', ...enc.map((x) => `- ${x.titulo}${x.responsavel ? `, a cargo de ${x.responsavel}` : ''}${prazo(x)}.`));
  if (!dec.length && !inf.length && !enc.length) l.push('', 'As deliberações desta reunião ainda não foram registradas nos dados abertos; a nota será completada quando a ata for aprovada.');
  l.push('', `Detalhes, documentos e a ata (quando aprovada): /reunioes/${r.id}. Todas as decisões do conselho: /deliberacoes.`);
  sai(l.join('\n'));
} else if (cmd === 'simples') {
  const { r, dec, inf, enc } = daReuniao();
  const l = [`# O que aconteceu na ${nome(r)} do CMCTI`, '', `Em ${br(r.data)}, o conselho de ciência, tecnologia e inovação de Campinas se reuniu${r.local ? ` em ${r.local}` : ''}.`, ''];
  for (const x of dec) l.push(`- O conselho decidiu: ${x.titulo.charAt(0).toLowerCase() + x.titulo.slice(1)}${x.resultado ? ` (${RESULTADO[x.resultado] || x.resultado})` : ''}.`);
  for (const x of inf) l.push(`- O conselho foi informado sobre: ${x.titulo.charAt(0).toLowerCase() + x.titulo.slice(1)}.`);
  for (const x of enc) l.push(`- Ficou combinado: ${x.titulo.charAt(0).toLowerCase() + x.titulo.slice(1)}${x.responsavel ? ` (responsável: ${x.responsavel})` : ''}${prazo(x)}.`);
  l.push('', `Quer saber mais? Veja /reunioes/${r.id} ou pergunte em /perguntar.`);
  sai(l.join('\n'));
} else if (cmd === 'en') {
  const { r, dec, inf, enc } = daReuniao();
  const l = [`# CMCTI Campinas — ${r.numero ? `${r.numero}th ordinary meeting` : 'meeting'} (${dataEn(r.data)})`, '',
    `The Campinas Municipal Council for Science, Technology and Innovation (CMCTI) met on ${dataEn(r.data)}${r.local ? ` at ${r.local}` : ''}.`,
    `Summary: ${dec.length} decision(s), ${inf.length} briefing(s) and ${enc.length} follow-up action(s). Item titles are kept in Portuguese (pt) for accuracy; please review before publishing.`, ''];
  if (dec.length) l.push('## Decisions', ...dec.map((x) => `- (pt) ${x.titulo}${x.resultado === 'aprovada_unanimidade' ? ' — approved unanimously' : x.resultado === 'registrada' ? ' — recorded' : ''}`));
  if (inf.length) l.push('', '## Briefings', ...inf.map((x) => `- (pt) ${x.titulo}`));
  if (enc.length) l.push('', '## Follow-up actions', ...enc.map((x) => `- (pt) ${x.titulo}${x.prazo ? ` — due ${dataEn(x.prazo)}` : ''}`));
  l.push('', `Source (Portuguese): /reunioes/${r.id}`);
  sai(l.join('\n'));
} else if (cmd === 'boletim') {
  const de = op('de') || S.hojeIso();
  const ate = S.somarDias(de, Number(op('dias')) || 30);
  const evs = eventos.filter((e) => e.inicio.slice(0, 10) >= de && e.inicio.slice(0, 10) <= ate).sort((a, b) => a.inicio.localeCompare(b.inicio));
  const prazos = deliberacoes.filter((x) => x.tipo === 'encaminhamento' && x.prazo && x.prazo >= de && x.prazo <= ate && x.situacao !== 'concluida');
  const l = [`# Boletim do ecossistema de CT&I de Campinas — ${br(de)} a ${br(ate)}`, ''];
  l.push('## Agenda', ...(evs.length ? evs.map((e) => `- ${br(e.inicio.slice(0, 10))} — ${e.titulo}${e.organizador ? ` (${e.organizador})` : ''}${e.url ? ` — ${e.url}` : ''}`) : ['- Nenhum evento cadastrado no período. Sugira em /participar?tipo=evento.']));
  l.push('', '## Prazos do conselho', ...(prazos.length ? prazos.map((x) => `- ${br(x.prazo)} — ${x.titulo}${x.responsavel ? ` (${x.responsavel})` : ''} — /deliberacoes#${x.id}`) : ['- Nenhum prazo de encaminhamento no período.']));
  l.push('', 'Agenda completa e assinatura iCal: /agenda.');
  sai(l.join('\n'));
} else {
  console.error('uso: comunicacao.js nota|simples|en --reuniao <id> | boletim [--de AAAA-MM-DD] [--dias 30] [--json]');
  process.exit(2);
}
