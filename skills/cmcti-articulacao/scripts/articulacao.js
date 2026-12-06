#!/usr/bin/env node
// Agente de articulação: alinhamento PECTI × Programa ELI × políticas municipais e boletim de fomento.
// Uso: articulacao.js matriz [--gt <id>]     matriz de alinhamento por projeto
//      articulacao.js cmcti                  entregas do ELI que passam pelo CMCTI
//      articulacao.js fomento [--gt <id>] [--hoje AAAA-MM-DD]   portais oficiais e editais cadastrados
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const raiz = path.resolve(__dirname, '../../..');
const S = require(path.join(raiz, 'src/lib/squad'));
const P = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'parametros.json'), 'utf8'));

const [cmd, ...args] = process.argv.slice(2);
const { op, tem } = S.opcoes(args);
const ctx = S.carregar(raiz);
const { projetos, gts, deliberacoes, documentos } = ctx.dados;
const br = S.F.dataBr;
const eli = documentos.find((d) => d.id === P.eli_documento);
const sai = (t) => S.entregar(t, ctx, { agente: 'Articulação PMC, Programa ELI e fomento', responsavel: 'Diretoria Executiva', json: tem('json') });
const gtNome = (id) => (gts.find((g) => g.id === id) || {}).nome || id;
const ROT = { proposto: 'proposto', em_estruturacao: 'em estruturação', em_execucao: 'em execução', concluido: 'concluído', suspenso: 'suspenso' };

if (cmd === 'matriz') {
  const filtro = op('gt');
  if (filtro && !gts.some((g) => g.id === filtro)) { console.error(`GT inexistente: ${filtro} (${gts.map((g) => g.id).join(', ')})`); process.exit(2); }
  const l = ['# Matriz de alinhamento: PECTI 2026-2028 × Programa ELI × políticas municipais', '',
    `Base: ${eli ? `${eli.titulo} (${br(eli.data)}) — /documentos/${eli.id}` : 'plano do ELI não encontrado no acervo'}. ${P.observacao}`, '',
    '| GT | Projeto | Situação | Ações do ELI | Grau | Política municipal | Encaminhamentos |', '|---|---|---|---|---|---|---|'];
  const lista = projetos.filter((p) => !filtro || p.gt === filtro).sort((a, b) => a.gt.localeCompare(b.gt));
  let sem = 0;
  for (const p of lista) {
    const c = P.correspondencias.find((x) => x.projeto === p.id);
    const pol = P.politicas_municipais.filter((x) => x.projetos.includes(p.id)).map((x) => `/documentos/${x.documento}`);
    const enc = deliberacoes.filter((d) => d.projeto === p.id && d.tipo === 'encaminhamento').map((d) => `/deliberacoes#${d.id}`);
    if (!c) sem++;
    l.push(`| ${gtNome(p.gt)} | [${p.titulo}](/pecti#${p.id}) | ${ROT[p.situacao] || p.situacao} | ${c ? c.acoes_eli.join('; ') : 'sem correspondência no plano preliminar'} | ${c ? c.grau : '—'} | ${pol.join(' ') || '—'} | ${enc.join(' ') || '—'} |`);
  }
  l.push('', `${lista.length - sem} de ${lista.length} projeto(s) com correspondência no Plano de Ação do ELI. Projetos sem correspondência: candidatos a pauta no realinhamento PECTI × ELI.`);
  sai(l.join('\n'));
} else if (cmd === 'cmcti') {
  const l = ['# Entregas do Programa ELI que passam pelo CMCTI', '', `Segundo o ${eli ? `${eli.titulo} (/documentos/${eli.id})` : 'plano do ELI'}:`, ''];
  for (const x of P.eli_passa_pelo_cmcti) l.push(`- **Ação ${x.acao}:** ${x.o_que}`);
  const abertos = deliberacoes.filter((d) => d.projeto === 'programa-eli' && d.tipo === 'encaminhamento' && d.situacao !== 'concluida');
  l.push('', '## Encaminhamentos do conselho sobre o ELI em aberto', ...(abertos.length ? abertos.map((d) => `- ${d.titulo}${d.prazo ? ` (prazo ${br(d.prazo)})` : ''} — /deliberacoes#${d.id}`) : ['- Nenhum.']));
  l.push('', 'Sugestão ao Coordenador do squad: reservar item de pauta para essas validações quando o plano final do ELI for publicado.');
  sai(l.join('\n'));
} else if (cmd === 'fomento') {
  const gt = op('gt'); const hoje = op('hoje') || S.hojeIso();
  if (gt && !gts.some((g) => g.id === gt)) { console.error(`GT inexistente: ${gt}`); process.exit(2); }
  const portais = P.fomento_portais.filter((x) => !gt || x.gts.includes(gt));
  const editais = P.editais.filter((e) => e.prazo >= hoje && (!gt || (e.gts || []).includes(gt)));
  const l = [`# Boletim de fomento${gt ? ` — GT ${gtNome(gt)}` : ''} (${br(hoje)})`, '',
    '## Editais cadastrados e abertos', ...(editais.length ? editais.map((e) => `- ${e.titulo} — prazo ${br(e.prazo)} — ${e.url}`) : ['- Nenhum edital cadastrado com prazo aberto. O agente não lista editais sem fonte: cadastre-os em `skills/cmcti-articulacao/parametros.json` (campo `editais`, com título, URL oficial, prazo e GTs).']),
    '', '## Portais oficiais a consultar', ...portais.map((x) => `- ${x.nome}: ${x.url}`),
    '', 'O Plano de Ação do ELI prevê mapear editais de subvenção e cooperação (FAPESP, Embrapii, Finep) e apoiar propostas conjuntas (ação 14).'];
  sai(l.join('\n'));
} else {
  console.error('uso: articulacao.js matriz [--gt id] | cmcti | fomento [--gt id] [--hoje AAAA-MM-DD] [--json]');
  process.exit(2);
}
