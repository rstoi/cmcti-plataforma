// Leitor/escritor ZIP mínimo (suficiente para DOCX/XLSX/PPTX), sem dependências.
'use strict';
const zlib = require('node:zlib');

function ler(buf) {
  // Localiza o End Of Central Directory
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('ZIP inválido: EOCD não encontrado');
  const total = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const entradas = [];
  for (let n = 0; n < total; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('ZIP inválido: diretório central');
    const metodo = buf.readUInt16LE(p + 10);
    const tamComp = buf.readUInt32LE(p + 20);
    const lenNome = buf.readUInt16LE(p + 28);
    const lenExtra = buf.readUInt16LE(p + 30);
    const lenCom = buf.readUInt16LE(p + 32);
    const offLocal = buf.readUInt32LE(p + 42);
    const nome = buf.slice(p + 46, p + 46 + lenNome).toString('utf8');
    const lnl = buf.readUInt16LE(offLocal + 26);
    const lel = buf.readUInt16LE(offLocal + 28);
    const ini = offLocal + 30 + lnl + lel;
    const bruto = buf.slice(ini, ini + tamComp);
    let dados;
    if (metodo === 0) dados = Buffer.from(bruto);
    else if (metodo === 8) dados = zlib.inflateRawSync(bruto);
    else throw new Error(`método de compressão não suportado: ${metodo}`);
    entradas.push({ nome, dados });
    p += 46 + lenNome + lenExtra + lenCom;
  }
  return entradas;
}

function escrever(entradas) {
  const locais = [];
  const central = [];
  let off = 0;
  for (const { nome, dados } of entradas) {
    const nomeBuf = Buffer.from(nome, 'utf8');
    const comp = zlib.deflateRawSync(dados, { level: 9 });
    const crc = zlib.crc32(dados) >>> 0;
    const h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0);
    h.writeUInt16LE(20, 4);
    h.writeUInt16LE(0x0800, 6); // UTF-8
    h.writeUInt16LE(8, 8);
    h.writeUInt16LE(0, 10); // hora (zerada: sem metadado de quando/quem)
    h.writeUInt16LE(0x0021, 12); // 1980-01-01
    h.writeUInt32LE(crc, 14);
    h.writeUInt32LE(comp.length, 18);
    h.writeUInt32LE(dados.length, 22);
    h.writeUInt16LE(nomeBuf.length, 26);
    h.writeUInt16LE(0, 28);
    locais.push(h, nomeBuf, comp);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0);
    c.writeUInt16LE(20, 4);
    c.writeUInt16LE(20, 6);
    c.writeUInt16LE(0x0800, 8);
    c.writeUInt16LE(8, 10);
    c.writeUInt16LE(0, 12);
    c.writeUInt16LE(0x0021, 14);
    c.writeUInt32LE(crc, 16);
    c.writeUInt32LE(comp.length, 20);
    c.writeUInt32LE(dados.length, 24);
    c.writeUInt16LE(nomeBuf.length, 28);
    c.writeUInt32LE(off, 42);
    central.push(c, nomeBuf);
    off += 30 + nomeBuf.length + comp.length;
  }
  const cd = Buffer.concat(central);
  const e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0);
  e.writeUInt16LE(entradas.length, 8);
  e.writeUInt16LE(entradas.length, 10);
  e.writeUInt32LE(cd.length, 12);
  e.writeUInt32LE(off, 16);
  return Buffer.concat([...locais, cd, e]);
}

module.exports = { ler, escrever };
