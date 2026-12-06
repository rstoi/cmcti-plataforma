// Criptografia de dados pessoais em repouso (LGPD art. 46 — medidas de segurança).
// AES-256-GCM com chave de 32 bytes em CMCTI_CHAVE_DADOS (base64 ou hex).
'use strict';
const crypto = require('node:crypto');

function carregarChave(valor) {
  if (!valor) return null;
  const buf = /^[0-9a-f]{64}$/i.test(valor) ? Buffer.from(valor, 'hex') : Buffer.from(valor, 'base64');
  if (buf.length !== 32) throw new Error('CMCTI_CHAVE_DADOS deve ter 32 bytes (hex com 64 caracteres ou base64).');
  return buf;
}

function cifrar(chave, texto) {
  if (texto == null || texto === '') return null;
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', chave, iv);
  const enc = Buffer.concat([c.update(String(texto), 'utf8'), c.final()]);
  return ['v1', iv.toString('base64'), c.getAuthTag().toString('base64'), enc.toString('base64')].join('.');
}

function decifrar(chave, pacote) {
  if (!pacote) return null;
  const [v, iv, tag, enc] = String(pacote).split('.');
  if (v !== 'v1') throw new Error('formato de cifra desconhecido');
  const d = crypto.createDecipheriv('aes-256-gcm', chave, Buffer.from(iv, 'base64'));
  d.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([d.update(Buffer.from(enc, 'base64')), d.final()]).toString('utf8');
}

const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const hmac = (chave, s) => crypto.createHmac('sha256', chave).update(String(s)).digest('base64url');

function igualSeguro(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function protocolo(prefixo) {
  const data = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `${prefixo}-${data}-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
}

module.exports = { carregarChave, cifrar, decifrar, sha256, hmac, igualSeguro, protocolo };
