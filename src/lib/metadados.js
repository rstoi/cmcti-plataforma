// Sanitização de metadados de documentos antes da publicação no acervo aberto.
// Metadados de arquivos (autor, editor, título interno) frequentemente carregam
// dados pessoais — ex.: CPF ou nome de servidor no campo "Author" de PDFs/DOCX.
// PDF: apagamento no lugar (mesmo comprimento, preserva a tabela xref).
// DOCX/XLSX/PPTX: reescrita do pacote ZIP com docProps limpos e autores de revisões removidos.
'use strict';
const zlib = require('node:zlib');
const zip = require('./zip');
const lgpd = require('./lgpd');

const CHAVES_INFO = ['Author', 'Creator', 'Producer', 'Title', 'Subject', 'Keywords'];

function apagarStringPdf(s, ini) {
  // s[ini] é '(' ou '<'. Retorna o índice após o fim da string e a lista de posições apagadas.
  const out = [];
  if (s[ini] === '(') {
    let prof = 0;
    let i = ini;
    for (; i < s.length; i++) {
      const ch = s[i];
      if (ch === '\\') { out.push(i, i + 1); i++; continue; }
      if (ch === '(') { prof++; if (prof === 1) continue; }
      if (ch === ')') { prof--; if (prof === 0) break; }
      out.push(i);
    }
    return { fim: i + 1, posicoes: out, tipo: 'literal' };
  }
  if (s[ini] === '<' && s[ini + 1] !== '<') {
    let i = ini + 1;
    for (; i < s.length && s[i] !== '>'; i++) if (/[0-9A-Fa-f]/.test(s[i])) out.push(i);
    return { fim: i + 1, posicoes: out, tipo: 'hex' };
  }
  return { fim: ini, posicoes: [], tipo: null };
}

function sanitizarPdf(buf) {
  const b = Buffer.from(buf);
  const s = b.toString('latin1');
  let alteracoes = 0;
  const re = new RegExp(`/(${CHAVES_INFO.join('|')})\\s*(?=[(<])`, 'g');
  let m;
  while ((m = re.exec(s)) !== null) {
    const ini = m.index + m[0].length;
    const r = apagarStringPdf(s, ini);
    if (!r.tipo) continue;
    if (r.tipo === 'literal') for (const p of r.posicoes) b[p] = 0x20;
    else r.posicoes.forEach((p, k) => { b[p] = k % 2 === 0 ? 0x32 : 0x30; }); // "2020" = espaços
    if (r.posicoes.length) alteracoes++;
  }
  // XMP não comprimido: apaga todos os nós de texto do bloco
  const reX = /<x:xmpmeta[\s\S]*?<\/x:xmpmeta>/g;
  while ((m = reX.exec(s)) !== null) {
    const bloco = m[0];
    const reT = />([^<]+)</g;
    let t;
    while ((t = reT.exec(bloco)) !== null) {
      if (!t[1].trim()) continue;
      const ini = m.index + t.index + 1;
      for (let k = 0; k < t[1].length; k++) if (!/\s/.test(t[1][k])) b[ini + k] = 0x20;
      alteracoes++;
    }
  }
  return { buffer: b, alteracoes };
}

/** Descomprime os streams FlateDecode de um PDF (para verificação). */
function streamsPdf(buf) {
  const s = buf.toString('latin1');
  const res = [];
  const re = /stream\r?\n/g;
  let m;
  while ((m = re.exec(s)) !== null) {
    const ini = m.index + m[0].length;
    const fim = s.indexOf('endstream', ini);
    if (fim < 0) break;
    const dic = s.slice(Math.max(0, m.index - 400), m.index);
    if (!/FlateDecode/.test(dic.slice(dic.lastIndexOf('<<')))) continue;
    try { res.push(zlib.inflateSync(buf.slice(ini, fim))); } catch { /* stream parcial/binário */ }
  }
  return res;
}

function verificarPdf(buf) {
  const problemas = [];
  const textos = [buf.toString('latin1'), ...streamsPdf(buf).map((x) => x.toString('latin1'))];
  for (const t of textos) {
    const re = new RegExp(`/(${CHAVES_INFO.filter((c) => c !== 'Producer').join('|')})\\s*(\\((?:\\\\.|[^\\\\)])*\\)|<[0-9A-Fa-f\\s]*>)`, 'g');
    let m;
    while ((m = re.exec(t)) !== null) {
      let v = m[2];
      if (v.startsWith('<')) {
        const hex = v.slice(1, -1).replace(/\s/g, '');
        const bytes = Buffer.from(hex.length % 2 ? hex + '0' : hex, 'hex');
        v = bytes[0] === 0xfe && bytes[1] === 0xff ? bytes.slice(2).swap16().toString('utf16le') : bytes.toString('latin1');
      } else v = v.slice(1, -1).replace(/\\(\d{3})/g, (_, o) => String.fromCharCode(parseInt(o, 8)));
      v = v.replace(/\u0000/g, '');
      if (v.trim() && !/^\s*$/.test(v.replace(/[þÿ]/g, ''))) problemas.push({ tipo: 'metadado', campo: m[1], valor: lgpd.mascarar(v.trim()).slice(0, 60) });
    }
    const x = t.match(/<x:xmpmeta[\s\S]*?<\/x:xmpmeta>/);
    if (x && />[^<\s][^<]*</.test(x[0])) problemas.push({ tipo: 'metadado', campo: 'XMP', valor: '(texto não vazio)' });
  }
  return problemas;
}

const LIMPAR_XML_DOCPROPS = (xml) =>
  xml
    .replace(/<(dc:creator|cp:lastModifiedBy|dc:title|dc:subject|cp:keywords|dc:description|cp:category)([^>]*)>[\s\S]*?<\/\1>/g, '<$1$2></$1>')
    .replace(/<(Company|Manager|HyperlinkBase)>[\s\S]*?<\/\1>/g, '<$1></$1>');

function sanitizarOoxml(buf) {
  const entradas = zip.ler(buf);
  let alteracoes = 0;
  const saida = [];
  for (const e of entradas) {
    if (e.nome === 'docProps/custom.xml') { alteracoes++; continue; } // propriedades customizadas: descarta
    if (e.nome === 'docProps/core.xml' || e.nome === 'docProps/app.xml') {
      const novo = LIMPAR_XML_DOCPROPS(e.dados.toString('utf8'));
      if (novo !== e.dados.toString('utf8')) alteracoes++;
      saida.push({ nome: e.nome, dados: Buffer.from(novo, 'utf8') });
      continue;
    }
    if (/^(word|xl|ppt)\/.*\.xml$/.test(e.nome)) {
      const xml = e.dados.toString('utf8');
      const novo = xml.replace(/\sw:author="[^"]*"/g, ' w:author=""').replace(/\sw:initials="[^"]*"/g, ' w:initials=""');
      if (novo !== xml) alteracoes++;
      if (e.nome === 'word/people.xml' || e.nome.startsWith('word/comments')) { alteracoes++; continue; }
      saida.push({ nome: e.nome, dados: Buffer.from(novo, 'utf8') });
      continue;
    }
    saida.push(e);
  }
  // Remove referências a partes descartadas
  for (const e of saida) {
    if (e.nome === '[Content_Types].xml' || e.nome.endsWith('.rels')) {
      const xml = e.dados.toString('utf8')
        .replace(/<Override[^>]*PartName="\/(docProps\/custom\.xml|word\/people\.xml|word\/comments[^"]*)"[^>]*\/>/g, '')
        .replace(/<Relationship[^>]*Target="(?:\/)?(?:docProps\/custom\.xml|people\.xml|comments[^"]*)"[^>]*\/>/g, '');
      e.dados = Buffer.from(xml, 'utf8');
    }
  }
  return { buffer: zip.escrever(saida), alteracoes };
}

function textoOoxml(buf) {
  const ents = zip.ler(buf);
  return ents
    .filter((e) => /^(word\/document|word\/header\d*|word\/footer\d*|ppt\/slides\/slide\d+|xl\/sharedStrings)\.xml$/.test(e.nome))
    .map((e) => e.dados.toString('utf8').replace(/<\/w:p>|<\/a:p>/g, '\n').replace(/<[^>]+>/g, ''))
    .join('\n');
}

function verificarOoxml(buf) {
  const problemas = [];
  for (const e of zip.ler(buf)) {
    if (e.nome === 'docProps/core.xml' || e.nome === 'docProps/app.xml') {
      const xml = e.dados.toString('utf8');
      const m = xml.match(/<(dc:creator|cp:lastModifiedBy|Company|Manager)[^>]*>([^<]+)</);
      if (m) problemas.push({ tipo: 'metadado', campo: m[1], valor: lgpd.mascarar(m[2]).slice(0, 60) });
    }
    if (e.nome === 'docProps/custom.xml') problemas.push({ tipo: 'metadado', campo: 'custom.xml', valor: '(presente)' });
    if (/^word\/.*\.xml$/.test(e.nome) && /w:author="[^"]+"/.test(e.dados.toString('utf8'))) problemas.push({ tipo: 'metadado', campo: 'w:author', valor: '(revisões com autor)' });
  }
  const r = lgpd.verificarTexto(textoOoxml(buf));
  for (const p of r.pessoais) problemas.push({ tipo: 'conteudo', campo: p.rotulo, valor: lgpd.mascarar(p.trecho) });
  return problemas;
}

function tipoArquivo(nome) {
  const ext = String(nome).toLowerCase().split('.').pop();
  if (ext === 'pdf') return 'pdf';
  if (['docx', 'xlsx', 'pptx'].includes(ext)) return 'ooxml';
  return 'outro';
}

function sanitizar(nome, buf) {
  const t = tipoArquivo(nome);
  if (t === 'pdf') return sanitizarPdf(buf);
  if (t === 'ooxml') return sanitizarOoxml(buf);
  throw new Error(`Formato não suportado para publicação: ${nome} (use PDF, DOCX, XLSX ou PPTX).`);
}

function verificar(nome, buf) {
  const t = tipoArquivo(nome);
  if (t === 'pdf') return verificarPdf(buf);
  if (t === 'ooxml') return verificarOoxml(buf);
  return [{ tipo: 'formato', campo: 'extensão', valor: nome }];
}

module.exports = { sanitizar, verificar, sanitizarPdf, verificarPdf, sanitizarOoxml, verificarOoxml, textoOoxml, streamsPdf };
