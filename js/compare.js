// Comparaison de deux PDF : différences de texte mot à mot et différences visuelles (images, tracés, mise en forme),
// vue côte à côte, liste des changements, rapport
import { S, $, h, toast, busy, saveFile, baseName } from './core.js';
import { textRuns } from './textedit.js';
import { rotVec } from './geom.js';
import { loadFile } from './sidebar.js';
import { tr, lang } from './i18n.js';

// ---------- Différences de texte (algorithme de Myers) ----------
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

// ---------- Différences visuelles (pixels) ----------
const disp = (p) => (p.rot % 180 ? [p.h, p.w] : [p.w, p.h]);
const VW = 760, CELL = 8;

async function raster(p) {
  const [dw, dh] = disp(p), k = VW / dw;
  const vp = p.proxy.getViewport({ scale: k, rotation: (p.irot + p.rot) % 360 });
  const canvas = h('canvas'); canvas.width = VW; canvas.height = Math.max(1, Math.round(dh * k));
  await p.proxy.render({ canvas, viewport: vp }).promise;
  return { canvas, k, dw, dh };
}
function crop(src, b) {
  const m = 8, x = Math.max(0, b.x - m), y = Math.max(0, b.y - m), w = Math.min(src.width - x, b.w + 2 * m), hh = Math.min(src.height - y, b.h + 2 * m);
  if (w < 1 || hh < 1) return null;
  const s = Math.min(1, 132 / w, 96 / hh), c = h('canvas'); c.width = Math.max(1, Math.round(w * s)); c.height = Math.max(1, Math.round(hh * s));
  c.getContext('2d').drawImage(src, x, y, w, hh, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.72);
}

/** Compare les pages de même rang. → [{page, label, a:{x,y,w,h}|null, b:{…}|null, ta, tb}] (coordonnées « telles qu'affichées ») */
async function visualDiff(A, B, onProgress) {
  const out = [], n = Math.max(A.length, B.length);
  let thumbs = 0;
  for (let i = 0; i < n; i++) {
    onProgress?.(i, n);
    const pa = A[i], pb = B[i];
    if (!pa || !pb) { const [dw, dh] = disp(pa || pb); const full = { x: 0, y: 0, w: dw, h: dh }; out.push({ page: i, label: pa ? 'Page absente du second document' : 'Page ajoutée dans le second document', a: pa ? full : null, b: pb ? full : null }); continue; }
    const ra = await raster(pa), rb = await raster(pb);
    const fullA = { x: 0, y: 0, w: ra.dw, h: ra.dh }, fullB = { x: 0, y: 0, w: rb.dw, h: rb.dh };
    const done = () => { ra.canvas.width = rb.canvas.width = 0; };
    const Ha = ra.canvas.height, Hb = rb.canvas.height, H = Math.min(Ha, Hb);
    if (Math.abs(Ha - Hb) / Math.max(Ha, Hb) > 0.02) { out.push({ page: i, label: 'Format ou orientation de page différent', a: fullA, b: fullB }); done(); continue; }
    const da = ra.canvas.getContext('2d').getImageData(0, 0, VW, H).data, db = rb.canvas.getContext('2d').getImageData(0, 0, VW, H).data;
    const cols = Math.ceil(VW / CELL), rows = Math.ceil(H / CELL), grid = new Uint16Array(cols * rows);
    for (let y = 0, q = 0; y < H; y++) { const row = (y >> 3) * cols; for (let x = 0; x < VW; x++, q += 4) {
      if (Math.abs(da[q] - db[q]) + Math.abs(da[q + 1] - db[q + 1]) + Math.abs(da[q + 2] - db[q + 2]) > 96) grid[row + (x >> 3)]++;
    } }
    const mark = new Uint8Array(cols * rows); let changed = 0;
    for (let c = 0; c < grid.length; c++) if (grid[c] >= 3) { mark[c] = 1; changed++; }
    if (!changed) { done(); continue; }
    if (changed / grid.length > 0.4) { out.push({ page: i, label: 'Page largement différente', a: fullA, b: fullB, ta: crop(ra.canvas, { x: 0, y: 0, w: VW, h: H }), tb: crop(rb.canvas, { x: 0, y: 0, w: VW, h: H }) }); done(); continue; }
    // on épaissit d'une case pour réunir les lettres d'un même mot, puis on regroupe les cases voisines
    const fat = new Uint8Array(cols * rows);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (mark[r * cols + c]) for (let dr = -1; dr <= 1; dr++) for (let dc = -2; dc <= 2; dc++) { const rr = r + dr, cc = c + dc; if (rr >= 0 && rr < rows && cc >= 0 && cc < cols) fat[rr * cols + cc] = 1; }
    const boxes = [], stack = [];
    for (let s = 0; s < fat.length; s++) {
      if (!fat[s]) continue;
      let c0 = cols, c1 = -1, r0 = rows, r1 = -1, weight = 0;
      stack.push(s); fat[s] = 0;
      while (stack.length) {
        const q = stack.pop(), r = (q / cols) | 0, c = q - r * cols;
        if (mark[q]) { weight += grid[q]; if (c < c0) c0 = c; if (c > c1) c1 = c; if (r < r0) r0 = r; if (r > r1) r1 = r; }
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { const rr = r + dr, cc = c + dc; if (rr >= 0 && rr < rows && cc >= 0 && cc < cols && fat[rr * cols + cc]) { fat[rr * cols + cc] = 0; stack.push(rr * cols + cc); } }
      }
      if (weight >= 14 && c1 >= 0) boxes.push({ x: c0 * CELL, y: r0 * CELL, w: (c1 - c0 + 1) * CELL, h: (r1 - r0 + 1) * CELL });
    }
    if (boxes.length > 70) { out.push({ page: i, label: 'Page largement différente', a: fullA, b: fullB }); done(); continue; }
    boxes.sort((p, q) => p.y - q.y || p.x - q.x);
    for (const bx of boxes) {
      const it = { page: i, label: 'Différence visuelle', a: { x: bx.x / ra.k, y: bx.y / ra.k, w: bx.w / ra.k, h: bx.h / ra.k }, b: { x: bx.x / rb.k, y: bx.y / rb.k, w: bx.w / rb.k, h: bx.h / rb.k } };
      if (thumbs++ < 120) { it.ta = crop(ra.canvas, bx); it.tb = crop(rb.canvas, bx); }
      out.push(it);
    }
    done();
  }
  return out;
}

// ---------- Vue ----------
const NS = 'http://www.w3.org/2000/svg';
function buildPane(pane, pages, side, changes) {
  const marks = pages.map(() => []);
  changes.forEach((c, ci) => { for (const w of c[side]) marks[w.page].push([w.poly, ci]); });
  const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { io.unobserve(e.target); paint(e.target); } }, { root: pane, rootMargin: '500px' });
  const paint = async (div) => {
    const p = pages[+div.dataset.i], w = div.clientWidth, [dw] = disp(p);
    const vp = p.proxy.getViewport({ scale: Math.min(3, (w / dw) * Math.min(window.devicePixelRatio || 1, 2)), rotation: (p.irot + p.rot) % 360 });
    const c = h('canvas'); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
    div.prepend(c);
    try { await p.proxy.render({ canvas: c, viewport: vp }).promise; } catch (e) { console.warn(e); }
  };
  pages.forEach((p, i) => {
    const [dw, dh] = disp(p);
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
function addBoxes(pane, side, items) {
  items.forEach((it, i) => {
    const b = it[side], svg = pane.querySelector(`.cpage[data-i="${it.page}"] svg`); if (!b || !svg) return;
    const r = document.createElementNS(NS, 'rect'), pad = 2;
    r.setAttribute('x', b.x - pad); r.setAttribute('y', b.y - pad); r.setAttribute('width', b.w + 2 * pad); r.setAttribute('height', b.h + 2 * pad); r.setAttribute('rx', 2);
    r.dataset.v = i; svg.append(r);
  });
}

const clip = (ws, n = 110) => { const s = ws.map((w) => w.text).join(' '); return s.length > n ? s.slice(0, n) + '…' : s; };
const LABEL = { del: 'Absent du second', ins: 'Ajouté dans le second', mod: 'Modifié' };
const plural = (n, one, many) => `${n} ${n > 1 ? many : one}`;

function report(nameA, nameB, changes, visual) {
  const out = ['# Comparaison de documents', '', `- Premier document : ${nameA}`, `- Second document : ${nameB}`, `- ${plural(changes.length, 'différence', 'différences')} de texte`];
  if (visual) out.push(`- ${plural(visual.length, 'différence visuelle', 'différences visuelles')} (pages de même rang superposées)`);
  out.push('', '## Différences de texte', '');
  if (!changes.length) out.push('Aucune.', '');
  changes.forEach((c, i) => {
    out.push(`### ${i + 1}. ${LABEL[c.type]} (page ${(c.aAt?.page ?? 0) + 1} → page ${(c.bAt?.page ?? 0) + 1})`, '');
    if (c.a.length) out.push('- Premier : ' + c.a.map((w) => w.text).join(' '));
    if (c.b.length) out.push('- Second : ' + c.b.map((w) => w.text).join(' '));
    out.push('');
  });
  if (visual) {
    out.push('## Différences visuelles', '');
    if (!visual.length) out.push('Aucune.', '');
    visual.forEach((v, i) => { const b = v.a || v.b; out.push(`${i + 1}. Page ${v.page + 1} : ${v.label}` + (v.label === 'Différence visuelle' ? `, zone de ${Math.round(b.w)} × ${Math.round(b.h)} pt à ${Math.round(b.x)} pt du bord gauche et ${Math.round(b.y)} pt du haut` : '')); });
    out.push('');
  }
  return out.map((l) => tr(l)).join('\n');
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
  const noText = !LA.length && !LB.length ? 'Aucun des deux documents ne contient de texte : utilisez la comparaison visuelle.' : !LA.length ? 'Le document ouvert ne contient pas de texte : lancez d\'abord l\'OCR, ou utilisez la comparaison visuelle.' : !LB.length ? 'Le second document ne contient pas de texte (document scanné) : utilisez la comparaison visuelle, ou passez-le d\'abord à l\'OCR.' : '';

  let mode = 'text', visual = null, cur = -1, lock = 0;
  const items = () => (mode === 'text' ? changes : visual || []);
  const sel = (i) => (mode === 'text' ? `polygon[data-c="${i}"]` : `rect[data-v="${i}"]`);
  const paneA = h('div', { class: 'cpane', id: 'cmp-a' }), paneB = h('div', { class: 'cpane', id: 'cmp-b' });
  const list = h('div', { class: 'clist', id: 'cmp-list' }), chips = h('span', { class: 'cchips' });
  const pos = h('span', { class: 'mono' });
  const prevB = h('button', { class: 'ghost sm', text: '↑ Précédente', onclick: () => go(cur - 1) }), nextB = h('button', { class: 'ghost sm', text: 'Suivante ↓', onclick: () => go(cur + 1) });
  const repB = h('button', { class: 'ghost sm', text: 'Exporter le rapport', onclick: () => saveFile(new Blob([report(nameA, nameB, changes, visual)], { type: 'text/markdown' }), `${baseName()}-${lang === 'fr' ? 'comparaison' : 'comparison'}.md`) });

  const center = (pane, i) => {
    const el = pane.querySelector(sel(i)); if (!el) return false;
    const r = el.getBoundingClientRect(), pr = pane.getBoundingClientRect();
    pane.scrollTop += r.top - pr.top - pane.clientHeight / 3; return true;
  };
  const anchor = (pane, w) => {   // différence sans surlignage de ce côté : on se place à l'endroit correspondant
    if (!w) return; const div = pane.querySelector(`.cpage[data-i="${w.page}"]`); if (!div) return;
    const svg = div.querySelector('svg'), vb = svg.viewBox.baseVal, m = svg.querySelector('g').transform.baseVal.consolidate()?.matrix;
    const pt = new DOMPoint(w.poly[0][0], w.poly[0][1]); const q = m ? pt.matrixTransform(m) : pt;
    pane.scrollTop = div.offsetTop + (q.y / vb.height) * div.offsetHeight - pane.clientHeight / 3;
  };
  const pageTop = (pane, i) => { const d = pane.querySelector(`.cpage[data-i="${Math.min(i, pane.children.length - 1)}"]`); if (d) pane.scrollTop = d.offsetTop - 12; };
  function go(i) {
    const arr = items(); if (!arr.length) return;
    cur = (i + arr.length) % arr.length; const c = arr[cur];
    lock = Date.now() + 250;
    if (!center(paneA, cur)) mode === 'text' ? anchor(paneA, c.aAt) : pageTop(paneA, c.page);
    if (!center(paneB, cur)) mode === 'text' ? anchor(paneB, c.bAt) : pageTop(paneB, c.page);
    for (const el of overlay.querySelectorAll('svg .cur, .citem.on')) el.classList.remove('cur', 'on');
    for (const el of overlay.querySelectorAll(sel(cur))) el.classList.add('cur');
    const item = list.querySelectorAll('.citem')[cur]; item?.classList.add('on'); item?.scrollIntoView({ block: 'nearest' });
    pos.textContent = `${cur + 1}/${arr.length}`;
  }

  function renderList() {
    const arr = items(); cur = -1;
    list.replaceChildren();
    if (mode === 'text') {
      const count = (t) => changes.filter((c) => c.type === t).length;
      chips.replaceChildren(h('span', { class: 'chip cdel-chip', text: plural(count('del'), 'absent du second', 'absents du second') }), h('span', { class: 'chip cins-chip', text: plural(count('ins'), 'ajout', 'ajouts') }), h('span', { class: 'chip cmod-chip', text: plural(count('mod'), 'modification', 'modifications') }));
      changes.forEach((c, i) => list.append(h('button', { class: 'citem ' + c.type, onclick: () => go(i) },
        h('span', { class: 'ctag', text: LABEL[c.type] }), h('small', { text: ` p. ${(c.aAt?.page ?? 0) + 1}` + ((c.bAt?.page ?? 0) !== (c.aAt?.page ?? 0) ? ` → p. ${(c.bAt?.page ?? 0) + 1}` : '') }),
        c.a.length ? h('span', { class: 'cdel', text: clip(c.a) }) : null, c.b.length ? h('span', { class: 'cins', text: clip(c.b) }) : null)));
      if (!changes.length) list.append(h('p', { class: 'empty', text: noText || 'Aucune différence de texte entre les deux documents.' }),
        h('p', { class: 'empty', text: 'Pour vérifier aussi les images, les tracés et la mise en forme, passez en mode « Visuel ».' }));
    } else {
      const pagesHit = new Set(arr.map((v) => v.page)).size;
      chips.replaceChildren(h('span', { class: 'chip cvis-chip', text: plural(arr.length, 'zone différente', 'zones différentes') }), h('span', { class: 'chip', text: plural(pagesHit, 'page concernée', 'pages concernées') }));
      list.append(h('p', { class: 'empty', text: 'Les pages de même rang sont superposées. Une ligne ajoutée décale tout ce qui suit : ces décalages apparaissent aussi comme des différences.' }));
      arr.forEach((v, i) => list.append(h('button', { class: 'citem vis', onclick: () => go(i) },
        h('span', { class: 'ctag', text: v.label }), h('small', { text: ` p. ${v.page + 1}` }),
        v.ta || v.tb ? h('span', { class: 'cthumbs' }, v.ta ? h('img', { src: v.ta, alt: 'Premier document' }) : h('span'), v.tb ? h('img', { src: v.tb, alt: 'Second document' }) : h('span')) : null)));
      if (!arr.length) list.append(h('p', { class: 'empty', text: 'Aucune différence visuelle : les pages sont identiques à l\'affichage.' }));
    }
    prevB.disabled = nextB.disabled = !arr.length; pos.textContent = arr.length ? `0/${arr.length}` : '';
    repB.disabled = !changes.length && !(visual && visual.length);
    for (const el of overlay.querySelectorAll('svg .cur')) el.classList.remove('cur');
  }

  async function setMode(m) {
    if (m === mode) return;
    if (m === 'visual' && !visual) {
      await busy('Comparaison visuelle', async () => {
        visual = await visualDiff(A, B, (i, n) => { $('#busy-label').textContent = `Comparaison visuelle : page ${i + 1} sur ${n}`; });
        addBoxes(paneA, 'a', visual); addBoxes(paneB, 'b', visual);
      });
      if (!visual) return;
    }
    mode = m; overlay.classList.toggle('visual', m === 'visual');
    for (const b of seg.children) b.classList.toggle('on', b.dataset.m === m);
    renderList();
    if (items().length) go(0);
  }

  const close = () => { ioA.disconnect(); ioB.disconnect(); overlay.remove(); removeEventListener('keydown', onKey, true); cleanup(); };
  const onKey = (e) => {
    if (e.target.closest?.('input, textarea') || !$('#busy').hidden) return;
    if (e.key === 'Escape') { e.stopPropagation(); close(); }
    else if (e.key === 'ArrowDown' || e.key === 'n') { e.stopPropagation(); e.preventDefault(); go(cur + 1); }
    else if (e.key === 'ArrowUp' || e.key === 'p') { e.stopPropagation(); e.preventDefault(); go(cur - 1); }
    else e.stopPropagation();
  };

  const seg = h('span', { class: 'cseg' }, h('button', { class: 'on', dataset: { m: 'text' }, text: 'Texte', onclick: () => setMode('text') }), h('button', { dataset: { m: 'visual' }, text: 'Visuel', id: 'cmp-visual', onclick: () => setMode('visual') }));
  const overlay = h('div', { id: 'compare' },
    h('div', { class: 'cbar' }, h('strong', { text: 'Comparaison' }), seg, chips, h('span', { class: 'grow' }), prevB, pos, nextB, repB, h('button', { class: 'primary sm', text: 'Fermer', onclick: close })),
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
  renderList();
  if (changes.length) requestAnimationFrame(() => go(0));
  else if (noText) toast(noText);
}
export const _test = { myers, compare, visualDiff };
