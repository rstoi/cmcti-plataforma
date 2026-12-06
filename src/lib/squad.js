'use strict';
// Apoio comum aos agentes do squad: carrega os dados abertos e passa toda entrega pelos guardiões
// (LGPD e fontes) antes de ela sair. Uma entrega reprovada sai com código 1 e não deve ser usada.
const fs = require('node:fs');
const path = require('node:path');
const lgpd = require('./lgpd');
const F = require('./fontes');

const COLECOES = ['reunioes', 'documentos', 'deliberacoes', 'projetos', 'propostas', 'gts', 'eventos', 'instituicoes'];

function carregar(raiz) {
  const dados = Object.fromEntries(COLECOES.map((c) => [c, JSON.parse(fs.readFileSync(path.join(raiz, 'data', `${c}.json`), 'utf8'))]));
  return { dados, indice: F.indexar(dados) };
}

function opcoes(args) {
  const op = (n) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : undefined; };
  const tem = (n) => args.includes('--' + n);
  const todas = (n) => args.flatMap((a, i) => (a === '--' + n ? [args[i + 1]] : []));
  return { op, tem, todas };
}

const hojeIso = () => new Date().toISOString().slice(0, 10);
const somarDias = (iso, n) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const nomeReuniao = (r) => (r ? (r.numero ? `${r.numero}ª Reunião ${r.tipo === 'extraordinaria' ? 'Extraordinária' : 'Ordinária'}` : r.titulo) : '');

// Revisão pelos guardiões: LGPD (dados pessoais e sigilo) e fontes (referências conferidas).
// `planejado` lista números de reunião e prefixos de identificadores que ainda serão criados (reunião futura).
function revisar(texto, ctx, { estrito = false, planejado } = {}) {
  const l = lgpd.verificarTexto(texto);
  const f = F.verificarTexto(ctx.indice, ctx.dados, texto);
  if (planejado) {
    const fora = (e) => (planejado.numeros || []).some((n) => e.startsWith(`${n}ª reunião não consta`)) || (planejado.prefixos || []).some((p) => e.startsWith(`identificador inexistente nos dados abertos: ${p}`));
    f.erros = f.erros.filter((e) => !fora(e));
  }
  const bloqueios = [
    ...l.pessoais.map((p) => `LGPD: ${p.rotulo} (${lgpd.mascarar(p.trecho)})`),
    ...l.sigilo.map((p) => `sigilo: ${p.rotulo}`),
    ...f.erros.map((e) => `fonte: ${e}`),
    ...(estrito ? f.avisos.map((a) => `fonte (estrito): ${a}`) : []),
  ];
  return { ok: bloqueios.length === 0, bloqueios, avisos: estrito ? [] : f.avisos, confirmadas: f.confirmadas.length };
}

// Imprime a entrega com o rodapé da revisão e define o código de saída.
function entregar(texto, ctx, { agente, responsavel, estrito = false, json = false, planejado } = {}) {
  const r = revisar(texto, ctx, { estrito, planejado });
  if (json) {
    console.log(JSON.stringify({ agente, responsavel, aprovado: r.ok, revisao: r, texto: r.ok ? texto : undefined }, null, 2));
  } else if (r.ok) {
    const rodape = [
      '', '---',
      `*Minuta preparada pelo agente "${agente}" do squad do CMCTI, com apoio de automação. Revisão automática: LGPD ok; ${r.confirmadas} referência(s) conferida(s) nos dados abertos${r.avisos.length ? `; ${r.avisos.length} aviso(s) abaixo` : ''}. Responsável pela versão final: ${responsavel}.*`,
      ...r.avisos.map((a) => `- ! ${a}`),
    ];
    console.log(texto + '\n' + rodape.join('\n'));
  } else {
    console.error(`✗ entrega bloqueada pelos guardiões do squad (agente "${agente}"):\n  - ${r.bloqueios.join('\n  - ')}`);
  }
  process.exitCode = r.ok ? 0 : 1;
  return r;
}

module.exports = { carregar, opcoes, revisar, entregar, hojeIso, somarDias, nomeReuniao, F, lgpd };
