// Calque d'annotations : rendu SVG, sélection, outils de dessin
import { S, $, h, uid, emit, on, pushUndo, dropUndo, findAnnot, clamp } from './core.js';
import { shapeCmds, toD, translate, LH, NOTE, BOX, rotVec, imageBox, FONT_CSS, bbox } from './geom.js';
import { addAsset, toast } from './core.js';
import { currentPage } from './viewer.js';
import { startEdit } from './textedit.js';
import { views, viewOfNode } from './viewer.js';

const NS = 'http://www.w3.org/2000/svg';
export function sv(tag, attrs, ...kids) {
  const e = document.createElementNS(NS, tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) if (v != null) e.setAttribute(k, v);
  e.append(...kids.filter(Boolean));
  return e;
}

const DRAW = new Set(['rect', 'ellipse', 'line', 'arrow', 'ink', 'redact', 'whiteout', 'area']);
const STICKY = new Set(['ink', 'redact', 'area']);  // outils qui restent actifs après un tracé

// ---------- Montage ----------
export function mountOverlay(view) {
  const svg = sv('svg', { class: 'overlay' });
  view.gSearch = sv('g', { class: 'search' });
  view.gAnnots = sv('g', { class: 'annots' });
  view.gUi = sv('g', { class: 'ui' });
  view.root = sv('g', null, view.gSearch, view.gAnnots, view.gUi);
  svg.append(view.root);
  view.svg = svg;
  const p = view.page, s = S.scale;
  const t = [`scale(${s})`,
    `translate(${p.h * s},0) rotate(90) scale(${s})`,
    `translate(${p.w * s},${p.h * s}) rotate(180) scale(${s})`,
    `translate(0,${p.w * s}) rotate(270) scale(${s})`][p.rot / 90];
  view.root.setAttribute('transform', t);
  view.div.append(svg);
  drawAnnots(view);
  emit('overlay', view);
}

export function drawAnnots(view) {
  if (!view.gAnnots) return;
  view.gAnnots.replaceChildren(...view.page.annots.map(renderAnnot));
  drawSelection(view);
}
export function redrawPage(pageId) { const v = views.get(pageId); if (v) drawAnnots(v); }
export function redrawAll() { for (const v of views.values()) drawAnnots(v); }

function renderAnnot(a) {
  const g = sv('g', { 'data-id': a.id, class: 'a-' + a.type, opacity: a.opacity ?? 1 });
  const d = () => toD(shapeCmds(a));
  const hit = () => sv('path', { d: d(), class: 'hit', fill: 'none', stroke: 'transparent', 'stroke-width': Math.max(a.width || 0, 12 / S.scale) });
  switch (a.type) {
    case 'rect': case 'ellipse':
      g.append(sv('path', { d: d(), fill: a.fill ? a.color : 'none', 'fill-opacity': a.fill ? 0.25 : null, stroke: a.color, 'stroke-width': a.width, 'stroke-linejoin': 'round' }), hit());
      break;
    case 'line': case 'arrow': case 'ink':
      g.append(sv('path', { d: d(), fill: 'none', stroke: a.color, 'stroke-width': a.width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }), hit());
      break;
    case 'highlight':
      g.append(sv('path', { d: d(), fill: a.color }));
      g.setAttribute('opacity', 0.45 * (a.opacity ?? 1));
      break;
    case 'whiteout':
      g.append(sv('path', { d: d(), fill: '#fff' }));
      break;
    case 'redact':
      g.append(sv('path', { d: d(), fill: '#000', 'fill-opacity': 0.82, stroke: '#e03131', 'stroke-width': 1 / S.scale, 'stroke-dasharray': `${4 / S.scale}` }));
      break;
    case 'image':
{
      const { ang, iw, ih, cx, cy } = imageBox(a);
      g.append(sv('image', { href: S.assets.get(a.asset), x: cx - iw / 2, y: cy - ih / 2, width: iw, height: ih, preserveAspectRatio: 'none', transform: ang ? `rotate(${-ang} ${cx} ${cy})` : null }));
    }
      break;
    case 'text': {
      if (a._editing) break;
      const t = sv('text', { x: a.x, y: a.y, 'font-size': a.size, fill: a.color, 'font-family': 'Helvetica, Arial, sans-serif', 'xml:space': 'preserve' });
      a.text.split('\n').forEach((line, i) => {
        const ts = sv('tspan', { x: a.x, y: a.y + a.size + i * a.size * LH }); ts.textContent = line || ' '; t.append(ts);
      });
      if (a.angle) t.setAttribute('transform', `rotate(${-a.angle} ${a.x} ${a.y})`);
      g.append(t);
      break;
    }
    case 'edit': {
      g.append(sv('path', { d: d(), fill: a.bg }));
      if (!a._editing && a.text) {
        const t = sv('text', { x: a.x, y: a.y, 'font-size': a.size, fill: a.color, 'font-family': FONT_CSS[a.font] || FONT_CSS.sans, 'font-weight': a.bold ? 700 : 400, 'font-style': a.italic ? 'italic' : 'normal', 'xml:space': 'preserve', transform: a.angle ? `rotate(${-a.angle} ${a.x} ${a.y})` : null });
        t.textContent = a.text; g.append(t);
      }
      break;
    }
    case 'note': {
      const n = NOTE;
      g.append(
        sv('path', { d: `M${a.x} ${a.y}h${n}v${n * 0.65}l${-n * 0.35} ${n * 0.35}h${-n * 0.65}z`, fill: a.color || '#ffd43b', stroke: '#8a6d00', 'stroke-width': 0.8 }),
        sv('path', { d: `M${a.x + 4} ${a.y + 6}h${n - 8}M${a.x + 4} ${a.y + 10}h${n - 8}M${a.x + 4} ${a.y + 14}h${n - 13}`, stroke: '#8a6d00', 'stroke-width': 1, fill: 'none' }));
      const title = sv('title'); title.textContent = a.text; g.append(title);
      break;
    }
  }
  return g;
}

// ---------- Sélection ----------
export function select(pageId, id) {
  const prev = S.sel;
  S.sel = id ? { pageId, id } : null;
  if (prev && prev.pageId !== pageId) redrawSel(prev.pageId);
  if (pageId) redrawSel(pageId);
  emit('selection');
}
function redrawSel(pageId) { const v = views.get(pageId); if (v) drawSelection(v); }

function drawSelection(view) {
  const ui = view.gUi; if (!ui) return;
  ui.replaceChildren();
  if (!S.sel || S.sel.pageId !== view.page.id) return;
  const a = view.page.annots.find((x) => x.id === S.sel.id);
  const node = view.gAnnots.querySelector(`[data-id="${S.sel.id}"]`);
  if (!a || !node) return;
  let bb; try { bb = node.getBBox(); } catch { return; }
  const k = 1 / S.scale, pad = 3 * k;
  ui.append(sv('rect', { class: 'selbox', x: bb.x - pad, y: bb.y - pad, width: bb.width + 2 * pad, height: bb.height + 2 * pad, 'stroke-width': k, 'stroke-dasharray': `${4 * k} ${3 * k}` }));
  const handle = (x, y, name) => ui.append(sv('rect', { class: 'handle', 'data-h': name, x: x - 4.5 * k, y: y - 4.5 * k, width: 9 * k, height: 9 * k, rx: 2 * k, 'stroke-width': k }));
  if (BOX.has(a.type)) {
    const xs = [a.x, a.x + a.w / 2, a.x + a.w], ys = [a.y, a.y + a.h / 2, a.y + a.h];
    [['nw', 0, 0], ['n', 1, 0], ['ne', 2, 0], ['e', 2, 1], ['se', 2, 2], ['s', 1, 2], ['sw', 0, 2], ['w', 0, 1]]
      .forEach(([n, i, j]) => handle(xs[i], ys[j], n));
  } else if (a.type === 'line' || a.type === 'arrow') {
    handle(a.x1, a.y1, 'p1'); handle(a.x2, a.y2, 'p2');
  }
}

// ---------- Coordonnées ----------
function toBase(view, e) {
  const m = view.root.getScreenCTM().inverse();
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m);
  return [clamp(p.x, 0, view.page.w), clamp(p.y, 0, view.page.h)];
}
export function clientToBase(view, x, y) {
  const p = new DOMPoint(x, y).matrixTransform(view.root.getScreenCTM().inverse());
  return [p.x, p.y];
}
export function baseToClient(view, x, y) {
  const p = new DOMPoint(x, y).matrixTransform(view.root.getScreenCTM());
  return [p.x, p.y];
}

// ---------- Outils ----------
export function setTool(t, pending = null) {
  S.tool = t; S.pending = pending;
  document.body.dataset.tool = t;
  document.body.classList.toggle('drawing', DRAW.has(t) || ['text', 'note', 'place'].includes(t));
  if (t !== 'select') select(null);
  emit('tool');
}

let drag = null;
const pagesEl = () => $('#pages');

export function initAnnots() {
  const el = pagesEl();
  el.addEventListener('pointerdown', onDown);
  el.addEventListener('pointermove', onMove);
  el.addEventListener('pointerup', onUp);
  el.addEventListener('pointercancel', onUp);
  el.addEventListener('dblclick', onDbl);
  document.addEventListener('pointerup', () => { if (S.tool === 'highlight') setTimeout(highlightSelection, 0); });
  el.addEventListener('pointermove', (e) => trackPointer(viewOfNode(e.target), e));
  el.addEventListener('pointerleave', () => { lastPos = null; });
  on('annots', redrawAll);
}

function newAnnot(type, extra) {
  const st = S.style;
  return { id: uid(), type, color: st.color, width: st.width, opacity: st.opacity, ...extra };
}

function onDown(e) {
  if (e.button !== 0 || e.target.closest('.float-edit')) return;
  const view = viewOfNode(e.target);
  if (!view || !view.root) return;
  const tool = S.tool, pt = toBase(view, e), p = view.page;

  if (tool === 'select') {
    const hd = e.target.closest?.('.handle'), g = e.target.closest?.('.annots [data-id]');
    if (hd && S.sel) {
      const f = findAnnot(S.sel);
      drag = { kind: 'resize', view, a: f.a, orig: structuredClone(f.a), handle: hd.dataset.h, start: pt, moved: false };
    } else if (g) {
      select(p.id, g.dataset.id);
      const a = p.annots.find((x) => x.id === g.dataset.id);
      drag = { kind: 'move', view, a, orig: structuredClone(a), start: pt, moved: false };
    } else { if (S.sel) select(null); return; }
    e.preventDefault(); el().setPointerCapture(e.pointerId);
    return;
  }
  if (DRAW.has(tool)) {
    e.preventDefault();
    let a;
    if (tool === 'ink') a = newAnnot('ink', { points: [pt] });
    else if (tool === 'line' || tool === 'arrow') a = newAnnot(tool, { x1: pt[0], y1: pt[1], x2: pt[0], y2: pt[1] });
    else if (tool === 'area') a = { id: uid(), type: 'highlight', color: S.style.hl, opacity: 1, rects: [{ x: pt[0], y: pt[1], w: 0, h: 0 }] };
    else a = newAnnot(tool, { x: pt[0], y: pt[1], w: 0, h: 0, fill: tool === 'rect' || tool === 'ellipse' ? S.style.fill : undefined });
    if (tool === 'redact' || tool === 'whiteout') a.opacity = 1;
    pushUndo(); p.annots.push(a);
    drag = { kind: 'draw', view, a, start: pt };
    el().setPointerCapture(e.pointerId);
    drawAnnots(view);
    return;
  }
  if (tool === 'edittext') { e.preventDefault(); startEdit(view, pt); return; }
  if (tool === 'text' || tool === 'note') {
    e.preventDefault();
    pushUndo();
    const a = tool === 'text'
      ? { id: uid(), type: 'text', x: pt[0] + rotVec(0, -S.style.size * 0.6, p.rot)[0], y: pt[1] + rotVec(0, -S.style.size * 0.6, p.rot)[1], text: '', size: S.style.size, color: S.style.color, opacity: S.style.opacity, angle: p.rot }
      : { id: uid(), type: 'note', x: pt[0] - NOTE / 2, y: pt[1] - NOTE / 2, text: '', color: '#ffd43b' };
    p.annots.push(a);
    setTool('select');
    editText(view, a, true);
    return;
  }
  if (tool === 'place' && S.pending) {
    e.preventDefault();
    const { asset } = S.pending;
    const [w, hh] = p.rot % 180 ? [S.pending.h, S.pending.w] : [S.pending.w, S.pending.h];
    const a = { id: uid(), type: 'image', asset, x: clamp(pt[0] - w / 2, 0, Math.max(0, p.w - w)), y: clamp(pt[1] - hh / 2, 0, Math.max(0, p.h - hh)), w, h: hh, opacity: 1, angle: p.rot };
    pushUndo(); p.annots.push(a);
    setTool('select'); drawAnnots(view); select(p.id, a.id); emit('annots-edited');
  }
}
const el = pagesEl;

function onMove(e) {
  if (!drag) return;
  const { view, a, start } = drag, pt = toBase(view, e);
  const dx = pt[0] - start[0], dy = pt[1] - start[1];
  if (drag.kind === 'draw') {
    if (a.type === 'ink') { const l = a.points[a.points.length - 1]; if (Math.hypot(pt[0] - l[0], pt[1] - l[1]) > 0.8 / S.scale) a.points.push(pt); }
    else if ('x1' in a) {
      a.x2 = pt[0]; a.y2 = pt[1];
      if (e.shiftKey) { const ang = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4), L = Math.hypot(dx, dy); a.x2 = start[0] + L * Math.cos(ang); a.y2 = start[1] + L * Math.sin(ang); }
    } else {
      const r = a.type === 'highlight' ? a.rects[0] : a;
      r.x = Math.min(start[0], pt[0]); r.y = Math.min(start[1], pt[1]); r.w = Math.abs(dx); r.h = Math.abs(dy);
    }
    drawAnnots(view);
    return;
  }
  if (!drag.moved) {
    if (Math.hypot(dx, dy) * S.scale < 3) return;
    drag.moved = true; pushUndo();
  }
  Object.assign(a, structuredClone(drag.orig));
  if (drag.kind === 'move') translate(a, dx, dy);
  else resize(a, drag.orig, drag.handle, pt, e.shiftKey);
  drawAnnots(view);
}

function resize(a, o, hd, pt, shift) {
  if (hd === 'p1') { a.x1 = pt[0]; a.y1 = pt[1]; return; }
  if (hd === 'p2') { a.x2 = pt[0]; a.y2 = pt[1]; return; }
  let x1 = o.x, y1 = o.y, x2 = o.x + o.w, y2 = o.y + o.h;
  if (hd.includes('w')) x1 = pt[0];
  if (hd.includes('e')) x2 = pt[0];
  if (hd.includes('n')) y1 = pt[1];
  if (hd.includes('s')) y2 = pt[1];
  const keep = hd.length === 2 && (a.type === 'image') !== shift;  // images : proportions conservées par défaut
  if (keep && o.w > 0 && o.h > 0) {
    const k = Math.max(Math.abs(x2 - x1) / o.w, Math.abs(y2 - y1) / o.h);
    const w = o.w * k, hh = o.h * k;
    if (hd.includes('w')) x1 = x2 - w; else x2 = x1 + w;
    if (hd.includes('n')) y1 = y2 - hh; else y2 = y1 + hh;
  }
  a.x = Math.min(x1, x2); a.y = Math.min(y1, y2);
  a.w = Math.max(4, Math.abs(x2 - x1)); a.h = Math.max(4, Math.abs(y2 - y1));
}

function onUp(e) {
  if (!drag) return;
  const d = drag; drag = null;
  try { el().releasePointerCapture(e.pointerId); } catch {}
  const { view, a } = d, p = view.page;
  if (d.kind === 'draw') {
    const r = a.type === 'highlight' ? a.rects[0] : a;
    const tiny = a.type === 'ink' ? false : 'x1' in a ? Math.hypot(a.x2 - a.x1, a.y2 - a.y1) < 3 : (r.w < 3 || r.h < 3);
    if (tiny) { p.annots.pop(); dropUndo(); drawAnnots(view); return; }
    if (!STICKY.has(S.tool)) { setTool('select'); select(p.id, a.id); }
    drawAnnots(view);
  }
  emit('annots-edited');
}

function onDbl(e) {
  if (S.tool !== 'select') return;
  const g = e.target.closest?.('.annots [data-id]'); const view = viewOfNode(e.target);
  if (!g || !view) return;
  const a = view.page.annots.find((x) => x.id === g.dataset.id);
  if (a && (a.type === 'text' || a.type === 'note' || a.type === 'edit')) editText(view, a, false);
}

// ---------- Édition de texte ----------
export function editText(view, a, isNew) {
  $('.float-edit')?.blur();
  const isNote = a.type === 'note', isEdit = a.type === 'edit';
  const up = isEdit ? rotVec(0, -0.9 * a.size, a.angle || 0) : [0, 0];
  const [cx, cy] = baseToClient(view, (isNote ? a.x + NOTE + 4 : a.x) + up[0], a.y + up[1]);
  const r = view.div.getBoundingClientRect();
  const ta = h('textarea', { class: 'float-edit' + (isNote ? ' note' : ''), spellcheck: 'false', placeholder: isNote ? 'Votre commentaire…' : 'Texte' });
  ta.value = a.text;
  ta.style.left = cx - r.left + 'px'; ta.style.top = cy - r.top + 'px';
  if (!isNote) { ta.style.fontSize = a.size * S.scale + 'px'; ta.style.lineHeight = LH; ta.style.color = a.color; a._editing = true; }
  if (isEdit) { ta.rows = 1; ta.style.background = a.bg; ta.style.fontFamily = FONT_CSS[a.font] || FONT_CSS.sans; ta.style.fontWeight = a.bold ? 700 : 400; ta.style.fontStyle = a.italic ? 'italic' : 'normal'; ta.style.lineHeight = 1.2; ta.style.padding = '0'; ta.style.marginLeft = '-1px'; }
  const fit = () => { if (isNote) return; ta.style.width = '0'; ta.style.height = '0'; ta.style.width = Math.max(60, ta.scrollWidth + 12) + 'px'; ta.style.height = ta.scrollHeight + 2 + 'px'; };
  view.div.append(ta); fit(); drawAnnots(view);
  ta.addEventListener('input', fit);
  ta.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape' && isEdit) ta.value = isNew ? a.orig : a.text;
    if (e.key === 'Escape' || (e.key === 'Enter' && (isEdit || e.ctrlKey || e.metaKey))) { e.preventDefault(); ta.blur(); } });
  ta.addEventListener('blur', () => {
    const val = isEdit ? ta.value.replace(/\n/g, ' ') : ta.value.replace(/\s+$/, '');
    ta.remove(); delete a._editing;
    const p = view.page;
    if (isEdit) {   // texte vide = ligne effacée ; texte identique à l'original = rien à faire
      if (val === a.orig && isNew) { p.annots = p.annots.filter((x) => x !== a); dropUndo(); }
      else if (val !== a.text) { if (!isNew) pushUndo(); a.text = val; }
      drawAnnots(view); emit('annots-edited'); return;
    }
    if (isNew) {
      if (!val) { p.annots = p.annots.filter((x) => x !== a); dropUndo(); }
      else { a.text = val; select(p.id, a.id); }
    } else if (val !== a.text) {
      pushUndo();
      if (!val) { p.annots = p.annots.filter((x) => x !== a); select(null); } else a.text = val;
    }
    drawAnnots(view); emit('annots-edited');
  }, { once: true });
  setTimeout(() => ta.focus(), 0);
}

// ---------- Surlignage du texte sélectionné ----------
export function highlightSelection() {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || !sel.rangeCount) return false;
  const range = sel.getRangeAt(0);
  if (!range.commonAncestorContainer.parentElement?.closest('#pages') && !$('#pages').contains(range.commonAncestorContainer)) return false;
  const rects = [...range.getClientRects()].filter((r) => r.width > 1 && r.height > 1);
  const byPage = new Map();
  for (const v of views.values()) {
    if (!v.root) continue;
    const pr = v.div.getBoundingClientRect();
    for (const r of rects) {
      const mx = r.left + r.width / 2, my = r.top + r.height / 2;
      if (mx < pr.left || mx > pr.right || my < pr.top || my > pr.bottom) continue;
      if (r.width > pr.width * 0.98 && r.height > pr.height * 0.5) continue; // conteneur, pas du texte
      const [ax, ay] = clientToBase(v, r.left, r.top), [bx, by] = clientToBase(v, r.right, r.bottom);
      const o = { x: Math.min(ax, bx), y: Math.min(ay, by), w: Math.abs(bx - ax), h: Math.abs(by - ay) };
      if (!byPage.has(v)) byPage.set(v, []);
      byPage.get(v).push(o);
    }
  }
  if (!byPage.size) return false;
  pushUndo();
  for (const [v, list] of byPage) {
    v.page.annots.push({ id: uid(), type: 'highlight', color: S.style.hl, opacity: 1, rects: mergeRects(list) });
    drawAnnots(v);
  }
  sel.removeAllRanges();
  emit('annots-edited');
  return true;
}

function mergeRects(list) {
  list.sort((a, b) => a.y - b.y || a.x - b.x);
  const out = [];
  for (const r of list) {
    const m = out.find((o) => Math.abs((o.y + o.h / 2) - (r.y + r.h / 2)) < Math.min(o.h, r.h) * 0.6 && r.x <= o.x + o.w + o.h * 0.6 && r.x + r.w >= o.x - o.h * 0.6);
    if (m) {
      const x2 = Math.max(m.x + m.w, r.x + r.w), y2 = Math.max(m.y + m.h, r.y + r.h);
      m.x = Math.min(m.x, r.x); m.y = Math.min(m.y, r.y); m.w = x2 - m.x; m.h = y2 - m.y;
    } else out.push({ ...r });
  }
  return out;
}

// ---------- Presse-papiers ----------
// Le contenu copié est aussi déposé dans le stockage du navigateur : on peut coller dans une autre fenêtre de Folio.
const CLIP = 'folio.clip';
let clip = null, lastPos = null, pasteN = 0;
export function trackPointer(view, e) {
  if (!view?.root) { lastPos = null; return; }
  const [x, y] = clientToBase(view, e.clientX, e.clientY); lastPos = { pageId: view.page.id, x, y };
}
export function copySelected(cut = false) {
  const f = findAnnot(S.sel); if (!f) return false;
  const a = structuredClone(f.a); delete a._editing;
  clip = { t: Date.now(), annot: a, asset: a.asset ? S.assets.get(a.asset) : null };
  try { localStorage.setItem(CLIP, JSON.stringify(clip)); } catch { try { localStorage.removeItem(CLIP); } catch {} }   // image trop lourde : le collage reste possible dans cette fenêtre
  if (cut) deleteSelected();
  toast(cut ? 'Annotation coupée.' : 'Annotation copiée.');
  return true;
}
function currentClip() {
  let c = clip;
  try { const o = JSON.parse(localStorage.getItem(CLIP)); if (o?.annot && (!c || o.t > c.t)) c = o; } catch {}
  return c;
}
export const hasClip = () => !!currentClip();
// Dépose une annotation sur la page pointée (centrée sous le pointeur) ou, à défaut, sur la page affichée
function drop(a, centerOnPointer) {
  const p = (lastPos && S.pages.find((x) => x.id === lastPos.pageId)) || S.pages[currentPage()]; if (!p) return false;
  let b = bbox(a);
  if (lastPos && p.id === lastPos.pageId && centerOnPointer) { translate(a, lastPos.x - (b.x + b.w / 2), lastPos.y - (b.y + b.h / 2)); pasteN = 0; }
  else { pasteN = (pasteN % 8) + 1; translate(a, 14 * pasteN, 14 * pasteN); }
  b = bbox(a);
  translate(a, clamp(b.x, 0, Math.max(0, p.w - b.w)) - b.x, clamp(b.y, 0, Math.max(0, p.h - b.h)) - b.y);
  pushUndo(); p.annots.push(a);
  if (S.tool !== 'select') setTool('select');
  redrawPage(p.id); select(p.id, a.id); emit('annots-edited');
  return true;
}
export function pasteAnnot() {
  const c = currentClip(); if (!c) return false;
  const a = structuredClone(c.annot); a.id = uid();
  if (c.asset) a.asset = addAsset(c.asset);
  return drop(a, true);
}
/** Image venue du presse-papiers du système (capture d'écran, image copiée) : posée comme annotation image. */
export function pasteImageAsset(asset, w, hh) {
  const p = (lastPos && S.pages.find((x) => x.id === lastPos.pageId)) || S.pages[currentPage()]; if (!p) return false;
  const k = Math.min(1, (p.w * 0.6) / w, (p.h * 0.6) / hh);
  return drop({ id: uid(), type: 'image', asset, x: (p.w - w * k) / 2, y: (p.h - hh * k) / 2, w: w * k, h: hh * k, opacity: 1, angle: p.rot }, !!lastPos);
}

// ---------- Actions sur la sélection ----------
export function deleteSelected() {
  const f = findAnnot(S.sel); if (!f) return false;
  pushUndo();
  f.p.annots = f.p.annots.filter((x) => x !== f.a);
  select(null); redrawPage(f.p.id); emit('annots-edited');
  return true;
}
export function nudge(dx, dy) {
  const f = findAnnot(S.sel); if (!f) return false;
  pushUndo(); translate(f.a, dx, dy); redrawPage(f.p.id); return true;
}
export function duplicateSelected() {
  const f = findAnnot(S.sel); if (!f) return;
  pushUndo();
  const c = structuredClone(f.a); c.id = uid(); translate(c, 12, 12);
  f.p.annots.push(c); redrawPage(f.p.id); select(f.p.id, c.id); emit('annots-edited');
}
export function applyStyle(key, val) {
  S.style[key] = val;
  const f = findAnnot(S.sel); if (!f) return;
  const a = f.a;
  const ok = (key === 'color' && !['image', 'redact', 'whiteout', 'note'].includes(a.type))
    || (key === 'hl' && a.type === 'highlight')
    || (key === 'width' && 'width' in a) || (key === 'size' && (a.type === 'text' || a.type === 'edit'))
    || (key === 'opacity' && !['redact', 'whiteout', 'note'].includes(a.type))
    || (key === 'fill' && (a.type === 'rect' || a.type === 'ellipse'));
  if (!ok || (key === 'color' && a.type === 'highlight')) return;
  pushUndo();
  a[key === 'hl' ? 'color' : key] = val;
  redrawPage(f.p.id); emit('annots-edited');
}
