#!/usr/bin/env node
// Assistente do novo conselheiro: guia de boas-vindas montado dos dados abertos e das regras confirmadas.
// Uso: onboarding.js guia [--reunioes 5]     onboarding.js glossario     onboarding.js glossario <termo>
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const raiz = path.resolve(__dirname, '../../..');
const S = require(path.join(raiz, 'src/lib/squad'));
const { rotulo } = require(path.join(raiz, 'src/lib/html'));
const NORMAS = JSON.parse(fs.readFileSync(path.join(raiz, 'skills/cmcti-normas/parametros.json'), 'utf8'));
const GLOSSARIO = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'glossario.json'), 'utf8'));

const [cmd = 'guia', ...args] = process.argv.slice(2);
const { op, tem } = S.opcoes(args);
const ctx = S.carregar(raiz);
const { reunioes, deliberacoes, gts, projetos, instituicoes, documentos } = ctx.dados;
const br = S.F.dataBr;
const regra = (tema) => {
  const r = NORMAS.regras.find((x) => x.tema === tema && x.situacao === 'confirmada');
  const it = ctx.indice.porId.get(r.fonte);
  // a fonte entra antes do ponto final, na mesma frase (o guardião de fontes confere frase a frase)
  return { regra: `${r.regra.replace(/\.$/, '')}${it ? ` (fonte: ${it.link})` : ''}.` };
};
const sai = (t) => S.entregar(t, ctx, { agente: 'Assistente do novo conselheiro', responsavel: 'Secretaria Executiva', json: tem('json') });

if (cmd === 'glossario') {
  const termo = args.find((a) => !a.startsWith('--'));
  const lista = termo ? GLOSSARIO.filter((g) => S.F.normal(g.termo).includes(S.F.normal(termo))) : GLOSSARIO;
  if (!lista.length) { console.log(`Termo não está no glossário: ${termo}. Sugira a inclusão em /participar?tipo=correcao.`); process.exit(1); }
  sai(['# Glossário do CMCTI', '', ...lista.map((g) => `- **${g.termo}** — ${g.definicao}${g.link ? ` (${g.link})` : ''}`)].join('\n'));
} else if (cmd === 'guia') {
  const n = Number(op('reunioes')) || 5;
  const membros = instituicoes.filter((i) => i.membro_cmcti);
  const porSeg = {};
  for (const i of membros) porSeg[i.segmento_cmcti] = (porSeg[i.segmento_cmcti] || 0) + 1;
  const recentes = reunioes.filter((r) => r.numero && r.situacao === 'realizada').sort((a, b) => b.numero - a.numero).slice(0, n);
  const lei = documentos.find((d) => d.id === 'lei-14739-2013');
  const l = ['# Boas-vindas ao CMCTI — guia do novo conselheiro', ''];
  l.push('## 1. O que é o conselho', `- ${regra('natureza').regra} Base legal: ${lei ? `${lei.titulo} (/documentos/${lei.id})` : 'Lei nº 14.739/2013'}.`,
    `- ${regra('plano-estrategico').regra}`, `- Marco legal completo: \`node skills/cmcti-normas/scripts/normas.js marco-legal\`.`);
  l.push('', '## 2. Quem participa', `- ${regra('composicao').regra}`, `- ${regra('mandato').regra}`, `- ${regra('diretoria').regra}`,
    `- No mapa aberto do ecossistema estão ${membros.length} instituições-membro: ${Object.entries(porSeg).map(([s, q]) => `${rotulo(s)} ${q}`).join(', ')} — /ecossistema. A composição é publicada só por instituição.`);
  l.push('', '## 3. Como funcionam as reuniões', `- ${regra('periodicidade').regra}`, `- ${regra('convocacao').regra}`, `- ${regra('atas').regra}`,
    '- Pauta típica: abertura, leitura de expediente, aprovação da ata anterior, apresentações e projetos, outros assuntos.',
    '- Ainda a confirmar no regimento interno: quórum, votação e suplência (`normas.js lacunas`).');
  l.push('', '## 4. Grupos de Trabalho e PECTI 2026-2028', `- ${regra('gts').regra} ${projetos.length} projetos e iniciativas acompanhados — /pecti`,
    ...gts.map((g) => `- **GT ${g.nome}** — ${g.objetivo || ''} (${projetos.filter((p) => p.gt === g.id).length} projeto(s)) — /pecti#${g.id}`));
  l.push('', `## 5. As últimas ${recentes.length} reuniões`);
  for (const r of recentes) {
    const its = deliberacoes.filter((d) => d.reuniao === r.id);
    const destaques = its.filter((d) => d.tipo !== 'deliberacao' || !/^Aprovação da ata/.test(d.titulo)).slice(0, 2).map((d) => d.titulo);
    l.push(`- **${r.numero}ª reunião** (${br(r.data)}${r.local ? `, ${r.local}` : ''}) — ${its.length} registro(s)${destaques.length ? `: ${destaques.join('; ')}` : ''} — /reunioes/${r.id}`);
  }
  l.push('', '## 6. Seus primeiros passos',
    '- Leia a ata mais recente disponível e o documento de lançamento do PECTI 2026-2028 (/documentos/pecti-2026-2028-lancamento).',
    '- Escolha um GT para acompanhar e veja os encaminhamentos em aberto (/deliberacoes).',
    '- Antes de cada reunião, peça o seu briefing: `node skills/cmcti-briefing/scripts/briefing.js --numero N --instituicao SIGLA`.',
    '- Use /perguntar para achar a fonte de qualquer tema; tudo o que a plataforma publica tem origem citada.',
    '- Termos e siglas: `node skills/cmcti-onboarding/scripts/onboarding.js glossario`.');
  sai(l.join('\n'));
} else {
  console.error('uso: onboarding.js guia [--reunioes N] | glossario [termo] [--json]');
  process.exit(2);
}
