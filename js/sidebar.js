// Panneau latéral : miniatures (organisation des pages), signets, commentaires
import { S, $, h, emit, on, pushUndo, makePage, addSource, imageToPdf, blankPdf, pageIndexOf, toast, busy, saveFile, baseName } from './core.js';
import { scrollToPage, scrollToPoint, currentPage, goToDest } from './viewer.js';
import { select, redrawPage, editText } from './annots.js';
import { views } from './viewer.js';
import { buildPdf } from './exporter.js';
import { TYPE_LABEL } from './geom.js';

const thumbCache = new Map();   // "id:rot" -> canvas
let thumbIO = null, anchor = null;

export function targets() {
  const sel = S.pages.filter((p) => S.selPages.has(p.id));
  return sel.length ? sel : [S.pages[currentPage()]].filter(Boolean);
}

// ---------- Miniatures ----------
export function renderThumbs() {
  const list = $('#thumbs');
  thumbIO?.disconnect();
  thumbIO = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { thumbIO.unobserve(e.target); paintThumb(e.target); } }, { root: list, rootMargin: '300px' });
  for (const id of [...S.selPages]) if (pageIndexOf(id) < 0) S.selPages.delete(id);
  list.replaceChildren(...S.pages.map((p, i) => {
    const [w, hh] = p.rot % 180 ? [p.h, p.w] : [p.w, p.h];
    const t = h('div', { class: 'thumb', draggable: 'true', dataset: { id: p.id }, title: `Page ${i + 1}` },
      h('div', { class: 'sheet', style: `aspect-ratio:${w}/${hh}` }),
      h('span', { class: 'num', text: i + 1 }));
    thumbIO.observe(t);
    return t;
  }));
  markThumbs();
  $('#page-count').textContent = S.pages.length + (S.pages.length > 1 ? ' pages' : ' page');
}

async function paintThumb(t) {
  const p = S.reg.get(t.dataset.id); if (!p) return;   // vignette d'un document qui n'est plus affiché
  const key = p.id + ':' + p.rot, sheet = t.firstChild;
  let c = thumbCache.get(key);
  if (!c) {
    const [bw] = p.rot % 180 ? [p.h] : [p.w];
    const vp = p.proxy.getViewport({ scale: 260 / bw, rotation: (p.irot + p.rot) % 360 });
    c = h('canvas'); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
    thumbCache.set(key, c);
    try { await p.proxy.render({ canvas: c, viewport: vp }).promise; } catch (e) { console.warn(e); }
  }
  if (t.isConnected) sheet.replaceChildren(c);
}

function markThumbs() {
  const cur = S.pages[currentPage()]?.id;
  for (const t of $('#thumbs').children) {
    t.classList.toggle('sel', S.selPages.has(t.dataset.id));
    t.classList.toggle('cur', t.dataset.id === cur);
  }
  emit('pagesel');
}

function initThumbs() {
  const list = $('#thumbs');
  list.addEventListener('click', (e) => {
    const t = e.target.closest('.thumb');
    if (!t) { S.selPages.clear(); markThumbs(); return; }
    const id = t.dataset.id, i = pageIndexOf(id);
    if (e.shiftKey && anchor != null) {
      const a = pageIndexOf(anchor), [lo, hi] = a < i ? [a, i] : [i, a];
      S.selPages = new Set(S.pages.slice(lo, hi + 1).map((p) => p.id));
    } else if (e.ctrlKey || e.metaKey) {
      S.selPages.has(id) ? S.selPages.delete(id) : S.selPages.add(id); anchor = id;
    } else { S.selPages = new Set([id]); anchor = id; if (!document.body.classList.contains('organize')) scrollToPage(i); }
    markThumbs();
  });
  list.addEventListener('dblclick', (e) => {
    const t = e.target.closest('.thumb'); if (!t) return;
    document.body.classList.remove('organize'); emit('mode');
    requestAnimationFrame(() => scrollToPage(pageIndexOf(t.dataset.id)));
  });
  // glisser-déposer pour réordonner
  let dragging = false;
  const clear = () => list.querySelectorAll('.drop-before,.drop-after').forEach((n) => n.classList.remove('drop-before', 'drop-after'));
  const dropInfo = (e) => {
    const t = e.target.closest('.thumb'); if (!t) return { index: S.pages.length };
    const r = t.getBoundingClientRect(), grid = document.body.classList.contains('organize');
    const after = grid ? e.clientX > r.left + r.width / 2 : e.clientY > r.top + r.height / 2;
    return { t, after, index: pageIndexOf(t.dataset.id) + (after ? 1 : 0) };
  };
  list.addEventListener('dragstart', (e) => {
    const t = e.target.closest('.thumb'); if (!t) return;
    if (!S.selPages.has(t.dataset.id)) { S.selPages = new Set([t.dataset.id]); anchor = t.dataset.id; markThumbs(); }
    dragging = true; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', 'folio-pages');
  });
  list.addEventListener('dragend', () => { dragging = false; clear(); });
  list.addEventListener('dragover', (e) => {
    const files = [...(e.dataTransfer?.types || [])].includes('Files');
    if (!dragging && !files) return;
    e.preventDefault(); e.stopPropagation(); clear();
    const { t, after } = dropInfo(e); t?.classList.add(after ? 'drop-after' : 'drop-before');
  });
  list.addEventListener('dragleave', (e) => { if (!list.contains(e.relatedTarget)) clear(); });
  list.addEventListener('drop', (e) => {
    e.preventDefault(); e.stopPropagation(); clear();
    const { index } = dropInfo(e);
    if (dragging) movePages([...S.selPages], index);
    else if (e.dataTransfer.files.length) insertFiles([...e.dataTransfer.files], index);
    dragging = false;
  });
}

// ---------- Opérations sur les pages ----------
export function movePages(ids, index) {
  const set = new Set(ids), moving = S.pages.filter((p) => set.has(p.id));
  if (!moving.length) return;
  const before = S.pages.slice(0, index).filter((p) => !set.has(p.id)).length;
  const rest = S.pages.filter((p) => !set.has(p.id));
  const next = [...rest.slice(0, before), ...moving, ...rest.slice(before)];
  if (next.every((p, i) => p === S.pages[i])) return;
  pushUndo(); S.pages = next; emit('structure');
}
export function rotatePages(deg) {
  const t = targets(); if (!t.length) return;
  pushUndo(); for (const p of t) p.rot = (p.rot + deg + 360) % 360; emit('structure');
}
export function deletePages() {
  const t = new Set(targets());
  if (t.size >= S.pages.length) { toast('Un document doit garder au moins une page.'); return; }
  pushUndo(); S.pages = S.pages.filter((p) => !t.has(p)); S.selPages.clear(); emit('structure');
  toast(t.size > 1 ? `${t.size} pages supprimées (Ctrl+Z pour annuler)` : 'Page supprimée (Ctrl+Z pour annuler)');
}
export function duplicatePages() {
  const t = targets(); if (!t.length) return;
  pushUndo();
  const at = pageIndexOf(t[t.length - 1].id) + 1;
  const copies = t.map((p) => makePage(p.src, p.index, p.proxy, p));
  S.pages.splice(at, 0, ...copies); S.selPages = new Set(copies.map((p) => p.id)); emit('structure');
}
export async function insertBlank() {
  const t = targets(), ref = t[t.length - 1];
  const [w, hh] = ref ? (ref.rot % 180 ? [ref.h, ref.w] : [ref.w, ref.h]) : [595.28, 841.89];
  const r = await addSource(await blankPdf(w, hh), 'page vierge');
  pushUndo();
  S.pages.splice(ref ? pageIndexOf(ref.id) + 1 : 0, 0, ...r.pages);
  S.selPages = new Set(r.pages.map((p) => p.id)); emit('structure');
}
export async function loadFile(file) {
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
  if (!isPdf && !file.type.startsWith('image/')) { toast(`« ${file.name} » n'est ni un PDF ni une image.`, 'error'); return null; }
  try {
    const bytes = isPdf ? new Uint8Array(await file.arrayBuffer()) : await imageToPdf(file);
    return await addSource(bytes, file.name);
  } catch (e) { console.error(e); toast(`« ${file.name} » est illisible ou endommagé.`, 'error'); return null; }
}
export async function insertFiles(files, index) {
  await busy('Ajout des fichiers', async () => {
    const added = [];
    for (const f of files) { const r = await loadFile(f); if (r) added.push(...r.pages); }
    if (!added.length) return;
    pushUndo();
    if (index == null) { const t = targets(); index = t.length ? pageIndexOf(t[t.length - 1].id) + 1 : S.pages.length; }
    S.pages.splice(index, 0, ...added); S.selPages = new Set(added.map((p) => p.id)); emit('structure');
    toast(`${added.length} page${added.length > 1 ? 's' : ''} ajoutée${added.length > 1 ? 's' : ''}`, 'ok');
  });
}
export async function extractPages() {
  const t = targets(); if (!t.length) return;
  await busy('Extraction des pages', async () => {
    const nums = t.map((p) => pageIndexOf(p.id) + 1);
    const label = nums.length === 1 ? 'page-' + nums[0] : `pages-${nums[0]}-${nums[nums.length - 1]}`;
    await saveFile(new Blob([await buildPdf(t)], { type: 'application/pdf' }), `${baseName()}-${label}.pdf`);
  });
}

// ---------- Signets ----------
export async function renderOutline() {
  const box = $('#outline'); box.replaceChildren();
  const src = S.sources.get(S.primary); let outline = null;
  try { outline = await src?.pdf.getOutline(); } catch {}
  if (!outline?.length) { box.append(h('p', { class: 'empty', text: 'Ce document ne contient pas de signets.' })); return; }
  const tree = (items) => h('ul', null, items.map((it) => h('li', null,
    h('button', { class: 'ol-item', text: it.title, onclick: () => goToDest(S.primary, it.dest) }),
    it.items?.length ? tree(it.items) : null)));
  box.append(tree(outline));
}

// ---------- Commentaires ----------
export function renderComments() {
  const box = $('#comments'); box.replaceChildren();
  let n = 0;
  S.pages.forEach((p, i) => {
    for (const a of p.annots) {
      n++;
      const excerpt = a.text ? a.text.slice(0, 90) : '';
      box.append(h('button', { class: 'cm-item' + (S.sel?.id === a.id ? ' on' : ''), onclick: () => {
        scrollToPoint(p.id, a.x ?? a.x1 ?? a.rects?.[0].x ?? a.points?.[0][0] ?? 0, a.y ?? a.y1 ?? a.rects?.[0].y ?? a.points?.[0][1] ?? 0);
        setTimeout(() => { select(p.id, a.id); if (a.type === 'note' && views.get(p.id)?.root) editText(views.get(p.id), a, false); }, 60);
      } },
        h('span', { class: 'cm-dot', style: `background:${a.type === 'redact' ? '#000' : a.color || '#adb5bd'}` }),
        h('span', { class: 'cm-body' }, h('b', { text: TYPE_LABEL[a.type] || a.type }), h('small', { text: ' · page ' + (i + 1) }), excerpt ? h('span', { class: 'cm-text', text: excerpt }) : null)));
    }
  });
  if (!n) box.append(h('p', { class: 'empty', text: 'Aucune annotation pour l\'instant. Choisissez un outil dans la barre du haut : surligneur, texte, note, dessin…' }));
  $('#tab-comments-count').textContent = n || '';
}

export function initSidebar() {
  initThumbs();
  on('structure', renderThumbs);
  on('page', markThumbs);
  on('doc', renderOutline);
  for (const ev of ['annots-edited', 'annots', 'structure', 'selection']) on(ev, renderComments);
  on('annots', () => {});
  on('structure', () => { for (const p of S.pages) redrawPage(p.id); });
}
