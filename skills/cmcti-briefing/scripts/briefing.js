#!/usr/bin/env node
// Assistente do conselheiro e da Presidência: briefing antes de uma reunião, só com dados abertos.
// Uso: briefing.js --numero N | --reuniao <id> [--instituicao <sigla ou nome>] [--papel conselheiro|presidencia] [--data AAAA-MM-DD]
'use strict';
const path = require('node:path');
const raiz = path.resolve(__dirname, '../../..');
const S = require(path.join(raiz, 'src/lib/squad'));
const { situacaoEfetiva } = require(path.join(raiz, 'src/routes/gestao'));

const args = process.argv.slice(2);
const { op, tem } = S.opcoes(args);
const ctx = S.carregar(raiz);
const { reunioes, deliberacoes, documentos, projetos, instituicoes } = ctx.dados;
const br = S.F.dataBr;
const papel = op('papel') || 'conselheiro';
if (!['conselheiro', 'presidencia'].includes(papel)) { console.error('papel: conselheiro ou presidencia'); process.exit(2); }

const ultimo = Math.max(...reunioes.filter((r) => r.numero).map((r) => r.numero));
const numero = Number(op('numero')) || (reunioes.find((r) => r.id === op('reuniao')) || {}).numero;
if (!numero) { console.error('uso: briefing.js --numero N | --reuniao <id> [--instituicao sigla] [--papel conselheiro|presidencia] [--data AAAA-MM-DD]'); process.exit(2); }
const id = `reuniao-${String(numero).padStart(3, '0')}`;
const r = reunioes.find((x) => x.id === id);
const anterior = reunioes.filter((x) => x.numero && x.numero < numero).sort((a, b) => b.numero - a.numero)[0];
const dataRef = op('data') || (r && r.data) || S.hojeIso();

// instituição (para "pendências da sua instituição"): casa por sigla ou nome, sem dados de pessoas
const instArg = op('instituicao');
const inst = instArg && instituicoes.find((i) => [i.sigla, i.nome, i.id].filter(Boolean).some((v) => S.F.normal(v) === S.F.normal(instArg)));
if (instArg && !inst) { console.error(`instituição não encontrada no mapa do ecossistema: ${instArg}`); process.exit(2); }

const l = [`# Briefing${papel === 'presidencia' ? ' da Presidência' : ''} — ${numero}ª Reunião Ordinária do CMCTI`, ''];
if (r) l.push(`- Data: ${br(r.data)}${r.hora ? `, ${r.hora}` : ''}`, `- Local: ${r.local || 'a confirmar'}`, `- Situação: ${r.situacao}. Página: /reunioes/${r.id}`);
else l.push('- Reunião ainda não registrada nos dados abertos: data, local e pauta a confirmar com a Secretaria Executiva.');

// Pauta e contexto de cada item
const pauta = (r && r.pauta) || ['Abertura', 'Leitura de expediente', ...(anterior ? [`Aprovação da ata da ${anterior.numero}ª reunião`] : []), 'Outros assuntos'];
l.push('', `## Pauta${r ? '' : ' esperada (itens fixos)'} e contexto`);
const FIXOS = /^(abertura|leitura de expediente|outros assuntos|encerramento)$/i;
for (const item of pauta) {
  l.push(`- **${item}**`);
  if (FIXOS.test(item.trim())) continue;
  if (/^aprova[cç][aã]o da ata/i.test(item) && anterior) {
    const ata = documentos.find((d) => d.tipo === 'ata' && (anterior.documentos || []).includes(d.id));
    l.push(ata && ata.situacao === 'publicado' ? `  - Leia antes: /documentos/${ata.id}` : `  - A ata da ${anterior.numero}ª reunião não está no acervo: peça a minuta à Secretaria Executiva.`);
    continue;
  }
  const { itens } = S.F.buscar(ctx.indice, item, { limite: 3, tolerante: true, tipos: ['deliberacao', 'projeto', 'documento', 'proposta'] });
  if (itens.length) for (const it of itens) l.push(`  - Histórico: ${it.rotulo.toLowerCase()} “${it.titulo}”${it.data ? ` (${br(it.data)})` : ''} — ${it.link}`);
  else l.push('  - Sem registro anterior nos dados abertos.');
}

// Encaminhamentos em aberto na data
const enc = deliberacoes.filter((x) => x.tipo === 'encaminhamento').map((x) => ({ x, ef: situacaoEfetiva(x, dataRef) })).filter((a) => ['atrasada', 'pendente', 'em_andamento', 'a_confirmar'].includes(a.ef));
const ordem = ['atrasada', 'pendente', 'em_andamento', 'a_confirmar'];
enc.sort((a, b) => ordem.indexOf(a.ef) - ordem.indexOf(b.ef));
const ROT = { atrasada: 'ATRASADO', pendente: 'pendente', em_andamento: 'em andamento', a_confirmar: 'a confirmar' };
l.push('', `## Encaminhamentos em aberto (${enc.length})`, ...enc.map((a) => `- ${a.x.titulo} — ${ROT[a.ef]}${a.x.prazo ? `, prazo ${br(a.x.prazo)}` : ''}${a.x.responsavel ? ` · ${a.x.responsavel}` : ''} — /deliberacoes#${a.x.id}`));
if (inst) {
  const chaves = [inst.sigla, inst.nome].filter(Boolean).map(S.F.normal);
  const minhas = enc.filter((a) => chaves.some((c) => S.F.normal(a.x.responsavel).includes(c)));
  l.push('', `## Pendências que citam ${inst.sigla || inst.nome}`, ...(minhas.length ? minhas.map((a) => `- ${a.x.titulo} — ${ROT[a.ef]} — /deliberacoes#${a.x.id}`) : ['- Nenhum encaminhamento em aberto cita a instituição como responsável.']));
}

// Panorama do PECTI
const porSit = {};
for (const p of projetos) porSit[p.situacao] = (porSit[p.situacao] || 0) + 1;
l.push('', '## Panorama do PECTI 2026-2028', `- ${projetos.length} projetos e iniciativas: ${Object.entries(porSit).map(([s, n]) => `${s.replaceAll('_', ' ').replace('execucao', 'execução').replace('estruturacao', 'estruturação')} ${n}`).join(', ')} — /pecti`);

if (papel === 'presidencia') {
  l.push('', '## Para a condução',
    '- Quórum de instalação e de deliberação: a confirmar no regimento interno (consulte `node skills/cmcti-normas/scripts/normas.js consultar quorum`).',
    `- Itens que pedem decisão: ${pauta.filter((p) => /aprova|delibera|vota|elei/i.test(p)).join('; ') || 'nenhum item de decisão explícito na pauta'}.`,
    `- Encaminhamentos atrasados para cobrar: ${enc.filter((a) => a.ef === 'atrasada').length}.`);
}
l.push('', '> A posição em cada item é da sua instituição. Este briefing só organiza o que está nos dados abertos.');
S.entregar(l.join('\n'), ctx, {
  agente: papel === 'presidencia' ? 'Assistente da Presidência' : 'Assistente do conselheiro', responsavel: papel === 'presidencia' ? 'Presidência' : 'Cada conselheiro',
  json: tem('json'), planejado: r ? undefined : { numeros: [numero], prefixos: [`reuniao-${String(numero).padStart(3, '0')}`] },
});
