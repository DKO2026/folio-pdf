// Modification du texte existant : on repère la ligne cliquée, on la masque avec la couleur du fond
// et on écrit le nouveau texte par-dessus avec la même taille, la même couleur et un style de police proche.
import { S, pdfjs, uid, pageText, pushUndo, toast } from './core.js';
import { editHit } from './geom.js';
import { editText, drawAnnots, baseToClient } from './annots.js';

const runsCache = new WeakMap();   // contenu texte -> segments

/** Segments de texte d'une page : [{x, y, len, size, angle, text, fontName}] (origine = début de la ligne de base) */
export async function textRuns(p) {
  const tc = await pageText(p);
  if (runsCache.has(tc)) return runsCache.get(tc);
  const vp = p.proxy.getViewport({ scale: 1 }), runs = [];
  let cur = null;
  for (const it of tc.items) {
    if (!('str' in it) || !it.str) continue;
    const tx = pdfjs.Util.transform(vp.transform, it.transform);
    const fw = Math.hypot(tx[0], tx[1]) || 1, fh = Math.hypot(tx[2], tx[3]) || 10, ex = tx[0] / fw, ey = tx[1] / fw;
    const blank = !it.str.trim();
    if (cur) {
      const vx = tx[4] - cur.x, vy = tx[5] - cur.y, u = vx * cur.ex + vy * cur.ey, off = Math.abs(-vx * cur.ey + vy * cur.ex), gap = u - cur.len;
      const same = Math.abs(ex - cur.ex) < 0.02 && Math.abs(ey - cur.ey) < 0.02 && off < 0.3 * cur.size && Math.abs(fh - cur.size) < 0.18 * cur.size
        && gap < Math.max(cur.size * 1.1, 14) && gap > -cur.size * 0.6;
      if (same) {
        if (!blank) { cur.text += (gap > cur.size * 0.18 && !/\s$/.test(cur.text) && !/^\s/.test(it.str) ? ' ' : '') + it.str; cur.len = u + it.width; }
        else if (it.width > 0) cur.text += ' ';
        if (it.hasEOL) cur = null;
        continue;
      }
    }
    if (blank) { cur = null; continue; }
    cur = { x: tx[4], y: tx[5], ex, ey, len: it.width, size: fh, angle: (Math.atan2(-ey, ex) * 180) / Math.PI, text: it.str, fontName: it.fontName };
    runs.push(cur);
    if (it.hasEOL) cur = null;
  }
  for (const r of runs) { r.text = r.text.replace(/\s+/g, ' ').trim(); r.angle = Math.round(r.angle * 10) / 10 || 0; }
  const out = runs.filter((r) => r.text && r.len > 0);
  runsCache.set(tc, out);
  return out;
}

function fontStyle(p, tc, fontName) {
  let name = '', bold = false, italic = false;
  try { if (p.proxy.commonObjs.has(fontName)) { const f = p.proxy.commonObjs.get(fontName); name = f?.name || ''; bold = !!(f?.bold || f?.black); italic = !!f?.italic; } } catch {}
  const fam = (tc.styles?.[fontName]?.fontFamily || '') + ' ' + name;
  const font = /courier|mono|consol|menlo/i.test(fam) ? 'mono' : (/times|georgia|garamond|minion|cambria|roman|palatino|book/i.test(fam) || (/serif/i.test(fam) && !/sans/i.test(fam))) ? 'serif' : 'sans';
  return { font, bold: bold || /bold|black|heavy|semibold|demi/i.test(name), italic: italic || /italic|oblique/i.test(name) };
}

const hex = (r, g, b) => '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');

// Couleur du fond et de l'encre, lues sur la page affichée
function sampleColors(view, run) {
  const fallback = { bg: '#ffffff', color: '#000000' };
  const canvas = view.div.querySelector('canvas'); if (!canvas?.width) return fallback;
  const rect = canvas.getBoundingClientRect(), k = canvas.width / rect.width, th = (run.angle * Math.PI) / 180;
  const pts = [[0, -0.85], [run.len, -0.85], [run.len, 0.28], [0, 0.28]].map(([u, v]) => {
    const dx = u * Math.cos(th) + v * run.size * Math.sin(th), dy = -u * Math.sin(th) + v * run.size * Math.cos(th);
    const [cx, cy] = baseToClient(view, run.x + dx, run.y + dy);
    return [(cx - rect.left) * k, (cy - rect.top) * k];
  });
  const x0 = Math.max(0, Math.floor(Math.min(...pts.map((q) => q[0])))), y0 = Math.max(0, Math.floor(Math.min(...pts.map((q) => q[1]))));
  const x1 = Math.min(canvas.width, Math.ceil(Math.max(...pts.map((q) => q[0])))), y1 = Math.min(canvas.height, Math.ceil(Math.max(...pts.map((q) => q[1]))));
  if (x1 - x0 < 2 || y1 - y0 < 2) return fallback;
  let d; try { d = canvas.getContext('2d').getImageData(x0, y0, x1 - x0, y1 - y0).data; } catch { return fallback; }
  const step = Math.max(1, Math.floor(Math.sqrt(d.length / 4 / 40000))) * 4, bins = new Map();
  for (let i = 0; i < d.length; i += step) {
    const key = (d[i] >> 4) << 8 | (d[i + 1] >> 4) << 4 | (d[i + 2] >> 4);
    const b = bins.get(key) || [0, 0, 0, 0]; b[0]++; b[1] += d[i]; b[2] += d[i + 1]; b[3] += d[i + 2]; bins.set(key, b);
  }
  const top = [...bins.values()].sort((a, b) => b[0] - a[0])[0], bg = [top[1] / top[0], top[2] / top[0], top[3] / top[0]];
  let max = 0; const dist = (i) => Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]);
  for (let i = 0; i < d.length; i += step) max = Math.max(max, dist(i));
  if (max < 90) return { bg: hex(...bg), color: (bg[0] + bg[1] + bg[2]) / 3 > 128 ? '#000000' : '#ffffff' };
  let n = 0; const ink = [0, 0, 0];
  for (let i = 0; i < d.length; i += step) if (dist(i) > max * 0.8) { n++; ink[0] += d[i]; ink[1] += d[i + 1]; ink[2] += d[i + 2]; }
  return { bg: hex(...bg), color: hex(ink[0] / n, ink[1] / n, ink[2] / n) };
}

/** Clic avec l'outil « Modifier » : ouvre l'éditeur sur la ligne de texte visée */
export async function startEdit(view, pt) {
  const p = view.page;
  const existing = [...p.annots].reverse().find((a) => a.type === 'edit' && editHit(a, pt[0], pt[1]));
  if (existing) { editText(view, existing, false); return; }
  const runs = await textRuns(p);
  if (!runs.length) { toast('Cette page ne contient pas de texte modifiable. Si elle est scannée, lancez d\'abord « OCR ».'); return; }
  const run = runs.find((r) => editHit(r, pt[0], pt[1]));
  if (!run) { toast('Cliquez directement sur une ligne de texte.'); return; }
  const tc = await pageText(p);
  const a = { id: uid(), type: 'edit', x: run.x, y: run.y, len: run.len, size: run.size, angle: run.angle, text: run.text, orig: run.text, opacity: 1,
    ...fontStyle(p, tc, run.fontName), ...sampleColors(view, run) };
  pushUndo(); p.annots.push(a); drawAnnots(view);
  editText(view, a, true);
}
