// Conversion du contenu textuel du PDF : Markdown, Word (.docx), Excel (.xlsx)
// La structure (titres, paragraphes, listes, tableaux) est reconstruite à partir de la position du texte.
import { S, pdfjs, pageText, saveFile, baseName } from './core.js';
import { editHit } from './geom.js';
import { tr } from './i18n.js';

// ---------- Analyse de la mise en page ----------
async function pageLines(p) {
  const tc = await pageText(p), vp = p.proxy.getViewport({ scale: 1 });
  const items = [], edits = p.annots.filter((a) => a.type === 'edit');
  for (const it of tc.items) {
    if (!('str' in it)) continue;
    if (!it.str.trim()) { if (it.str && items.length) items[items.length - 1].sp = true; continue; }   // espace explicite : à conserver même si l'écart mesuré est faible
    const tx = pdfjs.Util.transform(vp.transform, it.transform);
    if (edits.some((a) => editHit(a, tx[4] + 0.5, tx[5] - 0.5))) continue;   // texte remplacé par une modification
    items.push({ x: tx[4], y: tx[5], w: it.width, size: Math.hypot(tx[2], tx[3]) || 10, str: it.str, ang: Math.round(Math.atan2(tx[1], tx[0]) / (Math.PI / 2)) });
  }
  for (const a of edits) if (a.text.trim()) items.push({ x: a.x, y: a.y, w: a.len, size: a.size, str: a.text, ang: Math.round(-(a.angle || 0) / 90) });
  // texte pivoté (page scannée de travers, page paysage) : on ramène tout à l'horizontale
  const votes = new Map(); for (const it of items) votes.set(it.ang, (votes.get(it.ang) || 0) + it.str.length);
  const dom = [...votes.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || 0;
  if (dom) { const t = (dom * Math.PI) / 2, c = Math.cos(t), s = Math.sin(t); for (const it of items) { const { x, y } = it; it.x = x * c + y * s; it.y = -x * s + y * c; } }
  items.sort((a, b) => a.y - b.y || a.x - b.x);
  const lines = [];
  for (const it of items) {
    const l = lines[lines.length - 1];
    if (l && Math.abs(it.y - l.y) <= Math.max(2, 0.45 * Math.min(it.size, l.size))) { l.items.push(it); l.size = Math.max(l.size, it.size); }
    else lines.push({ y: it.y, size: it.size, items: [it] });
  }
  for (const l of lines) {
    l.items.sort((a, b) => a.x - b.x);
    l.cells = [];
    let cur = null, end = 0, sp = false;
    for (const it of l.items) {
      const gap = cur ? it.x - end : 0;
      if (!cur || gap > Math.max(it.size * 1.1, 14)) { cur = { x: it.x, text: it.str.trimStart() }; l.cells.push(cur); }
      else cur.text += ((sp || gap > it.size * 0.18) && !cur.text.endsWith(' ') && !it.str.startsWith(' ') ? ' ' : '') + it.str;
      end = it.x + it.w; sp = !!it.sp;
    }
    for (const c of l.cells) c.text = c.text.replace(/\s+/g, ' ').trim();
    l.cells = l.cells.filter((c) => c.text);
    l.x = l.cells[0]?.x ?? 0;
  }
  return lines.filter((l) => l.cells.length);
}

const BULLET = /^([•▪◦●■\-–*])\s+/, NUMBER = /^(\d{1,2})[.)]\s+/;

function buildBlocks(lines, body) {
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const l = lines[i];
    // tableau : au moins deux lignes consécutives à plusieurs colonnes
    if (l.cells.length >= 2) {
      let j = i;
      while (j + 1 < lines.length && lines[j + 1].cells.length >= 2 && lines[j + 1].y - lines[j].y < 3.2 * Math.max(lines[j].size, lines[j + 1].size)) j++;
      if (j > i) {
        const rowsL = lines.slice(i, j + 1), anchors = [];
        for (const c of rowsL.flatMap((r) => r.cells).sort((a, b) => a.x - b.x)) if (!anchors.length || c.x - anchors[anchors.length - 1] > 7) anchors.push(c.x);
        const rows = rowsL.map((r) => {
          const row = anchors.map(() => '');
          for (const c of r.cells) {
            let k = 0; for (let a = 0; a < anchors.length; a++) if (Math.abs(anchors[a] - c.x) < Math.abs(anchors[k] - c.x)) k = a;
            row[k] = row[k] ? row[k] + ' ' + c.text : c.text;
          }
          return row;
        });
        blocks.push({ type: 'table', rows });
        i = j + 1; continue;
      }
    }
    const text = l.cells.map((c) => c.text).join('   ');
    const ratio = l.size / body;
    const prev = blocks[blocks.length - 1], prevL = lines[i - 1];
    const near = prevL && l.y - prevL.y < 1.6 * Math.max(l.size, prevL.size) && Math.abs(l.size - prevL.size) < 0.6;
    if (ratio >= 1.18 && text.length < 140) {
      if (prev?.type === 'heading' && near) prev.text += ' ' + text;
      else blocks.push({ type: 'heading', level: ratio >= 1.7 ? 1 : ratio >= 1.35 ? 2 : 3, text });
    } else if (BULLET.test(text) || NUMBER.test(text)) {
      blocks.push({ type: 'item', ordered: NUMBER.test(text), text: text.replace(BULLET, '').replace(NUMBER, '') });
    } else if (prev && (prev.type === 'para' || prev.type === 'item') && near && (prev.type === 'para' || l.x > prev.x0 + 2)) {
      prev.text = /[a-zà-ÿ]-$/.test(prev.text) && /^[a-zà-ÿ]/.test(text) ? prev.text.slice(0, -1) + text : prev.text + ' ' + text;
    } else blocks.push({ type: 'para', text });
    blocks[blocks.length - 1].x0 ??= l.x;
    i++;
  }
  return blocks;
}

/** → [{n, blocks, notes}] ; null si le document ne contient aucun texte */
async function analyze() {
  const all = [], sizes = new Map();
  for (const p of S.pages) {
    const lines = await pageLines(p);
    for (const l of lines) { const k = Math.round(l.size * 2) / 2, n = l.cells.reduce((s, c) => s + c.text.length, 0); sizes.set(k, (sizes.get(k) || 0) + n); }
    all.push(lines);
  }
  if (!sizes.size) return null;
  const body = [...sizes.entries()].sort((a, b) => b[1] - a[1])[0][0];
  return S.pages.map((p, i) => ({
    n: i + 1, blocks: buildBlocks(all[i], body),
    notes: p.annots.filter((a) => (a.type === 'note' || a.type === 'text') && a.text && !a.angle).map((a) => ({ kind: tr(a.type === 'note' ? 'Note' : 'Texte ajouté'), text: a.text })),
  }));
}

// ---------- Markdown ----------
const mdEsc = (s) => s.replace(/([\\`*_[\]<>])/g, '\\$1');
function toMarkdown(pages) {
  const out = [];
  for (const pg of pages) {
    const part = [];
    for (const b of pg.blocks) {
      if (b.type === 'heading') part.push('#'.repeat(b.level) + ' ' + mdEsc(b.text));
      else if (b.type === 'para') part.push(mdEsc(b.text));
      else if (b.type === 'item') {
        const line = (b.ordered ? '1. ' : '- ') + mdEsc(b.text), last = part[part.length - 1];
        if (last && /^(- |1\. )/.test(last.split('\n').pop())) part[part.length - 1] += '\n' + line; else part.push(line);
      } else {
        const row = (r) => '| ' + r.map((c) => mdEsc(c).replace(/\|/g, '\\|') || ' ').join(' | ') + ' |';
        part.push([row(b.rows[0]), '|' + b.rows[0].map(() => ' --- ').join('|') + '|', ...b.rows.slice(1).map(row)].join('\n'));
      }
    }
    for (const n of pg.notes) part.push(`> **${n.kind} (page ${pg.n})** : ` + mdEsc(n.text).replace(/\n/g, '  \n> '));
    if (part.length) out.push(part.join('\n\n'));
  }
  return out.join('\n\n---\n\n') + '\n';
}

// ---------- ZIP (sans compression) ----------
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function zip(files) {
  const enc = new TextEncoder(), parts = [], central = [];
  let offset = 0;
  for (const [name, content] of files) {
    const nb = enc.encode(name), data = typeof content === 'string' ? enc.encode(content) : content, crc = crc32(data);
    const head = (sig, extra) => {
      const b = new Uint8Array(extra ? 46 : 30), v = new DataView(b.buffer); let o = 0;
      v.setUint32(o, sig, true); o += 4;
      if (extra) { v.setUint16(o, 20, true); o += 2; }
      v.setUint16(o, 20, true); o += 2; v.setUint16(o, 0x0800, true); o += 2; v.setUint16(o, 0, true); o += 2;
      v.setUint16(o, 0, true); o += 2; v.setUint16(o, 0x21, true); o += 2;
      v.setUint32(o, crc, true); o += 4; v.setUint32(o, data.length, true); o += 4; v.setUint32(o, data.length, true); o += 4;
      v.setUint16(o, nb.length, true); o += 2; v.setUint16(o, 0, true); o += 2;
      if (extra) { o += 8; v.setUint32(o + 0, 0, true); v.setUint32(42, offset, true); }
      return b;
    };
    central.push(head(0x02014b50, true), nb);
    const local = head(0x04034b50, false);
    parts.push(local, nb, data);
    offset += local.length + nb.length + data.length;
  }
  const csize = central.reduce((s, b) => s + b.length, 0), end = new Uint8Array(22), v = new DataView(end.buffer);
  v.setUint32(0, 0x06054b50, true); v.setUint16(8, files.length, true); v.setUint16(10, files.length, true); v.setUint32(12, csize, true); v.setUint32(16, offset, true);
  return new Blob([...parts, ...central, end]);
}
const x = (s) => String(s).replace(/[^\x09\x0A\x0D\x20-퟿-�]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

// ---------- Word ----------
function toDocx(pages) {
  const run = (t, bold) => `<w:r>${bold ? '<w:rPr><w:b/></w:rPr>' : ''}<w:t xml:space="preserve">${x(t)}</w:t></w:r>`;
  const para = (inner, style, extra = '') => `<w:p><w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ''}${extra}</w:pPr>${inner}</w:p>`;
  const body = [];
  pages.forEach((pg, pi) => {
    if (pi > 0) body.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
    for (const b of pg.blocks) {
      if (b.type === 'heading') body.push(para(run(b.text), 'Heading' + b.level));
      else if (b.type === 'para') body.push(para(run(b.text)));
      else if (b.type === 'item') body.push(para(run((b.ordered ? '– ' : '• ') + b.text), null, '<w:ind w:left="454" w:hanging="227"/>'));
      else {
        const cols = b.rows[0].length, w = Math.floor(9000 / cols);
        body.push(`<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((s) => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="999999"/>`).join('')}</w:tblBorders></w:tblPr><w:tblGrid>${`<w:gridCol w:w="${w}"/>`.repeat(cols)}</w:tblGrid>`
          + b.rows.map((r, ri) => '<w:tr>' + r.map((c) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/></w:tcPr>${para(run(c, ri === 0))}</w:tc>`).join('') + '</w:tr>').join('') + '</w:tbl><w:p/>');
      }
    }
    for (const n of pg.notes) body.push(para(run(n.kind + ' : ', true) + n.text.split('\n').map((t, k) => (k ? '<w:r><w:br/></w:r>' : '') + run(t)).join(''), null, '<w:ind w:left="454"/><w:shd w:val="clear" w:color="auto" w:fill="FFF3BF"/>'));
  });
  const heading = (n, sz) => `<w:style w:type="paragraph" w:styleId="Heading${n}"><w:name w:val="heading ${n}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="${360 - n * 60}" w:after="120"/><w:outlineLvl w:val="${n - 1}"/></w:pPr><w:rPr><w:b/><w:sz w:val="${sz}"/></w:rPr></w:style>`;
  return zip([
    ['[Content_Types].xml', XML + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>'],
    ['_rels/.rels', XML + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
    ['word/_rels/document.xml.rels', XML + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
    ['word/styles.xml', XML + `<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:lang w:val="fr-FR"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="140" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>${heading(1, 36)}${heading(2, 30)}${heading(3, 25)}</w:styles>`],
    ['word/document.xml', XML + `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body.join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`],
  ]);
}

// ---------- Excel ----------
const colName = (i) => { let s = ''; for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s; return s; };
// « 1 234,56 », « 12,5 % », « 1234.5 » → nombre ; ni téléphones, ni dates, ni codes
function asNumber(t) {
  const s = t.replace(/\s*(€|EUR|%)$/i, '').trim();
  if (/^-?(\d{1,3}([   ]\d{3})+|[1-9]\d*|0)(,\d+)?$/.test(s)) return parseFloat(s.replace(/[   ]/g, '').replace(',', '.'));
  if (/^-?([1-9]\d*|0)\.\d+$/.test(s)) return parseFloat(s);
  return null;
}
function toXlsx(pages) {
  const sheets = pages.map((pg) => {
    const rows = [];   // [{cells:[text], bold}]
    for (const b of pg.blocks) {
      if (b.type === 'table') b.rows.forEach((r) => rows.push({ cells: r }));
      else { if (rows.length && b.type !== 'item') rows.push({ cells: [] }); rows.push({ cells: [(b.type === 'item' ? '• ' : '') + b.text], bold: b.type === 'heading' }); }
    }
    for (const n of pg.notes) rows.push({ cells: [n.kind + ' : ' + n.text] });
    const ncol = Math.max(1, ...rows.map((r) => r.cells.length));
    const widths = Array.from({ length: ncol }, (_, c) => Math.min(60, Math.max(10, ...rows.filter((r) => r.cells.length > 1 || ncol === 1).map((r) => (r.cells[c] || '').length + 2))));
    const data = rows.map((r, ri) => `<row r="${ri + 1}">` + r.cells.map((t, ci) => {
      if (!t) return '';
      const ref = colName(ci) + (ri + 1), num = asNumber(t);
      return num != null && Number.isFinite(num) ? `<c r="${ref}"><v>${num}</v></c>` : `<c r="${ref}" t="inlineStr"${r.bold ? ' s="1"' : ''}><is><t xml:space="preserve">${x(t)}</t></is></c>`;
    }).join('') + '</row>').join('');
    return XML + `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${data}</sheetData></worksheet>`;
  });
  const O = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  return zip([
    ['[Content_Types].xml', XML + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('') + '</Types>'],
    ['_rels/.rels', XML + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${O}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', XML + `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${O}"><sheets>${sheets.map((_, i) => `<sheet name="Page ${pages[i].n}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', XML + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${O}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${O}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', XML + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'],
    ...sheets.map((s, i) => [`xl/worksheets/sheet${i + 1}.xml`, s]),
  ]);
}

// ---------- Point d'entrée ----------
/** Classeur d'une feuille à partir d'un tableau : les nombres restent des nombres, tout le reste est du texte. */
export function tableToXlsx(sheetName, header, rows) {
  const all = [header, ...rows], O = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const widths = header.map((_, c) => Math.min(70, Math.max(10, ...all.map((r) => String(r[c] ?? '').length + 2))));
  const data = all.map((r, ri) => `<row r="${ri + 1}">` + r.map((v, ci) => {
    if (v == null || v === '') return '';
    const ref = colName(ci) + (ri + 1);
    return typeof v === 'number' && Number.isFinite(v) ? `<c r="${ref}"><v>${v}</v></c>` : `<c r="${ref}" t="inlineStr"${ri === 0 ? ' s="1"' : ''}><is><t xml:space="preserve">${x(v)}</t></is></c>`;
  }).join('') + '</row>').join('');
  return zip([
    ['[Content_Types].xml', XML + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'],
    ['_rels/.rels', XML + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${O}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', XML + `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${O}"><sheets><sheet name="${x(sheetName).slice(0, 31)}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', XML + `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${O}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${O}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', XML + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'],
    ['xl/worksheets/sheet1.xml', XML + `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${data}</sheetData></worksheet>`],
  ]);
}

export const FORMATS = { md: 'Markdown', docx: 'Word', xlsx: 'Excel' };
/** Renvoie false si le document ne contient aucun texte exploitable. */
export async function convert(format) {
  const pages = await analyze();
  if (!pages) return false;
  const blob = format === 'md' ? new Blob([toMarkdown(pages)], { type: 'text/markdown' }) : format === 'docx' ? toDocx(pages) : toXlsx(pages);
  await saveFile(blob, `${baseName()}.${format}`);
  return true;
}
export const _test = { analyze, toMarkdown, toDocx, toXlsx };
