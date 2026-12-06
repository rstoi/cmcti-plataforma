// Esquemas das coleções de dados abertos. Fonte única: daqui saem a validação
// do servidor, a validação do CI e os arquivos JSON Schema em data/schemas/.
'use strict';

const TIPOS_INSTITUICAO = [
  'orgao_publico', 'empresa_publica', 'ict', 'universidade', 'ensino_tecnico', 'empresa',
  'startup', 'hub', 'parque_tecnologico', 'incubadora', 'aceleradora', 'associacao',
  'sindicato', 'fomento', 'outro',
];
const SEGMENTOS = ['poder_publico', 'ict_pesquisa', 'ensino', 'empresarial', 'sociedade_civil', 'convidado'];
const TIPOS_DOC = ['ata', 'pauta', 'plano', 'apresentacao', 'convite', 'oficio', 'lei', 'decreto', 'regimento', 'relatorio', 'formulario', 'noticia', 'outro'];
const SITUACAO_PUB = ['publicado', 'somente_link', 'nao_publicado'];
const CATEGORIAS_EVENTO = ['cmcti', 'gt', 'ecossistema', 'ciw', 'eli', 'capacitacao', 'pmc'];

const SITUACAO_ENC = ['pendente', 'em_andamento', 'concluida', 'a_confirmar', 'nao_se_aplica'];
const SITUACAO_PROPOSTA = ['rascunho', 'em_discussao', 'revisada', 'aprovada', 'arquivada'];

const ID = { tipo: 'string', padrao: '^[a-z0-9][a-z0-9-]{1,80}$', obrigatorio: true };
const DATA = { tipo: 'string', padrao: '^\\d{4}-\\d{2}-\\d{2}$' };
const DATAHORA = { tipo: 'string', padrao: '^\\d{4}-\\d{2}-\\d{2}(T\\d{2}:\\d{2}(:\\d{2})?([+-]\\d{2}:\\d{2}|Z)?)?$' };
const URL = { tipo: 'string', padrao: '^https?://[^\\s]+$' };
const TEXTO = (max = 2000) => ({ tipo: 'string', max });
const LISTA = (max = 500) => ({ tipo: 'array', itens: { tipo: 'string', max } });

const ESQUEMAS = {
  instituicoes: {
    titulo: 'Instituições do ecossistema de inovação de Campinas',
    campos: {
      id: ID,
      nome: { ...TEXTO(200), obrigatorio: true },
      sigla: TEXTO(40),
      tipo: { tipo: 'string', enum: TIPOS_INSTITUICAO, obrigatorio: true },
      segmento_cmcti: { tipo: 'string', enum: SEGMENTOS },
      membro_cmcti: { tipo: 'boolean' },
      site: URL,
      cidade: TEXTO(80),
      descricao: TEXTO(1000),
      fonte: TEXTO(300),
    },
  },
  reunioes: {
    titulo: 'Reuniões do CMCTI',
    campos: {
      id: ID,
      numero: { tipo: 'integer' },
      tipo: { tipo: 'string', enum: ['ordinaria', 'extraordinaria', 'workshop', 'posse', 'gt', 'outra'], obrigatorio: true },
      titulo: { ...TEXTO(200), obrigatorio: true },
      data: { ...DATA, obrigatorio: true },
      hora: { tipo: 'string', padrao: '^\\d{2}:\\d{2}$' },
      local: TEXTO(200),
      endereco: TEXTO(200),
      anfitria: TEXTO(80),
      situacao: { tipo: 'string', enum: ['prevista', 'realizada', 'cancelada', 'adiada'], obrigatorio: true },
      pauta: LISTA(300),
      encaminhamentos: LISTA(500),
      documentos: LISTA(100),
      observacoes: TEXTO(1000),
      fonte: TEXTO(300),
    },
  },
  documentos: {
    titulo: 'Acervo de documentos públicos do CMCTI',
    campos: {
      id: ID,
      titulo: { ...TEXTO(250), obrigatorio: true },
      tipo: { tipo: 'string', enum: TIPOS_DOC, obrigatorio: true },
      data: DATA,
      emissor: TEXTO(200),
      reuniao: TEXTO(80),
      situacao: { tipo: 'string', enum: SITUACAO_PUB, obrigatorio: true },
      arquivo: { tipo: 'string', padrao: '^acervo/[A-Za-z0-9._/-]+$' },
      url: URL,
      sha256: { tipo: 'string', padrao: '^[0-9a-f]{64}$' },
      licenca: TEXTO(200),
      resumo: TEXTO(2000),
      motivo: TEXTO(500),
      fonte: TEXTO(300),
      // Contatos institucionais (ex.: PABX de órgão público) conferidos pela curadoria e liberados neste documento.
      lgpd_permitidos: LISTA(80),
    },
  },
  eventos: {
    titulo: 'Agenda do ecossistema de CT&I de Campinas',
    campos: {
      id: ID,
      titulo: { ...TEXTO(200), obrigatorio: true },
      inicio: { ...DATAHORA, obrigatorio: true },
      fim: DATAHORA,
      local: TEXTO(250),
      organizador: TEXTO(200),
      categoria: { tipo: 'string', enum: CATEGORIAS_EVENTO, obrigatorio: true },
      url: URL,
      gratuito: { tipo: 'boolean' },
      descricao: TEXTO(2000),
      fonte: TEXTO(300),
    },
  },
  gts: {
    titulo: 'Grupos de Trabalho do CMCTI (objetivos específicos do PECTI 2026-2028)',
    campos: {
      id: ID,
      nome: { ...TEXTO(120), obrigatorio: true },
      objetivo: TEXTO(1000),
      escopo: LISTA(300),
      situacao: { tipo: 'string', enum: ['ativo', 'inativo', 'concluido'] },
      fonte: TEXTO(300),
    },
  },
  projetos: {
    titulo: 'Projetos estratégicos do PECTI 2026-2028',
    campos: {
      id: ID,
      gt: { ...TEXTO(80), obrigatorio: true },
      titulo: { ...TEXTO(200), obrigatorio: true },
      problema: TEXTO(2000),
      publico: TEXTO(500),
      descricao: TEXTO(3000),
      recursos: TEXTO(1000),
      indicadores: LISTA(300),
      marcos: LISTA(300),
      situacao: { tipo: 'string', enum: ['proposto', 'em_estruturacao', 'em_execucao', 'concluido', 'suspenso'], obrigatorio: true },
      atualizado: DATA,
      fonte: TEXTO(300),
    },
  },
  deliberacoes: {
    titulo: 'Deliberações, informes e encaminhamentos das reuniões do CMCTI',
    campos: {
      id: ID,
      reuniao: { ...TEXTO(80), obrigatorio: true },
      tipo: { tipo: 'string', enum: ['deliberacao', 'encaminhamento', 'informe'], obrigatorio: true },
      titulo: { ...TEXTO(250), obrigatorio: true },
      descricao: TEXTO(2000),
      resultado: { tipo: 'string', enum: ['aprovada_unanimidade', 'aprovada', 'rejeitada', 'registrada'] },
      responsavel: TEXTO(200),
      prazo: DATA,
      situacao: { tipo: 'string', enum: SITUACAO_ENC, obrigatorio: true },
      projeto: TEXTO(80),
      proposta: TEXTO(80),
      atualizado: DATA,
      fonte: TEXTO(300),
    },
  },
  propostas: {
    titulo: 'Propostas apresentadas ao CMCTI (fluxo rascunho → em discussão → revisada → aprovada → arquivada)',
    campos: {
      id: ID,
      titulo: { ...TEXTO(200), obrigatorio: true },
      proponente: TEXTO(200),
      gt: TEXTO(80),
      projeto: TEXTO(80),
      reuniao: TEXTO(80),
      problema: TEXTO(2000),
      descricao: TEXTO(3000),
      impacto: TEXTO(2000),
      situacao: { tipo: 'string', enum: SITUACAO_PROPOSTA, obrigatorio: true },
      historico: LISTA(300),
      atualizado: DATA,
      fonte: TEXTO(300),
    },
  },
};

function validarCampo(nome, regra, valor, erros) {
  if (valor === undefined || valor === null || valor === '') {
    if (regra.obrigatorio) erros.push(`${nome}: obrigatório`);
    return;
  }
  switch (regra.tipo) {
    case 'string':
      if (typeof valor !== 'string') return erros.push(`${nome}: deve ser texto`);
      if (regra.max && valor.length > regra.max) erros.push(`${nome}: máximo de ${regra.max} caracteres`);
      if (regra.enum && !regra.enum.includes(valor)) erros.push(`${nome}: valor inválido (${regra.enum.join(', ')})`);
      if (regra.padrao && !new RegExp(regra.padrao).test(valor)) erros.push(`${nome}: formato inválido`);
      break;
    case 'integer':
      if (!Number.isInteger(valor)) erros.push(`${nome}: deve ser inteiro`);
      break;
    case 'boolean':
      if (typeof valor !== 'boolean') erros.push(`${nome}: deve ser verdadeiro/falso`);
      break;
    case 'array':
      if (!Array.isArray(valor)) return erros.push(`${nome}: deve ser lista`);
      valor.forEach((v, i) => validarCampo(`${nome}[${i}]`, regra.itens, v, erros));
      break;
    default:
      break;
  }
}

function validar(colecao, obj) {
  const esq = ESQUEMAS[colecao];
  if (!esq) return [`coleção desconhecida: ${colecao}`];
  const erros = [];
  if (!obj || typeof obj !== 'object') return ['registro inválido'];
  for (const k of Object.keys(obj)) if (!esq.campos[k]) erros.push(`${k}: campo não previsto no esquema`);
  for (const [nome, regra] of Object.entries(esq.campos)) validarCampo(nome, regra, obj[nome], erros);
  return erros;
}

function paraJsonSchema(colecao) {
  const esq = ESQUEMAS[colecao];
  const conv = (r) => {
    const s = {};
    if (r.tipo === 'integer') s.type = 'integer';
    else if (r.tipo === 'array') { s.type = 'array'; s.items = conv(r.itens); }
    else s.type = r.tipo;
    if (r.enum) s.enum = r.enum;
    if (r.padrao) s.pattern = r.padrao;
    if (r.max) s.maxLength = r.max;
    return s;
  };
  const props = {};
  const req = [];
  for (const [n, r] of Object.entries(esq.campos)) {
    props[n] = conv(r);
    if (r.obrigatorio) req.push(n);
  }
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: `https://github.com/rstoi/cmcti-plataforma/data/schemas/${colecao}.schema.json`,
    title: esq.titulo,
    type: 'array',
    items: { type: 'object', additionalProperties: false, required: req, properties: props },
  };
}

module.exports = { ESQUEMAS, validar, paraJsonSchema, COLECOES: Object.keys(ESQUEMAS), TIPOS_INSTITUICAO, SEGMENTOS, TIPOS_DOC, CATEGORIAS_EVENTO, SITUACAO_ENC, SITUACAO_PROPOSTA };
