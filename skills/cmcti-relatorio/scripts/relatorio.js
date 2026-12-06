#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const raiz = path.resolve(__dirname, '../../..');
const args = process.argv.slice(2);
const api = args.includes('--api') ? args[args.indexOf('--api') + 1].replace(/\/$/, '') : null;
const carregar = async (c) => (api ? (await fetch(`${api}/api/v1/${c}.json`)).json() : JSON.parse(fs.readFileSync(path.join(raiz, 'data', `${c}.json`), 'utf8')));
const dt = (s) => (s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}` : '—');
(async () => {
  const [reunioes, documentos, projetos, gts, eventos] = await Promise.all(['reunioes', 'documentos', 'projetos', 'gts', 'eventos'].map(carregar));
  const hoje = new Date().toISOString().slice(0, 10);
  const docs = new Map(documentos.map((d) => [d.id, d]));
  const recentes = reunioes.filter((r) => r.data >= `${Number(hoje.slice(0, 4)) - 1}-01-01`).sort((a, b) => a.data.localeCompare(b.data));
  const semAta = recentes.filter((r) => r.situacao === 'realizada' && r.tipo !== 'workshop' && !(r.documentos || []).some((d) => docs.get(d) && docs.get(d).tipo === 'ata' && docs.get(d).situacao !== 'nao_publicado'));
  const porSit = {};
  for (const p of projetos) porSit[p.situacao] = (porSit[p.situacao] || 0) + 1;
  const out = [];
  out.push(`# Relatório de situação do CMCTI — ${dt(hoje)}`, '');
  out.push('## Reuniões', ...recentes.map((r) => `- ${dt(r.data)} — ${r.titulo} (${r.situacao})${r.local ? ' — ' + r.local : ''}`), '');
  out.push('## Pendências', semAta.length ? `- Atas não disponíveis no acervo: ${semAta.map((r) => r.numero ? r.numero + 'ª' : r.titulo).join(', ')}` : '- Nenhuma ata pendente.');
  const naoPub = documentos.filter((d) => d.situacao === 'nao_publicado');
  if (naoPub.length) out.push(`- Documentos registrados mas não publicados: ${naoPub.length} (${naoPub.map((d) => d.id).join(', ')})`);
  out.push('', '## Documentos', `- No acervo: ${documentos.filter((d) => d.situacao === 'publicado').length}`, `- Só link para a fonte oficial: ${documentos.filter((d) => d.situacao === 'somente_link').length}`, `- Não publicados: ${naoPub.length}`, '');
  out.push('## Projetos estratégicos (PECTI 2026-2028)', ...Object.entries(porSit).map(([s, n]) => `- ${s}: ${n}`), '');
  for (const g of gts) out.push(`- **${g.nome}**: ${projetos.filter((p) => p.gt === g.id).map((p) => p.titulo).join('; ')}`);
  const prox = eventos.filter((e) => e.inicio.slice(0, 10) >= hoje).sort((a, b) => a.inicio.localeCompare(b.inicio)).slice(0, 10);
  out.push('', '## Próximos eventos', ...(prox.length ? prox.map((e) => `- ${dt(e.inicio)} — ${e.titulo}`) : ['- Nenhum evento futuro cadastrado (cadastre em /participar?tipo=evento).']));
  if (api) {
    const s = await (await fetch(`${api}/saude`)).json();
    out.push('', '## Plataforma', `- Saúde: ${s.status}; versão ${s.versao}; auditoria íntegra: ${s.auditoria_integra}`);
  }
  console.log(out.join('\n'));
})();
