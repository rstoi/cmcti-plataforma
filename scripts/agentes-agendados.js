#!/usr/bin/env node
// Agendador do squad de agentes do CMCTI: roda na nuvem (serviço "agentes" do compose) as rotinas periódicas
// que antes só aconteciam quando alguém disparava a skill à mão.
// - Só rotinas de LEITURA (autonomia 0/1): nada é publicado, enviado, convocado ou gravado nos dados abertos.
// - Cada entrega vai para CMCTI_AGENTES_SAIDA/AAAA-MM-DD/<rotina>.md e o resumo para situacao.json,
//   para o responsável humano de cada agente revisar. Entregas dos agentes passam pelos guardiões nas próprias skills.
// - Horários em Brasília (UTC-3). Se o contêiner ficar parado, a rotina vencida do dia/semana/mês roda ao voltar.
// Uso: node scripts/agentes-agendados.js            (laço contínuo)
//      node scripts/agentes-agendados.js --uma-vez  (roda todas as rotinas agora e sai; para conferir a implantação)
// Variáveis: CMCTI_AGENTES_SAIDA (padrão /saida), CMCTI_APP (padrão http://app:8700), CMCTI_URL_PUBLICA,
//            CMCTI_BANCO (banco da plataforma, só leitura), CMCTI_AGENTES_RETER_DIAS (padrão 90).
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const raiz = path.resolve(__dirname, '..');
const SAIDA = process.env.CMCTI_AGENTES_SAIDA || '/saida';
const APP = (process.env.CMCTI_APP || 'http://app:8700').replace(/\/$/, '');
const URL_PUBLICA = (process.env.CMCTI_URL_PUBLICA || '').replace(/\/$/, '');
const BANCO = process.env.CMCTI_BANCO || '/dados/cmcti.db';
const RETER_DIAS = Math.max(7, Number(process.env.CMCTI_AGENTES_RETER_DIAS) || 90);
const FUSO_H = -3; // Brasília, sem horário de verão desde 2019

const log = (...a) => console.log(new Date().toISOString(), ...a);
const local = (d = new Date()) => new Date(d.getTime() + FUSO_H * 3600e3); // campos UTC passam a valer como hora local
const iso = (d) => d.toISOString().slice(0, 10);

// Rotinas: agente do registro (skills/squad.json), quando roda e o que roda.
// quando: { hora, min, dia_semana? (0=dom), dia_mes? }
const ROTINAS = [
  { id: 'sentinela-saude', agente: 'sentinela', quando: { hora: 6, min: 0 }, fn: saude },
  // a sonda dispara rajadas e conexões lentas: semanal (domingo de madrugada), para não pesar na VM compartilhada
  { id: 'sentinela-sonda', agente: 'sentinela', quando: { hora: 4, min: 30, dia_semana: 0 }, fn: sonda },
  { id: 'coordenador-ciclo', agente: 'coordenador', quando: { hora: 7, min: 0 }, fn: ciclo },
  { id: 'coordenador-pendencias', agente: 'coordenador', quando: { hora: 7, min: 5 },
    fn: () => skill('cmcti-deliberacoes/scripts/deliberacoes.js', ['pendencias']) },
  { id: 'suporte-prazos', agente: 'suporte', quando: { hora: 7, min: 10 },
    fn: () => skill('cmcti-suporte/scripts/sla.js', [BANCO]) },
  { id: 'articulacao-fomento', agente: 'articulacao', quando: { hora: 7, min: 15, dia_semana: 1 },
    fn: () => skill('cmcti-articulacao/scripts/articulacao.js', ['fomento']) },
  { id: 'indicadores-relatorio', agente: 'indicadores', quando: { hora: 7, min: 30, dia_mes: 1 },
    fn: () => skill('cmcti-relatorio/scripts/relatorio.js', []) },
];

function skill(rel, args) {
  const r = spawnSync(process.execPath, [path.join(raiz, 'skills', rel), ...args], { encoding: 'utf8', timeout: 120000, cwd: raiz });
  return { codigo: r.status ?? 2, texto: (r.stdout || '') + (r.status !== 0 && r.stderr ? `\n\n[erro]\n${r.stderr.slice(0, 2000)}` : '') };
}

async function saude() {
  try {
    const res = await fetch(APP + '/saude', { signal: AbortSignal.timeout(15000) });
    const s = await res.json();
    const ok = res.ok && s.status === 'ok' && s.auditoria_integra === true && s.chave_dev === false;
    return { codigo: ok ? 0 : 1, texto: `# Saúde da plataforma\n\n- HTTP ${res.status}\n- status: ${s.status}\n- versão: ${s.versao}\n- trilha de auditoria íntegra: ${s.auditoria_integra}\n- chave de desenvolvimento: ${s.chave_dev}\n` };
  } catch (e) { return { codigo: 2, texto: `# Saúde da plataforma\n\nFalha ao consultar ${APP}/saude: ${e.message}\n` }; }
}

function sonda() {
  if (!URL_PUBLICA) return { codigo: 2, texto: 'CMCTI_URL_PUBLICA não definida: sonda não executada.\n' };
  const r = spawnSync(process.execPath, [path.join(raiz, 'scripts/sondar-seguranca.js'), URL_PUBLICA], { encoding: 'utf8', timeout: 300000, cwd: raiz });
  return { codigo: r.status ?? 2, texto: `# Sonda de segurança (modo seguro) — ${URL_PUBLICA}\n\n\`\`\`\n${(r.stdout || '') + (r.stderr || '')}\n\`\`\`\n` };
}

// Ciclo: a última reunião realizada (até D+30) e a próxima registrada, se houver.
function ciclo(agora = new Date()) {
  const hoje = iso(local(agora));
  const reunioes = JSON.parse(fs.readFileSync(path.join(raiz, 'data/reunioes.json'), 'utf8'));
  const lista = (Array.isArray(reunioes) ? reunioes : reunioes.reunioes || []).filter((r) => r.data && r.numero);
  const lim = iso(new Date(new Date(hoje).getTime() - 30 * 864e5));
  const alvo = [];
  const passada = lista.filter((r) => r.data <= hoje && r.data >= lim).sort((a, b) => a.data.localeCompare(b.data)).pop();
  const futura = lista.filter((r) => r.data > hoje).sort((a, b) => a.data.localeCompare(b.data))[0];
  if (passada) alvo.push(passada);
  if (futura) alvo.push(futura);
  if (!alvo.length) return { codigo: 0, texto: 'Nenhuma reunião nos últimos 30 dias nem registrada à frente. Registrar a próxima com a skill cmcti-pauta-convite.\n' };
  let codigo = 0; const partes = [];
  for (const r of alvo) {
    const x = skill('cmcti-ciclo-reuniao/scripts/ciclo.js', ['situacao', '--data', r.data, '--numero', String(r.numero), '--hoje', hoje]);
    codigo = Math.max(codigo, x.codigo); partes.push(x.texto);
  }
  return { codigo, texto: partes.join('\n\n') };
}

// Chave do período da rotina: a rotina roda uma vez por período, assim que o horário do período passa.
function periodo(rot, agora = new Date()) {
  const l = local(agora);
  const q = rot.quando;
  const minutoHoje = l.getUTCHours() * 60 + l.getUTCMinutes();
  const passou = minutoHoje >= q.hora * 60 + q.min;
  if (q.dia_mes) {
    const chave = `${l.getUTCFullYear()}-${String(l.getUTCMonth() + 1).padStart(2, '0')}`;
    const ok = l.getUTCDate() > q.dia_mes || (l.getUTCDate() === q.dia_mes && passou);
    return ok ? chave : null;
  }
  if (q.dia_semana !== undefined) {
    const atras = (l.getUTCDay() - q.dia_semana + 7) % 7;
    if (atras === 0 && !passou) return null; // ainda não chegou a hora hoje; período anterior já devia ter rodado
    return 'sem-' + iso(new Date(l.getTime() - atras * 864e5));
  }
  return passou ? iso(l) : null;
}

const ARQ_SITUACAO = () => path.join(SAIDA, 'situacao.json');
const lerSituacao = () => { try { return JSON.parse(fs.readFileSync(ARQ_SITUACAO(), 'utf8')); } catch { return { rotinas: {} }; } };
function salvar(obj, arq) { const t = arq + '.tmp'; fs.writeFileSync(t, typeof obj === 'string' ? obj : JSON.stringify(obj, null, 2)); fs.renameSync(t, arq); }

async function executar(rot, sit, chave) {
  const ini = Date.now();
  let r;
  try { r = await rot.fn(); } catch (e) { r = { codigo: 2, texto: `Falha: ${e.message}\n` }; }
  const dia = iso(local());
  fs.mkdirSync(path.join(SAIDA, dia), { recursive: true });
  const arq = path.join(dia, `${rot.id}.md`);
  salvar(r.texto || '(sem saída)\n', path.join(SAIDA, arq));
  const estado = r.codigo === 0 ? 'ok' : r.codigo === 1 ? 'alerta' : 'falha';
  sit.rotinas[rot.id] = { agente: rot.agente, periodo: chave, quando: new Date().toISOString(), estado, codigo: r.codigo, arquivo: arq, segundos: Math.round((Date.now() - ini) / 1000) };
  sit.atualizado = new Date().toISOString();
  salvar(sit, ARQ_SITUACAO());
  log(`rotina=${rot.id} agente=${rot.agente} estado=${estado} arquivo=${arq}`);
}

function limpar() {
  const lim = iso(new Date(Date.now() - RETER_DIAS * 864e5));
  for (const d of fs.readdirSync(SAIDA)) if (/^\d{4}-\d{2}-\d{2}$/.test(d) && d < lim) fs.rmSync(path.join(SAIDA, d), { recursive: true, force: true });
}

async function principal() {
  fs.mkdirSync(SAIDA, { recursive: true });
  const sit = lerSituacao();
  sit.rotinas = sit.rotinas || {};
  if (process.argv.includes('--uma-vez')) {
    let pior = 0;
    for (const rot of ROTINAS) { await executar(rot, sit, 'manual-' + iso(local())); pior = Math.max(pior, sit.rotinas[rot.id].codigo); }
    process.exit(pior >= 2 ? 1 : 0);
  }
  log(`agendador iniciado: ${ROTINAS.length} rotinas, saída em ${SAIDA}`);
  for (;;) {
    for (const rot of ROTINAS) {
      const chave = periodo(rot);
      if (chave && sit.rotinas[rot.id]?.periodo !== chave) await executar(rot, sit, chave);
    }
    try { limpar(); fs.writeFileSync(path.join(SAIDA, '.vivo'), new Date().toISOString()); } catch (e) { log('aviso:', e.message); }
    await new Promise((ok) => setTimeout(ok, 60000));
  }
}

if (require.main === module) principal().catch((e) => { console.error('ERRO DO AGENDADOR:', e); process.exit(1); });
module.exports = { ROTINAS, periodo, local };
