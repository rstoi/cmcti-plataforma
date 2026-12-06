'use strict';
// Índice de fontes sobre os dados abertos do CMCTI: busca por termos e links da plataforma.
// Usado pela skill cmcti-fontes, pelos agentes do squad e pelo assistente do cidadão (/perguntar).

const normal = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const dataBr = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '');

// Palavras que não ajudam a achar fonte (perguntas em linguagem natural).
const VAZIAS = new Set(('a o as os um uma uns umas de da do das dos em na no nas nos por para pra pelo pela com sem sob sobre e ou que qual quais quando onde ' +
  'como quem cujo é foi são ser estar está estão tem têm há houve vai vão me te se lhe nos meu minha seu sua isso isto esse essa este esta aquele aquela ' +
  'cmcti conselho campinas o que quero saber gostaria favor informar existe existem algum alguma ao aos à às mais menos muito já não sim').split(' ').map(normal));

const LINK = {
  reuniao: (x) => `/reunioes/${x.id}`,
  documento: (x) => `/documentos/${x.id}`,
  deliberacao: (x) => `/deliberacoes#${x.id}`,
  projeto: (x) => `/pecti#${x.id}`,
  proposta: (x) => `/propostas/${x.id}`,
  evento: (x) => `/agenda#${x.id}`,
  instituicao: (x) => `/ecossistema#${x.id}`,
  gt: (x) => `/pecti#${x.id}`,
};
const ROTULO = { reuniao: 'Reunião', documento: 'Documento', deliberacao: 'Deliberação', projeto: 'Projeto', proposta: 'Proposta', evento: 'Evento', instituicao: 'Instituição', gt: 'Grupo de Trabalho' };

function indexar(dados) {
  const reunioes = dados.reunioes || [];
  const dataReuniao = new Map(reunioes.map((r) => [r.id, r.data]));
  const itens = [
    ...reunioes.map((x) => ({ tipo: 'reuniao', x, titulo: x.titulo, data: x.data, texto: [x.titulo, x.local, ...(x.pauta || []), x.observacoes] })),
    ...(dados.documentos || []).map((x) => ({ tipo: 'documento', x, titulo: x.titulo, data: x.data, texto: [x.titulo, x.emissor, x.resumo] })),
    ...(dados.deliberacoes || []).map((x) => ({ tipo: 'deliberacao', x, titulo: x.titulo, data: dataReuniao.get(x.reuniao), texto: [x.titulo, x.descricao, x.resultado, x.responsavel] })),
    ...(dados.projetos || []).map((x) => ({ tipo: 'projeto', x, titulo: x.titulo, data: x.atualizado, texto: [x.titulo, x.descricao, x.problema, ...(x.marcos || [])] })),
    ...(dados.propostas || []).map((x) => ({ tipo: 'proposta', x, titulo: x.titulo, data: undefined, texto: [x.titulo, x.problema, x.descricao] })),
    ...(dados.gts || []).map((x) => ({ tipo: 'gt', x, titulo: `GT ${x.nome}`, data: undefined, texto: [x.nome, x.objetivo, ...(x.escopo || [])] })),
    ...(dados.eventos || []).map((x) => ({ tipo: 'evento', x, titulo: x.titulo, data: x.inicio && x.inicio.slice(0, 10), texto: [x.titulo, x.organizador, x.local, x.descricao] })),
    ...(dados.instituicoes || []).map((x) => ({ tipo: 'instituicao', x, titulo: x.sigla && x.sigla !== x.nome ? `${x.nome} (${x.sigla})` : x.nome, data: undefined, texto: [x.nome, x.sigla, x.descricao] })),
  ];
  for (const it of itens) { it.n = normal(it.texto.filter(Boolean).join(' ')); it.nt = normal(it.titulo); it.link = LINK[it.tipo](it.x); it.rotulo = ROTULO[it.tipo]; }
  return { itens, porId: new Map(itens.map((i) => [i.x.id, i])) };
}

function termosDe(consulta) {
  return [...new Set(normal(consulta).split(/[^a-z0-9ªº]+/).filter((t) => t.length > 1 && !VAZIAS.has(t)))].slice(0, 12);
}

// Retorna itens que têm todos os termos; se nenhum tiver todos, os que têm mais termos (busca tolerante, para perguntas).
function buscar(indice, consulta, { limite = 10, tipos, tolerante = false } = {}) {
  const termos = Array.isArray(consulta) ? consulta.map(normal) : termosDe(consulta);
  if (!termos.length) return { termos, itens: [] };
  const casa = (texto, t) => (/^\d+$/.test(t) ? new RegExp(`(^|[^0-9])${t}([^0-9]|$)`).test(texto) : texto.includes(t));
  const pontuados = indice.itens
    .filter((i) => !tipos || tipos.includes(i.tipo))
    .map((i) => {
      const hits = termos.filter((t) => casa(i.n, t));
      // pergunta por "ata", "lei", "plano"… favorece o documento desse tipo
      const doTipo = i.tipo === 'documento' && termos.includes(normal(i.x.tipo)) ? 2 : 0;
      return { i, hits: hits.length, nota: hits.length * 2 + termos.filter((t) => casa(i.nt, t)).length + doTipo };
    })
    .filter((p) => p.hits > 0);
  const maximo = Math.max(0, ...pontuados.map((p) => p.hits));
  // tolerante: basta metade dos termos (no mínimo 2 quando a consulta tem 2 ou mais)
  const exigido = tolerante ? Math.max(Math.min(2, termos.length), Math.min(maximo, Math.ceil(termos.length / 2))) : termos.length;
  const itens = pontuados
    .filter((p) => p.hits >= exigido)
    .sort((a, b) => b.nota - a.nota || String(b.i.data || '').localeCompare(String(a.i.data || '')))
    .slice(0, limite)
    .map((p) => p.i);
  return { termos, itens, completo: maximo === termos.length };
}

// Trecho do texto em torno do primeiro termo encontrado (para mostrar a evidência).
function trecho(item, termos, tam = 220) {
  const bruto = item.texto.filter(Boolean).join(' · ');
  const n = normal(bruto);
  let pos = -1;
  for (const t of termos) { const p = n.indexOf(t); if (p >= 0 && (pos < 0 || p < pos)) pos = p; }
  if (pos < 0) return bruto.slice(0, tam);
  const ini = Math.max(0, pos - 60);
  return (ini > 0 ? '…' : '') + bruto.slice(ini, ini + tam).trim() + (ini + tam < bruto.length ? '…' : '');
}

// Confere referências de um texto (reuniões, datas, atos, identificadores, números) contra os dados abertos.
function verificarTexto(indice, dados, texto) {
  const reunioes = dados.reunioes || [];
  const documentos = dados.documentos || [];
  const frases = String(texto).split(/(?<=[.!?;])\s+|\n+/).filter((f) => f.trim());
  const ok = []; const erros = []; const avisos = [];

  for (const f of frases) {
    // 1. reuniões citadas por número ("91ª reunião", "ata da 84ª")
    for (const m of f.matchAll(/\b(\d{1,3})\s*[ªºa]\s*(?:reuni[aã]o|ro\b)/gi)) {
      const n = Number(m[1]);
      const r = reunioes.find((x) => x.numero === n);
      if (!r) { erros.push(`${n}ª reunião não consta em data/reunioes.json: “${f.trim().slice(0, 90)}”`); continue; }
      // só a data logo depois da menção ("91ª reunião, em 04/12/2026", "84ª reunião (27/03/2026)") é da reunião
      const depois = f.slice(m.index + m[0].length, m.index + m[0].length + 60);
      const dm = depois.match(/^\s*(?:ordin[aá]ria|extraordin[aá]ria)?\s*(?:do CMCTI)?\s*[,(–-]?\s*(?:realizada |ocorrida |que ocorreu |ocorreu |foi realizada |aconteceu )?(?:em |de |no dia |dia )?(\d{2})\/(\d{2})\/(\d{4})/i);
      const datas = dm ? [`${dm[3]}-${dm[2]}-${dm[1]}`] : [];
      if (datas.length && !datas.includes(r.data)) erros.push(`data divergente para a ${n}ª reunião: o texto diz ${datas.map(dataBr).join(', ')}, a fonte diz ${dataBr(r.data)} (${LINK.reuniao(r)})`);
      else ok.push(`${n}ª reunião (${dataBr(r.data)}) — ${LINK.reuniao(r)}`);
      if (/\bata\b/i.test(f)) {
        const ata = documentos.find((d) => d.tipo === 'ata' && (r.documentos || []).includes(d.id));
        if (!ata) avisos.push(`ata da ${n}ª reunião não está no acervo (lacuna registrada); cite a fonte usada`);
        else if (ata.situacao === 'nao_publicado') avisos.push(`ata da ${n}ª reunião registrada como não publicada: ${LINK.documento(ata)}`);
      }
    }
    // 2. atos normativos
    for (const m of f.matchAll(/\b(Lei(?: Municipal| Complementar)?|Decreto|Portaria)\s+n?[ºo°.]*\s*([\d.]+)\s*\/\s*(\d{4})/gi)) {
      const num = m[2].replace(/\./g, '');
      const d = documentos.find((x) => normal(x.titulo).replace(/\./g, '').includes(`${num}/${m[3]}`));
      if (d) ok.push(`${m[1]} nº ${m[2]}/${m[3]} — ${LINK.documento(d)}`);
      else avisos.push(`${m[1]} nº ${m[2]}/${m[3]} não está no catálogo de documentos; inclua o link oficial`);
    }
    // 3. identificadores dos dados abertos citados no texto (ex.: e091-consolidar-planos, ata-089)
    for (const m of f.matchAll(/\b([a-z]{1,9}\d{0,3}-[a-z0-9-]{2,})\b/g)) {
      if (!/\d/.test(m[1]) && !indice.porId.has(m[1])) continue;
      const t = indice.porId.get(m[1]);
      if (t) ok.push(`${m[1]} — ${t.link}`);
      else if (/^(ata|reuniao|d|e|i)\d{3}/.test(m[1]) || /^(ata|reuniao)-\d+/.test(m[1])) erros.push(`identificador inexistente nos dados abertos: ${m[1]}`);
    }
    // 4. números sem fonte (porcentagens, valores, quantidades) em frase sem link nem referência
    const temRef = /https?:\/\/|\/(reunioes|documentos|deliberacoes|pecti|propostas|agenda|ecossistema)\b|\bfonte\b|\b\d{1,3}\s*[ªº]\s*reuni/i.test(f);
    if (!temRef && /(\d+(?:[.,]\d+)?\s*%|R\$\s*\d|\b\d{2,}(?:[.,]\d+)?\s*(?:mil|milh[oõ]es|bilh[oõ]es|instituições|empresas|projetos|conselheiros|pessoas)\b)/i.test(f)) {
      avisos.push(`número sem fonte: “${f.trim().slice(0, 90)}”`);
    }
  }
  const uniq = (a) => [...new Set(a)];
  return { confirmadas: uniq(ok), erros: uniq(erros), avisos: uniq(avisos) };

}

module.exports = { verificarTexto, indexar, buscar, trecho, termosDe, normal, dataBr, LINK, ROTULO };
