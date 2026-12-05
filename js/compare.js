// Comparaison de deux PDF : différences de texte mot à mot, vue côte à côte, liste des changements, rapport
import { S, $, h, toast, busy, saveFile, baseName, pageText } from './core.js';
import { textRuns } from './textedit.js';
import { rotVec } from './geom.js';
import { loadFile } from './sidebar.js';

// ---------- Différences (algorithme de Myers) ----------
function myers(a, b, maxD = 2500) {
  let pre = 0; while (pre < a.length && pre < b.length && a[pre] === b[pre]) pre++;
  let suf = 0; while (suf < a.length - pre && suf < b.length - pre && a[a.length - 1 - suf] === b[b.length - 1 - suf]) suf++;
  const A = a.slice(pre, a.length - suf), B = b.slice(pre, b.length - suf), N = A.length, M = B.length;
  const ops = [];
  for (let i = 0; i < pre; i++) ops.push(['=', i, i]);
  const mid = core(A, B, N, M, maxD);
  for (const o of mid) ops.push(o[0] === '=' ? ['=', o[1] + pre, o[2] + pre] : o[0] === '-' ? ['-', o[1] + pre] : ['+', o[1] + pre]);
  for (let i = 0; i < suf; i++) ops.push(['=', a.length - suf + i, b.length - suf + i]);
  return ops;
}
function core(A, B, N, M, maxD) {
  const all = () => [...A.map((_, i) => ['-', i]), ...B.map((_, j) => ['+', j])];
  if (!N || !M) return all();
  const MAX = Math.min(N + M, maxD), off = MAX + 1, v = new Int32Array(2 * MAX + 3), trace = [];
  let D = -1;
  outer: for (let d = 0; d <= MAX; d++) {
    trace.push(v.slice(off - d - 1, off + d + 2));
    for (let k = -d; k <= d; k += 2) {
      let x = (k === -d || (k !== d && v[off + k - 1] < v[off + k + 1])) ? v[off + k + 1] : v[off + k - 1] + 1, y = x - k;
      while (x < N && y < M && A[x] === B[y]) { x++; y++; }
      v[off + k] = x;
      if (x >= N && y >= M) { D = d; break outer; }
    }
  }
  if (D < 0) return all();   // trop de différences : tout le bloc est considéré comme remplacé
  const out = []; let x = N, y = M;
  for (let d = D; d > 0; d--) {
    const t = trace[d], at = (k) => t[k + d + 1], k = x - y;
    const pk = (k === -d || (k !== d && at(k - 1) < at(k + 1))) ? k + 1 : k - 1, px = at(pk), py = px - pk;
    while (x > px && y > py) { out.push(['=', x - 1, y - 1]); x--; y--; }
    if (x === px) out.push(['+', y - 1]); else out.push(['-', x - 1]);
    x = px; y = py;
  }
  while (x > 0 && y > 0) { out.push(['=', x - 1, y - 1]); x--; y--; }
  return out.reverse();
}

// ---------- Extraction ----------
let mctx = null;
async function extract(pages) {
  const lines = [];   // {key, words:[{text, page, poly}]}
  for (const [pi, p] of pages.entries()) {
    for (const r of await textRuns(p)) {
      // position des mots dans la ligne : proportion mesurée avec une police courante (plus juste qu'au nombre de caractères)
      mctx ??= document.createElement('canvas').getContext('2d'); mctx.font = '20px Helvetica, Arial, sans-serif';
      const words = [], L = mctx.measureText(r.text).width || 1, at = (n) => mctx.measureText(r.text.slice(0, n)).width;
      for (const m of r.text.matchAll(/\S+/g)) {
        const u0 = (r.len * at(m.index)) / L, u1 = (r.len * at(m.index + m[0].length)) / L;
        const poly = [[u0, -0.85 * r.size], [u1, -0.85 * r.size], [u1, 0.25 * r.size], [u0, 0.25 * r.size]].map(([u, v]) => { const [dx, dy] = rotVec(u, v, r.angle || 0); return [r.x + dx, r.y + dy]; });
        words.push({ text: m[0], page: pi, poly });
      }
      if (words.length) lines.push({ key: words.map((w) => w.text).join(' '), words });
    }
  }
  return lines;
}

/** → [{type:'del'|'ins'|'mod', a:[mots], b:[mots], aAt, bAt}] */
function compare(LA, LB) {
  const changes = [];
  let lastA = LA[0]?.words[0] || null, lastB = LB[0]?.words[0] || null;
  const push = (a, b) => { if (a.length || b.length) changes.push({ type: a.length && b.length ? 'mod' : a.length ? 'del' : 'ins', a, b, aAt: a[0] || lastA, bAt: b[0] || lastB }); };
  const lineOps = myers(LA.map((l) => l.key), LB.map((l) => l.key));
  let i = 0;
  while (i < lineOps.length) {
    const o = lineOps[i];
    if (o[0] === '=') { lastA = LA[o[1]].words.at(-1); lastB = LB[o[2]].words.at(-1); i++; continue; }
    const wa = [], wb = [];
    while (i < lineOps.length && lineOps[i][0] !== '=') { const q = lineOps[i++]; if (q[0] === '-') wa.push(...LA[q[1]].words); else wb.push(...LB[q[1]].words); }
    if (!wa.length || !wb.length) { push(wa, wb); if (wa.length) lastA = wa.at(-1); if (wb.length) lastB = wb.at(-1); continue; }
    let ca = [], cb = [];
    for (const w of myers(wa.map((x) => x.text), wb.map((x) => x.text), 1500)) {
      if (w[0] === '=') { push(ca, cb); ca = []; cb = []; lastA = wa[w[1]]; lastB = wb[w[2]]; }
      else if (w[0] === '-') ca.push(wa[w[1]]); else cb.push(wb[w[1]]);
    }
    push(ca, cb);
    lastA = wa.at(-1); lastB = wb.at(-1);
  }
  return changes;
}

// ---------- Vue ----------
const NS = 'http://www.w3.org/2000/svg';
function buildPane(pane, pages, side, changes) {
  const marks = pages.map(() => []);
  changes.forEach((c, ci) => { for (const w of c[side]) marks[w.page].push([w.poly, ci]); });
  const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { io.unobserve(e.target); paint(e.target); } }, { root: pane, rootMargin: '500px' });
  const paint = async (div) => {
    const p = pages[+div.dataset.i], w = div.clientWidth, [dw] = p.rot % 180 ? [p.h] : [p.w];
    const vp = p.proxy.getViewport({ scale: Math.min(3, (w / dw) * Math.min(window.devicePixelRatio || 1, 2)), rotation: (p.irot + p.rot) % 360 });
    const c = h('canvas'); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
    div.prepend(c);
    try { await p.proxy.render({ canvas: c, viewport: vp }).promise; } catch (e) { console.warn(e); }
  };
  pages.forEach((p, i) => {
    const [dw, dh] = p.rot % 180 ? [p.h, p.w] : [p.w, p.h];
    const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', `0 0 ${dw} ${dh}`);
    const g = document.createElementNS(NS, 'g');
    g.setAttribute('transform', ['', `translate(${p.h},0) rotate(90)`, `translate(${p.w},${p.h}) rotate(180)`, `translate(0,${p.w}) rotate(270)`][p.rot / 90]);
    for (const [poly, ci] of marks[i]) { const el = document.createElementNS(NS, 'polygon'); el.setAttribute('points', poly.map((q) => q.join(',')).join(' ')); el.dataset.c = ci; g.append(el); }
    svg.append(g);
    const div = h('div', { class: 'cpage', dataset: { i }, style: `aspect-ratio:${dw}/${dh}` }, svg, h('span', { class: 'cnum', text: i + 1 }));
    pane.append(div); io.observe(div);
  });
  return io;
}

const clip = (ws, n = 110) => { const s = ws.map((w) => w.text).join(' '); return s.length > n ? s.slice(0, n) + '…' : s; };
const LABEL = { del: 'Absent du second', ins: 'Ajouté dans le second', mod: 'Modifié' };

function report(nameA, nameB, changes) {
  const out = [`# Comparaison de documents`, '', `- Premier document : ${nameA}`, `- Second document : ${nameB}`, `- ${changes.length} différence${changes.length > 1 ? 's' : ''} de texte`, ''];
  changes.forEach((c, i) => {
    out.push(`## ${i + 1}. ${LABEL[c.type]} (page ${(c.aAt?.page ?? 0) + 1} → page ${(c.bAt?.page ?? 0) + 1})`, '');
    if (c.a.length) out.push('- Premier : ' + c.a.map((w) => w.text).join(' '));
    if (c.b.length) out.push('- Second : ' + c.b.map((w) => w.text).join(' '));
    out.push('');
  });
  return out.join('\n');
}

export async function compareWith(file) {
  let other = null;
  const res = await busy('Comparaison des documents', async () => {
    other = await loadFile(file);
    if (!other) return null;
    const A = S.pages, B = other.pages;
    const [LA, LB] = [await extract(A), await extract(B)];
    return { A, B, LA, LB, changes: LA.length || LB.length ? compare(LA, LB) : [] };
  });
  const cleanup = () => { if (!other) return; try { other.src.pdf.loadingTask.destroy(); } catch {} S.sources.delete(other.src.id); for (const p of other.pages) S.reg.delete(p.id); };
  if (!res) { cleanup(); return; }
  const { A, B, LA, LB, changes } = res;
  const nameA = S.name, nameB = file.name;
  const noText = !LA.length && !LB.length ? 'Aucun des deux documents ne contient de texte.' : !LA.length ? 'Le document ouvert ne contient pas de texte : lancez d\'abord l\'OCR.' : !LB.length ? 'Le second document ne contient pas de texte (document scanné) : ouvrez-le d\'abord, lancez l\'OCR et enregistrez-le.' : '';

  const count = (t) => changes.filter((c) => c.type === t).length;
  const paneA = h('div', { class: 'cpane', id: 'cmp-a' }), paneB = h('div', { class: 'cpane', id: 'cmp-b' });
  const list = h('div', { class: 'clist', id: 'cmp-list' });
  let cur = -1;
  const pos = h('span', { class: 'mono', text: changes.length ? `0/${changes.length}` : '' });
  let lock = 0;
  const center = (pane, ci) => {
    const el = pane.querySelector(`polygon[data-c="${ci}"]`); if (!el) return false;
    const r = el.getBoundingClientRect(), pr = pane.getBoundingClientRect();
    pane.scrollTop += r.top - pr.top - pane.clientHeight / 3; return true;
  };
  const anchor = (pane, w) => {   // différence sans surlignage de ce côté : on se place à l'endroit correspondant
    if (!w) return; const div = pane.querySelector(`.cpage[data-i="${w.page}"]`); if (!div) return;
    const svg = div.querySelector('svg'), vb = svg.viewBox.baseVal, m = svg.querySelector('g').transform.baseVal.consolidate()?.matrix;
    const pt = new DOMPoint(w.poly[0][0], w.poly[0][1]); const q = m ? pt.matrixTransform(m) : pt;
    pane.scrollTop = div.offsetTop + (q.y / vb.height) * div.offsetHeight - pane.clientHeight / 3;
  };
  const go = (i) => {
    if (!changes.length) return;
    cur = (i + changes.length) % changes.length; const c = changes[cur];
    lock = Date.now() + 250;
    if (!center(paneA, cur)) anchor(paneA, c.aAt);
    if (!center(paneB, cur)) anchor(paneB, c.bAt);
    for (const el of overlay.querySelectorAll('polygon.cur, .citem.on')) el.classList.remove('cur', 'on');
    for (const el of overlay.querySelectorAll(`polygon[data-c="${cur}"]`)) el.classList.add('cur');
    const item = list.children[cur]; item?.classList.add('on'); item?.scrollIntoView({ block: 'nearest' });
    pos.textContent = `${cur + 1}/${changes.length}`;
  };
  const close = () => { ioA.disconnect(); ioB.disconnect(); overlay.remove(); removeEventListener('keydown', onKey, true); cleanup(); };
  const onKey = (e) => {
    if (e.target.closest?.('input, textarea')) return;
    if (e.key === 'Escape') { e.stopPropagation(); close(); }
    else if (e.key === 'ArrowDown' || e.key === 'n') { e.stopPropagation(); e.preventDefault(); go(cur + 1); }
    else if (e.key === 'ArrowUp' || e.key === 'p') { e.stopPropagation(); e.preventDefault(); go(cur - 1); }
    else e.stopPropagation();
  };

  changes.forEach((c, i) => list.append(h('button', { class: 'citem ' + c.type, onclick: () => go(i) },
    h('span', { class: 'ctag', text: LABEL[c.type] }), h('small', { text: ` p. ${(c.aAt?.page ?? 0) + 1}` + ((c.bAt?.page ?? 0) !== (c.aAt?.page ?? 0) ? ` → p. ${(c.bAt?.page ?? 0) + 1}` : '') }),
    c.a.length ? h('span', { class: 'cdel', text: clip(c.a) }) : null, c.b.length ? h('span', { class: 'cins', text: clip(c.b) }) : null)));
  if (!changes.length) list.append(h('p', { class: 'empty', text: noText || 'Aucune différence de texte entre les deux documents.' }),
    h('p', { class: 'empty', text: 'La comparaison porte sur le texte. Les images, les tracés et la mise en forme ne sont pas comparés.' }));

  const overlay = h('div', { id: 'compare' },
    h('div', { class: 'cbar' },
      h('strong', { text: 'Comparaison' }),
      h('span', { class: 'chip cdel-chip', text: `${count('del')} absent${count('del') > 1 ? 's' : ''} du second` }),
      h('span', { class: 'chip cins-chip', text: `${count('ins')} ajout${count('ins') > 1 ? 's' : ''}` }),
      h('span', { class: 'chip cmod-chip', text: `${count('mod')} modification${count('mod') > 1 ? 's' : ''}` }),
      h('span', { class: 'grow' }),
      h('button', { class: 'ghost sm', text: '↑ Précédente', onclick: () => go(cur - 1), disabled: !changes.length }), pos,
      h('button', { class: 'ghost sm', text: 'Suivante ↓', onclick: () => go(cur + 1), disabled: !changes.length }),
      h('button', { class: 'ghost sm', text: 'Exporter le rapport', disabled: !changes.length, onclick: () => saveFile(new Blob([report(nameA, nameB, changes)], { type: 'text/markdown' }), `${baseName()}-comparaison.md`) }),
      h('button', { class: 'primary sm', text: 'Fermer', onclick: close })),
    h('div', { class: 'cbody' },
      h('div', { class: 'ccol' }, h('div', { class: 'ctitle' }, h('b', { text: 'Document ouvert' }), h('span', { text: nameA + ` · ${A.length} p.` })), paneA),
      h('div', { class: 'ccol' }, h('div', { class: 'ctitle' }, h('b', { text: 'Second document' }), h('span', { text: nameB + ` · ${B.length} p.` })), paneB),
      list));
  document.body.append(overlay);
  const ioA = buildPane(paneA, A, 'a', changes), ioB = buildPane(paneB, B, 'b', changes);
  for (const [src, dst] of [[paneA, paneB], [paneB, paneA]]) src.addEventListener('scroll', () => {
    if (Date.now() < lock) return;
    lock = Date.now() + 40;
    dst.scrollTop = (src.scrollTop / Math.max(1, src.scrollHeight - src.clientHeight)) * (dst.scrollHeight - dst.clientHeight);
  }, { passive: true });
  addEventListener('keydown', onKey, true);
  if (changes.length) requestAnimationFrame(() => go(0));
  else if (noText) toast(noText);
}
export const _test = { myers, compare };
