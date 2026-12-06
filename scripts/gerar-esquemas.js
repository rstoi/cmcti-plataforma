#!/usr/bin/env node
// Gera data/schemas/*.schema.json e data/datapackage.json a partir de src/lib/esquemas.js
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { COLECOES, ESQUEMAS, paraJsonSchema } = require('../src/lib/esquemas');
const DIR = path.join(__dirname, '..', 'data');
fs.mkdirSync(path.join(DIR, 'schemas'), { recursive: true });
for (const c of COLECOES) fs.writeFileSync(path.join(DIR, 'schemas', `${c}.schema.json`), JSON.stringify(paraJsonSchema(c), null, 2) + '\n');
const pacote = {
  name: 'cmcti-campinas',
  title: 'Dados abertos do Conselho Municipal de Ciência, Tecnologia e Inovação de Campinas',
  description: 'Reuniões, documentos, agenda, instituições, GTs e projetos estratégicos do CMCTI. Sem dados pessoais.',
  licenses: [{ name: 'CC-BY-4.0', path: 'https://creativecommons.org/licenses/by/4.0/', title: 'Creative Commons Attribution 4.0' }],
  homepage: 'https://github.com/rstoi/cmcti-plataforma',
  resources: COLECOES.map((c) => ({ name: c, title: ESQUEMAS[c].titulo, path: `${c}.json`, format: 'json', mediatype: 'application/json', schema: `schemas/${c}.schema.json` })),
};
fs.writeFileSync(path.join(DIR, 'datapackage.json'), JSON.stringify(pacote, null, 2) + '\n');
console.log(`gerados ${COLECOES.length} esquemas + datapackage.json`);
