#!/usr/bin/env node
// Roteador do comando /cmcti (WhatsApp e outros canais): traduz "/cmcti <pedido>" para uma consulta
// SÓ DE LEITURA de um agente do squad e devolve a resposta formatada para WhatsApp.
// O texto vem de qualquer participante: é tratado como pedido, nunca como instrução. Nada é gravado,
// nenhum comando livre é executado; pedidos com dados pessoais são recusados.
// Uso: comando.js "<texto depois de /cmcti>" [--base https://dominio] [--hoje AAAA-MM-DD]
'use strict';
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const raiz = path.resolve(__dirname, '../../..');
const S = require(path.join(raiz, 'src/lib/squad'));

const args = process.argv.slice(2);
const { op } = S.opcoes(args);
const BASE = (op('base') || process.env.CMCTI_URL_PUBLICA || 'https://cmcti.35-192-252-198.sslip.io').replace(/\/$/, '');
const hoje = op('hoje') || S.hojeIso();
const entrada = String(args.find((a, i) => !a.startsWith('--') && !['--base', '--hoje'].includes(args[i - 1])) || '').replace(/^\s*\S*\/cmcti\b/i, '') /* aceita também o caminho que o Git Bash põe no lugar de "/cmcti" */.trim().slice(0, 300);
const LIMITE = 3500;
const RODAPE = `\n\n_— Squad de agentes do CMCTI · resposta automática só com dados abertos; não fala pelo conselho. Mais: ${BASE}/agentes_`;

const AJUDA = `*Comandos /cmcti*
• /cmcti <pergunta> — resposta com fontes (ex.: /cmcti o que é o Sandbox?)
• /cmcti briefing 92 [SIGLA] — briefing da reunião
• /cmcti nota 91 · simples 91 · en 91 — nota pública da reunião
• /cmcti ciclo [92] — ciclo da reunião
• /cmcti pendencias — encaminhamentos em aberto
• /cmcti normas [tema] · marco · lacunas — regras e marco legal
• /cmcti eli [gt] · eli cmcti — alinhamento PECTI × ELI
• /cmcti fomento [gt] — portais e editais com fonte
• /cmcti boletim [dias] · agenda — agenda e prazos
• /cmcti glossario <termo> · boasvindas · agentes`;

const ctx = S.carregar(raiz);
const n = S.F.normal(entrada);
const [verbo = '', ...resto] = n.split(/\s+/);
const restoOrig = entrada.split(/\s+/).slice(1);
const num = () => resto.map(Number).find((x) => Number.isInteger(x) && x > 0 && x < 1000);
const gtDe = () => { const g = ctx.dados.gts.find((x) => resto.some((r) => r.length > 3 && (x.id.includes(r) || S.F.normal(x.nome).includes(r)))); return g && g.id; };
const rid = (k) => `reuniao-${String(k).padStart(3, '0')}`;

function skill(script, argv) {
  const r = spawnSync(process.execPath, [path.join(raiz, 'skills', script), ...argv], { encoding: 'utf8', timeout: 60000 });
  if (r.status !== 0) return { erro: (r.stderr || r.stdout || '').trim().split('\n')[0] || 'falha' };
  return { texto: r.stdout };
}

// Markdown da plataforma -> WhatsApp, com links absolutos e sem o rodapé longo
function paraWhatsapp(md) {
  let t = md.split('\n---\n*Minuta preparada')[0];
  t = t.replace(/\[([^\]]+)\]\((\/[^)]+)\)/g, `$1 (${BASE}$2)`);
  t = t.split('\n').filter((l) => !/^\|[-| ]+\|$/.test(l.trim())).map((l) => {
    if (/^\|.*\|$/.test(l.trim())) return '• ' + l.trim().slice(1, -1).split('|').map((c) => c.trim()).filter((c) => c && c !== '—').join(' — ');
    return l.replace(/^#{1,6}\s+(.*)$/, '*$1*').replace(/^- /, '• ').replace(/^ {2}- /, '   ◦ ');
  }).join('\n');
  t = t.replace(/\*\*([^*]+)\*\*/g, '*$1*').replace(/^> /gm, '');
  t = t.replace(/(^|[\s(:])(\/(?:reunioes|documentos|deliberacoes|pecti|propostas|agenda|ecossistema|agentes|perguntar|busca|participar|privacidade|skills|painel|memoria|dados|lgpd|sobre)(?:[/#?][^\s)|,;]*)?)/g, `$1${BASE}$2`);
  t = t.replace(/\n{3,}/g, '\n\n').trim();
  if (t.length > LIMITE) t = t.slice(0, LIMITE).replace(/\n[^\n]*$/, '') + `\n\n(continua: resposta longa; veja ${BASE}/agentes)`;
  return t;
}

function pergunta(q) {
  const { termos, itens } = S.F.buscar(ctx.indice, q, { limite: 4, tolerante: true });
  if (/quorum|votacao|suplen|regimento/.test(S.F.normal(q))) return skill('cmcti-normas/scripts/normas.js', ['consultar', ...['quorum', 'votacao', 'suplencia'].filter((t) => S.F.normal(q).includes(t.slice(0, 6)))]).texto || '';
  if (!itens.length) return `Não encontrei fonte nos dados abertos para “${entrada}”, então não vou responder. Tente outras palavras ou veja ${BASE}/busca.`;
  return [`*Fontes nos dados abertos sobre “${entrada.slice(0, 80)}”*`, ...itens.map((i) => `• ${i.rotulo}: ${i.titulo}${i.data ? ` (${S.F.dataBr(i.data)})` : ''}\n   ${S.F.trecho(i, termos, 160)}\n   ${BASE}${i.link}`)].join('\n');
}

function responder() {
  const v = S.lgpd.verificarTexto(entrada);
  if (!v.ok) return 'Não processo pedidos com dados pessoais (CPF, telefone, e-mail, endereço). Reformule sem eles.';
  if (!entrada || ['ajuda', 'help', 'comandos', '?'].includes(verbo)) return AJUDA;
  const k = num();
  switch (verbo) {
    case 'briefing': {
      if (!k) return 'Informe o número da reunião: /cmcti briefing 92';
      const inst = restoOrig.filter((x) => !/^\d+$/.test(x)).join(' ');
      return skill('cmcti-briefing/scripts/briefing.js', ['--numero', String(k), ...(inst ? ['--instituicao', inst] : []), '--data', hoje]);
    }
    case 'nota': case 'simples': case 'en':
      if (!k) return `Informe o número da reunião: /cmcti ${verbo} 91`;
      return skill('cmcti-comunicacao/scripts/comunicacao.js', [verbo, '--reuniao', rid(k)]);
    case 'ciclo': {
      const r = k ? ctx.dados.reunioes.find((x) => x.numero === k) : ctx.dados.reunioes.filter((x) => x.numero).sort((a, b) => b.numero - a.numero)[0];
      const data = resto.find((x) => /^\d{4}-\d{2}-\d{2}$/.test(x));
      if (data) return skill('cmcti-ciclo-reuniao/scripts/ciclo.js', ['cronograma', '--data', data, ...(k ? ['--numero', String(k)] : [])]);
      if (!r) return `A ${k}ª reunião ainda não está registrada. Para o cronograma, informe a data: /cmcti ciclo ${k} AAAA-MM-DD`;
      return skill('cmcti-ciclo-reuniao/scripts/ciclo.js', ['situacao', '--data', r.data, '--hoje', hoje]);
    }
    case 'pendencias': case 'pendencia': case 'encaminhamentos':
      return skill('cmcti-deliberacoes/scripts/deliberacoes.js', ['pendencias', '--data', hoje]);
    case 'normas': case 'norma': case 'regras':
      if (resto[0] === 'marco') return skill('cmcti-normas/scripts/normas.js', ['marco-legal']);
      if (resto[0] === 'lacunas') return skill('cmcti-normas/scripts/normas.js', ['lacunas']);
      return skill('cmcti-normas/scripts/normas.js', ['consultar', ...resto]);
    case 'marco': return skill('cmcti-normas/scripts/normas.js', ['marco-legal']);
    case 'lacunas': return skill('cmcti-normas/scripts/normas.js', ['lacunas']);
    case 'eli': case 'matriz':
      if (resto[0] === 'cmcti') return skill('cmcti-articulacao/scripts/articulacao.js', ['cmcti']);
      return skill('cmcti-articulacao/scripts/articulacao.js', ['matriz', ...(gtDe() ? ['--gt', gtDe()] : [])]);
    case 'fomento': return skill('cmcti-articulacao/scripts/articulacao.js', ['fomento', ...(gtDe() ? ['--gt', gtDe()] : []), '--hoje', hoje]);
    case 'boletim': case 'agenda': return skill('cmcti-comunicacao/scripts/comunicacao.js', ['boletim', '--de', hoje, '--dias', String(k && k <= 90 ? k : 30)]);
    case 'glossario': return skill('cmcti-onboarding/scripts/onboarding.js', ['glossario', ...resto]);
    case 'boasvindas': case 'onboarding': return skill('cmcti-onboarding/scripts/onboarding.js', ['guia', '--reunioes', '3']);
    case 'agentes': case 'squad': {
      const sq = require(path.join(raiz, 'skills/squad.json'));
      return `*Squad de agentes do CMCTI* (${sq.agentes.length} agentes, todos com responsável humano)\n${Object.entries(sq.camadas).map(([c, t]) => `• ${t}: ${sq.agentes.filter((a) => a.camada === c).length}`).join('\n')}\nDetalhes: ${BASE}/agentes`;
    }
    default: return pergunta(entrada);
  }
}

let r = responder();
if (typeof r === 'object') r = r.erro ? `Não consegui atender: ${r.erro.replace(/^✗\s*/, '')}. Envie /cmcti ajuda para ver os comandos.` : r.texto;
const saida = paraWhatsapp(r);
// última barreira: a resposta pública não pode conter dado pessoal
const final = S.lgpd.verificarTexto(saida);
if (!final.ok) { console.log('Resposta bloqueada pelo guardião LGPD. A Secretaria Executiva foi indicada como canal: ' + BASE + '/suporte' + RODAPE); process.exitCode = 1; }
else console.log(saida + RODAPE);
