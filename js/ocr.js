// Reconnaissance de texte (OCR) pour les pages scannées — moteur Tesseract exécuté localement
import { S, h, pdfjs, pageText, setPageText, setPageOcr, inHost } from './core.js';
import { d2b } from './geom.js';

const BASE = new URL('../vendor/tesseract/', import.meta.url).href;
export const OCR_LANGS = { fra: 'Français', eng: 'Anglais', spa: 'Espagnol', deu: 'Allemand', ita: 'Italien', por: 'Portugais', nld: 'Néerlandais', pol: 'Polonais', rus: 'Russe', ara: 'Arabe', chi_sim: 'Chinois simplifié', jpn: 'Japonais' };
// écritures sans police intégrable : texte utilisable à l'écran et dans les conversions, mais pas inscrit dans le PDF enregistré
export const OCR_SCREEN_ONLY = ['ara', 'chi_sim', 'jpn'];
export const ocrAvailable = () => !inHost;

let loading = null;
function loadLib() {
  loading ??= new Promise((res, rej) => {
    if (window.Tesseract) return res();
    const s = h('script', { src: BASE + 'tesseract.min.js' });
    s.onload = () => res(); s.onerror = () => { loading = null; rej(new Error('moteur OCR introuvable')); };
    document.head.append(s);
  });
  return loading;
}

/** Nombre de caractères de texte réel d'une page */
export async function textLength(p) {
  try { const tc = await pageText(p); return tc.items.reduce((n, it) => n + ('str' in it ? it.str.trim().length : 0), 0); } catch { return 0; }
}

const LIN = { 0: [1, 0, 0, -1], 90: [0, -1, -1, 0], 180: [-1, 0, 0, 1], 270: [0, 1, 1, 0] };  // [ex, ey, ux, uy] : sens du texte et « haut » dans le repère de base

async function attempt(worker, p, r) {
  const k = Math.min(3.2, Math.sqrt(1.1e7 / (p.w * p.h)));
  const vp = p.proxy.getViewport({ scale: k, rotation: (p.irot + r) % 360 });
  const canvas = h('canvas'); canvas.width = Math.ceil(vp.width); canvas.height = Math.ceil(vp.height);
  await p.proxy.render({ canvas, viewport: vp, annotationMode: pdfjs.AnnotationMode.DISABLE }).promise;
  const { data } = await worker.recognize(canvas, {}, { blocks: true, text: false });
  canvas.width = canvas.height = 0;
  const frame = { rot: r, w: p.w, h: p.h }, words = [];
  let conf = 0, chars = 0;
  for (const b of data.blocks || []) for (const par of b.paragraphs || []) for (const line of par.lines || []) {
    const ws = (line.words || []).filter((w) => w.text && w.text.trim() && w.confidence > 25);
    if (!ws.length) continue;
    const lh = (line.bbox.y1 - line.bbox.y0) / k;
    const base = line.baseline ? (line.baseline.y0 + line.baseline.y1) / 2 / k : line.bbox.y1 / k - lh * 0.2;
    const fh = Math.max(4, Math.min((base - line.bbox.y0 / k) / 0.74, lh * 1.15));
    ws.forEach((w, j) => {
      const X0 = w.bbox.x0 / k, X1 = w.bbox.x1 / k, t = w.text.trim();
      const [ox, oy] = d2b(frame, X0, base), [ax, ay] = d2b(frame, X0, line.bbox.y0 / k), [bx, by] = d2b(frame, X1, line.bbox.y1 / k);
      words.push({ ox, oy, len: X1 - X0, fh, r, text: t, eol: j === ws.length - 1, x: Math.min(ax, bx), y: Math.min(ay, by), w: Math.abs(bx - ax), h: Math.abs(by - ay) });
      if (/[\p{L}\p{N}]{2,}/u.test(t)) { conf += w.confidence * t.length; chars += t.length; }
    });
  }
  return { words, score: chars ? (conf / chars) * Math.min(1, chars / 40) : 0 };
}

/**
 * Reconnaît le texte des pages données. onProgress(i, n, fraction).
 * Les pages scannées de travers sont détectées (essai des quatre orientations) ; `rotated` liste celles à redresser.
 * shouldStop() permet d'interrompre entre deux pages.
 */
export async function recognizePages(pages, lang, onProgress, shouldStop) {
  await loadLib();
  let cur = 0;
  const worker = await window.Tesseract.createWorker(lang.split('+'), 1, {
    workerPath: BASE + 'worker.min.js', corePath: BASE, langPath: BASE + 'lang', gzip: true, workerBlobURL: false,
    logger: (m) => { if (m.status === 'recognizing text') onProgress?.(cur, pages.length, m.progress); },
  });
  let done = 0, total = 0; const rotated = [];
  try {
    for (const [i, p] of pages.entries()) {
      if (shouldStop?.()) break;
      cur = i; onProgress?.(i, pages.length, 0);
      let best = await attempt(worker, p, p.rot);
      if (best.score < 68 && best.words.length >= 3) {
        for (const r of [90, 270, 180].map((d) => (p.rot + d) % 360)) {
          if (shouldStop?.()) break;
          const a = await attempt(worker, p, r);
          if (a.score > best.score + 5) best = a;
          if (best.score >= 80) break;
        }
      }
      const r = best.words[0]?.r ?? p.rot;
      if (r !== p.rot) rotated.push({ p, r });
      apply(p, best.words);
      done++; total += best.words.length;
    }
  } finally { await worker.terminate().catch(() => {}); }
  return { done, words: total, rotated };
}

// Fabrique un contenu texte au format pdf.js : sélection, recherche, surlignage et conversions fonctionnent ensuite comme sur un PDF natif
export function apply(p, words) {
  const vp = p.proxy.getViewport({ scale: 1 }), inv = pdfjs.Util.inverseTransform(vp.transform);
  const items = [];
  words.forEach((w, i) => {
    const [ex, ey, ux, uy] = LIN[w.r];
    const mk = (d, width, str, eol) => items.push({ str, dir: 'ltr', width, height: w.fh, fontName: 'folio_ocr', hasEOL: eol,
      transform: pdfjs.Util.transform(inv, [w.fh * ex, w.fh * ey, w.fh * ux, w.fh * uy, w.ox + ex * d, w.oy + ey * d]) });
    mk(0, w.len, w.text, w.eol);
    const n = words[i + 1];
    if (!w.eol && n) mk(w.len, Math.max(0, Math.hypot(n.ox - w.ox, n.oy - w.oy) - w.len), ' ', false);
  });
  setPageText(p, { items, styles: { folio_ocr: { fontFamily: 'sans-serif', ascent: 0.9, descent: -0.2, vertical: false } }, lang: null });
  setPageOcr(p, words);
}
