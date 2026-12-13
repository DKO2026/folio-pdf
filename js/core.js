// Folio — état partagé, utilitaires, chargement des sources, annuler/rétablir
import * as pdfjs from '../vendor/pdf.min.js';
import * as PDFLib from '../vendor/pdf-lib.esm.min.js';

pdfjs.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdf.worker.min.js', import.meta.url).href;
const VENDOR = new URL('../vendor/', import.meta.url).href;

export { pdfjs, PDFLib };

export const S = {
  sources: new Map(),   // id -> {id, name, bytes, pdf}
  pages: [],            // {id, src, index, proxy, irot, w, h, rot, annots}
  reg: new Map(),       // tous les objets page connus (pour annuler/rétablir)
  assets: new Map(),    // id -> dataURL (png/jpeg)
  primary: null,        // source principale (signets, métadonnées)
  name: 'document.pdf',
  meta: null,
  scale: 1,
  zoomMode: 'fit-width',
  tool: 'select',
  pending: null,        // image en attente de placement
  sel: null,            // {pageId, id}
  selPages: new Set(),
  style: { color: '#d6336c', hl: '#ffe14d', width: 2, opacity: 1, size: 14, fill: false },
  dirty: false,
  sample: false,
};

const bus = new EventTarget();
export const on = (n, fn) => bus.addEventListener(n, (e) => fn(e.detail));
export const emit = (n, d) => bus.dispatchEvent(new CustomEvent(n, { detail: d }));

let _uid = 0;
export const uid = () => 'i' + (++_uid).toString(36) + Math.random().toString(36).slice(2, 6);
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  if (props) for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(e.dataset, v);
    else if (k === 'style') e.style.cssText = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k);
  return e;
}

export function toast(msg, kind = '') {
  const t = h('div', { class: 'toast ' + kind, text: msg });
  $('#toasts').append(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, kind === 'error' ? 6000 : 3200);
}

let busyN = 0;
export async function busy(label, fn) {
  busyN++;
  const b = $('#busy'); b.hidden = false; $('#busy-label').textContent = label;
  try { await new Promise((r) => setTimeout(r, 30)); return await fn(); }
  catch (e) { console.error(e); toast(label + ' : échec (' + (e?.message || e) + ')', 'error'); }
  finally { if (--busyN === 0) b.hidden = true; }
}

// ---------- Sources ----------
let askPassword = null;
export const setPasswordPrompt = (fn) => (askPassword = fn);

export async function addSource(bytes, name, knownPassword, knownId) {
  bytes = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const keep = bytes.slice();
  const task = pdfjs.getDocument({
    data: bytes, password: knownPassword,
    cMapUrl: VENDOR + 'cmaps/', cMapPacked: true,
    standardFontDataUrl: VENDOR + 'standard_fonts/',
    wasmUrl: VENDOR + 'wasm/',
  });
  let cancelled = false, password = knownPassword;
  task.onPassword = (update, reason) => {
    askPassword(name, reason === pdfjs.PasswordResponses.INCORRECT_PASSWORD).then((pw) => {
      if (pw == null) { cancelled = true; task.destroy(); } else { password = pw; update(pw); }
    });
  };
  let pdf;
  try { pdf = await task.promise; }
  catch (e) { if (cancelled) return null; throw e; }
  const id = knownId || uid();
  const src = { id, name, bytes: keep, pdf, password };
  S.sources.set(id, src);
  const pages = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const proxy = await pdf.getPage(i);
    pages.push(makePage(src.id, i - 1, proxy));
  }
  return { src, pages };
}

export function makePage(srcId, index, proxy, from) {
  const vp = proxy.getViewport({ scale: 1 });
  const p = {
    id: uid(), src: srcId, index, proxy, irot: proxy.rotate, w: vp.width, h: vp.height,
    rot: from ? from.rot : 0, annots: from ? structuredClone(from.annots).map((a) => ({ ...a, id: uid() })) : [],
  };
  S.reg.set(p.id, p);
  return p;
}

export async function imageToPdf(file) {
  const { PDFDocument } = PDFLib;
  const url = await fileToDataURL(file);
  const { dataURL, w, h: ih } = await normalizeImage(url);
  const doc = await PDFDocument.create();
  const img = dataURL.startsWith('data:image/jpeg') ? await doc.embedJpg(dataURL) : await doc.embedPng(dataURL);
  const k = Math.min(1, 595 / w, 842 / ih) * (w < 400 && ih < 400 ? 1 : 1);
  const page = doc.addPage([w * k, ih * k]);
  page.drawImage(img, { x: 0, y: 0, width: w * k, height: ih * k });
  return doc.save();
}

export async function blankPdf(w = 595.28, hh = 841.89) {
  const doc = await PDFLib.PDFDocument.create();
  doc.addPage([w, hh]);
  return doc.save();
}

export const fileToDataURL = (file) => new Promise((res, rej) => {
  const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file);
});

export const loadImage = (url) => new Promise((res, rej) => {
  const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('image illisible')); i.src = url;
});

// Convertit toute image en PNG ou JPEG (seuls formats intégrables dans un PDF)
export async function normalizeImage(url) {
  const img = await loadImage(url);
  const w = img.naturalWidth || 300, ih = img.naturalHeight || 150;
  if (/^data:image\/(png|jpeg)/.test(url)) return { dataURL: url, w, h: ih };
  const c = h('canvas'); c.width = w; c.height = ih;
  c.getContext('2d').drawImage(img, 0, 0, w, ih);
  return { dataURL: c.toDataURL('image/png'), w, h: ih };
}

export function addAsset(dataURL) { const id = uid(); S.assets.set(id, dataURL); return id; }

// ---------- Texte des pages (cache) ----------
const textCache = new WeakMap();
export function pageText(p) {
  let t = textCache.get(p.proxy);
  if (!t) { t = p.proxy.getTextContent(); textCache.set(p.proxy, t); }
  return t;
}

export const setPageText = (p, tc) => textCache.set(p.proxy, Promise.resolve(tc));
// Mots reconnus par OCR, par page source : [{x, y, w, h, b, text, eol}] dans le repère de base
const ocrCache = new WeakMap();
export const setPageOcr = (p, words) => ocrCache.set(p.proxy, words);
export const pageOcr = (p) => ocrCache.get(p.proxy) || null;

// ---------- Annuler / rétablir ----------
const undoStack = [], redoStack = [];
const snap = () => S.pages.map((p) => ({ id: p.id, rot: p.rot, annots: structuredClone(p.annots) }));

export function pushUndo() {
  undoStack.push(snap()); if (undoStack.length > 120) undoStack.shift();
  redoStack.length = 0; S.dirty = true; emit('history');
}
export function dropUndo() { undoStack.pop(); emit('history'); }
function restore(st) {
  const structural = st.length !== S.pages.length || st.some((x, i) => S.pages[i].id !== x.id || S.pages[i].rot !== x.rot);
  S.pages = st.map((x) => { const p = S.reg.get(x.id); p.rot = x.rot; p.annots = x.annots; return p; });
  S.sel = null;
  emit(structural ? 'structure' : 'annots');
  emit('history');
}
export function undo() { if (!undoStack.length) return; redoStack.push(snap()); restore(undoStack.pop()); }
export function redo() { if (!redoStack.length) return; undoStack.push(snap()); restore(redoStack.pop()); }
export const canUndo = () => undoStack.length > 0;
export const canRedo = () => redoStack.length > 0;
export function resetHistory() { undoStack.length = 0; redoStack.length = 0; S.dirty = false; emit('history'); }

// Onglets : l'historique d'annulation suit le document affiché
export const takeHistory = () => ({ undo: undoStack.splice(0), redo: redoStack.splice(0) });
export function setHistory(hst) { undoStack.length = 0; redoStack.length = 0; if (hst) { undoStack.push(...hst.undo); redoStack.push(...hst.redo); } emit('history'); }

export const pageIndexOf = (id) => S.pages.findIndex((p) => p.id === id);
export const findAnnot = (sel) => {
  if (!sel) return null;
  const p = S.reg.get(sel.pageId); const a = p?.annots.find((x) => x.id === sel.id);
  return a ? { p, a } : null;
};

// ---------- Téléchargement (capacité de l'hôte si disponible) ----------
let hostDownloads = null;
export const inHost = !!window.claude?.use;
if (inHost) window.claude.use('downloads').then((d) => (hostDownloads = d)).catch(() => {});

export async function saveFile(data, filename) {
  const blob = data instanceof Blob ? data : new Blob([data]);
  if (hostDownloads) {
    try { await hostDownloads.save({ filename, data: blob }); toast('Fichier enregistré : ' + filename, 'ok'); return true; }
    catch (e) {
      if (e?.code === 'declined') toast('Enregistrement annulé.');
      else toast('Enregistrement impossible ici (' + (e?.code || 'indisponible') + ').', 'error');
      return false;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: filename }); document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return true;
}

export const baseName = () => S.name.replace(/\.pdf$/i, '');
