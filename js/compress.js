// Compression d'un PDF : les images sont rééchantillonnées et recompressées en JPEG, une à une.
// Le texte, les polices, les formulaires et les tracés ne sont pas touchés.
import { h } from './core.js';

async function inflate(u8) {
  const stream = new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
// Filtres PNG (prédicteurs 10 à 15) appliqués ligne par ligne avant la compression Flate
function unpredict(data, columns, colors) {
  const bpp = colors, row = columns * colors, rows = Math.floor(data.length / (row + 1)), out = new Uint8Array(rows * row);
  for (let y = 0; y < rows; y++) {
    const f = data[y * (row + 1)], src = y * (row + 1) + 1, dst = y * row, up = dst - row;
    for (let x = 0; x < row; x++) {
      const a = x >= bpp ? out[dst + x - bpp] : 0, b = y ? out[up + x] : 0, c = y && x >= bpp ? out[up + x - bpp] : 0;
      let v = data[src + x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      out[dst + x] = v & 255;
    }
  }
  return out;
}

/**
 * Recompresse les images du document `out` (pdf-lib). level = {dpi, quality}.
 * → {images, changed, before, after} (octets des seules images traitées)
 */
export async function compressImages(out, PDFLib, level, onProgress) {
  const { PDFName, PDFNumber, PDFRawStream, PDFArray, PDFDict } = PDFLib, ctx = out.context;
  const N = (s) => PDFName.of(s), name = (o) => (o instanceof PDFName ? o.decodeText() : null), num = (o) => (o instanceof PDFNumber ? o.asNumber() : null);

  // largeur utile de chaque image : celle de la plus grande page qui l'emploie (une image ne dépasse pas sa page)
  const widthIn = new Map();
  for (const page of out.getPages()) {
    const w = page.getWidth() / 72, hIn = page.getHeight() / 72, xo = page.node.Resources()?.lookup(N('XObject'));
    if (!(xo instanceof PDFDict)) continue;
    for (const [, ref] of xo.entries()) { const k = ref.toString(); widthIn.set(k, Math.max(widthIn.get(k) || 0, Math.max(w, hIn))); }
  }

  const todo = [];
  for (const [ref, obj] of ctx.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream) || name(obj.dict.lookup(N('Subtype'))) !== 'Image') continue;
    todo.push([ref, obj]);
  }
  const stats = { images: todo.length, changed: 0, before: 0, after: 0 };
  let i = 0;
  for (const [ref, obj] of todo) {
    onProgress?.(++i, todo.length);
    const d = obj.dict, W = num(d.lookup(N('Width'))), H = num(d.lookup(N('Height'))), bpc = num(d.lookup(N('BitsPerComponent')));
    if (!W || !H || bpc !== 8 || d.has(N('Decode')) || d.has(N('Mask')) || d.lookup(N('ImageMask'))?.toString() === 'true') continue;
    // espace colorimétrique : gris ou RVB uniquement (CMJN, indexé et tons directs sont laissés tels quels)
    let cs = d.lookup(N('ColorSpace')), comps = 0;
    if (cs instanceof PDFArray) {
      const kind = name(cs.lookup(0));
      if (kind === 'ICCBased') comps = num(cs.lookup(1)?.dict?.lookup(N('N'))) || 0; else if (kind === 'CalRGB') comps = 3; else if (kind === 'CalGray') comps = 1;
    } else comps = { DeviceRGB: 3, DeviceGray: 1 }[name(cs)] || 0;
    if (comps !== 1 && comps !== 3) continue;
    let filter = d.lookup(N('Filter')); if (filter instanceof PDFArray) { if (filter.size() !== 1) continue; filter = filter.lookup(0); }
    const fname = name(filter);

    let bitmap = null;
    try {
      if (fname === 'DCTDecode') bitmap = await createImageBitmap(new Blob([obj.contents], { type: 'image/jpeg' }));
      else if (fname === 'FlateDecode' && W * H >= 200000) {
        let px = await inflate(obj.contents), parms = d.lookup(N('DecodeParms')); if (parms instanceof PDFArray) parms = parms.lookup(0);
        const pred = parms instanceof PDFDict ? num(parms.lookup(N('Predictor'))) || 1 : 1;
        if (pred >= 10) px = unpredict(px, num(parms.lookup(N('Columns'))) || W, num(parms.lookup(N('Colors'))) || comps); else if (pred !== 1) continue;
        if (px.length < W * H * comps) continue;
        const rgba = new Uint8ClampedArray(W * H * 4);
        if (comps === 3) for (let p = 0, q = 0; q < rgba.length; p += 3, q += 4) { rgba[q] = px[p]; rgba[q + 1] = px[p + 1]; rgba[q + 2] = px[p + 2]; rgba[q + 3] = 255; }
        else for (let p = 0, q = 0; q < rgba.length; p++, q += 4) { rgba[q] = rgba[q + 1] = rgba[q + 2] = px[p]; rgba[q + 3] = 255; }
        bitmap = await createImageBitmap(new ImageData(rgba, W, H));
      } else continue;
    } catch { continue; }
    if (bitmap.width !== W || bitmap.height !== H) { bitmap.close?.(); continue; }

    const maxPx = Math.round((widthIn.get(ref.toString()) || 11.7) * level.dpi), k = Math.min(1, maxPx / Math.max(W, H));
    const w = Math.max(1, Math.round(W * k)), hh = Math.max(1, Math.round(H * k));
    const canvas = h('canvas'); canvas.width = w; canvas.height = hh;
    const g = canvas.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, hh); g.imageSmoothingQuality = 'high'; g.drawImage(bitmap, 0, 0, w, hh); bitmap.close?.();
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', level.quality)); canvas.width = canvas.height = 0;
    if (!blob) continue;
    const bytes = new Uint8Array(await blob.arrayBuffer());
    if (bytes.length >= obj.contents.length * 0.9) continue;   // gain insuffisant : on garde l'image d'origine

    const nd = ctx.obj({ Type: 'XObject', Subtype: 'Image', Width: w, Height: hh, ColorSpace: 'DeviceRGB', BitsPerComponent: 8, Filter: 'DCTDecode', Length: bytes.length });
    for (const key of ['SMask', 'Interpolate', 'Intent', 'Name', 'OC', 'Metadata']) { const v = d.get(N(key)); if (v) nd.set(N(key), v); }
    ctx.assign(ref, PDFRawStream.of(nd, bytes));
    stats.changed++; stats.before += obj.contents.length; stats.after += bytes.length;
  }
  return stats;
}
