// Aplicação da plataforma aberta do CMCTI Campinas.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { abrir } = require('./lib/db');
const { Repositorio, DIREITOS, VERSAO_CIENCIA, RETENCAO_DIAS, PRAZO_TITULAR_DIAS } = require('./lib/repositorio');
const { COLECOES, ESQUEMAS, paraJsonSchema, TIPOS_INSTITUICAO, CATEGORIAS_EVENTO, TIPOS_DOC } = require('./lib/esquemas');
const { h, seguro, layout, fmtData, fmtHora, rotulo, esc } = require('./lib/html');
const { markdown, frontmatter } = require('./lib/markdown');
const { csv, ics } = require('./lib/formatos');
const web = require('./lib/web');
const cripto = require('./lib/cripto');
const lgpd = require('./lib/lgpd');
const { registrarLgpd } = require('./routes/lgpd');
const { registrarGestao } = require('./routes/gestao');
const { registrarCidadao } = require('./routes/cidadao');

const RAIZ = path.resolve(__dirname, '..');
const VERSAO = require('../package.json').version;

function configurar(env = process.env) {
  const chaveDados = cripto.carregarChave(env.CMCTI_CHAVE_DADOS);
  const segredo = env.CMCTI_SEGREDO_SESSAO || '';
  if (env.NODE_ENV === 'production') {
    if (!chaveDados) throw new Error('Defina CMCTI_CHAVE_DADOS em produção.');
    if (segredo.length < 32) throw new Error('Defina CMCTI_SEGREDO_SESSAO (>= 32 caracteres) em produção.');
  }
  // CMCTI_CURADORES = "apelido:papel:sha256(token),apelido2:papel:sha256(token2)"
  const curadores = String(env.CMCTI_CURADORES || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const [apelido, papel, hash] = s.split(':');
      return { apelido, papel, hash: (hash || '').toLowerCase() };
    })
    .filter((c) => c.apelido && /^[0-9a-f]{64}$/.test(c.hash) && ['curador', 'admin'].includes(c.papel));
  return {
    porta: Number(env.CMCTI_PORTA || 8700),
    banco: env.CMCTI_BANCO || path.join(env.CMCTI_DADOS_DIR || path.join(RAIZ, 'var'), 'cmcti.db'),
    chaveDados: chaveDados || cripto.carregarChave(Buffer.alloc(32, 7).toString('hex')), // só dev/testes
    chaveDev: !chaveDados,
    segredo: segredo || 'segredo-de-desenvolvimento-nao-usar-em-producao!!',
    curadores,
    urlPublica: (env.CMCTI_URL_PUBLICA || 'http://localhost:8700').replace(/\/$/, ''),
    cookieSeguro: env.CMCTI_COOKIE_SEGURO ? env.CMCTI_COOKIE_SEGURO === '1' : env.NODE_ENV === 'production',
    confiarProxy: env.CMCTI_CONFIAR_PROXY === '1',
    encarregado: String(env.CMCTI_ENCARREGADO || '').trim().slice(0, 300),
  };
}

function lerSkills() {
  const dir = path.join(RAIZ, 'skills');
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(dir, d.name, 'SKILL.md')))
    .map((d) => {
      const bruto = fs.readFileSync(path.join(dir, d.name, 'SKILL.md'), 'utf8');
      const { meta, corpo } = frontmatter(bruto);
      const arquivos = fs.readdirSync(path.join(dir, d.name), { recursive: true }).map(String).filter((f) => !fs.statSync(path.join(dir, d.name, f)).isDirectory());
      return { nome: meta.name || d.name, descricao: meta.description || '', corpo, arquivos, pasta: `skills/${d.name}` };
    })
    .sort((a, b) => a.nome.localeCompare(b.nome));
}

function lerSquad() {
  try { return JSON.parse(fs.readFileSync(path.join(RAIZ, 'skills', 'squad.json'), 'utf8')); } catch { return null; }
}

function criarApp(opcoes = {}) {
  const cfg = { ...configurar(opcoes.env || process.env), ...(opcoes.cfg || {}) };
  const db = opcoes.db || abrir(cfg.banco);
  const repo = new Repositorio(db, { chaveDados: cfg.chaveDados, chaveHmac: cfg.segredo + ':contatos', chaveSelo: cfg.segredo + ':auditoria', raiz: RAIZ });
  const resumoCarga = repo.carregarAcervo(path.join(RAIZ, 'data'));
  repo.expurgar();
  const skills = lerSkills();
  const squad = lerSquad();
  const limGeral = new web.Limitador({ janelaMs: 60e3, maximo: 300 });
  const limEnvio = new web.Limitador({ janelaMs: 10 * 60e3, maximo: 10 });
  const limLogin = new web.Limitador({ janelaMs: 15 * 60e3, maximo: 8 });
  // Teto global de envios (todas as origens somadas) e tamanho máximo das filas de curadoria:
  // uma rede de robôs com muitos IPs não consegue lotar o banco nem soterrar a curadoria.
  const limEnvioGlobal = new web.Limitador({ janelaMs: 60 * 60e3, maximo: Number((opcoes.env || process.env).CMCTI_ENVIOS_HORA || 300) });
  const FILA_MAX = Number((opcoes.env || process.env).CMCTI_FILA_MAX || 2000);
  const filaCheia = (tabela, cond) => db.prepare(`SELECT COUNT(*) n FROM ${tabela} WHERE ${cond}`).get().n >= FILA_MAX;
  const podeEnviar = (ctx, grupo, tabela, cond) => {
    if (!limEnvio.permitir(ctx.ip, grupo)) return 'Muitos envios em pouco tempo. Tente novamente em alguns minutos.';
    if (!limEnvioGlobal.permitir('todos', grupo) || filaCheia(tabela, cond)) return 'A plataforma recebeu envios demais nesta hora. Tente novamente mais tarde ou use /suporte.';
    return null;
  };
  const docLgpd = (nome) => fs.readFileSync(path.join(RAIZ, 'docs', 'lgpd', nome), 'utf8');

  const pagina = (res, ctx, titulo, conteudo, status = 200, descricao) =>
    web.enviar(res, status, layout({ titulo, conteudo: String(conteudo), caminho: ctx.caminho, descricao, csrf: ctx.sessao && ctx.sessao.csrf }));

  const erroPagina = (res, ctx, status, msg) =>
    pagina(res, ctx, status === 404 ? 'Não encontrado' : 'Erro', h`<section class="bloco"><h1>${status === 404 ? 'Página não encontrada' : 'Não foi possível concluir'}</h1><p>${msg}</p><p><a href="/">Voltar ao início</a></p></section>`, status);

  const avisoCiencia = seguro(`<div class="ciencia"><label><input type="checkbox" name="ciente" value="1" required>
    Declaro que o conteúdo é <strong>público</strong>, não contém dados pessoais de terceiros nem informações <strong>proprietárias,
    sigilosas ou protegidas</strong>, e concordo com sua publicação aberta sob licença CC BY 4.0
    (<a href="/termos">termos de uso</a>, versão ${VERSAO_CIENCIA}).</label></div>`);

  const campoContato = (obrigatorio, finalidade) => seguro(`<fieldset class="contato"><legend>Contato para retorno ${obrigatorio ? '(obrigatório)' : '(opcional)'}</legend>
    <p class="nota">Seu e-mail <strong>não é publicado</strong>. Ele fica cifrado e é apagado automaticamente após ${esc(RETENCAO_DIAS[finalidade])} dias.
    Finalidade única: responder a este envio. <a href="/privacidade">Política de privacidade</a>.</p>
    <label>Nome (opcional) <input name="contato_nome" maxlength="120" autocomplete="name"></label>
    <label>E-mail <input type="email" name="contato_email" maxlength="200" autocomplete="email" ${obrigatorio ? 'required' : ''}></label></fieldset>`);

  // ------------------------------------------------------------ páginas públicas
  const rotas = [];
  const get = (re, fn) => rotas.push({ m: 'GET', re, fn });
  const post = (re, fn) => rotas.push({ m: 'POST', re, fn });

  get(/^\/$/, (req, res, ctx) => {
    const est = repo.estatisticas();
    const hoje = new Date().toISOString().slice(0, 10);
    const reunioes = repo.listar('reunioes').slice(0, 4);
    const proximos = repo.listar('eventos').filter((e) => e.inicio.slice(0, 10) >= hoje).reverse().slice(0, 4);
    pagina(res, ctx, 'Início', h`
<section class="heroi">

  <p class="sobretitulo">PECTI 2026–2028 · Plataforma aberta</p>
  <h1>Ecossistema de inovação de Campinas, em aberto</h1>
  <p>Reuniões, atas, o Plano Estratégico de CT&amp;I (PECTI 2026-2028), a agenda e o mapa do ecossistema, com dados abertos e código livre.
  Plataforma do <strong>Conselho Municipal de Ciência, Tecnologia e Inovação de Campinas</strong> (CMCTI) para o conselho, a Prefeitura, os conselheiros e as organizações parceiras.</p>
  <form class="busca" method="get" action="/busca" role="search"><label for="busca-inicio" class="so-leitor">Buscar na plataforma</label><input id="busca-inicio" type="search" name="q" maxlength="100" placeholder="Buscar reuniões, atas, projetos, eventos..."><button>Buscar</button></form>
  <div class="acoes"><a class="botao" href="/reunioes">Ver reuniões e atas</a><a class="botao secundario" href="/participar">Contribuir</a><a class="botao secundario" href="/dados">Baixar dados abertos</a></div>
</section>
<section class="numeros" aria-label="Números da plataforma">
  <a href="/reunioes"><strong>${est.reunioes}</strong><span>reuniões registradas</span></a>
  <a href="/documentos"><strong>${est.documentos}</strong><span>documentos catalogados</span></a>
  <a href="/pecti"><strong>${est.projetos}</strong><span>projetos estratégicos</span></a>
  <a href="/ecossistema"><strong>${est.instituicoes}</strong><span>instituições</span></a>
  <a href="/skills"><strong>${skills.length}</strong><span>skills abertas</span></a>
</section>
<div class="colunas">
<section class="bloco"><h2>Últimas reuniões</h2><ul class="lista">${reunioes.map((r) => h`<li><a href="/reunioes/${r.id}">${r.titulo}</a><span class="meta">${fmtData(r.data)}${r.local ? ' · ' + r.local : ''}</span></li>`)}</ul><p><a href="/reunioes">Todas as reuniões →</a></p></section>
<section class="bloco"><h2>Próximos eventos</h2>${proximos.length ? h`<ul class="lista">${proximos.map((e) => h`<li><a href="/agenda#${e.id}">${e.titulo}</a><span class="meta">${fmtData(e.inicio)} ${fmtHora(e.inicio)}</span></li>`)}</ul>` : h`<p>Nenhum evento futuro cadastrado. <a href="/participar?tipo=evento">Cadastre um evento do ecossistema</a>.</p>`}<p><a href="/agenda">Agenda completa →</a> · <a href="/api/v1/agenda.ics">assinar (iCal)</a></p></section>
</div>
<section class="bloco experience"><p class="sobretitulo">GT Engajamento e Pertencimento · Eixo I do PECTI</p><h2>Campinas CT&amp;I Experience</h2>
<p>Projeto do GT Engajamento e Pertencimento para aproximar moradores das experiências de ciência, tecnologia e inovação da cidade. Tem cinco frentes, com entregas até junho de 2027:</p>
<ol class="frentes"><li><strong>Agenda integrada</strong><span>cadastro colaborativo e calendário público</span></li><li><strong>Comunicação integrada</strong><span>plano e canais de comunicação</span></li><li><strong>ICTs e laboratórios</strong><span>mapeamento consultável</span></li><li><strong>Estudantes e carreiras STEM</strong><span>Meu Futuro em C&amp;T</span></li><li><strong>Rota tecnológica</strong><span>roteiros de visitação</span></li></ol>
<p>A agenda pública do protótipo está integrada a esta plataforma, que também oferece a própria agenda em iCal para quem quiser assinar ou reaproveitar. O protótipo é experimental e não tem endosso oficial.</p>
<div class="acoes"><a class="botao" href="/pecti#campinas-cti-experience">Ver o projeto no PECTI</a><a class="botao secundario" href="https://cmcti.baitaos.com/">Abrir o protótipo</a></div></section>
<section class="bloco destaque"><h2>Natureza pública e aberta</h2>
<p>Esta plataforma publica <strong>somente informação pública</strong>. Tudo o que aparece aqui (textos, dados e documentos) pode ser copiado, reutilizado e redistribuído por qualquer pessoa.
Por isso, <strong>não é permitido</strong> enviar dados pessoais, informações proprietárias, segredos de negócio ou documentos sigilosos. Os envios passam por verificação automática e por curadoria humana.
Detalhes em <a href="/privacidade">Privacidade e LGPD</a>.</p></section>`);
  });

  get(/^\/sobre$/, (req, res, ctx) => {
    const membros = repo.listar('instituicoes').filter((i) => i.segmento_cmcti);
    const porSeg = {};
    for (const m of membros) (porSeg[m.segmento_cmcti] = porSeg[m.segmento_cmcti] || []).push(m);
    const leis = repo.listar('documentos').filter((d) => ['lei', 'decreto', 'regimento'].includes(d.tipo));
    pagina(res, ctx, 'O CMCTI', h`
<section class="bloco"><h1>O Conselho Municipal de Ciência, Tecnologia e Inovação de Campinas</h1>
<p>O CMCTI é um órgão consultivo do Poder Executivo municipal, criado pela Lei Municipal nº 14.739/2013 e instalado em 2014. Reúne o poder público, instituições científicas e tecnológicas (ICTs), instituições de ensino, entidades empresariais e a sociedade civil.
Apoia a elaboração e o acompanhamento do <a href="/pecti">Plano Estratégico Municipal de Ciência, Tecnologia e Inovação (PECTI)</a>, que pela Lei nº 16.165/2021 é revisto a cada dois anos.</p>
<p>O biênio atual é <strong>2026-2028</strong> (Portaria nº 106075/2026, posse em 27/02/2026). As reuniões ordinárias são presenciais, às sextas-feiras às 14h, e acontecem cada vez em uma instituição-membro, que se apresenta ao conselho.
A presidência é exercida pela Secretaria Municipal de Desenvolvimento Econômico, Tecnologia e Inovação (SMDETI), que também exerce a secretaria executiva. A Diretoria Executiva tem Presidência, Vice-Presidência, 1ª e 2ª Secretarias.</p></section>
<section class="bloco"><h2>Composição por segmento</h2><p class="nota">Lista institucional a partir da Portaria nº 106075/2026 e das atas. Não publicamos nomes nem dados de contato de pessoas: consulte a <a href="/documentos/portaria-106075-2026">fonte oficial</a>.</p>
${Object.entries(porSeg).map(([seg, lista]) => h`<h3>${rotulo(seg)}</h3><ul class="etiquetas">${lista.map((i) => h`<li><a href="/ecossistema#${i.id}">${i.sigla || i.nome}</a></li>`)}</ul>`)}</section>
<section class="bloco"><h2>Marco legal</h2><ul class="lista">${leis.map((d) => h`<li><a href="/documentos/${d.id}">${d.titulo}</a>${d.resumo ? h`<span class="meta">${d.resumo}</span>` : ''}</li>`)}</ul></section>`);
  });

  get(/^\/reunioes$/, (req, res, ctx) => {
    const ano = ctx.q.get('ano') || '';
    let lista = repo.listar('reunioes');
    const anos = [...new Set(lista.map((r) => r.data.slice(0, 4)))].sort().reverse();
    if (ano) lista = lista.filter((r) => r.data.startsWith(ano));
    pagina(res, ctx, 'Reuniões', h`
<section class="bloco"><h1>Reuniões do CMCTI</h1>
<form class="filtros" method="get"><label>Ano <select name="ano"><option value="">Todos</option>${anos.map((a) => h`<option${seguro(a === ano ? ' selected' : '')}>${a}</option>`)}</select></label><button>Filtrar</button></form>
<div class="tabela"><table><thead><tr><th>Data</th><th>Reunião</th><th>Local</th><th>Situação</th><th>Ata</th></tr></thead><tbody>
${lista.map((r) => {
  const ata = (r.documentos || []).map((id) => repo.obter('documentos', id)).find((d) => d && d.tipo === 'ata');
  return h`<tr><td>${fmtData(r.data)}</td><td><a href="/reunioes/${r.id}">${r.titulo}</a></td><td>${r.local || ''}</td><td>${rotulo(r.situacao)}</td><td>${ata ? h`<a href="/documentos/${ata.id}">${rotulo(ata.situacao)}</a>` : '—'}</td></tr>`;
})}
</tbody></table></div>
<p><a href="/api/v1/reunioes.csv">Baixar CSV</a> · <a href="/api/v1/reunioes.json">JSON</a></p></section>`);
  });

  get(/^\/reunioes\/([a-z0-9-]+)$/, (req, res, ctx, [, id]) => {
    const r = repo.obter('reunioes', id);
    if (!r) return erroPagina(res, ctx, 404, 'Reunião não encontrada.');
    const docs = (r.documentos || []).map((d) => repo.obter('documentos', d)).filter(Boolean);
    pagina(res, ctx, r.titulo, h`
<section class="bloco"><p class="trilha"><a href="/reunioes">Reuniões</a> › ${r.titulo}</p><h1>${r.titulo}</h1>
<dl class="ficha"><dt>Data</dt><dd>${fmtData(r.data)}${r.hora ? ' às ' + r.hora : ''}</dd><dt>Tipo</dt><dd>${rotulo(r.tipo)}</dd><dt>Situação</dt><dd>${rotulo(r.situacao)}</dd>
${r.local ? h`<dt>Local</dt><dd>${r.local}${r.endereco ? h`<br><span class="meta">${r.endereco}</span>` : ''}</dd>` : ''}
${r.anfitria ? h`<dt>Anfitriã</dt><dd><a href="/ecossistema#${r.anfitria}">${(repo.obter('instituicoes', r.anfitria) || {}).nome || r.anfitria}</a></dd>` : ''}</dl>
${r.pauta && r.pauta.length ? h`<h2>Pauta</h2><ol>${r.pauta.map((p) => h`<li>${p}</li>`)}</ol>` : ''}
${(() => { const dl = repo.listar('deliberacoes').filter((x) => x.reuniao === r.id); return dl.length ? h`<h2>Deliberações e encaminhamentos</h2><ul class="lista">${dl.map((x) => h`<li><a href="/deliberacoes#${x.id}">${x.titulo}</a><span class="meta">${{ deliberacao: 'Deliberação', encaminhamento: 'Encaminhamento', informe: 'Informe' }[x.tipo]}${x.resultado === 'aprovada_unanimidade' ? ' · aprovada por unanimidade' : ''}${x.responsavel ? ' · ' + x.responsavel : ''}</span></li>`)}</ul>` : r.encaminhamentos && r.encaminhamentos.length ? h`<h2>Deliberações e encaminhamentos</h2><ul>${r.encaminhamentos.map((p) => h`<li>${p}</li>`)}</ul>` : ''; })()}
${r.observacoes ? h`<p class="nota">${r.observacoes}</p>` : ''}
<h2>Documentos</h2>${docs.length ? h`<ul class="lista">${docs.map((d) => h`<li><a href="/documentos/${d.id}">${d.titulo}</a><span class="meta">${rotulo(d.situacao)}</span></li>`)}</ul>` : h`<p>Nenhum documento disponível ainda. Ata pendente? <a href="/participar?tipo=correcao">Avise a curadoria</a>.</p>`}
<p class="meta">Fonte: ${r.fonte || '—'}</p></section>`);
  });

  get(/^\/documentos$/, (req, res, ctx) => {
    const tipo = ctx.q.get('tipo') || '';
    const q = ctx.q.get('q') || '';
    const lista = repo.listar('documentos', { tipo, q });
    pagina(res, ctx, 'Documentos', h`
<section class="bloco"><h1>Acervo de documentos</h1>
<p>Atas, planos, apresentações e atos oficiais. Os arquivos do acervo passam por <strong>verificação LGPD</strong> (texto e metadados) e têm a integridade garantida por SHA-256.
Documentos com dados pessoais de terceiros (por exemplo, edições do Diário Oficial com CPF) aparecem só como <em>link para a fonte oficial</em>.</p>
<form class="filtros" method="get"><label>Tipo <select name="tipo"><option value="">Todos</option>${TIPOS_DOC.map((t) => h`<option value="${t}"${seguro(t === tipo ? ' selected' : '')}>${rotulo(t)}</option>`)}</select></label>
<label>Busca <input name="q" value="${q}" maxlength="80"></label><button>Filtrar</button></form>
<div class="tabela"><table><thead><tr><th>Data</th><th>Documento</th><th>Tipo</th><th>Disponibilidade</th></tr></thead><tbody>
${lista.map((d) => h`<tr><td>${fmtData(d.data)}</td><td><a href="/documentos/${d.id}">${d.titulo}</a></td><td>${rotulo(d.tipo)}</td><td>${rotulo(d.situacao)}</td></tr>`)}
</tbody></table></div><p><a href="/api/v1/documentos.csv">Baixar catálogo (CSV)</a> · <a href="/participar?tipo=documento">Indicar documento público</a></p></section>`);
  });

  get(/^\/documentos\/([a-z0-9-]+)$/, (req, res, ctx, [, id]) => {
    const d = repo.obter('documentos', id);
    if (!d) return erroPagina(res, ctx, 404, 'Documento não encontrado.');
    pagina(res, ctx, d.titulo, h`
<section class="bloco"><p class="trilha"><a href="/documentos">Documentos</a> › ${d.titulo}</p><h1>${d.titulo}</h1>
<dl class="ficha"><dt>Tipo</dt><dd>${rotulo(d.tipo)}</dd><dt>Data</dt><dd>${fmtData(d.data) || '—'}</dd><dt>Emissor</dt><dd>${d.emissor || '—'}</dd>
<dt>Disponibilidade</dt><dd>${rotulo(d.situacao)}</dd>${d.licenca ? h`<dt>Licença</dt><dd>${d.licenca}</dd>` : ''}${d.sha256 ? h`<dt>SHA-256</dt><dd><code class="hash">${d.sha256}</code></dd>` : ''}
${d.reuniao ? h`<dt>Reunião</dt><dd><a href="/reunioes/${d.reuniao}">${(repo.obter('reunioes', d.reuniao) || {}).titulo || d.reuniao}</a></dd>` : ''}</dl>
${d.resumo ? h`<p>${d.resumo}</p>` : ''}
${d.situacao === 'publicado' ? h`<p><a class="botao" href="/${d.arquivo}">Baixar arquivo</a></p>` : ''}
${d.url ? h`<p><a class="botao secundario" href="${d.url}" rel="noopener noreferrer">Abrir na fonte oficial</a></p>` : ''}
${d.motivo ? h`<p class="nota"><strong>Observação:</strong> ${d.motivo}</p>` : ''}
<p class="meta">Fonte: ${d.fonte || '—'}</p></section>`);
  });

  get(/^\/pecti$/, (req, res, ctx) => {
    const gts = repo.listar('gts');
    const projetos = repo.listar('projetos');
    pagina(res, ctx, 'PECTI 2026-2028 e GTs', h`
<figure class="capa-pecti"><img src="/static/pecti-capa.jpg" alt="Capa do PECTI 2026-2028: Plano Estratégico de Ciência, Tecnologia e Inovação de Campinas" width="1400" height="788"></figure>
<section class="bloco"><h1>PECTI 2026-2028 e Grupos de Trabalho</h1>
<p>O Plano Estratégico (bienal) de Ciência, Tecnologia e Inovação de Campinas 2026-2028 foi construído de forma participativa no Workshop de 13/03/2026 e na 84ª reunião, aprovado na 86ª reunião (22/05/2026) e lançado na Semana de Negócios e Empreendedorismo (01/06/2026).
O método partiu da avaliação do plano 2023-2025 e seguiu com matriz SWOT, visão de futuro, objetivo de impacto, objetivo central e seis objetivos específicos. Cada objetivo virou um Grupo de Trabalho com projetos estratégicos.</p>
<p>Desde agosto de 2026 os projetos estão sendo realinhados com o <strong>Programa ELI</strong> (Ecossistema Local de Inovação, com o Sebrae-SP), sem criar frentes paralelas.</p>
<p><a href="/documentos/pecti-2026-2028-lancamento">Documento de lançamento do PECTI (PDF)</a></p></section>
<div class="colunas figuras">
<figure class="bloco"><img src="/static/pecti-6-eixos.jpg" alt="Infográfico com os seis objetivos específicos prioritários do PECTI: engajamento e pertencimento, visibilidade global, talentos do futuro, integração em rede, governança eficaz e empreendedorismo deeptech" width="1400" height="933" loading="lazy"><figcaption>Os 6 eixos (objetivos específicos) do PECTI 2026-2028.</figcaption></figure>
<figure class="bloco"><img src="/static/pecti-15-projetos.jpg" alt="Infográfico com os 15 projetos estratégicos do PECTI distribuídos pelos seis eixos" width="1400" height="933" loading="lazy"><figcaption>Os 15 projetos estratégicos, por eixo.</figcaption></figure>
</div>
<p class="nota">Imagens da apresentação de lançamento do PECTI 2026-2028 (01/06/2026), da Prefeitura de Campinas/SMDETI e do CMCTI.</p>
${gts.map((g) => h`<section class="bloco gt" id="${g.id}"><h2>${g.nome}</h2><p>${g.objetivo || ''}</p>
<div class="cartoes">${projetos.filter((p) => p.gt === g.id).map((p) => h`<article class="cartao" id="${p.id}"><h3>${p.titulo}</h3><p class="selo-estado estado-${p.situacao}">${rotulo(p.situacao)}</p>${p.descricao ? h`<p>${p.descricao}</p>` : ''}${p.marcos && p.marcos.length ? h`<details class="detalhe-projeto"><summary>Marcos e andamento (${p.marcos.length})</summary><ul>${p.marcos.map((m) => h`<li>${m}</li>`)}</ul></details>` : ''}${p.problema || p.publico || p.recursos || (p.indicadores && p.indicadores.length) ? h`<details class="detalhe-projeto"><summary>Problema, público, recursos e indicadores</summary><dl>${p.problema ? h`<dt>Problema</dt><dd>${p.problema}</dd>` : ''}${p.publico ? h`<dt>Público</dt><dd>${p.publico}</dd>` : ''}${p.recursos ? h`<dt>Recursos</dt><dd>${p.recursos}</dd>` : ''}${p.indicadores && p.indicadores.length ? h`<dt>Indicadores</dt><dd><ul>${p.indicadores.map((i) => h`<li>${i}</li>`)}</ul></dd>` : ''}</dl></details>` : ''}<p class="meta">Atualizado em ${fmtData(p.atualizado)} · ${p.fonte || ''}</p></article>`)}</div></section>`)}
<section class="bloco"><p>Para propor ou atualizar um projeto estratégico, use o modelo da skill <a href="/skills/cmcti-projeto-estrategico">cmcti-projeto-estrategico</a> e envie em <a href="/participar?tipo=correcao">Participar</a>.</p></section>`);
  });

  get(/^\/agenda$/, (req, res, ctx) => {
    const cat = ctx.q.get('categoria') || '';
    const hoje = new Date().toISOString().slice(0, 10);
    const todos = repo.listar('eventos', { categoria: cat });
    const futuros = todos.filter((e) => (e.fim || e.inicio).slice(0, 10) >= hoje).reverse();
    const passados = todos.filter((e) => (e.fim || e.inicio).slice(0, 10) < hoje);
    const item = (e) => h`<li id="${e.id}"><strong>${e.titulo}</strong><span class="meta">${fmtData(e.inicio)} ${fmtHora(e.inicio)}${e.fim ? ' a ' + fmtData(e.fim) : ''} · ${rotulo(e.categoria)}${e.local ? ' · ' + e.local : ''}${e.organizador ? ' · ' + e.organizador : ''}</span>${e.descricao ? h`<span>${e.descricao}</span>` : ''}${e.url ? h`<a href="${e.url}" rel="noopener noreferrer">Página do evento</a>` : ''}</li>`;
    pagina(res, ctx, 'Agenda', h`
<section class="bloco"><h1>Agenda do ecossistema</h1>
<p>Agenda central do CMCTI e do ecossistema de CT&amp;I de Campinas (MVP do GT Engajamento e Pertencimento). Qualquer instituição pode <a href="/participar?tipo=evento">cadastrar um evento público</a>. Os envios passam por curadoria.</p>
<p><a class="botao secundario" href="/api/v1/agenda.ics">Assinar no calendário (iCal)</a> <a class="botao secundario" href="/api/v1/eventos.csv">Baixar CSV</a></p>
<form class="filtros" method="get"><label>Categoria <select name="categoria"><option value="">Todas</option>${CATEGORIAS_EVENTO.map((c) => h`<option value="${c}"${seguro(c === cat ? ' selected' : '')}>${rotulo(c)}</option>`)}</select></label><button>Filtrar</button></form>
<h2>Próximos</h2>${futuros.length ? h`<ul class="lista agenda">${futuros.map(item)}</ul>` : h`<p>Nenhum evento futuro cadastrado.</p>`}
<h2>Realizados</h2><ul class="lista agenda">${passados.map(item)}</ul></section>`);
  });

  get(/^\/ecossistema$/, (req, res, ctx) => {
    const tipo = ctx.q.get('tipo') || '';
    const q = ctx.q.get('q') || '';
    const lista = repo.listar('instituicoes', { tipo, q });
    pagina(res, ctx, 'Ecossistema', h`
<section class="bloco"><h1>Mapa do ecossistema de inovação</h1>
<p>Instituições do ecossistema de Campinas, só com dados institucionais (nome, tipo, site). Para incluir ou corrigir, <a href="/participar?tipo=instituicao">envie uma contribuição</a>.</p>
<form class="filtros" method="get"><label>Tipo <select name="tipo"><option value="">Todos</option>${TIPOS_INSTITUICAO.map((t) => h`<option value="${t}"${seguro(t === tipo ? ' selected' : '')}>${rotulo(t)}</option>`)}</select></label>
<label>Busca <input name="q" value="${q}" maxlength="80"></label><button>Filtrar</button></form>
<div class="cartoes">${lista.map((i) => h`<article class="cartao" id="${i.id}"><h2>${i.nome}${i.sigla && i.sigla !== i.nome ? h` <small>(${i.sigla})</small>` : ''}</h2>
<p class="meta">${rotulo(i.tipo)}${i.segmento_cmcti ? ' · CMCTI: ' + rotulo(i.segmento_cmcti) : ''}${i.cidade ? ' · ' + i.cidade : ''}</p>${i.descricao ? h`<p>${i.descricao}</p>` : ''}${i.site ? h`<p><a href="${i.site}" rel="noopener noreferrer">${i.site.replace(/^https?:\/\//, '')}</a></p>` : ''}</article>`)}</div>
<p><a href="/api/v1/instituicoes.csv">Baixar CSV</a> · <a href="/api/v1/instituicoes.json">JSON</a></p></section>`);
  });

  get(/^\/dados$/, (req, res, ctx) => {
    const est = repo.estatisticas();
    pagina(res, ctx, 'Dados abertos', h`
<section class="bloco"><h1>Dados abertos</h1>
<p>Todos os dados da plataforma estão disponíveis em formatos abertos (JSON, CSV, iCalendar) sob licença <a href="https://creativecommons.org/licenses/by/4.0/deed.pt-br">CC BY 4.0</a>, com esquemas publicados (JSON Schema) e pacote de dados (<a href="/api/v1/datapackage.json">datapackage.json</a>, padrão Frictionless).
A fonte canônica dos dados é o repositório público no GitHub (pasta <code>data/</code>). Cada alteração fica versionada e é auditável.</p>
<div class="tabela"><table><thead><tr><th>Conjunto</th><th>Registros</th><th>Downloads</th><th>Esquema</th></tr></thead><tbody>
${COLECOES.map((c) => h`<tr><td>${ESQUEMAS[c].titulo}</td><td>${est[c]}</td><td><a href="/api/v1/${c}.json">JSON</a> · <a href="/api/v1/${c}.csv">CSV</a></td><td><a href="/api/v1/esquemas/${c}">JSON Schema</a></td></tr>`)}
<tr><td>Agenda (calendário)</td><td>${est.eventos}</td><td><a href="/api/v1/agenda.ics">iCal</a></td><td>RFC 5545</td></tr>
<tr><td>Tudo em um arquivo</td><td>—</td><td><a href="/api/v1/dados-abertos.json">JSON</a></td><td>—</td></tr>
</tbody></table></div>
<h2>API</h2><p>API REST somente leitura, sem autenticação, com CORS liberado. Documentação: <a href="/api/v1">/api/v1</a> e <a href="/api/v1/openapi.json">OpenAPI 3.1</a>.</p>
<pre><code>GET /api/v1/reunioes.json
GET /api/v1/reunioes/reuniao-086
GET /api/v1/instituicoes.csv?tipo=ict
GET /api/v1/eventos.json?categoria=ciw
GET /api/v1/agenda.ics</code></pre></section>`);
  });

  get(/^\/skills$/, (req, res, ctx) => {
    pagina(res, ctx, 'Skills', h`
<section class="bloco"><h1>Biblioteca aberta de skills</h1>
<p>As skills são pacotes reutilizáveis de instruções e scripts (formato aberto <a href="https://agentskills.io">Agent Skills</a>, <code>SKILL.md</code>) que automatizam tarefas do conselho: preparar pauta e convite, redigir ata, verificar LGPD, cadastrar eventos, acompanhar projetos e operar a plataforma.
Funcionam com assistentes de IA compatíveis e também sem IA: cada script roda direto com Node.js. Estão no repositório público, na pasta <code>skills/</code>, sob licença MIT. Elas compõem o <a href="/agentes">squad de agentes do CMCTI</a>.</p>
<div class="cartoes">${skills.map((s) => h`<article class="cartao"><h2><a href="/skills/${s.nome}">${s.nome}</a></h2><p>${s.descricao}</p><p class="meta">${s.arquivos.length} arquivo(s)</p></article>`)}</div></section>`);
  });

  get(/^\/skills\/([a-z0-9-]+)$/, (req, res, ctx, [, nome]) => {
    const s = skills.find((x) => x.nome === nome);
    if (!s) return erroPagina(res, ctx, 404, 'Skill não encontrada.');
    pagina(res, ctx, s.nome, h`<section class="bloco"><p class="trilha"><a href="/skills">Skills</a> › ${s.nome}</p><h1>${s.nome}</h1><p class="lead">${s.descricao}</p>
<div class="md">${seguro(markdown(s.corpo))}</div><h2>Arquivos</h2><ul>${s.arquivos.map((a) => h`<li><a href="https://github.com/rstoi/cmcti-plataforma/blob/main/${s.pasta}/${a.replace(/\\/g, '/')}"><code>${a.replace(/\\/g, '/')}</code></a></li>`)}</ul></section>`);
  });

  // ------------------------------------------------------------ squad de agentes
  const SITUACAO_AGENTE = { ativo: 'Ativo', parcial: 'Parcial', proposto: 'Proposto' };
  get(/^\/agentes$/, (req, res, ctx) => {
    if (!squad) return erroPagina(res, ctx, 404, 'Registro do squad não encontrado.');
    const nomesSkills = new Set(skills.map((s) => s.nome));
    const cartao = (a) => h`<article class="cartao" id="${a.id}"><h3>${a.nome}</h3><p class="meta"><code>${a.id}</code></p>
<p><span class="selo-estado">${SITUACAO_AGENTE[a.situacao] || a.situacao}</span> <span class="selo-estado" title="${squad.autonomia[a.autonomia]}">Autonomia ${a.autonomia}</span></p>
<p>${a.missao}</p><p class="meta">Responsável humano: ${a.responsavel}</p>
<p class="meta">Skills: ${a.skills.map((s, i) => h`${i ? ', ' : ''}${nomesSkills.has(s) ? h`<a href="/skills/${s}">${s}</a>` : s}`)}${a.proxima_skill ? h` · a criar: <code>${a.proxima_skill}</code>` : ''}${a.pagina ? h` · no site: <a href="${a.pagina}">${a.pagina}</a>` : ''}</p>
${a.vedacoes ? h`<p class="meta">Vedado: ${a.vedacoes.join('. ')}.</p>` : ''}${a.depende_de ? h`<p class="meta">Depende de: ${a.depende_de}.</p>` : ''}</article>`;
    pagina(res, ctx, 'Squad de agentes', h`<section class="bloco"><h1>Squad de agentes de IA do CMCTI</h1>
<p class="lead">Agentes que assessoram o funcionamento do conselho, implementados como <a href="/skills">skills abertas</a>. A IA assessora e o conselho decide: nenhum agente vota, delibera ou publica sem uma pessoa responsável.</p>
<p>Ative o assistente do seu papel com <code>node skills/cmcti-assistente/scripts/assistente.js pacote --agente &lt;id&gt;</code> (o id aparece em cada cartão). Proposta detalhada em <a href="https://github.com/rstoi/cmcti-plataforma/blob/main/docs/SQUAD-AGENTES.md">docs/SQUAD-AGENTES.md</a>; registro legível por máquina em <a href="/api/v1/agentes.json">/api/v1/agentes.json</a>. Versão do registro: ${squad.versao}.</p>
<h2>Níveis de autonomia</h2><ul>${Object.entries(squad.autonomia).map(([n, d]) => h`<li><strong>${n}</strong> — ${d}</li>`)}</ul>
<h2>Vedações para todos os agentes</h2><ul>${squad.vedacoes_gerais.map((v) => h`<li>${v}</li>`)}</ul></section>
${Object.entries(squad.camadas).map(([c, titulo]) => h`<section class="bloco" id="${c}"><h2>${titulo} <span class="contador">${squad.agentes.filter((a) => a.camada === c).length}</span></h2>
<div class="cartoes">${squad.agentes.filter((a) => a.camada === c).map(cartao)}</div></section>`)}
<section class="bloco"><p>Para propor melhoria num agente, envie uma <a href="/participar?tipo=correcao">correção</a> ou abra uma issue no repositório. Cada erro vira um caso de avaliação da skill.</p></section>`);
  });
  get(/^\/api\/v1\/agentes\.json$/, (req, res) => (squad ? web.json(res, 200, squad) : web.json(res, 404, { erro: 'não encontrado' })));

  // ------------------------------------------------------------ participação
  const formularioParticipar = (tipo, valores = {}, erro = null, problemas = []) => {
    const v = (k) => valores[k] || '';
    const campos = {
      evento: h`<label>Título do evento <input name="titulo" required maxlength="200" value="${v('titulo')}"></label>
<label>Início <input type="datetime-local" name="inicio" required value="${v('inicio')}"></label><label>Fim (opcional) <input type="datetime-local" name="fim" value="${v('fim')}"></label>
<label>Local <input name="local" maxlength="250" value="${v('local')}"></label><label>Organização responsável <input name="organizador" maxlength="200" value="${v('organizador')}"></label>
<label>Categoria <select name="categoria">${CATEGORIAS_EVENTO.map((c) => h`<option value="${c}"${seguro(c === (v('categoria') || 'ecossistema') ? ' selected' : '')}>${rotulo(c)}</option>`)}</select></label>
<label>Página pública do evento (URL) <input type="url" name="url" maxlength="400" value="${v('url')}"></label><label><input type="checkbox" name="gratuito" value="1"${seguro(v('gratuito') ? ' checked' : '')}> Gratuito</label>
<label>Descrição <textarea name="descricao" maxlength="2000" rows="4">${v('descricao')}</textarea></label>`,
      instituicao: h`<label>Nome da instituição <input name="nome" required maxlength="200" value="${v('nome')}"></label><label>Sigla <input name="sigla" maxlength="40" value="${v('sigla')}"></label>
<label>Tipo <select name="tipo_instituicao">${TIPOS_INSTITUICAO.map((t) => h`<option value="${t}"${seguro(t === v('tipo_instituicao') ? ' selected' : '')}>${rotulo(t)}</option>`)}</select></label>
<label>Site institucional <input type="url" name="site" maxlength="300" value="${v('site')}"></label><label>Cidade <input name="cidade" maxlength="80" value="${v('cidade') || 'Campinas'}"></label>
<label>Descrição institucional <textarea name="descricao" maxlength="1000" rows="4">${v('descricao')}</textarea></label>`,
      documento: h`<p class="nota">Aceitamos apenas <strong>links para documentos já públicos</strong> em fonte oficial (Diário Oficial, portal da Prefeitura, sites institucionais). Não envie arquivos internos ou sigilosos.</p>
<label>Título <input name="titulo" required maxlength="250" value="${v('titulo')}"></label><label>Tipo <select name="tipo_documento">${TIPOS_DOC.map((t) => h`<option value="${t}"${seguro(t === v('tipo_documento') ? ' selected' : '')}>${rotulo(t)}</option>`)}</select></label>
<label>Data <input type="date" name="data" value="${v('data')}"></label><label>Emissor <input name="emissor" maxlength="200" value="${v('emissor')}"></label>
<label>Link oficial (URL) <input type="url" name="url" required maxlength="400" value="${v('url')}"></label><label>Resumo <textarea name="resumo" maxlength="2000" rows="3">${v('resumo')}</textarea></label>`,
      proposta: h`<p class="nota">A proposta é publicada como <strong>rascunho</strong> após curadoria e pode ser levada à pauta de uma reunião do conselho. Descreva a ideia em termos institucionais, sem dados pessoais nem informação proprietária.</p>
<label>Título da proposta <input name="titulo" required maxlength="200" value="${v('titulo')}"></label><label>Instituição proponente <input name="proponente" maxlength="200" value="${v('proponente')}"></label>
<label>Grupo de Trabalho relacionado <select name="gt"><option value="">—</option>${repo.listar('gts').map((g) => h`<option value="${g.id}"${seguro(g.id === v('gt') ? ' selected' : '')}>${g.nome}</option>`)}</select></label>
<label>Problema que resolve <textarea name="problema" required maxlength="2000" rows="3">${v('problema')}</textarea></label><label>Descrição <textarea name="descricao" required maxlength="3000" rows="5">${v('descricao')}</textarea></label><label>Impacto esperado <textarea name="impacto" maxlength="2000" rows="3">${v('impacto')}</textarea></label>`,
      correcao: h`<label>Página ou registro a corrigir/atualizar <input name="alvo" required maxlength="200" value="${v('alvo')}" placeholder="ex.: /reunioes/reuniao-090 ou projeto Hackathon"></label>
<label>O que deve mudar <textarea name="texto" required maxlength="3000" rows="6">${v('texto')}</textarea></label><label>Fonte pública que comprova (URL, opcional) <input type="url" name="fonte_url" maxlength="400" value="${v('fonte_url')}"></label>`,
    };
    return h`<section class="bloco"><h1>Participar</h1>
<p>Contribua com a agenda, o mapa do ecossistema, o acervo, propostas ao conselho e correções. As contribuições passam por <strong>verificação automática LGPD</strong> e por <strong>curadoria humana</strong> antes de serem publicadas. Você recebe um número de protocolo para acompanhar.</p>
<nav class="abas">${Object.keys(campos).map((t) => h`<a href="/participar?tipo=${t}"${seguro(t === tipo ? ' aria-current="page"' : '')}>${{ evento: 'Evento', instituicao: 'Instituição', documento: 'Documento público', proposta: 'Proposta', correcao: 'Correção/atualização' }[t]}</a>`)}</nav>
${erro ? h`<div class="erro" role="alert"><p>${erro}</p>${problemas.length ? h`<ul>${problemas.map((p) => h`<li>Campo <strong>${p.campo}</strong>: ${p.tipo}</li>`)}</ul>` : ''}</div>` : ''}
<form method="post" action="/participar" class="formulario"><input type="hidden" name="tipo" value="${tipo}">
${campos[tipo]}<input class="armadilha" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">${campoContato(false, 'contribuicao')}${avisoCiencia}<button class="botao">Enviar para curadoria</button></form></section>`;
  };

  get(/^\/participar$/, (req, res, ctx) => {
    const tipo = ['evento', 'instituicao', 'documento', 'proposta', 'correcao'].includes(ctx.q.get('tipo')) ? ctx.q.get('tipo') : 'evento';
    pagina(res, ctx, 'Participar', formularioParticipar(tipo));
  });

  const slugBase = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60).replace(/-$/, '');
  const slug = (s) => { const r = slugBase(s); return r.length >= 2 ? r : (r ? r + '-item' : 'item'); };
  const dtLocal = (s) => (s ? (s.length === 16 ? s + '-03:00' : s) : undefined);

  post(/^\/participar$/, async (req, res, ctx) => {
    const bloqueio = podeEnviar(ctx, 'participar', 'contribuicoes', "estado = 'pendente'");
    if (bloqueio) return erroPagina(res, ctx, 429, bloqueio);
    const c = await web.lerCorpo(req);
    const tipo = ['evento', 'instituicao', 'documento', 'proposta', 'correcao'].includes(c.tipo) ? c.tipo : 'evento';
    if (c.website) return pagina(res, ctx, 'Participar', h`<section class="bloco"><p>Recebido.</p></section>`); // armadilha anti-robô
    let dados;
    const limpar = (o) => Object.fromEntries(Object.entries(o).filter(([, x]) => x !== undefined && x !== ''));
    if (tipo === 'evento') dados = limpar({ id: `${slug(c.titulo)}-${String(c.inicio || '').slice(0, 10)}`, titulo: c.titulo, inicio: dtLocal(c.inicio), fim: dtLocal(c.fim), local: c.local, organizador: c.organizador, categoria: c.categoria, url: c.url, gratuito: c.gratuito ? true : undefined, descricao: c.descricao, fonte: 'Contribuição pública via plataforma' });
    else if (tipo === 'instituicao') dados = limpar({ id: slug(c.sigla || c.nome), nome: c.nome, sigla: c.sigla, tipo: c.tipo_instituicao, site: c.site, cidade: c.cidade, descricao: c.descricao, fonte: 'Contribuição pública via plataforma' });
    else if (tipo === 'documento') dados = limpar({ id: slug(c.titulo), titulo: c.titulo, tipo: c.tipo_documento, data: c.data, emissor: c.emissor, situacao: 'somente_link', url: c.url, resumo: c.resumo, fonte: 'Contribuição pública via plataforma' });
    else if (tipo === 'proposta') dados = limpar({ id: slug(c.titulo), titulo: c.titulo, proponente: c.proponente, gt: repo.obter('gts', c.gt) ? c.gt : undefined, problema: c.problema, descricao: c.descricao, impacto: c.impacto, situacao: 'rascunho', atualizado: new Date().toISOString().slice(0, 10), fonte: 'Contribuição pública via plataforma' });
    else dados = limpar({ alvo: c.alvo, texto: c.texto, fonte_url: c.fonte_url });
    const r = repo.registrarContribuicao({ tipo, dados, ciente: c.ciente === '1', contato: c.contato_email ? { nome: c.contato_nome, email: c.contato_email } : null });
    if (r.erro) return pagina(res, ctx, 'Participar', formularioParticipar(tipo, c, r.erro, r.problemas || []), 422);
    pagina(res, ctx, 'Contribuição recebida', h`<section class="bloco"><h1>Contribuição recebida</h1><p>Protocolo: <strong class="protocolo">${r.protocolo}</strong></p>
<p>Ela será analisada pela curadoria. Acompanhe em <a href="/protocolo?p=${r.protocolo}">Consultar protocolo</a>.</p></section>`, 201);
  });

  // ------------------------------------------------------------ suporte
  const formSuporte = (valores = {}, erro) => h`<section class="bloco"><h1>Suporte e assistência</h1>
<p>Apoio técnico para o CMCTI, a Prefeitura, os conselheiros e as organizações parceiras: dúvidas de uso, acesso de curadoria, sugestões, problemas e incidentes de segurança ou privacidade.
Não inclua dados pessoais de terceiros nem informação sigilosa na descrição (ela é mascarada automaticamente).</p>
${erro ? h`<div class="erro" role="alert"><p>${erro}</p></div>` : ''}
<form method="post" action="/suporte" class="formulario">
<label>Categoria <select name="categoria">${[['suporte', 'Suporte técnico'], ['duvida', 'Dúvida de uso'], ['acesso', 'Acesso à curadoria'], ['sugestao', 'Sugestão de melhoria'], ['incidente', 'Incidente de segurança ou privacidade']].map(([k, t]) => h`<option value="${k}"${seguro(k === valores.categoria ? ' selected' : '')}>${t}</option>`)}</select></label>
<label>Assunto <input name="assunto" required maxlength="200" value="${valores.assunto || ''}"></label>
<label>Descrição <textarea name="descricao" required maxlength="4000" rows="6">${valores.descricao || ''}</textarea></label>
<input class="armadilha" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
${campoContato(true, 'chamado')}<button class="botao">Abrir chamado</button></form>
<p>Para pedidos sobre seus dados pessoais, use <a href="/privacidade/titular">Seus direitos (LGPD)</a>.</p></section>`;

  get(/^\/suporte$/, (req, res, ctx) => pagina(res, ctx, 'Suporte', formSuporte()));
  post(/^\/suporte$/, async (req, res, ctx) => {
    const bloqueio = podeEnviar(ctx, 'suporte', 'chamados', "estado <> 'resolvido'");
    if (bloqueio) return erroPagina(res, ctx, 429, bloqueio);
    const c = await web.lerCorpo(req);
    if (c.website) return pagina(res, ctx, 'Suporte', h`<section class="bloco"><p>Recebido.</p></section>`);
    const r = repo.abrirChamado({ categoria: c.categoria, assunto: c.assunto, descricao: c.descricao, contato: { nome: c.contato_nome, email: c.contato_email } });
    if (r.erro) return pagina(res, ctx, 'Suporte', formSuporte(c, r.erro), 422);
    pagina(res, ctx, 'Chamado aberto', h`<section class="bloco"><h1>Chamado aberto</h1><p>Protocolo: <strong class="protocolo">${r.protocolo}</strong></p><p>Responderemos pelo e-mail informado. Acompanhe em <a href="/protocolo?p=${r.protocolo}">Consultar protocolo</a>.</p></section>`, 201);
  });

  get(/^\/protocolo$/, (req, res, ctx) => {
    const p = ctx.q.get('p') || '';
    const r = p ? repo.consultarProtocolo(p) : null;
    pagina(res, ctx, 'Consultar protocolo', h`<section class="bloco"><h1>Consultar protocolo</h1>
<form method="get" class="filtros"><label>Protocolo <input name="p" value="${p}" maxlength="40" required></label><button>Consultar</button></form>
${p && !r ? h`<p role="alert">Protocolo não encontrado.</p>` : ''}
${r ? h`<dl class="ficha"><dt>Protocolo</dt><dd>${p}</dd><dt>Natureza</dt><dd>${r.natureza}</dd><dt>Situação</dt><dd>${rotulo(r.estado)}</dd><dt>Aberto em</dt><dd>${fmtData(r.criado)}</dd>${r.prazo ? h`<dt>Prazo legal</dt><dd>${fmtData(r.prazo)}</dd>` : ''}${r.motivo || r.resposta ? h`<dt>Resposta</dt><dd>${r.motivo || r.resposta}</dd>` : ''}</dl>` : ''}</section>`);
  });

  // ------------------------------------------------------------ LGPD
  const comTitulo = (html) => html.replace(/^\s*<h2( id="[^"]*")?>([\s\S]*?)<\/h2>/, '<h1$1>$2</h1>');
  get(/^\/privacidade$/, (req, res, ctx) => pagina(res, ctx, 'Privacidade e LGPD', h`<section class="bloco md">${seguro(comTitulo(markdown(docLgpd('AVISO_DE_PRIVACIDADE.md'))))}</section>`));
  get(/^\/termos$/, (req, res, ctx) => pagina(res, ctx, 'Termos de uso', h`<section class="bloco md">${seguro(comTitulo(markdown(docLgpd('TERMOS_DE_USO.md'))))}</section>`));

  const formTitular = (erro) => h`<section class="bloco"><h1>Seus direitos como titular de dados (LGPD)</h1>
<p>A Lei nº 13.709/2018 (art. 18) garante a você confirmação, acesso, correção, anonimização, portabilidade, eliminação, informação sobre compartilhamento e revogação do consentimento. Respondemos em até <strong>${PRAZO_TITULAR_DIAS} dias</strong> (art. 19, II).</p>
<p class="nota">Esta plataforma guarda pouquíssimos dados pessoais: só o e-mail (e o nome, se informado) de quem envia contribuições, chamados ou pedidos, cifrados e com prazo de eliminação automática. Veja a <a href="/transparencia">transparência da plataforma</a>.</p>
${erro ? h`<div class="erro" role="alert"><p>${erro}</p></div>` : ''}
<form method="post" action="/privacidade/titular" class="formulario">
<label>Direito <select name="direito">${Object.entries(DIREITOS).map(([k, t]) => h`<option value="${k}">${t}</option>`)}</select></label>
<label>Detalhes (opcional) <textarea name="detalhes" maxlength="4000" rows="4"></textarea></label>
<input class="armadilha" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
${campoContato(true, 'titular')}<button class="botao">Enviar solicitação</button></form></section>`;
  get(/^\/privacidade\/titular$/, (req, res, ctx) => pagina(res, ctx, 'Seus direitos (LGPD)', formTitular()));
  post(/^\/privacidade\/titular$/, async (req, res, ctx) => {
    const bloqueio = podeEnviar(ctx, 'titular', 'solicitacoes_titular', 'concluido IS NULL');
    if (bloqueio) return erroPagina(res, ctx, 429, bloqueio);
    const c = await web.lerCorpo(req);
    if (c.website) return pagina(res, ctx, 'Recebido', h`<section class="bloco"><p>Recebido.</p></section>`);
    const r = repo.registrarSolicitacaoTitular({ direito: c.direito, detalhes: c.detalhes, contato: { nome: c.contato_nome, email: c.contato_email } });
    if (r.erro) return pagina(res, ctx, 'Seus direitos (LGPD)', formTitular(r.erro), 422);
    pagina(res, ctx, 'Solicitação registrada', h`<section class="bloco"><h1>Solicitação registrada</h1><p>Protocolo: <strong class="protocolo">${r.protocolo}</strong></p><p>Prazo de resposta: até ${fmtData(r.prazo)}.</p></section>`, 201);
  });

  registrarLgpd({ get, pagina, repo, cfg, raiz: RAIZ, web, docLgpd, formTitular });
  registrarGestao({ get, pagina, repo, raiz: RAIZ, web, erroPagina });
  registrarCidadao({ get, pagina, repo });

  get(/^\/transparencia$/, (req, res, ctx) => {
    const est = repo.estatisticas();
    const aud = repo.verificarAuditoria();
    pagina(res, ctx, 'Transparência da plataforma', h`<section class="bloco"><h1>Transparência da plataforma</h1>
<p>Números atualizados em tempo real sobre o tratamento de dados pessoais nesta plataforma (LGPD art. 6º, VI: princípio da transparência).</p>
<dl class="ficha"><dt>Contatos guardados (cifrados)</dt><dd>${est.contatos_guardados}</dd><dt>Contribuições aguardando curadoria</dt><dd>${est.contribuicoes_pendentes}</dd>
<dt>Chamados de suporte em aberto</dt><dd>${est.chamados_abertos}</dd><dt>Solicitações de titulares em aberto</dt><dd>${est.solicitacoes_titular_abertas}</dd>
<dt>Trilha de auditoria</dt><dd>${aud.integra ? `íntegra (${aud.registros} registros, encadeados por SHA-256)` : `QUEBRA DETECTADA no registro ${aud.quebra_em}`}</dd>
<dt>Retenção de contatos</dt><dd>contribuições ${RETENCAO_DIAS.contribuicao} dias; chamados ${RETENCAO_DIAS.chamado} dias; pedidos de titular ${Math.round(RETENCAO_DIAS.titular / 365)} anos (prova de atendimento)</dd>
<dt>Cookies</dt><dd>nenhum para visitantes; um cookie técnico de sessão só para curadores</dd><dt>Rastreadores e recursos de terceiros</dt><dd>nenhum</dd>
<dt>Versão</dt><dd>${VERSAO}</dd></dl></section>`);
  });

  // ------------------------------------------------------------ arquivos estáticos e acervo
  const TIPOS = { '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.pdf': 'application/pdf', '.png': 'image/png',
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation', '.txt': 'text/plain; charset=utf-8' };
  const servirArquivo = (res, base, rel, download) => {
    const alvo = path.resolve(base, rel);
    if (!alvo.startsWith(path.resolve(base) + path.sep) || !fs.existsSync(alvo) || !fs.statSync(alvo).isFile()) return false;
    const extra = { 'Cache-Control': 'public, max-age=3600' };
    if (download) extra['Content-Disposition'] = `inline; filename="${path.basename(alvo)}"`;
    web.enviar(res, 200, fs.readFileSync(alvo), TIPOS[path.extname(alvo).toLowerCase()] || 'application/octet-stream', extra);
    return true;
  };
  get(/^\/static\/(.+)$/, (req, res, ctx, [, rel]) => servirArquivo(res, path.join(RAIZ, 'public'), rel) || erroPagina(res, ctx, 404, 'Arquivo não encontrado.'));
  get(/^\/acervo\/(.+)$/, (req, res, ctx, [, rel]) => {
    // Só serve arquivos catalogados como publicados (defesa contra arquivo esquecido na pasta)
    const ok = repo.listar('documentos').some((d) => d.situacao === 'publicado' && d.arquivo === `acervo/${rel}`);
    if (!ok || !servirArquivo(res, path.join(RAIZ, 'acervo'), rel, true)) erroPagina(res, ctx, 404, 'Documento não encontrado no acervo.');
  });
  // RFC 9116: canal oficial para reportar vulnerabilidades (evita que relatos se percam ou virem issue pública).
  const securityTxt = () => `Contact: https://github.com/rstoi/cmcti-plataforma/security/advisories/new\nContact: ${cfg.urlPublica}/suporte\nExpires: ${new Date(Date.now() + 180 * 864e5).toISOString().slice(0, 10)}T00:00:00.000Z\nPreferred-Languages: pt, en\nPolicy: https://github.com/rstoi/cmcti-plataforma/blob/main/SECURITY.md\nCanonical: ${cfg.urlPublica}/.well-known/security.txt\n`;
  get(/^\/\.well-known\/security\.txt$/, (req, res) => web.enviar(res, 200, securityTxt(), 'text/plain; charset=utf-8'));
  get(/^\/robots\.txt$/, (req, res) => web.enviar(res, 200, 'User-agent: *\nDisallow: /admin\nAllow: /\n', 'text/plain; charset=utf-8'));

  // ------------------------------------------------------------ API
  const openapi = () => ({
    openapi: '3.1.0',
    info: { title: 'API de dados abertos do CMCTI Campinas', version: VERSAO, license: { name: 'CC BY 4.0 (dados) / MIT (código)', url: 'https://creativecommons.org/licenses/by/4.0/' } },
    servers: [{ url: cfg.urlPublica }],
    paths: Object.fromEntries([
      ...COLECOES.flatMap((c) => [
        [`/api/v1/${c}.json`, { get: { summary: ESQUEMAS[c].titulo, parameters: [{ name: 'q', in: 'query', schema: { type: 'string' } }], responses: { 200: { description: 'Lista', content: { 'application/json': { schema: { $ref: `/api/v1/esquemas/${c}` } } } } } } }],
        [`/api/v1/${c}.csv`, { get: { summary: `${ESQUEMAS[c].titulo} (CSV)`, responses: { 200: { description: 'CSV' } } } }],
        [`/api/v1/${c}/{id}`, { get: { summary: 'Registro', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Registro' }, 404: { description: 'Não encontrado' } } } }],
      ]),
      ['/api/v1/agenda.ics', { get: { summary: 'Agenda em iCalendar', responses: { 200: { description: 'text/calendar' } } } }],
      ['/api/v1/dados-abertos.json', { get: { summary: 'Todos os conjuntos', responses: { 200: { description: 'JSON' } } } }],
      ['/api/v1/skills', { get: { summary: 'Biblioteca de skills', responses: { 200: { description: 'JSON' } } } }],
      ['/api/v1/agentes.json', { get: { summary: 'Registro do squad de agentes', responses: { 200: { description: 'JSON' } } } }],
      ['/saude', { get: { summary: 'Verificação de saúde', responses: { 200: { description: 'ok' } } } }],
    ]),
  });

  get(/^\/api\/v1\/?$/, (req, res) => web.json(res, 200, {
    nome: 'API de dados abertos do CMCTI Campinas', versao: VERSAO, licenca_dados: 'CC BY 4.0', licenca_codigo: 'MIT',
    colecoes: COLECOES.map((c) => ({ colecao: c, titulo: ESQUEMAS[c].titulo, json: `/api/v1/${c}.json`, csv: `/api/v1/${c}.csv`, esquema: `/api/v1/esquemas/${c}` })),
    outros: ['/api/v1/agenda.ics', '/api/v1/dados-abertos.json', '/api/v1/datapackage.json', '/api/v1/openapi.json', '/api/v1/skills', '/api/v1/agentes.json'],
  }));
  get(/^\/api\/v1\/openapi\.json$/, (req, res) => web.json(res, 200, openapi()));
  get(/^\/api\/v1\/esquemas\/([a-z]+)$/, (req, res, ctx, [, c]) => (COLECOES.includes(c) ? web.json(res, 200, paraJsonSchema(c)) : web.json(res, 404, { erro: 'coleção desconhecida' })));
  get(/^\/api\/v1\/dados-abertos\.json$/, (req, res) => web.json(res, 200, { gerado: new Date().toISOString(), licenca: 'CC BY 4.0', ...repo.exportarTudo() }));
  get(/^\/api\/v1\/datapackage\.json$/, (req, res) => web.json(res, 200, {
    name: 'cmcti-campinas', title: 'Dados abertos do CMCTI Campinas', licenses: [{ name: 'CC-BY-4.0', path: 'https://creativecommons.org/licenses/by/4.0/' }],
    resources: COLECOES.map((c) => ({ name: c, title: ESQUEMAS[c].titulo, path: `${cfg.urlPublica}/api/v1/${c}.json`, format: 'json', mediatype: 'application/json', schema: `${cfg.urlPublica}/api/v1/esquemas/${c}` })),
  }));
  get(/^\/api\/v1\/agenda\.ics$/, (req, res) => web.enviar(res, 200, ics(repo.listar('eventos'), { dominio: new URL(cfg.urlPublica).hostname }), 'text/calendar; charset=utf-8', { 'Access-Control-Allow-Origin': '*' }));
  get(/^\/api\/v1\/skills$/, (req, res) => web.json(res, 200, skills.map((s) => ({ nome: s.nome, descricao: s.descricao, arquivos: s.arquivos, pasta: s.pasta }))));
  get(/^\/api\/v1\/([a-z]+)\.(json|csv)$/, (req, res, ctx, [, c, fmt]) => {
    const filtro = Object.fromEntries(ctx.q.entries());
    const itens = repo.listar(c, filtro);
    if (!itens) return web.json(res, 404, { erro: 'coleção desconhecida' });
    if (fmt === 'csv') return web.enviar(res, 200, csv(itens), 'text/csv; charset=utf-8', { 'Content-Disposition': `inline; filename="${c}.csv"`, 'Access-Control-Allow-Origin': '*' });
    web.json(res, 200, itens);
  });
  get(/^\/api\/v1\/([a-z]+)\/([a-z0-9-]+)$/, (req, res, ctx, [, c, id]) => {
    if (!COLECOES.includes(c)) return web.json(res, 404, { erro: 'coleção desconhecida' });
    const r = repo.obter(c, id);
    return r ? web.json(res, 200, r) : web.json(res, 404, { erro: 'não encontrado' });
  });
  get(/^\/saude$/, (req, res) => {
    try {
      db.prepare('SELECT 1').get();
      web.json(res, 200, { status: 'ok', versao: VERSAO, auditoria_integra: repo.verificarAuditoria().integra, chave_dev: cfg.chaveDev });
    } catch (e) {
      web.json(res, 503, { status: 'erro' });
    }
  });

  // ------------------------------------------------------------ curadoria (admin)
  const exigirSessao = (ctx, res) => {
    if (!ctx.sessao) { web.redirecionar(res, '/admin/entrar'); return false; }
    return true;
  };
  const conferirCsrf = (ctx, corpo) => ctx.sessao && corpo.csrf && cripto.igualSeguro(corpo.csrf, ctx.sessao.csrf);

  get(/^\/admin\/entrar$/, (req, res, ctx) => pagina(res, ctx, 'Entrar na curadoria', h`<section class="bloco estreito"><h1>Área de curadoria</h1>
<p>Acesso restrito a curadores designados pelo CMCTI. ${cfg.curadores.length ? '' : seguro('<strong>Nenhum curador configurado nesta instalação.</strong>')}</p>
<form method="post" action="/admin/entrar" class="formulario"><label>Apelido <input name="apelido" required maxlength="60" autocomplete="username"></label><label>Token de acesso <input type="password" name="token" required maxlength="200" autocomplete="current-password"></label><button class="botao">Entrar</button></form></section>`));

  post(/^\/admin\/entrar$/, async (req, res, ctx) => {
    if (!limLogin.permitir(ctx.ip, 'login')) return erroPagina(res, ctx, 429, 'Muitas tentativas. Aguarde 15 minutos.');
    const c = await web.lerCorpo(req);
    const hash = cripto.sha256(c.token || '');
    // Compara com todos os curadores, sem atalho, para o tempo não revelar se o apelido existe.
    let cur = null;
    for (const x of cfg.curadores) if (cripto.igualSeguro(x.hash, hash) & cripto.igualSeguro(x.apelido, String(c.apelido || ''))) cur = x;
    if (!cur) {
      repo.auditar(String(c.apelido || '?').slice(0, 40), 'login.falha', null, null);
      return erroPagina(res, ctx, 401, 'Apelido ou token inválido.');
    }
    repo.auditar(cur.apelido, 'login.ok', null, cur.papel);
    res.setHeader('Set-Cookie', web.cookieSessao(web.criarSessao(cfg.segredo, cur), cfg.cookieSeguro));
    web.redirecionar(res, '/admin');
  });

  post(/^\/admin\/sair$/, async (req, res, ctx) => {
    // Encerra a sessão de fato: o cookie fica inválido no servidor, mesmo se alguém o tiver copiado.
    if (ctx.sessao) { repo.revogarSessao(ctx.sessao.nonce, ctx.sessao.expira); repo.auditar(ctx.sessao.apelido, 'logout', null, null); }
    res.setHeader('Set-Cookie', web.cookieSessao('', cfg.cookieSeguro, true));
    web.redirecionar(res, '/');
  });

  get(/^\/admin$/, (req, res, ctx) => {
    if (!exigirSessao(ctx, res)) return;
    const csrf = seguro(`<input type="hidden" name="csrf" value="${esc(ctx.sessao.csrf)}">`);
    const contrib = repo.listarContribuicoes('pendente');
    const chamados = repo.listarChamados().filter((x) => x.estado !== 'resolvido');
    const titular = repo.listarSolicitacoesTitular().filter((x) => !x.concluido);
    const aud = repo.verificarAuditoria();
    pagina(res, ctx, 'Curadoria', h`<section class="bloco"><h1>Curadoria</h1><p>Conectado como <strong>${ctx.sessao.apelido}</strong> (${ctx.sessao.papel}). Auditoria: ${aud.integra ? 'íntegra' : 'QUEBRADA'}.</p>
<form method="post" action="/admin/sair">${csrf}<button class="botao secundario">Sair</button></form></section>
<section class="bloco"><h2>Contribuições pendentes (${contrib.length})</h2>${contrib.map((x) => h`<article class="cartao"><h3>${x.protocolo} · ${x.tipo}</h3><pre>${JSON.stringify(x.dados, null, 2)}</pre>
<p class="meta">Recebida em ${fmtData(x.criado)} · ${x.tem_contato ? 'com contato para retorno' : 'sem contato'}</p>
<form method="post" action="/admin/contribuicoes/${x.protocolo}" class="linha">${csrf}<input name="motivo" placeholder="Motivo / nota (publicável)" maxlength="300"><button name="acao" value="aprovar" class="botao">Aprovar e publicar</button><button name="acao" value="recusar" class="botao secundario">Recusar</button></form></article>`)}</section>
<section class="bloco"><h2>Chamados em aberto (${chamados.length})</h2>${chamados.map((x) => h`<article class="cartao"><h3>${x.protocolo} · ${x.categoria} · ${rotulo(x.estado)}</h3><p><strong>${x.assunto}</strong></p><p>${x.descricao}</p>
<form method="post" action="/admin/chamados/${x.protocolo}" class="formulario">${csrf}<label>Resposta <textarea name="resposta" rows="3">${x.resposta || ''}</textarea></label><label>Estado <select name="estado"><option value="em_andamento">Em andamento</option><option value="resolvido">Resolvido</option></select></label><button class="botao">Salvar</button></form>
<form method="post" action="/admin/contato/chamado/${x.protocolo}">${csrf}<button class="botao secundario">Ver e-mail de retorno (registrado na auditoria)</button></form></article>`)}</section>
<section class="bloco"><h2>Solicitações de titulares em aberto (${titular.length})</h2>${titular.map((x) => h`<article class="cartao${seguro(x.vencida ? ' vencida' : '')}"><h3>${x.protocolo} · ${DIREITOS[x.direito]}</h3><p>Prazo: ${fmtData(x.prazo)} ${x.vencida ? '(VENCIDO)' : ''}</p><p>${x.detalhes || ''}</p>
<form method="post" action="/admin/titular/${x.protocolo}" class="formulario">${csrf}<label>Resposta ao titular <textarea name="resposta" rows="3"></textarea></label><label>Decisão <select name="decisao"><option value="em_analise">Em análise</option><option value="atendida">Atender (executa acesso/eliminação)</option><option value="negada">Negar (fundamentar)</option></select></label><button class="botao">Registrar</button></form></article>`)}</section>
<section class="bloco"><h2>Auditoria (últimos registros)</h2><div class="tabela"><table><thead><tr><th>#</th><th>Quando</th><th>Ator</th><th>Ação</th><th>Alvo</th><th>Detalhe</th></tr></thead><tbody>${repo.listarAuditoria(50).map((a) => h`<tr><td>${a.seq}</td><td>${a.quando.replace('T', ' ').slice(0, 19)}</td><td>${a.ator}</td><td>${a.acao}</td><td>${a.alvo || ''}</td><td>${a.detalhe || ''}</td></tr>`)}</tbody></table></div>
<p><a href="/admin/exportar-contribuicoes.json">Exportar registros aprovados por contribuição (para versionar no GitHub)</a></p></section>`);
  });

  post(/^\/admin\/contribuicoes\/([A-Z0-9-]+)$/, async (req, res, ctx, [, protocolo]) => {
    if (!exigirSessao(ctx, res)) return;
    const c = await web.lerCorpo(req);
    if (!conferirCsrf(ctx, c)) return erroPagina(res, ctx, 403, 'Token CSRF inválido.');
    try {
      const r = repo.decidirContribuicao(protocolo, { aprovar: c.acao === 'aprovar', motivo: c.motivo, ator: ctx.sessao.apelido });
      if (r.erro) return erroPagina(res, ctx, 400, r.erro);
    } catch (e) {
      return erroPagina(res, ctx, 422, e.message);
    }
    web.redirecionar(res, '/admin');
  });

  post(/^\/admin\/chamados\/([A-Z0-9-]+)$/, async (req, res, ctx, [, protocolo]) => {
    if (!exigirSessao(ctx, res)) return;
    const c = await web.lerCorpo(req);
    if (!conferirCsrf(ctx, c)) return erroPagina(res, ctx, 403, 'Token CSRF inválido.');
    const r = repo.responderChamado(protocolo, { estado: c.estado, resposta: c.resposta, ator: ctx.sessao.apelido });
    if (r.erro) return erroPagina(res, ctx, 400, r.erro);
    web.redirecionar(res, '/admin');
  });

  post(/^\/admin\/contato\/chamado\/([A-Z0-9-]+)$/, async (req, res, ctx, [, protocolo]) => {
    if (!exigirSessao(ctx, res)) return;
    const c = await web.lerCorpo(req);
    if (!conferirCsrf(ctx, c)) return erroPagina(res, ctx, 403, 'Token CSRF inválido.');
    const ch = db.prepare('SELECT contato_id FROM chamados WHERE protocolo = ?').get(protocolo);
    const contato = ch && ch.contato_id ? repo.lerContato(ch.contato_id) : null;
    repo.auditar(ctx.sessao.apelido, 'contato.acesso', protocolo, 'leitura de e-mail para retorno de chamado');
    pagina(res, ctx, 'Contato', h`<section class="bloco"><h1>Contato do chamado ${protocolo}</h1>${contato ? h`<p>${contato.nome || '(sem nome)'} — ${contato.email}</p><p class="nota">Uso exclusivo para responder a este chamado. Eliminação automática em ${fmtData(contato.expira)}.</p>` : h`<p>Contato já eliminado pelo prazo de retenção.</p>`}<p><a href="/admin">Voltar</a></p></section>`);
  });

  post(/^\/admin\/titular\/([A-Z0-9-]+)$/, async (req, res, ctx, [, protocolo]) => {
    if (!exigirSessao(ctx, res)) return;
    const c = await web.lerCorpo(req);
    if (!conferirCsrf(ctx, c)) return erroPagina(res, ctx, 403, 'Token CSRF inválido.');
    if (!['em_analise', 'atendida', 'negada'].includes(c.decisao)) return erroPagina(res, ctx, 400, 'Decisão inválida.');
    const r = repo.atenderSolicitacaoTitular(protocolo, { decisao: c.decisao, resposta: c.resposta, ator: ctx.sessao.apelido });
    if (r.erro) return erroPagina(res, ctx, 400, r.erro);
    pagina(res, ctx, 'Solicitação do titular', h`<section class="bloco"><h1>Solicitação ${protocolo}: ${rotulo(c.decisao)}</h1>
${r.contato ? h`<p>Responder para: <strong>${r.contato.email}</strong></p>` : ''}${r.eliminados ? h`<p>${r.eliminados} registro(s) de contato eliminado(s).</p>` : ''}
${r.pacote ? h`<h2>Pacote de dados do titular (enviar ao titular em formato legível)</h2><pre>${JSON.stringify(r.pacote, null, 2)}</pre>` : ''}<p><a href="/admin">Voltar</a></p></section>`);
  });

  get(/^\/admin\/exportar-contribuicoes\.json$/, (req, res, ctx) => {
    if (!exigirSessao(ctx, res)) return;
    const linhas = db.prepare("SELECT colecao, dados FROM registros WHERE origem = 'contribuicao' ORDER BY colecao, id").all();
    const out = {};
    for (const l of linhas) (out[l.colecao] = out[l.colecao] || []).push(JSON.parse(l.dados));
    repo.auditar(ctx.sessao.apelido, 'exportar.contribuicoes', null, `${linhas.length} registro(s)`);
    web.json(res, 200, out, { 'Content-Disposition': 'attachment; filename="contribuicoes-aprovadas.json"', 'Access-Control-Allow-Origin': 'null' });
  });

  // ------------------------------------------------------------ despacho
  const cache = new web.MicroCache({ ttlMs: 30e3 });
  // fora do cache: curadoria, consulta de protocolo, saúde, transparência ao vivo e arquivos (já leves)
  const SEM_CACHE = /^\/(admin|protocolo|saude|transparencia|static\/|acervo\/)/;
  async function tratar(req, res) {
    const inicio = Date.now();
    web.cabecalhosSeguranca(res, { hsts: cfg.cookieSeguro });
    let url;
    try {
      // Só aceita alvo na forma de caminho ("/..."); formas absolutas, "*" e URLs malformadas são recusadas.
      if (typeof req.url !== 'string' || req.url[0] !== '/' || req.url.startsWith('//')) throw new Error('alvo');
      url = new URL(req.url, 'http://local');
    } catch {
      return web.enviar(res, 400, 'Requisição inválida.', 'text/plain; charset=utf-8', { Connection: 'close' });
    }
    const ip = cfg.confiarProxy ? String(req.headers['x-real-ip'] || req.socket.remoteAddress) : req.socket.remoteAddress;
    const ctx = { caminho: url.pathname, q: url.searchParams, ip, sessao: web.lerSessao(cfg.segredo, req, { seguro: cfg.cookieSeguro, revogada: (n) => repo.sessaoRevogada(n) }) };
    // Páginas de curadoria e qualquer página vista com sessão (carrega o token CSRF) nunca vão para cache.
    if (ctx.caminho.startsWith('/admin') || ctx.sessao) res.setHeader('Cache-Control', 'no-store');
    try {
      if (!ctx.caminho.startsWith('/static/') && !limGeral.permitir(ip)) return web.enviar(res, 429, 'Muitas requisições.', 'text/plain; charset=utf-8', { 'Retry-After': '60' });
      if (req.method === 'POST') {
        const origem = req.headers.origin;
        let hostOrigem = null;
        try { hostOrigem = origem ? new URL(origem).host : null; } catch { /* Origin malformado: tratado como estranho */ }
        // Sec-Fetch-Site é preenchido pelo próprio navegador e não pode ser forjado por uma página:
        // quando presente, só "same-origin" (e "none", digitado pelo usuário) passa. Isso cobre também o
        // Origin "null" de iframes em sandbox, que chega como cross-site. Atenção: com Referrer-Policy
        // no-referrer, o Chrome envia Origin "null" mesmo em formulários da própria origem, então "null"
        // sozinho não é motivo de recusa. Sem Sec-Fetch-Site (navegador antigo ou cliente não navegador),
        // vale a comparação de Origin.
        const site = String(req.headers['sec-fetch-site'] || '');
        const origemEstranha = origem && origem !== 'null' && hostOrigem !== req.headers.host && origem !== cfg.urlPublica;
        if (site ? !['same-origin', 'none'].includes(site) || origemEstranha : origemEstranha)
          return erroPagina(res, ctx, 403, 'Origem da requisição não permitida.');
      }
      const metodo = req.method === 'HEAD' ? 'GET' : req.method;
      // Ações de curadoria (as únicas que mudam páginas públicas) invalidam o cache; envios anônimos não,
      // para que ninguém consiga esvaziá-lo de propósito. Páginas públicas anônimas saem do cache.
      if (metodo === 'POST' && ctx.sessao) cache.limpar();
      const chaveCache = metodo === 'GET' && !ctx.sessao && !req.headers.cookie && url.search.length <= 200 && !SEM_CACHE.test(ctx.caminho) ? ctx.caminho + url.search : null;
      if (chaveCache) {
        const e = cache.obter(chaveCache);
        if (e) return web.enviar(res, 200, e.corpo, e.tipo, { ...e.extra, 'X-Cache': 'HIT' });
        res.guardarNoCache = (v) => cache.guardar(chaveCache, v);
      }
      for (const r of rotas) {
        if (r.m !== metodo) continue;
        const m = ctx.caminho.match(r.re);
        if (m) return await r.fn(req, res, ctx, m);
      }
      if (ctx.caminho.startsWith('/api/')) return web.json(res, 404, { erro: 'não encontrado' });
      return erroPagina(res, ctx, 404, 'O endereço solicitado não existe.');
    } catch (e) {
      const status = e.status || 500;
      if (status === 500) console.error(JSON.stringify({ nivel: 'erro', caminho: ctx.caminho, msg: lgpd.mascarar(e.message) }));
      if (!res.headersSent) erroPagina(res, ctx, status, status === 500 ? 'Erro interno. Abra um chamado em /suporte se persistir.' : e.message);
    } finally {
      // Log de acesso sem IP, sem query string e sem corpo (minimização).
      if (process.env.CMCTI_LOG_ACESSO === '1') res.on('finish', () => console.log(JSON.stringify({ t: new Date().toISOString(), m: req.method, p: ctx.caminho, s: res.statusCode, ms: Date.now() - inicio })));
    }
  }

  return { tratar, repo, db, cfg, resumoCarga, skills };
}

module.exports = { criarApp, configurar };
