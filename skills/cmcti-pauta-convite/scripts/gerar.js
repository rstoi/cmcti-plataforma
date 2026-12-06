#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const raiz = path.resolve(__dirname, '../../..');
const { validar } = require(path.join(raiz, 'src/lib/esquemas'));
const lgpd = require(path.join(raiz, 'src/lib/lgpd'));
const args = process.argv.slice(2);
const op = (n) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : undefined; };
const itens = args.flatMap((a, i) => (a === '--item' ? [args[i + 1]] : []));
const numero = Number(op('numero'));
const data = op('data');
if (!numero || !/^\d{4}-\d{2}-\d{2}$/.test(data || '')) { console.error('uso: gerar.js --numero N --data AAAA-MM-DD [--hora HH:MM] [--local ...] [--endereco ...] [--anfitria id] [--item ...]... [--salvar]'); process.exit(2); }
const hora = op('hora') || '14:00';
const inst = JSON.parse(fs.readFileSync(path.join(raiz, 'data/instituicoes.json'), 'utf8'));
const anf = inst.find((i) => i.id === op('anfitria'));
const nomeAnf = anf ? anf.sigla || anf.nome : op('anfitria') || 'instituição anfitriã';
const pauta = ['Abertura', 'Leitura de expediente', `Aprovação da ata da ${numero - 1}ª reunião`, `Boas-vindas e apresentação ${nomeAnf}`, ...itens, 'Outros assuntos'];
const [a, m, d] = data.split('-');
const dias = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
const dia = dias[new Date(`${data}T12:00:00-03:00`).getDay()];
const convite = `Assunto: Convite – ${numero}ª Reunião Ordinária do CMCTI – ${d}/${m}/${a}

Prezados(as) Conselheiros(as),

Em nome da Diretoria do Conselho Municipal de Ciência, Tecnologia e Inovação de Campinas (CMCTI), convidamos para a ${numero}ª Reunião Ordinária:

Data: ${d}/${m}/${a} (${dia})
Horário: ${hora}
Local: ${op('local') || nomeAnf}${op('endereco') ? '\nEndereço: ' + op('endereco') : ''}

Pauta:
${pauta.map((p, i) => `${String.fromCharCode(97 + i)}) ${p}`).join('\n')}

Pedimos a gentileza de confirmar a presença (titular ou suplente) junto à secretaria executiva.

Atenciosamente,
Secretaria Executiva do CMCTI`;
const md = `# Pauta – ${numero}ª Reunião Ordinária do CMCTI\n\n**Data:** ${d}/${m}/${a}, ${hora}  \n**Local:** ${op('local') || nomeAnf}${op('endereco') ? ' – ' + op('endereco') : ''}\n\n${pauta.map((p, i) => `${i + 1}. ${p}`).join('\n')}\n`;
const v = lgpd.verificarTexto(convite);
if (!v.ok) console.error('ATENÇÃO (LGPD): ' + lgpd.explicar([...v.pessoais, ...v.sigilo]));
console.log(convite + '\n\n---\n\n' + md);
if (args.includes('--salvar')) {
  const id = `reuniao-${String(numero).padStart(3, '0')}`;
  const reuniao = { id, numero, tipo: 'ordinaria', titulo: `${numero}ª Reunião Ordinária`, data, hora, local: op('local') || nomeAnf, endereco: op('endereco'), anfitria: anf ? anf.id : undefined, situacao: 'prevista', pauta, documentos: [], fonte: 'Convite da secretaria executiva' };
  const evento = { id: `cmcti-${String(numero).padStart(3, '0')}`, titulo: `${numero}ª Reunião Ordinária do CMCTI`, inicio: `${data}T${hora}-03:00`, local: [op('local') || nomeAnf, op('endereco')].filter(Boolean).join(', '), organizador: 'CMCTI', categoria: 'cmcti', fonte: 'Convite da secretaria executiva' };
  for (const [col, obj] of [['reunioes', reuniao], ['eventos', evento]]) {
    Object.keys(obj).forEach((k) => obj[k] === undefined && delete obj[k]);
    const erros = validar(col, obj);
    if (erros.length) { console.error(`✗ ${col}: ${erros.join('; ')}`); process.exit(1); }
    const arq = path.join(raiz, 'data', `${col}.json`);
    const lista = JSON.parse(fs.readFileSync(arq, 'utf8')).filter((x) => x.id !== obj.id);
    lista.push(obj);
    fs.writeFileSync(arq, '[\n' + lista.map((x) => '  ' + JSON.stringify(x)).join(',\n') + '\n]\n');
  }
  console.error(`✓ ${id} e evento salvos em data/. Rode "npm run verificar" e faça o commit.`);
}
