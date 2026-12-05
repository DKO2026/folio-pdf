// Affichage des pages : rendu virtualisé, zoom, calque de texte, formulaires, recherche
import { S, $, h, pdfjs, emit, on, clamp, pageText, pageIndexOf } from './core.js';
import { mountOverlay, sv } from './annots.js';

export const views = new Map();   // pageId -> {page, div, visible, built, gen, task, svg, root...}
let io = null;
const viewerEl = () => $('#viewer');
const pagesEl = () => $('#pages');

export const viewOfNode = (n) => { const d = n.closest?.('.page'); return d ? views.get(d.dataset.id) : null; };

function dims(p) { const s = S.scale; return p.rot % 180 ? [p.h * s, p.w * s] : [p.w * s, p.h * s]; }
function size(view) {
  const [w, hh] = dims(view.page), st = view.div.style;
  st.width = Math.floor(w) + 'px'; st.height = Math.floor(hh) + 'px';
  st.setProperty('--scale-factor', S.scale); st.setProperty('--total-scale-factor', S.scale);
}

export function rebuild(keepPos = true) {
  const pos = keepPos ? position() : null;
  for (const v of views.values()) teardown(v);
  views.clear(); io?.disconnect();
  io = new IntersectionObserver(onIO, { root: viewerEl(), rootMargin: '700px 0px' });
  const frag = document.createDocumentFragment();
  S.pages.forEach((p, i) => {
    const div = h('div', { class: 'page', dataset: { id: p.id, n: i + 1 } });
    const view = { page: p, div, visible: false, built: false, gen: 0 };
    size(view); views.set(p.id, view); frag.append(div); io.observe(div);
  });
  pagesEl().replaceChildren(frag);
  if (S.zoomMode !== 'custom') applyFit(false);
  if (pos) restorePosition(pos);
  onScroll();
}

function onIO(entries) {
  for (const e of entries) {
    const v = views.get(e.target.dataset.id); if (!v) continue;
    v.visible = e.isIntersecting;
    if (v.visible) { if (!v.built) build(v); } else if (v.built) teardown(v);
  }
}

function teardown(v) {
  v.gen++; v.built = false;
  try { v.task?.cancel(); } catch {}
  v.task = null; v.svg = v.root = v.gAnnots = v.gUi = v.gSearch = null;
  const c = v.div.querySelector('canvas'); if (c) { c.width = 0; c.height = 0; }
  v.div.replaceChildren();
}

const linkServices = new Map();
function linkService(srcId) {
  if (linkServices.has(srcId)) return linkServices.get(srcId);
  const noop = () => {};
  const ls = {
    externalLinkEnabled: true,
    getDestinationHash: () => '#', getAnchorUrl: () => '#',
    addLinkAttributes(link, url) { link.href = url; link.target = '_blank'; link.rel = 'noopener noreferrer'; },
    goToDestination: (dest) => goToDest(srcId, dest),
    executeNamedAction: noop, executeSetOCGState: noop, getAttachmentContent: () => null,
    eventBus: { dispatch: noop, on: noop, off: noop, _on: noop, _off: noop },
  };
  linkServices.set(srcId, ls);
  return ls;
}

export async function goToDest(srcId, dest) {
  try {
    const pdf = S.sources.get(srcId).pdf;
    if (typeof dest === 'string') dest = await pdf.getDestination(dest);
    if (!Array.isArray(dest)) return;
    const idx = typeof dest[0] === 'object' ? await pdf.getPageIndex(dest[0]) : dest[0];
    const i = S.pages.findIndex((p) => p.src === srcId && p.index === idx);
    if (i >= 0) scrollToPage(i);
  } catch (e) { console.warn(e); }
}

async function build(v) {
  const gen = ++v.gen; v.built = true;
  const p = v.page;
  const vp = p.proxy.getViewport({ scale: S.scale, rotation: (p.irot + p.rot) % 360 });
  let out = Math.min(window.devicePixelRatio || 1, 2);
  out = Math.min(out, Math.sqrt(2.4e7 / (vp.width * vp.height)));
  const canvas = h('canvas');
  canvas.width = Math.max(1, Math.floor(vp.width * out)); canvas.height = Math.max(1, Math.floor(vp.height * out));
  const textDiv = h('div', { class: 'textLayer' }), annDiv = h('div', { class: 'annotationLayer' });
  v.div.replaceChildren(canvas, textDiv, annDiv);
  mountOverlay(v);
  v.task = p.proxy.render({
    canvas, viewport: vp, transform: [out, 0, 0, out, 0, 0],
    annotationMode: pdfjs.AnnotationMode.ENABLE_FORMS,
  });
  try { await v.task.promise; }
  catch (e) { if (!(e instanceof pdfjs.RenderingCancelledException)) console.warn('rendu', e); return; }
  if (gen !== v.gen) return;
  v.div.classList.add('ready');
  try {
    const tc = await pageText(p);
    if (gen !== v.gen) return;
    await new pdfjs.TextLayer({ textContentSource: tc, container: textDiv, viewport: vp }).render();
  } catch (e) { console.warn('texte', e); }
  try {
    const annotations = await p.proxy.getAnnotations({ intent: 'display' });
    if (gen !== v.gen || !annotations.length) return;
    const src = S.sources.get(p.src), ls = linkService(p.src);
    const layer = new pdfjs.AnnotationLayer({
      div: annDiv, page: p.proxy, viewport: vp.clone({ dontFlip: true }), linkService: ls,
      annotationStorage: src.pdf.annotationStorage, accessibilityManager: null, annotationCanvasMap: null,
      annotationEditorUIManager: null, structTreeLayer: null,
    });
    await layer.render({
      annotations, renderForms: true, linkService: ls, imageResourcesPath: 'vendor/images/',
      annotationStorage: src.pdf.annotationStorage, enableScripting: false, hasJSActions: false, fieldObjects: null,
    });
    annDiv.addEventListener('input', () => { S.dirty = true; });
    annDiv.addEventListener('change', () => { S.dirty = true; });
  } catch (e) { console.warn('formulaire', e); }
}

export function refreshPages(pages) {
  for (const p of pages) { const v = views.get(p.id); if (!v) continue; if (v.built) teardown(v); if (v.visible) build(v); }
}

// ---------- Position / navigation ----------
function position() {
  const vr = viewerEl().getBoundingClientRect();
  for (const [i, p] of S.pages.entries()) {
    const v = views.get(p.id); if (!v) continue;
    const r = v.div.getBoundingClientRect();
    if (r.bottom > vr.top + 1) return { id: p.id, i, frac: (vr.top - r.top) / Math.max(1, r.height) };
  }
  return null;
}
function restorePosition(pos) {
  const v = views.get(pos.id) || views.get(S.pages[Math.min(pos.i, S.pages.length - 1)]?.id);
  if (!v) return;
  const el = viewerEl();
  el.scrollTop += v.div.getBoundingClientRect().top - el.getBoundingClientRect().top + pos.frac * v.div.offsetHeight;
}

export function scrollToPage(i, smooth = false) {
  const p = S.pages[clamp(i, 0, S.pages.length - 1)]; if (!p) return;
  const v = views.get(p.id), el = viewerEl();
  el.scrollTo({ top: el.scrollTop + v.div.getBoundingClientRect().top - el.getBoundingClientRect().top - 12, behavior: smooth ? 'smooth' : 'auto' });
}

export function scrollToPoint(pageId, x, y) {
  const i = pageIndexOf(pageId); if (i < 0) return;
  const p = S.pages[i], v = views.get(p.id), el = viewerEl();
  const fy = [y / p.h, x / p.w, 1 - y / p.h, 1 - x / p.w][p.rot / 90];
  const top = el.scrollTop + v.div.getBoundingClientRect().top - el.getBoundingClientRect().top + fy * v.div.offsetHeight - el.clientHeight / 3;
  el.scrollTo({ top });
}

let current = 0;
export const currentPage = () => current;
let scrollRaf = 0;
function onScroll() {
  if (scrollRaf) return;
  scrollRaf = requestAnimationFrame(() => {
    scrollRaf = 0;
    const el = viewerEl(), mid = el.getBoundingClientRect().top + el.clientHeight * 0.4;
    let best = 0;
    for (const [i, p] of S.pages.entries()) {
      const r = views.get(p.id)?.div.getBoundingClientRect(); if (!r) continue;
      if (r.top <= mid) best = i; else break;
    }
    if (best !== current || true) { current = best; emit('page', best); }
  });
}

// ---------- Zoom ----------
export function setScale(s, mode = 'custom') {
  s = clamp(s, 0.15, 6);
  S.zoomMode = mode;
  if (Math.abs(s - S.scale) < 1e-4) { emit('zoom'); return; }
  const pos = position();
  S.scale = s;
  for (const v of views.values()) { size(v); if (v.built) teardown(v); }
  if (pos) restorePosition(pos);
  for (const v of views.values()) if (v.visible) build(v);
  // les pages devenues visibles après redimensionnement sont prises en charge par l'observateur
  emit('zoom');
}
function applyFit(emitToo = true) {
  const p = S.pages[current] || S.pages[0]; if (!p) return;
  const el = viewerEl();
  const [bw, bh] = p.rot % 180 ? [p.h, p.w] : [p.w, p.h];
  const sw = (el.clientWidth - 56) / bw, sh = (el.clientHeight - 40) / bh;
  const s = clamp(S.zoomMode === 'fit-page' ? Math.min(sw, sh) : Math.min(sw, 1.5), 0.15, 6);
  if (emitToo) setScale(s, S.zoomMode);
  else { S.scale = s; for (const v of views.values()) size(v); emit('zoom'); }
}
export function fit(mode) { S.zoomMode = mode; applyFit(); }
export const zoomBy = (f) => setScale(S.scale * f);

// ---------- Recherche ----------
export const search = { query: '', hits: [], cur: -1, token: 0 };
const fold = (s) => { let o = ''; for (const ch of s) { const n = ch.normalize('NFD')[0].toLowerCase(); o += n.length === ch.length ? n : ch; } return o; };

export async function runSearch(q) {
  const token = ++search.token;
  search.query = q; search.hits = []; search.cur = -1;
  if (q.trim().length < 1) { drawAllSearch(); emit('search'); return; }
  const needle = fold(q);
  for (const p of S.pages) {
    let tc; try { tc = await pageText(p); } catch { continue; }
    if (token !== search.token) return;
    const baseVp = p.proxy.getViewport({ scale: 1 });
    let str = ''; const map = [];   // map[i] = {item, start}
    for (const it of tc.items) {
      if (!('str' in it)) continue;
      map.push({ it, start: str.length });
      str += it.str + (it.hasEOL ? ' ' : '');
    }
    const hay = fold(str);
    if (hay.length !== str.length) continue;
    let at = 0;
    while ((at = hay.indexOf(needle, at)) >= 0) {
      const end = at + needle.length, polys = [];
      for (const m of map) {
        const len = m.it.str.length, a = Math.max(at, m.start), b = Math.min(end, m.start + len);
        if (b <= a || !len) continue;
        const tx = pdfjs.Util.transform(baseVp.transform, m.it.transform);
        const fh = Math.hypot(tx[2], tx[3]) || 1, fw = Math.hypot(tx[0], tx[1]) || 1;
        const d = [tx[0] / fw, tx[1] / fw], n = [tx[2] / fh, tx[3] / fh];
        const w = m.it.width, f0 = (a - m.start) / len, f1 = (b - m.start) / len;
        const o = [tx[4] - n[0] * fh * 0.22, tx[5] - n[1] * fh * 0.22];
        const P = (f, k) => [o[0] + d[0] * w * f + n[0] * fh * 1.1 * k, o[1] + d[1] * w * f + n[1] * fh * 1.1 * k];
        polys.push([P(f0, 0), P(f1, 0), P(f1, 1), P(f0, 1)]);
      }
      if (polys.length) search.hits.push({ pageId: p.id, polys });
      at = end;
    }
  }
  if (search.hits.length) {
    const ci = current;
    const first = search.hits.findIndex((hh) => pageIndexOf(hh.pageId) >= ci);
    search.cur = first >= 0 ? first : 0;
  }
  drawAllSearch(); focusHit(); emit('search');
}
export function stepSearch(dir) {
  const n = search.hits.length; if (!n) return;
  search.cur = (search.cur + dir + n) % n;
  drawAllSearch(); focusHit(); emit('search');
}
function focusHit() {
  const hit = search.hits[search.cur]; if (!hit) return;
  const [x, y] = hit.polys[0][0];
  scrollToPoint(hit.pageId, x, y);
}
function drawSearch(v) {
  if (!v.gSearch) return;
  const nodes = [];
  search.hits.forEach((hit, i) => {
    if (hit.pageId !== v.page.id) return;
    for (const poly of hit.polys) nodes.push(sv('polygon', { points: poly.map((q) => q.join(',')).join(' '), class: i === search.cur ? 'hit-cur' : 'hit' }));
  });
  v.gSearch.replaceChildren(...nodes);
}
function drawAllSearch() { for (const v of views.values()) drawSearch(v); }

export function initViewer() {
  viewerEl().addEventListener('scroll', onScroll, { passive: true });
  viewerEl().addEventListener('wheel', (e) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    setScale(S.scale * Math.exp(-e.deltaY * 0.0022));
  }, { passive: false });
  let rz = 0;
  new ResizeObserver(() => { clearTimeout(rz); rz = setTimeout(() => { if (S.zoomMode !== 'custom' && S.pages.length) applyFit(); }, 120); }).observe(viewerEl());
  on('overlay', drawSearch);
  on('structure', () => { search.hits = []; search.cur = -1; rebuild(); emit('search'); });
}
