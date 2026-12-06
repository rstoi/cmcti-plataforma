// Renderização HTML no servidor (sem framework, sem recursos de terceiros).
'use strict';

const esc = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Template tag: escapa interpolações, exceto valores marcados com seguro(). */
class Seguro { constructor(s) { this.s = s; } toString() { return this.s; } }
const seguro = (s) => new Seguro(String(s));
function h(partes, ...vals) {
  let out = '';
  partes.forEach((p, i) => {
    out += p;
    if (i < vals.length) {
      const v = vals[i];
      if (Array.isArray(v)) out += v.map((x) => (x instanceof Seguro ? x.s : esc(x))).join('');
      else out += v instanceof Seguro ? v.s : esc(v);
    }
  });
  return seguro(out);
}

// Muda a cada alteração do CSS ou do JS, para o navegador não usar cópia antiga em cache.
const VERSAO_CSS = (() => {
  const hash = require('node:crypto').createHash('sha256');
  for (const f of ['estilo.css', 'menu.js']) {
    try { hash.update(require('node:fs').readFileSync(require('node:path').join(__dirname, '../../public', f))); } catch { /* cópia isolada sem public/ */ }
  }
  return hash.digest('hex').slice(0, 10);
})();

const MENU = [
  ['/', 'Início'],
  ['/sobre', 'O CMCTI'],
  ['/painel', 'Painel'],
  ['/reunioes', 'Reuniões'],
  ['/documentos', 'Documentos'],
  ['/pecti', 'PECTI e GTs'],
  ['/agenda', 'Agenda'],
  ['/ecossistema', 'Ecossistema'],
  ['/memoria', 'Memória'],
  ['/dados', 'Dados abertos'],
  ['/agentes', 'Agentes'],
  ['/perguntar', 'Perguntar'],
  ['/participar', 'Participar'],
  ['/suporte', 'Suporte'],
  ['/lgpd', 'LGPD'],
  ['/busca', 'Buscar', 'so-celular'],
];

function layout({ titulo, conteudo, caminho = '/', descricao, csrf }) {
  const nav = MENU.map(([href, rotulo, classe]) =>
    h`<a href="${href}"${seguro(classe ? ` class="${classe}"` : '')}${seguro(caminho === href || (href !== '/' && caminho.startsWith(href)) ? ' aria-current="page"' : '')}>${rotulo}</a>`
  );
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(titulo)} · CMCTI Campinas — plataforma aberta</title>
<meta name="description" content="${esc(descricao || 'Plataforma aberta do Conselho Municipal de Ciência, Tecnologia e Inovação de Campinas: reuniões, atas, PECTI, agenda e dados abertos.')}">
<link rel="stylesheet" href="/static/estilo.css?v=${VERSAO_CSS}">
<meta name="theme-color" content="#121424">
<meta property="og:image" content="/static/cmcti-logo.png">
<link rel="apple-touch-icon" href="/static/cmcti-logo.png">
<link rel="icon" href="/static/icone.svg" type="image/svg+xml">
<script src="/static/menu.js?v=${VERSAO_CSS}"></script>
${csrf ? `<meta name="csrf" content="${esc(csrf)}">` : ''}
</head>
<body>
<a class="pular" href="#conteudo">Pular para o conteúdo</a>
<header class="topo">
  <div class="topo-interno">
    <a class="marca" href="/"><img class="marca-logo" src="/static/cmcti-assinatura.png" alt="CMCTI Campinas" width="200" height="70"><span class="marca-texto">Conselho Municipal de Ciência, Tecnologia e Inovação<small>Prefeitura de Campinas · protótipo de uso interno</small></span></a>
    <form class="busca-topo" method="get" action="/busca" role="search"><label for="busca-topo" class="so-leitor">Buscar na plataforma</label><input id="busca-topo" type="search" name="q" maxlength="100" placeholder="Buscar"></form>
    <button class="abre-menu" type="button" aria-expanded="false" aria-controls="menu-principal">Menu</button>
  </div>
  <nav class="menu" id="menu-principal" aria-label="Principal"><div class="menu-interno">${nav.join('')}</div></nav>
</header>
<div class="aviso-publico" role="note"><div>
  <strong>Plataforma pública e aberta.</strong> Tudo o que é publicado aqui fica disponível para qualquer pessoa, sob licença aberta.
  <strong>Não envie</strong> dados pessoais nem informações proprietárias, sigilosas ou protegidas.
  <a href="/privacidade">Saiba mais</a>
</div></div>
<main id="conteudo">
${conteudo}
</main>
<footer class="rodape">
  <div>
    <p class="assinaturas"><img src="/static/cmcti-assinatura.png" alt="CMCTI Campinas" width="200" height="70"><a href="https://portal.campinas.sp.gov.br/" title="Portal da Prefeitura de Campinas"><img src="/static/pmc-smdeti.png" alt="Secretaria de Desenvolvimento Econômico, Tecnologia e Inovação · Prefeitura de Campinas" width="300" height="53"></a></p>
    <p><strong>Conselho Municipal de Ciência, Tecnologia e Inovação de Campinas</strong>. Protótipo de uso interno do CMCTI, com acesso aberto, desenvolvido pela Baita Aceleradora como contribuição ao conselho. Não é o portal oficial da Prefeitura Municipal de Campinas.</p>
    <p>Código sob licença <a href="https://opensource.org/license/mit">MIT</a>. Dados e textos sob <a href="https://creativecommons.org/licenses/by/4.0/deed.pt-br">CC BY 4.0</a>. Atos oficiais são de domínio público.
    Código-fonte: <a href="https://github.com/rstoi/cmcti-plataforma">github.com/rstoi/cmcti-plataforma</a></p>
  </div>
  <nav aria-label="Institucional">
    <a href="/lgpd">Central LGPD</a>
    <a href="/documentacao">Documentação e versões</a>
    <a href="/agentes">Squad de agentes</a>
    <a href="/privacidade">Aviso de privacidade</a>
    <a href="/privacidade/titular">Seus direitos (LGPD)</a>
    <a href="/termos">Termos de uso</a>
    <a href="/protocolo">Consultar protocolo</a>
    <a href="/transparencia">Transparência da plataforma</a>
    <a href="/admin">Área de curadoria</a>
  </nav>
</footer>
</body>
</html>`;
}

const fmtData = (iso) => {
  if (!iso) return '';
  const [a, m, d] = String(iso).slice(0, 10).split('-');
  return `${d}/${m}/${a}`;
};
const fmtHora = (iso) => (String(iso).length > 10 ? String(iso).slice(11, 16) : '');

const ROTULOS = {
  ordinaria: 'Ordinária', extraordinaria: 'Extraordinária', workshop: 'Workshop', posse: 'Posse', gt: 'GT', outra: 'Outra',
  prevista: 'Prevista', realizada: 'Realizada', cancelada: 'Cancelada', adiada: 'Adiada',
  publicado: 'Arquivo no acervo', somente_link: 'Link para fonte oficial', nao_publicado: 'Não publicado',
  ata: 'Ata', pauta: 'Pauta', plano: 'Plano', apresentacao: 'Apresentação', convite: 'Convite', oficio: 'Ofício', lei: 'Lei',
  decreto: 'Decreto/Portaria', regimento: 'Regimento', relatorio: 'Relatório', formulario: 'Formulário', noticia: 'Notícia', outro: 'Outro',
  cmcti: 'CMCTI', ecossistema: 'Ecossistema', ciw: 'Campinas Innovation Week', eli: 'Programa ELI', capacitacao: 'Capacitação', pmc: 'Prefeitura',
  orgao_publico: 'Órgão público', empresa_publica: 'Empresa pública', ict: 'ICT / pesquisa', universidade: 'Universidade', ensino_tecnico: 'Ensino técnico',
  empresa: 'Empresa', startup: 'Startup', hub: 'Hub de inovação', parque_tecnologico: 'Parque tecnológico', incubadora: 'Incubadora',
  aceleradora: 'Aceleradora', associacao: 'Associação', sindicato: 'Sindicato', fomento: 'Fomento',
  poder_publico: 'Poder público', ict_pesquisa: 'ICTs', ensino: 'Ensino', empresarial: 'Empresarial', sociedade_civil: 'Sociedade civil', convidado: 'Convidado especial',
  proposto: 'Proposto', em_estruturacao: 'Em estruturação', em_execucao: 'Em execução', concluido: 'Concluído', suspenso: 'Suspenso',
  pendente: 'Pendente', aprovada: 'Aprovada', recusada: 'Recusada', aberto: 'Aberto', em_andamento: 'Em andamento', resolvido: 'Resolvido',
  rascunho: 'Rascunho', em_discussao: 'Em discussão', revisada: 'Revisada', arquivada: 'Arquivada', concluida: 'Concluído', a_confirmar: 'A confirmar', atrasada: 'Atrasado',
  deliberacao: 'Deliberação', encaminhamento: 'Encaminhamento', informe: 'Informe', aprovada_unanimidade: 'Aprovada por unanimidade', registrada: 'Registrada', proposta: 'Proposta',
  recebida: 'Recebida', em_analise: 'Em análise', atendida: 'Atendida', negada: 'Negada',
};
const rotulo = (v) => ROTULOS[v] || v;

module.exports = { esc, h, seguro, layout, fmtData, fmtHora, rotulo, MENU };
