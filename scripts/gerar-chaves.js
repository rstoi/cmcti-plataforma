#!/usr/bin/env node
// Gera segredos para um .env de produção e, opcionalmente, um token de curador.
// Uso: node scripts/gerar-chaves.js [apelido-do-curador] [papel: curador|admin]
'use strict';
const crypto = require('node:crypto');
const [apelido, papel = 'admin'] = process.argv.slice(2);
console.log('# Cole no arquivo .env (NUNCA versionar)');
console.log(`CMCTI_CHAVE_DADOS=${crypto.randomBytes(32).toString('hex')}`);
console.log(`CMCTI_SEGREDO_SESSAO=${crypto.randomBytes(48).toString('base64url')}`);
if (apelido) {
  const token = crypto.randomBytes(24).toString('base64url');
  const hash = crypto.createHash('sha256').update(token).digest('hex');
  console.log(`CMCTI_CURADORES=${apelido}:${papel}:${hash}`);
  console.error(`\nToken de acesso de "${apelido}" (entregue por canal seguro; não fica salvo em lugar nenhum): ${token}`);
}
