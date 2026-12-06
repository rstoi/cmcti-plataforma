// Renderizador Markdown mínimo e seguro (escapa todo HTML de entrada).
// Suporta: títulos, parágrafos, listas, tabelas simples, citações, código, **negrito**, *itálico*, `código`, [links](url).
'use strict';
const { esc } = require('./html');

function inline(t) {
  return esc(t)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\(((?:https?:\/\/|\/|#|mailto:)[^)\s]*)\)/g, (_, txt, url) => `<a href="${url.replace(/"/g, '&quot;')}">${txt}</a>`);
}

function markdown(md) {
  const linhas = String(md || '').replace(/\r/g, '').split('\n');
  const out = [];
  let i = 0;
  const ehTabela = (l) => /^\s*\|.*\|\s*$/.test(l);
  while (i < linhas.length) {
    const l = linhas[i];
    if (/^```/.test(l)) {
      const bloco = [];
      i++;
      while (i < linhas.length && !/^```/.test(linhas[i])) bloco.push(linhas[i++]);
      i++;
      out.push(`<pre><code>${esc(bloco.join('\n'))}</code></pre>`);
      continue;
    }
    const t = l.match(/^(#{1,6})\s+(.*)$/);
    if (t) {
      const n = Math.min(t[1].length + 1, 6);
      const id = t[2].toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      out.push(`<h${n} id="${id}">${inline(t[2])}</h${n}>`);
      i++;
      continue;
    }
    if (ehTabela(l) && i + 1 < linhas.length && /^\s*\|[\s:|-]+\|\s*$/.test(linhas[i + 1])) {
      const cel = (x) => x.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      const cab = cel(l);
      i += 2;
      const corpo = [];
      while (i < linhas.length && ehTabela(linhas[i])) corpo.push(cel(linhas[i++]));
      out.push(
        `<div class="tabela"><table><thead><tr>${cab.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>` +
          corpo.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('') +
          '</tbody></table></div>'
      );
      continue;
    }
    if (/^\s*([-*]|\d+\.)\s+/.test(l)) {
      const ordenada = /^\s*\d+\./.test(l);
      const itens = [];
      while (i < linhas.length && /^\s*([-*]|\d+\.)\s+/.test(linhas[i])) itens.push(linhas[i++].replace(/^\s*([-*]|\d+\.)\s+/, ''));
      out.push(`<${ordenada ? 'ol' : 'ul'}>${itens.map((x) => `<li>${inline(x)}</li>`).join('')}</${ordenada ? 'ol' : 'ul'}>`);
      continue;
    }
    if (/^>\s?/.test(l)) {
      const q = [];
      while (i < linhas.length && /^>\s?/.test(linhas[i])) q.push(linhas[i++].replace(/^>\s?/, ''));
      out.push(`<blockquote><p>${inline(q.join(' '))}</p></blockquote>`);
      continue;
    }
    if (/^---+\s*$/.test(l)) { out.push('<hr>'); i++; continue; }
    if (!l.trim()) { i++; continue; }
    const p = [];
    while (i < linhas.length && linhas[i].trim() && !/^(#{1,6}\s|```|>|\s*([-*]|\d+\.)\s)/.test(linhas[i]) && !ehTabela(linhas[i])) p.push(linhas[i++]);
    out.push(`<p>${inline(p.join(' '))}</p>`);
  }
  return out.join('\n');
}

/** Lê frontmatter YAML simples (chave: valor) de um SKILL.md. */
function frontmatter(md) {
  const m = String(md).match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) return { meta: {}, corpo: md };
  const meta = {};
  for (const linha of m[1].split(/\r?\n/)) {
    const kv = linha.match(/^([A-Za-z_-]+):\s*(.*)$/);
    if (kv) meta[kv[1]] = kv[2].replace(/^["']|["']$/g, '');
  }
  return { meta, corpo: m[2] };
}

module.exports = { markdown, frontmatter, inline };
