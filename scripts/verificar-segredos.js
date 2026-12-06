#!/usr/bin/env node
// Varredura simples de segredos e dados pessoais em arquivos versionados (complementa o CI).
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const RAIZ = path.join(__dirname, '..');
let arquivos;
try { arquivos = execFileSync('git', ['ls-files'], { cwd: RAIZ, encoding: 'utf8' }).split('\n').filter(Boolean); }
catch { arquivos = []; }
const PADROES = [
  [/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/, 'chave privada'],
  [/\bAKIA[0-9A-Z]{16}\b/, 'chave AWS'],
  [/\bghp_[A-Za-z0-9]{36}\b/, 'token GitHub'],
  [/\bsk-ant-[A-Za-z0-9_-]{20,}/, 'chave Anthropic'],
  [/\bAIza[0-9A-Za-z_-]{35}\b/, 'chave Google'],
  [/CMCTI_CHAVE_DADOS=[0-9a-f]{64}/, 'chave de dados real'],
  [/"type":\s*"service_account"/, 'conta de serviço GCP'],
];
let falhas = 0;
for (const rel of arquivos) {
  if (/^acervo\/|\.(pdf|docx|png|jpg|ico)$/.test(rel)) continue;
  const txt = fs.readFileSync(path.join(RAIZ, rel), 'utf8');
  for (const [re, nome] of PADROES) if (re.test(txt)) { falhas++; console.error(`FALHA ${rel}: possível ${nome}`); }
}
console.log(falhas ? `${falhas} falha(s)` : `segredos OK (${arquivos.length} arquivos)`);
process.exitCode = falhas ? 1 : 0;
