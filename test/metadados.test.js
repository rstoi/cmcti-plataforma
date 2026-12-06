'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('node:zlib');
const zip = require('../src/lib/zip');
const meta = require('../src/lib/metadados');

function pdfCom(info) {
  return Buffer.from(`%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\n2 0 obj << ${info} >> endobj\ntrailer << /Root 1 0 R /Info 2 0 R >>\n%%EOF\n`, 'latin1');
}

test('PDF: Author/Title literais e hex UTF-16 são apagados preservando o tamanho', () => {
  const hex = Buffer.concat([Buffer.from([0xfe, 0xff]), Buffer.from('52998224725', 'utf16le').swap16()]).toString('hex');
  const orig = pdfCom(`/Author (15846399894) /Title (Parecer \\(rascunho\\)) /Creator <${hex}> /Producer (Word)`);
  assert.ok(meta.verificarPdf(orig).length >= 2);
  const { buffer, alteracoes } = meta.sanitizarPdf(orig);
  assert.equal(buffer.length, orig.length);
  assert.ok(alteracoes >= 3);
  assert.deepEqual(meta.verificarPdf(buffer), []);
  assert.doesNotMatch(buffer.toString('latin1'), /15846399894|rascunho/);
});

test('PDF: metadado dentro de stream comprimido é detectado', () => {
  const stream = zlib.deflateSync(Buffer.from('<< /Author (fulano) >>'));
  const pdf = Buffer.concat([Buffer.from('%PDF-1.5\n3 0 obj << /Filter /FlateDecode /Length ' + stream.length + ' >>\nstream\n', 'latin1'), stream, Buffer.from('\nendstream endobj\n%%EOF', 'latin1')]);
  assert.ok(meta.verificarPdf(pdf).some((p) => p.campo === 'Author'));
});

test('DOCX: docProps, autores de revisão e comentários são limpos', () => {
  const ent = [
    { nome: '[Content_Types].xml', dados: Buffer.from('<Types><Override PartName="/word/comments.xml" ContentType="x"/><Override PartName="/word/document.xml" ContentType="y"/></Types>') },
    { nome: 'docProps/core.xml', dados: Buffer.from('<cp:coreProperties><dc:creator>15846399894</dc:creator><cp:lastModifiedBy>Fulano de Tal</cp:lastModifiedBy></cp:coreProperties>') },
    { nome: 'word/document.xml', dados: Buffer.from('<w:document><w:ins w:author="Fulano" w:id="1"><w:t>Ata da reunião</w:t></w:ins></w:document>') },
    { nome: 'word/comments.xml', dados: Buffer.from('<w:comments><w:comment w:author="Fulano"/></w:comments>') },
  ];
  const orig = zip.escrever(ent);
  assert.ok(meta.verificarOoxml(orig).length >= 2);
  const { buffer } = meta.sanitizarOoxml(orig);
  assert.deepEqual(meta.verificarOoxml(buffer), []);
  const nomes = zip.ler(buffer).map((e) => e.nome);
  assert.ok(!nomes.includes('word/comments.xml'));
  assert.match(meta.textoOoxml(buffer), /Ata da reunião/);
  const ct = zip.ler(buffer).find((e) => e.nome === '[Content_Types].xml').dados.toString();
  assert.doesNotMatch(ct, /comments/);
});

test('DOCX: CPF no texto é acusado', () => {
  const b = zip.escrever([{ nome: 'word/document.xml', dados: Buffer.from('<w:t>CPF 529.982.247-25</w:t>') }]);
  assert.ok(meta.verificarOoxml(b).some((p) => p.tipo === 'conteudo'));
});

test('ZIP: ida e volta preserva conteúdo', () => {
  const e = [{ nome: 'a.txt', dados: Buffer.from('olá') }, { nome: 'b/c.xml', dados: Buffer.alloc(5000, 65) }];
  const r = zip.ler(zip.escrever(e));
  assert.deepEqual(r.map((x) => [x.nome, x.dados.toString()]), e.map((x) => [x.nome, x.dados.toString()]));
});
