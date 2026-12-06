// Numérisation (photos → PDF recadré et redressé) et nettoyage des pages scannées.
// Tout le traitement d'image se fait sur l'appareil.
import { S, $, h, emit, toast, busy, pushUndo, addSource, PDFLib, pageText } from './core.js';
import { insertFiles, targets } from './sidebar.js';
import { currentPage } from './viewer.js';
import { tr, lang } from './i18n.js';

// =====================================================================
// Traitement d'image
// =====================================================================
const mk = (w, hh) => { const c = h('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(hh)); return c; };

/** Seuil d'Otsu sur un histogramme de 256 niveaux. */
function otsu(hist, total) {
  let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0, wB = 0, best = 0, t = 128;
  for (let i = 0; i < 256; i++) {
    wB += hist[i]; if (!wB) continue; const wF = total - wB; if (!wF) break;
    sumB += i * hist[i]; const mB = sumB / wB, mF = (sum - sumB) / wF, v = wB * wF * (mB - mF) * (mB - mF);
    if (v > best) { best = v; t = i; }
  }
  return t;
}

/**
 * Éclaircit le fond (ombres, papier jauni, éclairage inégal) puis applique le rendu demandé.
 * mode : 'bw' (noir et blanc net), 'gray' (niveaux de gris), 'color' (couleur éclaircie), 'none'.
 */
export function enhance(canvas, mode) {
  if (mode === 'none') return canvas;
  const W = canvas.width, H = canvas.height, ctx = canvas.getContext('2d', { willReadFrequently: true }), img = ctx.getImageData(0, 0, W, H), d = img.data;
  // 1. carte du fond : pour chaque bloc, la valeur la plus claire (le papier), puis lissage
  const bs = Math.max(8, Math.round(Math.max(W, H) / 56)), gw = Math.ceil(W / bs), gh = Math.ceil(H / bs);
  let bg = [new Float32Array(gw * gh), new Float32Array(gw * gh), new Float32Array(gw * gh)];
  for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
    const hist = [new Uint16Array(32), new Uint16Array(32), new Uint16Array(32)]; let n = 0;
    for (let y = gy * bs; y < Math.min(H, (gy + 1) * bs); y += 2) for (let x = gx * bs, q = (y * W + x) * 4; x < Math.min(W, (gx + 1) * bs); x += 2, q += 8) { hist[0][d[q] >> 3]++; hist[1][d[q + 1] >> 3]++; hist[2][d[q + 2] >> 3]++; n++; }
    for (let c = 0; c < 3; c++) { let acc = 0, v = 31; for (; v > 0; v--) { acc += hist[c][v]; if (acc >= n * 0.12) break; } bg[c][gy * gw + gx] = v * 8 + 6; }   // 88e centile : insensible aux points isolés
  }
  const blur = (a) => { const o = new Float32Array(a.length); for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { let sum = 0, n = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const yy = y + dy, xx = x + dx; if (yy >= 0 && yy < gh && xx >= 0 && xx < gw) { sum += a[yy * gw + xx]; n++; } } o[y * gw + x] = sum / n; } return o; };
  bg = bg.map((a) => blur(blur(a)));
  // plancher : une grande zone sombre (photo, aplat) ne doit pas être prise pour du papier
  const all = Array.from(bg[1]).sort((a, b) => a - b), floor = Math.max(70, all[Math.floor(all.length * 0.9)] * 0.6);
  // 2. division par le fond + rendu
  const L = mode === 'color' ? null : new Uint8Array(W * H), hist = new Uint32Array(256);
  for (let y = 0; y < H; y++) {
    const fy = Math.min(gh - 1, Math.max(0, (y + 0.5) / bs - 0.5)), y0 = Math.floor(fy), y1 = Math.min(gh - 1, y0 + 1), ty = fy - y0;
    for (let x = 0, q = y * W * 4; x < W; x++, q += 4) {
      const fx = Math.min(gw - 1, Math.max(0, (x + 0.5) / bs - 0.5)), x0 = Math.floor(fx), x1 = Math.min(gw - 1, x0 + 1), tx = fx - x0;
      let lum = 0;
      for (let c = 0; c < 3; c++) {
        const a = bg[c], b = (a[y0 * gw + x0] * (1 - tx) + a[y0 * gw + x1] * tx) * (1 - ty) + (a[y1 * gw + x0] * (1 - tx) + a[y1 * gw + x1] * tx) * ty;
        let v = (d[q + c] * 250) / Math.max(b, floor); if (v > 255) v = 255;
        if (mode === 'color') { v = (v - 18) * 1.09; d[q + c] = v < 0 ? 0 : v > 255 ? 255 : v; } else lum += v * (c === 0 ? 0.299 : c === 1 ? 0.587 : 0.114);
      }
      if (L) { const l = lum > 255 ? 255 : lum | 0; L[y * W + x] = l; hist[l]++; }
    }
  }
  if (L) {
    const t = Math.min(205, Math.max(125, otsu(hist, W * H) + 18)), lo = mode === 'bw' ? t - 46 : 22, hi = mode === 'bw' ? t + 14 : 232, k = 255 / (hi - lo);
    for (let i = 0, q = 0; i < L.length; i++, q += 4) { let v = (L[i] - lo) * k; v = v < 0 ? 0 : v > 255 ? 255 : v; d[q] = d[q + 1] = d[q + 2] = v; }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/** Angle d'inclinaison du texte, en degrés (positif = lignes qui descendent vers la droite). 0 si indétectable. */
export function skewAngle(canvas) {
  const k = Math.min(1, 900 / Math.max(canvas.width, canvas.height)), w = Math.round(canvas.width * k), hh = Math.round(canvas.height * k), c = mk(w, hh);
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(canvas, 0, 0, w, hh);
  const d = g.getImageData(0, 0, w, hh).data, hist = new Uint32Array(256), L = new Uint8Array(w * hh);
  for (let i = 0, q = 0; i < L.length; i++, q += 4) { L[i] = (d[q] * 77 + d[q + 1] * 150 + d[q + 2] * 29) >> 8; hist[L[i]]++; }
  const t = otsu(hist, L.length), xs = [], ys = [], mx = Math.round(w * 0.06), my = Math.round(hh * 0.06);
  for (let y = my; y < hh - my; y++) for (let x = mx; x < w - mx; x++) if (L[y * w + x] < t) { xs.push(x - w / 2); ys.push(y - hh / 2); }
  const n = xs.length; if (n < 400 || n > L.length * 0.5) return 0;
  const step = Math.max(1, Math.floor(n / 45000)), size = hh + w, rows = new Uint32Array(size * 2);
  const score = (deg) => { const a = (deg * Math.PI) / 180, co = Math.cos(a), si = Math.sin(a); rows.fill(0); for (let i = 0; i < n; i += step) rows[Math.round(ys[i] * co - xs[i] * si) + size]++; let sc = 0; for (let i = 0; i < rows.length; i++) sc += rows[i] * rows[i]; return sc; };
  let best = 0, bs = score(0); const s0 = bs;
  for (let a = -10; a <= 10; a += 0.25) { const sc = score(a); if (sc > bs) { bs = sc; best = a; } }
  for (let a = best - 0.25; a <= best + 0.25; a += 0.05) { const sc = score(a); if (sc > bs) { bs = sc; best = a; } }
  return bs > s0 * 1.03 && Math.abs(best) >= 0.15 && Math.abs(best) < 9.9 ? Math.round(best * 100) / 100 : 0;
}

export function rotate(canvas, deg) {
  if (!deg) return canvas;
  const quarter = Math.abs(deg) % 180 === 90, o = mk(quarter ? canvas.height : canvas.width, quarter ? canvas.width : canvas.height), g = o.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, o.width, o.height); g.imageSmoothingQuality = 'high';
  g.translate(o.width / 2, o.height / 2); g.rotate((deg * Math.PI) / 180); g.drawImage(canvas, -canvas.width / 2, -canvas.height / 2);
  return o;
}

export function whitenBorders(canvas, px) {
  if (px <= 0) return canvas;
  const g = canvas.getContext('2d'), w = canvas.width, hh = canvas.height; g.fillStyle = '#fff';
  g.fillRect(0, 0, w, px); g.fillRect(0, hh - px, w, px); g.fillRect(0, 0, px, hh); g.fillRect(w - px, 0, px, hh);
  return canvas;
}

/** Blanchit les zones sombres collées aux bords de l'image (bords de scanner, fond de table) sans toucher au contenu. */
export function clearEdges(canvas) {
  const W = canvas.width, H = canvas.height, ctx = canvas.getContext('2d', { willReadFrequently: true }), img = ctx.getImageData(0, 0, W, H), d = img.data;
  // départ : pixels franchement sombres sur le pourtour ; propagation : tout ce qui n'est pas blanc (pour emporter aussi le liseré gris)
  const lum = (q) => d[q] * 77 + d[q + 1] * 150 + d[q + 2] * 29, stack = [];
  let limit = 105 * 256;
  const seed = (x, y) => { const q = (y * W + x) * 4; if (lum(q) < limit) { d[q] = d[q + 1] = d[q + 2] = 255; stack.push(x, y); } };
  for (let x = 0; x < W; x++) { seed(x, 0); seed(x, H - 1); }
  for (let y = 0; y < H; y++) { seed(0, y); seed(W - 1, y); }
  limit = 215 * 256;
  // la propagation s'arrête à une marge de 12 % : au-delà, c'est du contenu, pas un bord
  const mx = W * 0.12, my = H * 0.12;
  while (stack.length) {
    const y = stack.pop(), x = stack.pop();
    if (x > mx && x < W - mx && y > my && y < H - my) continue;
    if (x > 0) seed(x - 1, y); if (x < W - 1) seed(x + 1, y); if (y > 0) seed(x, y - 1); if (y < H - 1) seed(x, y + 1);
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/** Cherche la feuille dans une photo : plus grande zone claire, dont on prend les quatre coins. null si rien de net. */
export function findQuad(canvas) {
  const k = Math.min(1, 300 / Math.max(canvas.width, canvas.height)), w = Math.round(canvas.width * k), hh = Math.round(canvas.height * k), c = mk(w, hh);
  const g = c.getContext('2d', { willReadFrequently: true }); g.filter = 'blur(1.2px)'; g.drawImage(canvas, 0, 0, w, hh);
  const d = g.getImageData(0, 0, w, hh).data, L = new Uint8Array(w * hh), hist = new Uint32Array(256);
  for (let i = 0, q = 0; i < L.length; i++, q += 4) { L[i] = (d[q] * 77 + d[q + 1] * 150 + d[q + 2] * 29) >> 8; hist[L[i]]++; }
  const t = otsu(hist, L.length), seen = new Uint8Array(w * hh), stack = new Int32Array(w * hh);
  let bestN = 0, best = null;
  for (let s = 0; s < L.length; s++) {
    if (seen[s] || L[s] <= t) continue;
    let top = 0, n = 0, a = [Infinity, 0, 0], b = [-Infinity, 0, 0], e = [-Infinity, 0, 0], f = [Infinity, 0, 0];
    stack[top++] = s; seen[s] = 1;
    while (top) {
      const q = stack[--top], x = q % w, y = (q - x) / w; n++;
      if (x + y < a[0]) a = [x + y, x, y]; if (x + y > b[0]) b = [x + y, x, y]; if (x - y > e[0]) e = [x - y, x, y]; if (x - y < f[0]) f = [x - y, x, y];
      if (x > 0 && !seen[q - 1] && L[q - 1] > t) { seen[q - 1] = 1; stack[top++] = q - 1; }
      if (x < w - 1 && !seen[q + 1] && L[q + 1] > t) { seen[q + 1] = 1; stack[top++] = q + 1; }
      if (y > 0 && !seen[q - w] && L[q - w] > t) { seen[q - w] = 1; stack[top++] = q - w; }
      if (y < hh - 1 && !seen[q + w] && L[q + w] > t) { seen[q + w] = 1; stack[top++] = q + w; }
    }
    if (n > bestN) { bestN = n; best = [a, e, b, f]; }   // haut-gauche, haut-droite, bas-droite, bas-gauche
  }
  if (!best || bestN < L.length * 0.12 || bestN > L.length * 0.97) return null;
  const quad = best.map(([, x, y]) => [x / k, y / k]);
  const area = Math.abs(quad.reduce((sum, p, i) => { const q = quad[(i + 1) % 4]; return sum + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
  return area > canvas.width * canvas.height * 0.1 ? quad : null;
}

// Résout l'homographie qui envoie le rectangle (0..w, 0..h) sur le quadrilatère donné
function homography(w, hh, quad) {
  const src = [[0, 0], [w, 0], [w, hh], [0, hh]], A = [];
  for (let i = 0; i < 4; i++) { const [u, v] = src[i], [x, y] = quad[i]; A.push([u, v, 1, 0, 0, 0, -u * x, -v * x, x]); A.push([0, 0, 0, u, v, 1, -u * y, -v * y, y]); }
  for (let c = 0; c < 8; c++) {
    let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]]; const pv = A[c][c] || 1e-12;
    for (let j = c; j < 9; j++) A[c][j] /= pv;
    for (let r = 0; r < 8; r++) if (r !== c) { const f = A[r][c]; if (f) for (let j = c; j < 9; j++) A[r][j] -= f * A[c][j]; }
  }
  return A.map((r) => r[8]);
}
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Redresse la perspective : le quadrilatère devient un rectangle. maxSide borne le plus grand côté du résultat. */
export function warp(canvas, quad, maxSide = 2400) {
  let w = Math.max(dist(quad[0], quad[1]), dist(quad[3], quad[2])), hh = Math.max(dist(quad[0], quad[3]), dist(quad[1], quad[2]));
  const k = Math.min(1, maxSide / Math.max(w, hh)); w = Math.max(8, Math.round(w * k)); hh = Math.max(8, Math.round(hh * k));
  const ratio = Math.max(w, hh) / Math.min(w, hh);
  if (Math.abs(ratio - Math.SQRT2) < 0.075) { if (hh > w) hh = Math.round(w * Math.SQRT2); else w = Math.round(hh * Math.SQRT2); }   // presque A4 : on prend le format exact
  const H = homography(w, hh, quad), sw = canvas.width, sh = canvas.height, s = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, sw, sh).data;
  const out = mk(w, hh), g = out.getContext('2d'), img = g.createImageData(w, hh), o = img.data;
  for (let v = 0, q = 0; v < hh; v++) for (let u = 0; u < w; u++, q += 4) {
    const z = H[6] * u + H[7] * v + 1, x = (H[0] * u + H[1] * v + H[2]) / z, y = (H[3] * u + H[4] * v + H[5]) / z;
    const x0 = Math.floor(x), y0 = Math.floor(y);
    if (x0 < 0 || y0 < 0 || x0 >= sw - 1 || y0 >= sh - 1) { o[q] = o[q + 1] = o[q + 2] = 255; o[q + 3] = 255; continue; }
    const fx = x - x0, fy = y - y0, p = (y0 * sw + x0) * 4, r = p + 4, b = p + sw * 4, e = b + 4;
    for (let c = 0; c < 3; c++) o[q + c] = (s[p + c] * (1 - fx) + s[r + c] * fx) * (1 - fy) + (s[b + c] * (1 - fx) + s[e + c] * fx) * fy;
    o[q + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return out;
}

const toBytes = (canvas, mode) => new Promise((res) => canvas.toBlob(async (b) => res(new Uint8Array(await b.arrayBuffer())), mode === 'bw' ? 'image/png' : 'image/jpeg', 0.84));

// =====================================================================
// Nettoyage des pages scannées d'un PDF ouvert
// =====================================================================
const MODES = [['bw', 'Noir et blanc net'], ['gray', 'Niveaux de gris'], ['color', 'Couleur éclaircie']];
async function renderPage(p, dpi) {
  const k = Math.min(dpi / 72, Math.sqrt(1.3e7 / (p.w * p.h))), vp = p.proxy.getViewport({ scale: k }), c = mk(vp.width, vp.height);
  await p.proxy.render({ canvas: c, viewport: vp }).promise;
  return { canvas: c, k };
}
function clean(canvas, k, o) {
  let angle = 0, c = canvas;
  if (o.deskew) { angle = skewAngle(c); if (angle) c = rotateKeep(c, -angle); }
  enhance(c, o.mode); clearEdges(c);
  whitenBorders(c, Math.round((o.border / 25.4) * 72 * k));
  return { canvas: c, angle };
}
// rotation fine qui garde les dimensions de la page
function rotateKeep(canvas, deg) {
  const o = mk(canvas.width, canvas.height), g = o.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, o.width, o.height); g.imageSmoothingQuality = 'high';
  g.translate(o.width / 2, o.height / 2); g.rotate((deg * Math.PI) / 180); g.drawImage(canvas, -canvas.width / 2, -canvas.height / 2);
  return o;
}
async function hasText(p) { try { const tc = await pageText(p); return tc.items.reduce((n, it) => n + ('str' in it ? it.str.trim().length : 0), 0) > 10; } catch { return false; } }

export async function cleanDialog() {
  if (!S.pages.length) return;
  const scope = h('select', { id: 'cl-scope' }, h('option', { value: 'scan', text: 'Toutes les pages sans texte' }), h('option', { value: 'sel', text: 'Pages sélectionnées (ou page courante)' }));
  const mode = h('select', { id: 'cl-mode' }, MODES.map(([v, t]) => h('option', { value: v, text: t })));
  const deskew = h('input', { type: 'checkbox', id: 'cl-deskew', checked: true });
  const border = h('select', { id: 'cl-border' }, [['0', 'Bords : inchangés'], ['4', 'Bords blanchis : 4 mm'], ['8', 'Bords blanchis : 8 mm'], ['14', 'Bords blanchis : 14 mm']].map(([v, t]) => h('option', { value: v, text: t })));
  const before = h('div', { class: 'scv' }), after = h('div', { class: 'scv' }), info = h('span', { class: 'mono', id: 'cl-info' });
  const opts = () => ({ mode: mode.value, deskew: deskew.checked, border: +border.value });
  const cur = S.pages[currentPage()] || S.pages[0];
  let base = null, token = 0;
  const preview = async () => {
    const my = ++token;
    base ??= await renderPage(cur, 110);
    if (my !== token) return;
    const src = mk(base.canvas.width, base.canvas.height); src.getContext('2d').drawImage(base.canvas, 0, 0);
    const r = clean(src, base.k, opts());
    before.replaceChildren(base.canvas); after.replaceChildren(r.canvas);
    info.textContent = r.angle ? `Inclinaison corrigée : ${r.angle.toFixed(1).replace('.', ',')}°` : '';
  };
  const close = () => { overlay.remove(); removeEventListener('keydown', onKey, true); };
  const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } else if (!e.target.closest?.('#scan-ui')) e.stopPropagation(); };
  const apply = async () => {
    const o = opts(), cand = scope.value === 'sel' ? targets() : S.pages, todo = [];
    let withText = 0;
    for (const p of cand) { const t = await hasText(p); if (scope.value === 'scan' ? !t : true) { todo.push(p); if (t) withText++; } }
    if (!todo.length) { toast('Aucune page scannée à nettoyer : toutes les pages contiennent déjà du texte.'); return; }
    close();
    await busy('Nettoyage des pages', async () => {
      pushUndo();
      let straight = 0;
      for (const [i, p] of todo.entries()) {
        $('#busy-label').textContent = `Nettoyage des pages : ${i + 1} sur ${todo.length}`;
        const r0 = await renderPage(p, 200), r = clean(r0.canvas, r0.k, o); if (r.angle) straight++;
        const doc = await PDFLib.PDFDocument.create(), bytes = await toBytes(r.canvas, o.mode), img = o.mode === 'bw' ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
        doc.addPage([p.w, p.h]).drawImage(img, { x: 0, y: 0, width: p.w, height: p.h });
        r.canvas.width = r.canvas.height = 0;
        const added = await addSource(await doc.save(), S.sources.get(p.src)?.name || 'page'), np = added.pages[0];
        np.rot = p.rot; np.annots = p.annots;
        const at = S.pages.indexOf(p); if (at >= 0) S.pages[at] = np;
        if (S.selPages.has(p.id)) { S.selPages.delete(p.id); S.selPages.add(np.id); }
      }
      emit('structure'); emit('text');
      toast(`${todo.length} page${todo.length > 1 ? 's' : ''} nettoyée${todo.length > 1 ? 's' : ''}` + (straight ? `, dont ${straight} redressée${straight > 1 ? 's' : ''}` : '') + '. Lancez « OCR » pour rendre le texte sélectionnable.', 'ok');
      if (withText) toast('Les pages nettoyées sont devenues des images : leur ancien texte sélectionnable a été remplacé. Relancez l\'OCR si besoin.');
    });
  };
  const overlay = h('div', { id: 'scan-ui', class: 'scan-ui' },
    h('div', { class: 'cbar' }, h('strong', { text: 'Nettoyer les pages scannées' }), scope, mode, border, h('label', { class: 'pg' }, deskew, h('span', { text: 'Redresser' })), info, h('span', { class: 'grow' }),
      h('button', { class: 'ghost sm', type: 'button', text: 'Fermer', onclick: close }), h('button', { class: 'primary sm', type: 'button', id: 'cl-apply', text: 'Nettoyer', onclick: apply })),
    h('p', { class: 'scnote', text: 'Aperçu sur la page affichée. Le fond est éclairci, les ombres et le jaunissement retirés, le texte renforcé. Les pages nettoyées deviennent des images : passez l\'OCR ensuite pour retrouver un texte sélectionnable. L\'opération s\'annule avec Ctrl+Z.' }),
    h('div', { class: 'scbody two' }, h('div', { class: 'sccol' }, h('div', { class: 'ctitle' }, h('b', { text: 'Avant' })), before), h('div', { class: 'sccol' }, h('div', { class: 'ctitle' }, h('b', { text: 'Après' })), after)));
  document.body.append(overlay);
  for (const el of [mode, deskew, border]) el.addEventListener('change', preview);
  addEventListener('keydown', onKey, true);
  preview();
}

// =====================================================================
// Numérisation : photos → PDF
// =====================================================================
const NS = 'http://www.w3.org/2000/svg';
const full = (c) => { const m = Math.round(Math.min(c.width, c.height) * 0.03); return [[m, m], [c.width - m, m], [c.width - m, c.height - m], [m, c.height - m]]; };

export async function scanDialog({ open }) {
  const items = [];   // {canvas, quad, auto}
  let cur = -1, timer = 0;
  const strip = h('div', { class: 'scstrip' }), stage = h('div', { class: 'scstage' }), result = h('div', { class: 'scv' });
  const mode = h('select', { id: 'sc-mode' }, [...MODES, ['none', 'Photo d\'origine']].map(([v, t]) => h('option', { value: v, text: t })));
  const fileIn = h('input', { type: 'file', id: 'sc-files', accept: 'image/*', multiple: true, hidden: true }), camIn = h('input', { type: 'file', id: 'sc-cam', accept: 'image/*', capture: 'environment', hidden: true });
  const count = h('span', { class: 'mono' });
  const bNew = h('button', { class: 'primary sm', type: 'button', id: 'sc-new', text: 'Créer un nouveau document', disabled: true, onclick: () => finish('new') });
  const bAdd = h('button', { class: 'ghost sm', type: 'button', id: 'sc-add', text: 'Ajouter au document ouvert', disabled: true, hidden: S.sample || !S.pages.length, onclick: () => finish('add') });

  const add = async (files) => {
    for (const f of files) {
      try {
        const bmp = await createImageBitmap(f, { imageOrientation: 'from-image' }), k = Math.min(1, 2600 / Math.max(bmp.width, bmp.height)), c = mk(bmp.width * k, bmp.height * k);
        c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.();
        const q = findQuad(c); items.push({ canvas: c, quad: q || full(c), auto: !!q });
      } catch { toast(`« ${f.name} » n'est pas une image lisible.`, 'error'); }
    }
    if (items.length) show(items.length - 1);
    sync();
  };
  const sync = () => {
    strip.replaceChildren(...items.map((it, i) => { const t = mk(96, (96 * it.canvas.height) / it.canvas.width); t.getContext('2d').drawImage(it.canvas, 0, 0, t.width, t.height);
      return h('button', { type: 'button', class: 'scthumb' + (i === cur ? ' on' : ''), title: `Page ${i + 1}`, onclick: () => show(i) }, t, h('span', { class: 'num', text: i + 1 })); }));
    count.textContent = items.length ? `${items.length} page${items.length > 1 ? 's' : ''}` : '';
    bNew.disabled = bAdd.disabled = !items.length;
    empty.hidden = !!items.length; work.hidden = !items.length;
  };
  const preview = () => { clearTimeout(timer); timer = setTimeout(() => { const it = items[cur]; if (!it) return; const c = warp(it.canvas, it.quad, 620); enhance(c, mode.value); if (mode.value !== 'none') clearEdges(c); result.replaceChildren(c); }, 140); };

  function show(i) {
    cur = i; const it = items[i]; if (!it) { stage.replaceChildren(); result.replaceChildren(); return; }
    const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', `0 0 ${it.canvas.width} ${it.canvas.height}`);
    const poly = document.createElementNS(NS, 'polygon'), r = Math.max(it.canvas.width, it.canvas.height) / 42, dots = it.quad.map((_, k) => { const cdot = document.createElementNS(NS, 'circle'); cdot.setAttribute('r', r); cdot.dataset.k = k; return cdot; });
    const draw = () => { poly.setAttribute('points', it.quad.map((p) => p.join(',')).join(' ')); dots.forEach((dot, k) => { dot.setAttribute('cx', it.quad[k][0]); dot.setAttribute('cy', it.quad[k][1]); }); };
    svg.append(poly, ...dots); draw();
    let drag = -1;
    svg.addEventListener('pointerdown', (e) => { const k = e.target.dataset?.k; if (k == null) return; drag = +k; svg.setPointerCapture(e.pointerId); e.preventDefault(); });
    svg.addEventListener('pointermove', (e) => { if (drag < 0) return; const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
      it.quad[drag] = [Math.min(it.canvas.width, Math.max(0, pt.x)), Math.min(it.canvas.height, Math.max(0, pt.y))]; it.auto = false; draw(); preview(); });
    const up = () => { drag = -1; }; svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
    const box = h('div', { class: 'scphoto', style: `aspect-ratio:${it.canvas.width}/${it.canvas.height}` }, it.canvas, svg);
    stage.replaceChildren(box);
    hint.textContent = it.auto ? 'Feuille détectée automatiquement. Ajustez les coins si besoin.' : 'Placez les quatre coins sur les bords de la feuille.';
    sync(); preview();
  }
  const act = (fn) => () => { const it = items[cur]; if (it) { fn(it); show(cur); } };
  const tools = h('div', { class: 'sctools' },
    h('button', { class: 'ghost sm', type: 'button', text: 'Pivoter', onclick: act((it) => { it.canvas = rotate(it.canvas, 90); const q = findQuad(it.canvas); it.quad = q || full(it.canvas); it.auto = !!q; }) }),
    h('button', { class: 'ghost sm', type: 'button', text: 'Cadrage automatique', onclick: act((it) => { const q = findQuad(it.canvas); if (q) { it.quad = q; it.auto = true; } else toast('La feuille ne se détache pas assez du fond : placez les coins à la main.'); }) }),
    h('button', { class: 'ghost sm', type: 'button', text: 'Image entière', onclick: act((it) => { it.quad = full(it.canvas); it.auto = false; }) }),
    h('button', { class: 'ghost sm danger', type: 'button', text: 'Supprimer', onclick: () => { if (cur < 0) return; items.splice(cur, 1); cur = Math.min(cur, items.length - 1); show(cur); sync(); } }));
  const hint = h('p', { class: 'scnote', id: 'sc-hint' });

  async function finish(where) {
    const list = items.slice(), m = mode.value; close();
    await busy('Création du PDF', async () => {
      const doc = await PDFLib.PDFDocument.create();
      for (const [i, it] of list.entries()) {
        $('#busy-label').textContent = `Création du PDF : page ${i + 1} sur ${list.length}`;
        await new Promise((r) => setTimeout(r, 10));
        const c = warp(it.canvas, it.quad, 2400); enhance(c, m); if (m !== 'none') clearEdges(c);
        const bytes = await toBytes(c, m), img = m === 'bw' ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
        const k = 595.28 / Math.min(c.width, c.height), w = c.width * k, hh = c.height * k;
        doc.addPage([w, hh]).drawImage(img, { x: 0, y: 0, width: w, height: hh });
        c.width = c.height = 0;
      }
      const day = new Date().toISOString().slice(0, 10), file = new File([await doc.save()], (lang === 'fr' ? 'Numérisation ' : 'Scan ') + day + '.pdf', { type: 'application/pdf' });
      if (where === 'add') await insertFiles([file], S.pages.length); else await open(file);
      toast('Document numérisé. Cliquez sur « OCR » pour rendre son texte sélectionnable et cherchable.', 'ok');
    });
  }
  const close = () => { clearTimeout(timer); overlay.remove(); removeEventListener('keydown', onKey, true); };
  const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } else if (!e.target.closest?.('#scan-ui')) e.stopPropagation(); };

  const empty = h('div', { class: 'scempty' }, h('h2', { text: 'Numériser un document papier' }),
    h('p', { text: 'Photographiez chaque page bien à plat, sur un fond plus sombre que la feuille, sans flash. Folio repère la feuille, redresse la perspective et éclaircit le fond.' }),
    h('div', { class: 'row' }, h('button', { class: 'primary', type: 'button', id: 'sc-take', text: 'Prendre une photo', onclick: () => camIn.click() }), h('button', { class: 'ghost', type: 'button', id: 'sc-pick', text: 'Choisir des photos', onclick: () => fileIn.click() })));
  const work = h('div', { class: 'scbody three', hidden: true }, strip,
    h('div', { class: 'sccol' }, h('div', { class: 'ctitle' }, h('b', { text: 'Photo' })), stage, hint, tools),
    h('div', { class: 'sccol' }, h('div', { class: 'ctitle' }, h('b', { text: 'Résultat' })), result));
  const overlay = h('div', { id: 'scan-ui', class: 'scan-ui' },
    h('div', { class: 'cbar' }, h('strong', { text: 'Numériser' }), h('button', { class: 'ghost sm', type: 'button', text: 'Prendre une photo', onclick: () => camIn.click() }), h('button', { class: 'ghost sm', type: 'button', text: 'Choisir des photos', onclick: () => fileIn.click() }),
      mode, count, h('span', { class: 'grow' }), h('button', { class: 'ghost sm', type: 'button', text: 'Fermer', onclick: close }), bAdd, bNew),
    empty, work, fileIn, camIn);
  document.body.append(overlay);
  for (const inp of [fileIn, camIn]) inp.addEventListener('change', () => { const f = [...inp.files]; inp.value = ''; if (f.length) busy('Lecture des photos', () => add(f)); });
  mode.addEventListener('change', preview);
  overlay.addEventListener('dragover', (e) => { e.preventDefault(); e.stopPropagation(); });
  overlay.addEventListener('drop', (e) => { e.preventDefault(); e.stopPropagation(); const f = [...(e.dataTransfer?.files || [])].filter((x) => x.type.startsWith('image/')); if (f.length) busy('Lecture des photos', () => add(f)); });
  addEventListener('keydown', onKey, true);
}
export const _test = { enhance, skewAngle, rotate, findQuad, warp, rotateKeep, clearEdges };
