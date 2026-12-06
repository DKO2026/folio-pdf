// Export : assemblage du PDF final (pages, rotations, annotations, formulaires, caviardage)
import { S, h, pdfjs, PDFLib, pageText, pageOcr, saveFile, baseName, toast, inHost } from './core.js';
import { shapeCmds, toD, LH, NOTE, rotVec, imageBox, editHit } from './geom.js';

const hex = (c) => { const n = parseInt(c.slice(1), 16); return PDFLib.rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };
const dataURLBytes = (u) => Uint8Array.from(atob(u.split(',')[1]), (c) => c.charCodeAt(0));

async function rasterize(p, scale, redacts) {
  const vp = p.proxy.getViewport({ scale });
  const canvas = h('canvas'); canvas.width = Math.ceil(vp.width); canvas.height = Math.ceil(vp.height);
  await p.proxy.render({ canvas, viewport: vp, annotationMode: pdfjs.AnnotationMode.ENABLE_STORAGE }).promise;
  const ctx = canvas.getContext('2d'); ctx.fillStyle = '#000';
  for (const r of redacts) ctx.fillRect(r.x * scale, r.y * scale, r.w * scale, r.h * scale);
  return canvas;
}
const canvasBytes = (canvas, type, q) => new Promise((res) => canvas.toBlob(async (b) => res(new Uint8Array(await b.arrayBuffer())), type, q));

/**
 * opts.raster : aplatit chaque page en image (dpi, quality)
 */
export const info = { ocrSkipped: 0, compress: null };   // bilan du dernier export

export async function buildPdf(pages = S.pages, opts = {}) {
  info.ocrSkipped = 0;
  const { PDFDocument, degrees, StandardFonts, BlendMode, LineCapStyle, PDFHexString } = PDFLib;
  const docs = new Map();
  const srcDoc = async (id) => {
    if (docs.has(id)) return docs.get(id);
    const s = S.sources.get(id); let bytes = s.bytes, d = null;
    try { if (s.pdf.annotationStorage.size > 0) bytes = await s.pdf.saveDocument(); } catch (e) { console.warn(e); }
    try { d = await PDFDocument.load(bytes, { updateMetadata: false, password: s.password }); } catch (e) { console.warn('source non modifiable, pages aplaties', e); }
    docs.set(id, d); return d;
  };
  const needsRaster = (p) => opts.raster || p.annots.some((a) => a.type === 'redact');
  const rasterScale = (opts.dpi || 150) / 72;

  const first = pages[0];
  const single = pages.every((p) => p.src === first.src);
  // la compression repart d'un document neuf : seuls les objets réellement utilisés y sont recopiés
  const inPlace = !opts.compress && single && !pages.some(needsRaster) && pages.length === S.sources.get(first.src).pdf.numPages
    && pages.every((p, i) => p.index === i) && (await srcDoc(first.src));

  let out; const outPages = [];   // {page, P, R}
  const vecMap = (p) => { const vp = p.proxy.getViewport({ scale: 1 }); return (x, y) => vp.convertToPdfPoint(x, y); };

  if (inPlace) {
    out = await srcDoc(first.src);
    out.getPages().forEach((pg, i) => outPages.push({ page: pg, P: vecMap(pages[i]), R: pages[i].irot }));
  } else {
    out = await PDFDocument.create();
    // copie groupée par source (ressources partagées conservées)
    const copies = new Map();
    for (const sid of new Set(pages.filter((p) => !needsRaster(p)).map((p) => p.src))) {
      const d = await srcDoc(sid); if (!d) continue;
      const idx = [...new Set(pages.filter((p) => p.src === sid && !needsRaster(p)).map((p) => p.index))];
      const cp = await out.copyPages(d, idx);
      idx.forEach((ix, k) => copies.set(sid + ':' + ix, cp[k]));
    }
    const used = new Set();
    for (const p of pages) {
      const key = p.src + ':' + p.index;
      let pg = !needsRaster(p) && copies.get(key);
      if (pg && used.has(key)) { const d = await srcDoc(p.src); [pg] = await out.copyPages(d, [p.index]); }
      if (pg) { used.add(key); out.addPage(pg); outPages.push({ page: pg, P: vecMap(p), R: p.irot }); continue; }
      // page aplatie en image : caviardage réel, source chiffrée ou export « image »
      const redacts = p.annots.filter((a) => a.type === 'redact');
      const canvas = await rasterize(p, redacts.length && !opts.raster ? Math.max(rasterScale, 2.2) : rasterScale, redacts);
      const img = await out.embedJpg(await canvasBytes(canvas, 'image/jpeg', opts.quality || 0.9));
      canvas.width = canvas.height = 0;
      pg = out.addPage([p.w, p.h]);
      pg.drawImage(img, { x: 0, y: 0, width: p.w, height: p.h });
      outPages.push({ page: pg, P: (x, y) => [x, p.h - y], R: 0 });
    }
  }

  if (opts.compress) {
    const { compressImages } = await import('./compress.js');
    info.compress = await compressImages(out, PDFLib, opts.compress, opts.onProgress);
  }
  const font = await out.embedFont(StandardFonts.Helvetica);
  const safe = new Map(), stdSet = new Set(font.getCharacterSet());
  const clean = (s) => [...s].map((ch) => {
    if (!safe.has(ch)) safe.set(ch, stdSet.has(ch.codePointAt(0)) ? ch : '?');
    return safe.get(ch);
  }).join('');
  const FONTS = { sans: ['Helvetica', 'HelveticaBold', 'HelveticaOblique', 'HelveticaBoldOblique'], serif: ['TimesRoman', 'TimesRomanBold', 'TimesRomanItalic', 'TimesRomanBoldItalic'], mono: ['Courier', 'CourierBold', 'CourierOblique', 'CourierBoldOblique'] };
  const fontCache = new Map();
  const fontFor = async (a) => {
    const name = (FONTS[a.font] || FONTS.sans)[(a.bold ? 1 : 0) + (a.italic ? 2 : 0)];
    if (!fontCache.has(name)) fontCache.set(name, await out.embedFont(StandardFonts[name]));
    return fontCache.get(name);
  };
  // Police Unicode (latin étendu, cyrillique, grec) chargée seulement si un texte sort du jeu de caractères standard
  let uni = null, uniSet = null, uniTried = false;
  const encodable = (s) => [...s].every((ch) => { clean(ch); return safe.get(ch) === ch; });
  const uniFont = async () => {
    if (uniTried) return uni;
    uniTried = true;
    try {
      const [{ default: fontkit }, bytes] = await Promise.all([import('../vendor/fontkit.es.min.js'), fetch(new URL('../vendor/standard_fonts/LiberationSans-Regular.ttf', import.meta.url)).then((r) => r.arrayBuffer())]);
      out.registerFontkit(fontkit);
      uni = await out.embedFont(bytes, { subset: false }); uniSet = new Set(uni.getCharacterSet());
    } catch (e) { console.warn('police Unicode indisponible', e); uni = null; }
    return uni;
  };
  // → [police, texte] ; texte nettoyé si aucun moyen de l'écrire tel quel
  const pick = async (text, std) => {
    if (encodable(text)) return [std, text];
    const u = await uniFont();
    if (u && [...text].every((ch) => uniSet.has(ch.codePointAt(0)))) return [u, text];
    return [std, null];
  };
  const images = new Map();
  const embed = async (asset) => {
    if (!images.has(asset)) {
      const u = S.assets.get(asset), b = dataURLBytes(u);
      images.set(asset, u.startsWith('data:image/jpeg') ? await out.embedJpg(b) : await out.embedPng(b));
    }
    return images.get(asset);
  };

  for (const [i, p] of pages.entries()) {
    const { page, P, R } = outPages[i];
    page.setRotation(degrees((R + p.rot) % 360));
    const map = (x, y) => { const [px, py] = P(x, y); return [px, -py]; };
    // texte reconnu par OCR : ajouté en invisible pour que le PDF enregistré soit cherchable et copiable
    const ocr = !opts.raster && pageOcr(p);
    if (ocr?.length) {
      const { pushGraphicsState, popGraphicsState, beginText, endText, setFontAndSize, showText, setTextRenderingMode, TextRenderingMode, rotateAndSkewTextRadiansAndTranslate } = PDFLib;
      const reds = p.annots.filter((a) => a.type === 'redact'), edits = p.annots.filter((a) => a.type === 'edit');
      const keys = new Map(), keyOf = (f) => { if (!keys.has(f)) { page.setFont(f); keys.set(f, page.fontKey); } return keys.get(f); };
      const ops = [pushGraphicsState(), beginText(), setTextRenderingMode(TextRenderingMode.Invisible)];
      for (const w of ocr) {
        if (reds.some((r) => w.x < r.x + r.w && w.x + w.w > r.x && w.y < r.y + r.h && w.y + w.h > r.y)) continue;
        if (edits.some((a) => editHit(a, w.x + w.w / 2, w.y + w.h / 2))) continue;
        const [f, t] = await pick(w.text, font); if (!t || !t.trim()) { if (!t) info.ocrSkipped++; continue; }
        const size = Math.max(2, Math.min(w.len / (f.widthOfTextAtSize(t, 1) || 1), w.fh * 1.6)), [x, y] = P(w.ox, w.oy);
        ops.push(setFontAndSize(keyOf(f), size), rotateAndSkewTextRadiansAndTranslate(((R + w.r) * Math.PI) / 180, 0, 0, x, y), showText(f.encodeText(t + (w.eol ? '' : ' '))));
      }
      page.pushOperators(...ops, endText(), popGraphicsState());
    }
    for (const a of p.annots) {
      const op = a.opacity ?? 1;
      const path = (o) => page.drawSvgPath(toD(shapeCmds(a), map), { x: 0, y: 0, ...o });
      switch (a.type) {
        case 'rect': case 'ellipse':
          if (a.fill) path({ color: hex(a.color), opacity: 0.25 * op, borderColor: hex(a.color), borderWidth: a.width, borderOpacity: op });
          else path({ borderColor: hex(a.color), borderWidth: a.width, borderOpacity: op });
          break;
        case 'line': case 'arrow': case 'ink':
          path({ borderColor: hex(a.color), borderWidth: a.width, borderOpacity: op, borderLineCap: LineCapStyle.Round });
          break;
        case 'highlight':
          path({ color: hex(a.color), opacity: 0.45 * op, blendMode: BlendMode.Multiply, borderWidth: 0 });
          break;
        case 'whiteout':
          path({ color: PDFLib.rgb(1, 1, 1), borderWidth: 0 });
          break;
        case 'image': {
          const { ang, iw, ih, cx, cy } = imageBox(a), [ox, oy] = rotVec(-iw / 2, ih / 2, ang);
          const [x, y] = P(cx + ox, cy + oy);
          page.drawImage(await embed(a.asset), { x, y, width: iw, height: ih, rotate: degrees(R + ang), opacity: op });
          break;
        }
        case 'text': {
          const th = ((a.angle || 0) * Math.PI) / 180;
          for (const [k, raw] of a.text.split('\n').entries()) {
            const [f, t] = await pick(raw, font), line = t ?? clean(raw);
            const d = a.size + k * a.size * LH;
            const [x, y] = P(a.x + d * Math.sin(th), a.y + d * Math.cos(th));
            if (line) page.drawText(line, { x, y, size: a.size, font: f, color: hex(a.color), opacity: op, rotate: degrees(R + (a.angle || 0)) });
          }
          break;
        }
        case 'edit': {
          path({ color: hex(a.bg), borderWidth: 0 });
          const [f, t0] = await pick(a.text, await fontFor(a)), t = t0 ?? clean(a.text);
          if (t.trim()) { const [x, y] = P(a.x, a.y); page.drawText(t, { x, y, size: a.size, font: f, color: hex(a.color), opacity: op, rotate: degrees(R + (a.angle || 0)) }); }
          break;
        }
        case 'note': {
          const [x1, y1] = P(a.x, a.y + NOTE), [x2, y2] = P(a.x + NOTE, a.y);
          const ref = out.context.register(out.context.obj({
            Type: 'Annot', Subtype: 'Text', Name: 'Comment', F: 4,
            Rect: [Math.min(x1, x2), Math.min(y1, y2), Math.max(x1, x2), Math.max(y1, y2)],
            C: [1, 0.83, 0.23], Contents: PDFHexString.fromText(a.text), T: PDFHexString.fromText('Folio'),
          }));
          page.node.addAnnot(ref);
          break;
        }
      }
    }
  }

  if (S.meta && pages === S.pages) {
    const m = S.meta;
    if (m.title != null) out.setTitle(m.title);
    if (m.author != null) out.setAuthor(m.author);
    if (m.subject != null) out.setSubject(m.subject);
    if (m.keywords != null) out.setKeywords(m.keywords.split(',').map((k) => k.trim()).filter(Boolean));
  }
  out.setProducer('Folio PDF'); out.setModificationDate(new Date());
  if (opts.password) out.encrypt({ userPassword: opts.password, ownerPassword: opts.password,
    permissions: { printing: 'highResolution', modifying: true, copying: true, annotating: true, fillingForms: true, contentAccessibility: true, documentAssembly: true } });
  if (opts.sign) {   // signature numérique : dernière opération, sur les octets définitifs
    const { addPlaceholder, signBytes } = await import('./sign.js');
    await addPlaceholder(out, outPages[opts.sign.page === 'first' ? 0 : outPages.length - 1].page, opts.sign, PDFLib);
    return await signBytes(await out.save({ useObjectStreams: false }), opts.sign);
  }
  return out.save();
}

export async function exportText() {
  const parts = [];
  for (const [i, p] of S.pages.entries()) {
    const tc = await pageText(p);
    let s = ''; for (const it of tc.items) if ('str' in it) s += it.str + (it.hasEOL ? '\n' : '');
    parts.push(`──── Page ${i + 1} ────\n` + s.trim());
  }
  return saveFile(new Blob([parts.join('\n\n')], { type: 'text/plain' }), baseName() + '.txt');
}

export async function exportPng(p, n) {
  const bytes = await buildPdf([p]);
  const doc = await pdfjs.getDocument({ data: bytes }).promise;
  const page = await doc.getPage(1), vp = page.getViewport({ scale: 2.5 });
  const canvas = h('canvas'); canvas.width = vp.width; canvas.height = vp.height;
  await page.render({ canvas, viewport: vp }).promise;
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
  doc.loadingTask?.destroy();
  return saveFile(blob, `${baseName()}-page-${n}.png`);
}

export async function printPdf() {
  if (inHost) { toast('L\'impression n\'est pas disponible dans cette vue : enregistrez le PDF puis imprimez-le.'); return; }
  const bytes = await buildPdf();
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
  document.getElementById('print-frame')?.remove();
  const f = h('iframe', { id: 'print-frame', style: 'position:fixed;right:0;bottom:0;width:0;height:0;border:0', src: url });
  f.onload = () => setTimeout(() => { try { f.contentWindow.focus(); f.contentWindow.print(); } catch { window.open(url, '_blank'); } }, 300);
  document.body.append(f);
}

// « 1-3, 5, 8-10 » → [[0,1,2],[4],[7,8,9]]
export function parseRanges(str, n) {
  const out = [];
  for (const part of str.split(/[,;]+/).map((s) => s.trim()).filter(Boolean)) {
    const m = part.match(/^(\d+)\s*(?:-\s*(\d+))?$/); if (!m) return null;
    const a = +m[1], b = m[2] ? +m[2] : a;
    if (a < 1 || b > n || a > b) return null;
    out.push(Array.from({ length: b - a + 1 }, (_, k) => a - 1 + k));
  }
  return out.length ? out : null;
}
