#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const raiz = path.resolve(__dirname, '../../..');
const lgpd = require(path.join(raiz, 'src/lib/lgpd'));
const { validar } = require(path.join(raiz, 'src/lib/esquemas'));
const [arq, ...resto] = process.argv.slice(2);
if (!arq) { console.error('uso: gerar.js notas.json [--registrar]'); process.exit(2); }
const n = JSON.parse(fs.readFileSync(arq, 'utf8'));
const meses = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const [a, m, d] = n.data.split('-').map(Number);
const letras = (i) => String.fromCharCode(97 + i);
const ata = `# ATA DA ${n.numero}ª REUNIÃO ${n.tipo === 'extraordinaria' ? 'EXTRAORDINÁRIA' : 'ORDINÁRIA'} DO CONSELHO MUNICIPAL DE CIÊNCIA, TECNOLOGIA E INOVAÇÃO

**I. - DATA E HORA:** ${String(d).padStart(2, '0')} de ${meses[m - 1]} de ${a}, às ${n.hora || '14:00'} horas.

**II. - LOCAL:** ${n.local || ''}.

**III. - PRESENÇAS:** Lista de presentes anexa.

**IV. - ORDEM DO DIA:**
${n.pauta.map((p, i) => `${letras(i)}) ${p}`).join('\n')}

**V. - DELIBERAÇÕES TOMADAS:**

${n.pauta.map((p, i) => `**${letras(i)}) ${p}:** ${(n.deliberacoes || {})[p] || '(registrar)'}`).join('\n\n')}
${n.encaminhamentos && n.encaminhamentos.length ? `\n**Encaminhamentos:**\n${n.encaminhamentos.map((e) => `- ${e}`).join('\n')}\n` : ''}
**VI. - ENCERRAMENTO:** Colocada a palavra à disposição e, não havendo manifestação, encerram-se os trabalhos.

**VII. - APROVAÇÃO E ASSINATURAS:** A presente ata foi lida, aprovada e assinada pela Presidente e pelo(a) Secretário(a) Executivo(a).

_______________________________ PRESIDENTE

_______________________________ SECRETÁRIO(A) EXECUTIVO(A)
`;
const v = lgpd.verificarTexto(ata);
if (!v.ok) console.error('ATENÇÃO (LGPD): ' + lgpd.explicar([...v.pessoais, ...v.sigilo]) + '\n' + [...v.pessoais, ...v.sigilo].map((p) => ' - ' + lgpd.mascarar(p.trecho)).join('\n'));
console.log(ata);
if (resto.includes('--registrar')) {
  const id = `reuniao-${String(n.numero).padStart(3, '0')}`;
  const arqR = path.join(raiz, 'data/reunioes.json');
  const lista = JSON.parse(fs.readFileSync(arqR, 'utf8'));
  const atual = lista.find((r) => r.id === id) || { id, numero: n.numero, tipo: n.tipo || 'ordinaria', titulo: `${n.numero}ª Reunião Ordinária`, documentos: [] };
  Object.assign(atual, { data: n.data, hora: n.hora || atual.hora, local: n.local || atual.local, situacao: 'realizada', pauta: n.pauta, encaminhamentos: [...Object.values(n.deliberacoes || {}), ...(n.encaminhamentos || [])], fonte: atual.fonte || 'Ata da reunião' });
  const erros = validar('reunioes', atual);
  if (erros.length || !v.ok) { console.error('✗ não registrado: ' + (erros.join('; ') || 'corrija os alertas LGPD')); process.exit(1); }
  fs.writeFileSync(arqR, '[\n' + [...lista.filter((r) => r.id !== id), atual].map((x) => '  ' + JSON.stringify(x)).join(',\n') + '\n]\n');
  console.error(`✓ ${id} registrada como realizada em data/reunioes.json`);
}
