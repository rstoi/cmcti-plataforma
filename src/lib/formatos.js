// Exportação em formatos abertos: CSV (RFC 4180) e iCalendar (RFC 5545).
'use strict';

function csv(itens) {
  if (!itens.length) return '';
  const cols = [...new Set(itens.flatMap((i) => Object.keys(i)))];
  const cel = (v) => {
    if (v === undefined || v === null) return '';
    const s = Array.isArray(v) ? v.join(' | ') : String(v);
    // Neutraliza injeção de fórmulas em planilhas (CSV injection)
    const seguro = /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
    return /[",\n\r;]/.test(seguro) ? `"${seguro.replace(/"/g, '""')}"` : seguro;
  };
  return '\uFEFF' + [cols.join(','), ...itens.map((i) => cols.map((c) => cel(i[c])).join(','))].join('\r\n') + '\r\n';
}

const escIcs = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

function dataIcs(iso) {
  // Datas só-dia viram VALUE=DATE; data-hora com fuso vira UTC.
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return { valor: iso.replace(/-/g, ''), data: true };
  const d = new Date(iso);
  return { valor: d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, ''), data: false };
}

function dobrar(linha) {
  const out = [];
  let resto = linha;
  while (Buffer.byteLength(resto, 'utf8') > 75) {
    let n = 75;
    while (Buffer.byteLength(resto.slice(0, n), 'utf8') > 75) n--;
    out.push(resto.slice(0, n));
    resto = ' ' + resto.slice(n);
  }
  out.push(resto);
  return out.join('\r\n');
}

function ics(eventos, { nome = 'Agenda CMCTI Campinas', dominio = 'cmcti.local' } = {}) {
  const agora = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const linhas = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//CMCTI Campinas//Plataforma aberta//PT-BR', 'CALSCALE:GREGORIAN',
    `X-WR-CALNAME:${escIcs(nome)}`, 'X-WR-TIMEZONE:America/Sao_Paulo',
  ];
  for (const e of eventos) {
    const ini = dataIcs(e.inicio);
    linhas.push('BEGIN:VEVENT', `UID:${e.id}@${dominio}`, `DTSTAMP:${agora}`);
    linhas.push(ini.data ? `DTSTART;VALUE=DATE:${ini.valor}` : `DTSTART:${ini.valor}`);
    if (e.fim) {
      const fim = dataIcs(e.fim);
      if (fim.data) {
        // DTEND de data é exclusivo
        const d = new Date(e.fim + 'T00:00:00Z');
        d.setUTCDate(d.getUTCDate() + 1);
        linhas.push(`DTEND;VALUE=DATE:${d.toISOString().slice(0, 10).replace(/-/g, '')}`);
      } else linhas.push(`DTEND:${fim.valor}`);
    }
    linhas.push(`SUMMARY:${escIcs(e.titulo)}`);
    if (e.local) linhas.push(`LOCATION:${escIcs(e.local)}`);
    const desc = [e.descricao, e.organizador && `Organização: ${e.organizador}`, e.url].filter(Boolean).join('\n');
    if (desc) linhas.push(`DESCRIPTION:${escIcs(desc)}`);
    if (e.url) linhas.push(`URL:${e.url}`);
    linhas.push(`CATEGORIES:${escIcs(e.categoria)}`, 'END:VEVENT');
  }
  linhas.push('END:VCALENDAR');
  return linhas.map(dobrar).join('\r\n') + '\r\n';
}

module.exports = { csv, ics };
