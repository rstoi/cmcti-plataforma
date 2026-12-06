// Núcleo LGPD da plataforma CMCTI.
// Detecta dados pessoais (Lei 13.709/2018, art. 5º, I e II) e marcas de conteúdo
// proprietário/sigiloso em textos que serão PUBLICADOS. Usado pelo servidor,
// pelas skills (skills/cmcti-lgpd-verificador) e pelo CI (scripts/verificar-acervo.js).
//
// Princípio: tudo o que é publicado aqui é público e aberto. Portanto o filtro é
// conservador — na dúvida, bloqueia e pede revisão humana.

'use strict';

// Dígito verificador de CPF — reduz falsos positivos de sequências numéricas.
function cpfValido(digitos) {
  const d = digitos.replace(/\D/g, '');
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const calc = (n) => {
    let soma = 0;
    for (let i = 0; i < n; i++) soma += Number(d[i]) * (n + 1 - i);
    const r = (soma * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return calc(9) === Number(d[9]) && calc(10) === Number(d[10]);
}

// Domínios institucionais cujo e-mail genérico (ex.: contato@, secretaria@) é permitido.
// E-mails nominais (nome.sobrenome@) continuam bloqueados mesmo nesses domínios.
const PREFIXOS_INSTITUCIONAIS = [
  'contato', 'atendimento', 'secretaria', 'comunicacao', 'imprensa', 'ouvidoria',
  'faleconosco', 'info', 'informacoes', 'inovacao', 'eventos', 'diario.oficial',
  'cmcti', 'sac', 'suporte', 'dpo', 'encarregado', 'privacidade', 'lgpd', 'protocolo',
];

const REGRAS_PII = [
  {
    tipo: 'cpf',
    rotulo: 'CPF',
    re: /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g,
    valida: (m) => cpfValido(m),
  },
  {
    tipo: 'rg',
    rotulo: 'RG',
    re: /\bRG\s*(?:n[ºo°.]?\s*)?[:\-]?\s*\d{1,2}\.?\d{3}\.?\d{3}-?[\dxX]?\b/gi,
  },
  {
    tipo: 'email',
    rotulo: 'e-mail pessoal',
    re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,
    valida: (m) => !PREFIXOS_INSTITUCIONAIS.includes(m.split('@')[0].toLowerCase()),
  },
  {
    tipo: 'telefone',
    rotulo: 'telefone',
    // (19) 99999-9999, 19 99999 9999, +55 19 99999-9999, 19999999999
    re: /(?:\+?55[\s.-]?)?\(?\b[1-9]{2}\)?[\s.-]?9?\d{4}[\s.-]?\d{4}\b/g,
    valida: (m) => {
      const d = m.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
      return d.length === 10 || d.length === 11;
    },
  },
  {
    tipo: 'cartao',
    rotulo: 'número de cartão',
    re: /\b(?:\d{4}[\s-]?){3}\d{4}\b/g,
  },
  {
    tipo: 'cep_endereco_residencial',
    rotulo: 'endereço residencial',
    // Exige contexto de logradouro para não confundir com "Residência Tecnológica/Médica".
    re: /\b(?:resid[eê]ncia|residente|domiciliad[oa]|mora(?:dor[a]?)?)\b[^.\n]{0,25}?\b(?:rua|r\.|avenida|av\.|alameda|travessa|estrada|rodovia|pra[çc]a)\s[^.\n]{0,60}/gi,
  },
  {
    tipo: 'dado_sensivel',
    rotulo: 'dado pessoal sensível (art. 5º, II)',
    re: /\b(?:diagn[oó]stico (?:m[eé]dico|cl[ií]nico|de (?:c[aâ]ncer|hiv|aids|depress[aã]o|autismo|tdah|doen[çc]a))|CID[\s-]?\d+|laudo m[eé]dico|licen[çc]a m[eé]dica|religi[aã]o|filia[çc][aã]o partid[aá]ria|orienta[çc][aã]o sexual|biometria|origem racial|etnia)\b/gi,
  },
];

const REGRAS_SIGILO = [
  { tipo: 'sigilo', rotulo: 'marca de sigilo', re: /\b(?:confidencial|sigiloso|sigilosa|reservado|restrito|uso interno|n[aã]o divulgar|internal use only|confidential)\b/gi },
  { tipo: 'nda', rotulo: 'acordo de confidencialidade', re: /\b(?:NDA|acordo de (?:n[aã]o divulga[çc][aã]o|confidencialidade))\b/g },
  { tipo: 'segredo', rotulo: 'segredo de negócio/industrial', re: /\b(?:segredo (?:industrial|comercial|de neg[oó]cio)|trade secret|know[- ]how propriet[aá]rio)\b/gi },
  { tipo: 'credencial', rotulo: 'credencial/senha', re: /\b(?:senha|password|token|api[_ -]?key|chave de api)\s*[:=]\s*\S+/gi },
  { tipo: 'financeiro', rotulo: 'dado bancário', re: /\b(?:ag[eê]ncia|conta corrente|c\/c|pix)\s*[:nº°]*\s*\d[\d.-]{3,}/gi },
];

function aplicar(regras, texto) {
  const achados = [];
  if (!texto) return achados;
  for (const r of regras) {
    r.re.lastIndex = 0;
    let m;
    while ((m = r.re.exec(texto)) !== null) {
      const trecho = m[0];
      if (r.valida && !r.valida(trecho)) continue;
      achados.push({ tipo: r.tipo, rotulo: r.rotulo, trecho, posicao: m.index });
      if (achados.length > 200) return achados;
    }
  }
  return achados;
}

/** Verifica um texto destinado a publicação. */
function verificarTexto(texto) {
  const t = String(texto || '');
  const pessoais = aplicar(REGRAS_PII, t);
  const sigilo = aplicar(REGRAS_SIGILO, t);
  return {
    ok: pessoais.length === 0 && sigilo.length === 0,
    pessoais,
    sigilo,
  };
}

/** Verifica todos os campos string de um objeto (raso + arrays de strings). */
function verificarObjeto(obj, camposIgnorados = []) {
  const problemas = [];
  for (const [campo, valor] of Object.entries(obj || {})) {
    if (camposIgnorados.includes(campo)) continue;
    const valores = Array.isArray(valor) ? valor : [valor];
    for (const v of valores) {
      if (typeof v !== 'string') continue;
      const r = verificarTexto(v);
      for (const a of [...r.pessoais, ...r.sigilo]) problemas.push({ campo, ...a });
    }
  }
  return { ok: problemas.length === 0, problemas };
}

/** Mascara dados pessoais (para logs e pré-visualização — nunca para "liberar" publicação). */
function mascarar(texto) {
  let t = String(texto || '');
  for (const r of REGRAS_PII) {
    t = t.replace(r.re, (m) => (r.valida && !r.valida(m) ? m : `[${r.rotulo} removido]`));
  }
  return t;
}

/** Mensagem amigável explicando por que o envio foi bloqueado. */
function explicar(problemas) {
  const tipos = [...new Set(problemas.map((p) => p.rotulo))];
  return (
    'O conteúdo não pode ser publicado porque parece conter: ' + tipos.join(', ') +
    '. Esta plataforma é pública e aberta: retire dados pessoais e informações proprietárias, ' +
    'sigilosas ou protegidas e envie novamente.'
  );
}

module.exports = { verificarTexto, verificarObjeto, mascarar, explicar, cpfValido, REGRAS_PII, REGRAS_SIGILO };
