// Gestão do conselho: deliberações e encaminhamentos (quadro Kanban), propostas,
// memória institucional, painel de indicadores (PDCA) e documentação do sistema.
// Módulos inspirados no protótipo CMCTI-OS, reimplementados sobre dados abertos:
// sem contas de usuário, sem dados pessoais e sem serviços proprietários.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { h, seguro, fmtData, rotulo } = require('../lib/html');
const { markdown } = require('../lib/markdown');

const COLUNAS = [
  ['atrasada', 'Atrasados'],
  ['pendente', 'Pendentes'],
  ['em_andamento', 'Em andamento'],
  ['a_confirmar', 'A confirmar'],
  ['concluida', 'Concluídos'],
];
const FLUXO = ['rascunho', 'em_discussao', 'revisada', 'aprovada', 'arquivada'];
const R = {
  deliberacao: 'Deliberação', encaminhamento: 'Encaminhamento', informe: 'Informe',
  aprovada_unanimidade: 'Aprovada por unanimidade', aprovada: 'Aprovada', rejeitada: 'Rejeitada', registrada: 'Registrada',
  pendente: 'Pendente', em_andamento: 'Em andamento', concluida: 'Concluído', a_confirmar: 'A confirmar', nao_se_aplica: '—', atrasada: 'Atrasado',
  rascunho: 'Rascunho', em_discussao: 'Em discussão', revisada: 'Revisada', arquivada: 'Arquivada',
};
const rot = (v) => R[v] || rotulo(v);

/** Situação efetiva: encaminhamento aberto com prazo vencido conta como atrasado. */
function situacaoEfetiva(x, hoje = new Date().toISOString().slice(0, 10)) {
  if (x.tipo === 'encaminhamento' && x.prazo && x.prazo < hoje && ['pendente', 'em_andamento'].includes(x.situacao)) return 'atrasada';
  return x.situacao;
}

function indicadores(repo, hoje = new Date().toISOString().slice(0, 10)) {
  const reun = repo.listar('reunioes');
  const delib = repo.listar('deliberacoes');
  const enc = delib.filter((x) => x.tipo === 'encaminhamento');
  const props = repo.listar('propostas');
  const projs = repo.listar('projetos');
  const docs = repo.listar('documentos');
  const evs = repo.listar('eventos');
  const conta = (lista, f) => lista.reduce((m, x) => ((m[f(x)] = (m[f(x)] || 0) + 1), m), {});
  const bienio = reun.filter((r) => r.data >= '2026-02-27');
  const encSit = conta(enc, (x) => situacaoEfetiva(x, hoje));
  const fechados = (encSit.concluida || 0);
  const abertos = enc.length - fechados - (encSit.a_confirmar || 0);
  const comAta = bienio.filter((r) => (r.documentos || []).some((id) => { const d = repo.obter('documentos', id); return d && d.tipo === 'ata' && d.situacao !== 'nao_publicado'; }));
  const em30 = new Date(Date.parse(hoje) + 30 * 864e5).toISOString().slice(0, 10);
  return {
    referencia: hoje,
    plan: {
      projetos_estrategicos: projs.length,
      projetos_por_situacao: conta(projs, (p) => p.situacao),
      propostas: props.length,
      propostas_por_situacao: conta(props, (p) => p.situacao),
    },
    do: {
      reunioes_bienio: bienio.length,
      reunioes_realizadas_bienio: bienio.filter((r) => r.situacao === 'realizada').length,
      eventos_proximos_30_dias: evs.filter((e) => e.inicio.slice(0, 10) >= hoje && e.inicio.slice(0, 10) <= em30).length,
      deliberacoes: delib.filter((x) => x.tipo === 'deliberacao').length,
      informes: delib.filter((x) => x.tipo === 'informe').length,
    },
    check: {
      encaminhamentos: enc.length,
      encaminhamentos_por_situacao: encSit,
      taxa_conclusao: enc.length ? Math.round((100 * fechados) / enc.length) : 0,
      atas_disponiveis_bienio: `${comAta.length}/${bienio.filter((r) => r.situacao === 'realizada').length}`,
      documentos_publicados: docs.filter((d) => d.situacao !== 'nao_publicado').length,
      documentos_pendentes: docs.filter((d) => d.situacao === 'nao_publicado').length,
    },
    act: {
      encaminhamentos_abertos: abertos,
      encaminhamentos_atrasados: encSit.atrasada || 0,
      propostas_em_discussao: props.filter((p) => ['em_discussao', 'revisada'].includes(p.situacao)).length,
    },
  };
}

/** Linha do tempo da memória institucional, montada a partir das coleções abertas. */
function memoria(repo) {
  const itens = [];
  const add = (data, categoria, titulo, href, detalhe) => data && itens.push({ data: data.slice(0, 10), categoria, titulo, href, detalhe });
  for (const r of repo.listar('reunioes')) if (r.situacao === 'realizada') add(r.data, 'reuniao', r.titulo, `/reunioes/${r.id}`, r.local);
  for (const d of repo.listar('documentos')) if (d.data && d.tipo !== 'noticia') add(d.data, 'documento', d.titulo, `/documentos/${d.id}`, rotulo(d.tipo));
  for (const x of repo.listar('deliberacoes')) if (x.tipo === 'deliberacao') {
    const r = repo.obter('reunioes', x.reuniao);
    add(r && r.data, 'decisao', x.titulo, `/deliberacoes#${x.id}`, rot(x.resultado));
  }
  for (const p of repo.listar('propostas')) for (const ev of p.historico || []) {
    const m = ev.match(/^(\d{4}-\d{2}-\d{2}):\s*(.+)$/);
    if (m) add(m[1], 'marco', `${p.titulo}: ${m[2]}`, `/propostas/${p.id}`);
  }
  const hoje = new Date().toISOString().slice(0, 10);
  for (const e of repo.listar('eventos')) if (['cmcti', 'ciw', 'eli', 'pmc'].includes(e.categoria) && e.inicio.slice(0, 10) <= hoje) add(e.inicio, 'evento', e.titulo, `/agenda#${e.id}`, e.local);
  return itens.sort((a, b) => b.data.localeCompare(a.data) || a.titulo.localeCompare(b.titulo));
}

const CAT_MEMORIA = { reuniao: 'Reunião', documento: 'Documento', decisao: 'Decisão', marco: 'Marco', evento: 'Evento' };
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

function registrarGestao({ get, pagina, repo, raiz, web, erroPagina }) {
  const nomeReuniao = (id) => (repo.obter('reunioes', id) || {}).titulo || id;
  const cartaoEnc = (x, s) => h`<li class="cartao-kanban" id="${x.id}"><strong>${x.titulo}</strong>
<span class="meta"><a href="/reunioes/${x.reuniao}">${nomeReuniao(x.reuniao)}</a>${x.responsavel ? ' · ' + x.responsavel : ''}</span>
${x.prazo ? h`<span class="prazo${seguro(s === 'atrasada' ? ' vencido' : '')}">Prazo: ${fmtData(x.prazo)}</span>` : ''}
${x.descricao ? h`<p>${x.descricao}</p>` : ''}</li>`;

  get(/^\/deliberacoes$/, (req, res, ctx) => {
    const reuniao = ctx.q.get('reuniao') || '';
    const todas = repo.listar('deliberacoes');
    const lista = reuniao ? todas.filter((x) => x.reuniao === reuniao) : todas;
    const reunioes = [...new Set(todas.map((x) => x.reuniao))].map((id) => repo.obter('reunioes', id)).filter(Boolean).sort((a, b) => b.data.localeCompare(a.data));
    const enc = lista.filter((x) => x.tipo === 'encaminhamento');
    const outros = lista.filter((x) => x.tipo !== 'encaminhamento').sort((a, b) => String((repo.obter('reunioes', b.reuniao) || {}).data).localeCompare(String((repo.obter('reunioes', a.reuniao) || {}).data)));
    pagina(res, ctx, 'Deliberações e encaminhamentos', h`
<section class="bloco"><p class="trilha"><a href="/painel">Painel</a> › Deliberações</p><h1>Deliberações e encaminhamentos</h1>
<p>O que o conselho decidiu, foi informado e encaminhou em cada reunião, a partir das atas oficiais. Os encaminhamentos aparecem num quadro por situação; um encaminhamento aberto com prazo vencido passa automaticamente para <em>Atrasados</em>.
Pessoas aparecem só pelo cargo ou pela instituição.</p>
<form class="filtros" method="get"><label>Reunião <select name="reuniao"><option value="">Todas</option>${reunioes.map((r) => h`<option value="${r.id}"${seguro(r.id === reuniao ? ' selected' : '')}>${r.titulo}</option>`)}</select></label><button>Filtrar</button></form>
<h2>Quadro de encaminhamentos</h2>
<div class="kanban">${COLUNAS.map(([s, t]) => {
  const col = enc.filter((x) => situacaoEfetiva(x) === s);
  return h`<section class="coluna-kanban col-${s}" aria-label="${t}"><h3>${t} <span class="contador">${col.length}</span></h3><ul>${col.map((x) => cartaoEnc(x, s))}</ul></section>`;
})}</div>
<h2>Deliberações e informes</h2>
<div class="tabela"><table><thead><tr><th>Reunião</th><th>Tipo</th><th>Item</th><th>Resultado</th></tr></thead><tbody>
${outros.map((x) => h`<tr id="${x.id}"><td><a href="/reunioes/${x.reuniao}">${nomeReuniao(x.reuniao)}</a></td><td>${rot(x.tipo)}</td><td><strong>${x.titulo}</strong>${x.descricao ? h`<br><span class="meta">${x.descricao}</span>` : ''}</td><td>${x.resultado ? rot(x.resultado) : '—'}</td></tr>`)}
</tbody></table></div>
<p><a href="/api/v1/deliberacoes.csv">Baixar CSV</a> · <a href="/api/v1/deliberacoes.json">JSON</a> · Mantido com a skill <a href="/skills/cmcti-deliberacoes">cmcti-deliberacoes</a></p></section>`);
  });

  get(/^\/propostas$/, (req, res, ctx) => {
    const props = repo.listar('propostas');
    pagina(res, ctx, 'Propostas', h`
<section class="bloco"><p class="trilha"><a href="/painel">Painel</a> › Propostas</p><h1>Propostas ao conselho</h1>
<p>Propostas apresentadas ao CMCTI e seu andamento: <strong>rascunho → em discussão → revisada → aprovada → arquivada</strong>. Qualquer pessoa ou instituição pode <a href="/participar?tipo=proposta">enviar uma proposta</a>; ela passa por verificação LGPD e curadoria e entra como rascunho.</p>
<div class="fluxo">${FLUXO.map((s) => {
  const col = props.filter((p) => p.situacao === s);
  return h`<section class="etapa etapa-${s}"><h2>${rot(s)} <span class="contador">${col.length}</span></h2><ul class="lista">${col.map((p) => h`<li><a href="/propostas/${p.id}">${p.titulo}</a>${p.proponente ? h`<span class="meta">${p.proponente}</span>` : ''}</li>`)}</ul></section>`;
})}</div>
<p><a href="/api/v1/propostas.csv">Baixar CSV</a> · <a href="/api/v1/propostas.json">JSON</a></p></section>`);
  });

  get(/^\/propostas\/([a-z0-9-]+)$/, (req, res, ctx, [, id]) => {
    const p = repo.obter('propostas', id);
    if (!p) return erroPagina(res, ctx, 404, 'Proposta não encontrada.');
    const rel = repo.listar('deliberacoes').filter((x) => x.proposta === id);
    const etapa = FLUXO.indexOf(p.situacao);
    pagina(res, ctx, p.titulo, h`
<section class="bloco"><p class="trilha"><a href="/propostas">Propostas</a> › ${p.titulo}</p><h1>${p.titulo}</h1>
<ol class="etapas" aria-label="Fluxo da proposta">${FLUXO.map((s, i) => h`<li class="${seguro(i < etapa ? 'feita' : i === etapa ? 'atual' : '')}"${seguro(i === etapa ? ' aria-current="step"' : '')}>${rot(s)}</li>`)}</ol>
<dl class="ficha">${p.proponente ? h`<dt>Proponente</dt><dd>${p.proponente}</dd>` : ''}
${p.gt ? h`<dt>GT</dt><dd><a href="/pecti#${p.gt}">${(repo.obter('gts', p.gt) || {}).nome || p.gt}</a></dd>` : ''}
${p.projeto ? h`<dt>Projeto</dt><dd><a href="/pecti#${p.projeto}">${(repo.obter('projetos', p.projeto) || {}).titulo || p.projeto}</a></dd>` : ''}
${p.reuniao ? h`<dt>Reunião</dt><dd><a href="/reunioes/${p.reuniao}">${nomeReuniao(p.reuniao)}</a></dd>` : ''}
<dt>Atualizado</dt><dd>${fmtData(p.atualizado)}</dd></dl>
${p.problema ? h`<h2>Problema</h2><p>${p.problema}</p>` : ''}${p.descricao ? h`<h2>Descrição</h2><p>${p.descricao}</p>` : ''}${p.impacto ? h`<h2>Impacto esperado</h2><p>${p.impacto}</p>` : ''}
${p.historico && p.historico.length ? h`<h2>Histórico</h2><ul class="lista">${p.historico.map((x) => h`<li>${x}</li>`)}</ul>` : ''}
${rel.length ? h`<h2>Deliberações relacionadas</h2><ul class="lista">${rel.map((x) => h`<li><a href="/deliberacoes#${x.id}">${x.titulo}</a><span class="meta">${rot(x.tipo)} · ${nomeReuniao(x.reuniao)}</span></li>`)}</ul>` : ''}
<p class="meta">Fonte: ${p.fonte || '—'}</p></section>`);
  });

  get(/^\/memoria$/, (req, res, ctx) => {
    const cat = ctx.q.get('categoria') || '';
    const termo = (ctx.q.get('q') || '').trim().slice(0, 100);
    const q = termo.toLowerCase();
    let itens = memoria(repo);
    if (cat) itens = itens.filter((i) => i.categoria === cat);
    if (q) itens = itens.filter((i) => `${i.titulo} ${i.detalhe || ''}`.toLowerCase().includes(q));
    const anos = {};
    for (const i of itens) {
      const a = i.data.slice(0, 4), m = MESES[Number(i.data.slice(5, 7)) - 1];
      ((anos[a] = anos[a] || {})[m] = anos[a][m] || []).push(i);
    }
    pagina(res, ctx, 'Memória institucional', h`
<section class="bloco"><h1>Memória institucional</h1>
<p>Linha do tempo do CMCTI montada automaticamente a partir das reuniões, decisões, documentos, marcos das propostas e eventos do conselho. Cada item leva à sua fonte.</p>
<form class="filtros" method="get"><label>Categoria <select name="categoria"><option value="">Todas</option>${Object.entries(CAT_MEMORIA).map(([k, t]) => h`<option value="${k}"${seguro(k === cat ? ' selected' : '')}>${t}</option>`)}</select></label>
<label>Buscar <input name="q" value="${termo}" maxlength="100"></label><button>Filtrar</button></form>
<p class="meta">${itens.length} registro(s)</p>
<div class="linha-tempo">${Object.keys(anos).sort().reverse().map((a) => h`<details${seguro(a === Object.keys(anos).sort().reverse()[0] ? ' open' : '')}><summary>${a}</summary>
${Object.entries(anos[a]).map(([m, lista]) => h`<h3>${m}</h3><ul>${lista.map((i) => h`<li class="mem-${i.categoria}"><time datetime="${i.data}">${fmtData(i.data)}</time> <span class="tag-mem">${CAT_MEMORIA[i.categoria]}</span> <a href="${i.href}">${i.titulo}</a>${i.detalhe ? h`<span class="meta"> · ${i.detalhe}</span>` : ''}</li>`)}</ul>`)}</details>`)}</div>
<p><a href="/memoria.json">Baixar a linha do tempo (JSON)</a></p></section>`);
  });
  get(/^\/memoria\.json$/, (req, res) => web.json(res, 200, { gerado: new Date().toISOString(), licenca: 'CC BY 4.0', itens: memoria(repo) }));

  get(/^\/painel\.json$/, (req, res) => web.json(res, 200, indicadores(repo)));
  get(/^\/painel$/, (req, res, ctx) => {
    const i = indicadores(repo);
    const hoje = i.referencia;
    const abertos = repo.listar('deliberacoes').filter((x) => x.tipo === 'encaminhamento' && ['pendente', 'em_andamento', 'atrasada'].includes(situacaoEfetiva(x, hoje)))
      .sort((a, b) => String(a.prazo || '9999').localeCompare(String(b.prazo || '9999')));
    const barras = (obj) => h`<ul class="barras">${Object.entries(obj).map(([k, n]) => h`<li><span>${rot(k)}</span><meter min="0" max="${Math.max(...Object.values(obj), 1)}" value="${n}">${n}</meter><strong>${n}</strong></li>`)}</ul>`;
    pagina(res, ctx, 'Painel', h`
<section class="bloco"><h1>Painel do conselho</h1>
<p>Indicadores calculados a cada acesso a partir dos dados abertos, organizados pelo ciclo PDCA (planejar, executar, verificar, agir). Referência: ${fmtData(hoje)}.</p>
<section class="numeros" aria-label="Indicadores principais">
<a href="/reunioes"><strong>${i.do.reunioes_realizadas_bienio}</strong><span>reuniões no biênio</span></a>
<a href="/deliberacoes"><strong>${i.do.deliberacoes}</strong><span>deliberações</span></a>
<a href="/deliberacoes"><strong>${i.act.encaminhamentos_abertos}</strong><span>encaminhamentos abertos</span></a>
<a href="/deliberacoes"><strong>${i.act.encaminhamentos_atrasados}</strong><span>atrasados</span></a>
<a href="/propostas"><strong>${i.act.propostas_em_discussao}</strong><span>propostas em discussão</span></a>
<a href="/pecti"><strong>${i.plan.projetos_estrategicos}</strong><span>projetos e iniciativas</span></a>
</section></section>
<div class="colunas">
<section class="bloco"><h2>Planejar</h2><h3>Projetos por situação</h3>${barras(i.plan.projetos_por_situacao)}<h3>Propostas por etapa</h3>${barras(i.plan.propostas_por_situacao)}</section>
<section class="bloco"><h2>Executar</h2><dl class="ficha"><dt>Reuniões do biênio</dt><dd>${i.do.reunioes_realizadas_bienio} realizadas de ${i.do.reunioes_bienio}</dd><dt>Informes registrados</dt><dd>${i.do.informes}</dd><dt>Eventos nos próximos 30 dias</dt><dd><a href="/agenda">${i.do.eventos_proximos_30_dias}</a></dd></dl></section>
<section class="bloco"><h2>Verificar</h2><dl class="ficha"><dt>Encaminhamentos concluídos</dt><dd>${i.check.taxa_conclusao}% de ${i.check.encaminhamentos}</dd><dt>Atas disponíveis no biênio</dt><dd>${i.check.atas_disponiveis_bienio}</dd><dt>Documentos no acervo</dt><dd>${i.check.documentos_publicados} disponíveis · ${i.check.documentos_pendentes} pendentes</dd></dl>${barras(Object.fromEntries(Object.entries(i.check.encaminhamentos_por_situacao)))}</section>
<section class="bloco"><h2>Agir</h2>${abertos.length ? h`<ul class="lista">${abertos.map((x) => h`<li><a href="/deliberacoes#${x.id}">${x.titulo}</a><span class="meta">${rot(situacaoEfetiva(x, hoje))}${x.prazo ? ' · prazo ' + fmtData(x.prazo) : ''}${x.responsavel ? ' · ' + x.responsavel : ''}</span></li>`)}</ul>` : h`<p>Nenhum encaminhamento aberto.</p>`}</section>
</div>
<section class="bloco"><p>Veja também: <a href="/memoria">Memória institucional</a> · <a href="/propostas">Propostas</a> · <a href="/deliberacoes">Deliberações</a> · <a href="/painel.json">indicadores em JSON</a></p></section>`);
  });

  // Busca geral em todas as coleções públicas (sem índice externo: os dados cabem em memória).
  const BUSCA = [
    ['reunioes', 'Reuniões', (x) => `/reunioes/${x.id}`, (x) => x.data],
    ['deliberacoes', 'Deliberações e encaminhamentos', (x) => `/deliberacoes#${x.id}`, (x) => (repo.obter('reunioes', x.reuniao) || {}).data],
    ['propostas', 'Propostas', (x) => `/propostas/${x.id}`, (x) => x.atualizado],
    ['documentos', 'Documentos', (x) => `/documentos/${x.id}`, (x) => x.data],
    ['projetos', 'Projetos do PECTI', (x) => `/pecti#${x.id}`, (x) => x.atualizado],
    ['eventos', 'Agenda', (x) => `/agenda#${x.id}`, (x) => x.inicio],
    ['instituicoes', 'Ecossistema', (x) => `/ecossistema?q=${encodeURIComponent(x.sigla || x.nome)}`, () => ''],
  ];
  const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  get(/^\/busca$/, (req, res, ctx) => {
    const q = (ctx.q.get('q') || '').trim().slice(0, 100);
    const termos = norm(q).split(/\s+/).filter((t) => t.length > 1);
    const grupos = termos.length ? BUSCA.map(([c, titulo, href, data]) => {
      let itens = [];
      try { itens = repo.listar(c); } catch { /* coleção ausente */ }
      const achados = itens.filter((x) => { const t = norm(Object.values(x).map((v) => (typeof v === 'object' ? JSON.stringify(v) : v)).join(' ')); return termos.every((p) => t.includes(p)); });
      return { titulo, total: achados.length, itens: achados.slice(0, 15).map((x) => ({ href: href(x), rotulo: x.titulo || x.nome || x.id, data: data(x) })) };
    }).filter((g) => g.total) : [];
    const total = grupos.reduce((s, g) => s + g.total, 0);
    pagina(res, ctx, q ? `Busca: ${q}` : 'Busca', h`<section class="bloco"><h1>Buscar na plataforma</h1>
<form class="busca" method="get" action="/busca" role="search"><label for="campo-busca" class="so-leitor">Termos da busca</label><input id="campo-busca" type="search" name="q" value="${q}" maxlength="100" placeholder="Ex.: PECTI, ata 89, Sandbox, CIW"><button>Buscar</button></form>
${q ? (total ? h`<p class="meta">${total} resultado(s) para “${q}”.</p>${grupos.map((g) => h`<h2>${g.titulo} <span class="contador">${g.total}</span></h2><ul class="lista">${g.itens.map((i) => h`<li><a href="${i.href}">${i.rotulo}</a>${i.data ? h`<span class="meta">${fmtData(i.data)}</span>` : ''}</li>`)}</ul>${g.total > g.itens.length ? h`<p class="meta">Mostrando ${g.itens.length} de ${g.total}. Refine os termos.</p>` : ''}`)}`
  : h`<p>Nada encontrado para “${q}”. Tente outros termos ou consulte a <a href="/memoria">memória institucional</a>.</p>`) : h`<p>Busca em reuniões, deliberações, propostas, documentos, projetos, agenda e ecossistema.</p>`}
</section>`);
  });

  get(/^\/documentacao$/, (req, res, ctx) => {
    const ler = (f) => { try { return fs.readFileSync(path.join(raiz, f), 'utf8'); } catch { return ''; } };
    const modulos = ler('docs/MODULOS.md').replace(/^#\s+.*\r?\n/, '');
    pagina(res, ctx, 'Documentação', h`<section class="bloco md"><h1>Documentação da plataforma</h1>${seguro(markdown(modulos))}</section>
<section class="bloco md" id="versoes">${seguro(markdown(ler('CHANGELOG.md')))}</section>`);
  });
}

module.exports = { registrarGestao, indicadores, memoria, situacaoEfetiva };
