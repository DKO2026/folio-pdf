// Folio — interface : commandes, barres d'outils, dialogues, ouverture des fichiers
import { S, $, $$, h, on, emit, toast, busy, PDFLib, addSource, setPasswordPrompt, resetHistory, undo, redo, canUndo, canRedo,
  pushUndo, uid, findAnnot, saveFile as saveFileBase, baseName, takeHistory, setHistory, pageText, fileToDataURL, normalizeImage, addAsset, inHost } from './core.js';
import { initViewer, rebuild, scrollToPage, currentPage, setScale, fit, zoomBy, runSearch, stepSearch, search } from './viewer.js';
import { initAnnots, setTool, deleteSelected, duplicateSelected, nudge, applyStyle, highlightSelection, redrawAll, select, copySelected, pasteAnnot, pasteImageAsset, hasClip } from './annots.js';
import { initSidebar, renderThumbs, targets, rotatePages, deletePages, duplicatePages, insertBlank, insertFiles, extractPages, loadFile } from './sidebar.js';
import { buildPdf, exportText, exportPng, printPdf, parseRanges } from './exporter.js';
import { textWidth, LH, d2b, dispSize } from './geom.js';
import { convert, FORMATS } from './convert.js';
import { initI18n, tr, lang, setLang, locale } from './i18n.js';
import { compareWith } from './compare.js';
import { VERSION } from './version.js';
import { scanDialog, cleanDialog } from './scan.js';
import { toggle as toggleAssistant } from './assistant.js';
import { recognizePages, textLength, ocrAvailable, OCR_LANGS, apply as applyOcr } from './ocr.js';
import { sessionGet, sessionKeys, sessionWrite, sessionClear } from './session.js';
import { makePage } from './core.js';
import { info as exportInfo } from './exporter.js';
import { refreshPages } from './viewer.js';
import { pageOcr } from './core.js';

// ---------- Icônes ----------
const ICONS = {
  open: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  save: 'M12 4v11m0 0l-4-4m4 4l4-4M5 20h14',
  print: 'M7 9V4h10v5M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2M7 14h10v6H7z',
  undo: 'M9 5L4 10l5 5M4 10h10a5 5 0 0 1 0 10h-3', redo: 'M15 5l5 5-5 5M20 10H10a5 5 0 0 0 0 10h3',
  zoomin: 'M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14M21 21l-5-5M8 11h6M11 8v6', zoomout: 'M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14M21 21l-5-5M8 11h6',
  search: 'M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14M21 21l-5-5',
  up: 'M6 15l6-6 6 6', down: 'M6 9l6 6 6-6',
  cursor: 'M5 3l14 8-6 2-2 6z', highlight: 'M14 4l6 6-9 9H7l-2 2H3l3-4v-3zM11 7l6 6', area: 'M4 9h16v6H4zM7 5h.01M12 5h.01M17 5h.01M7 19h.01M12 19h.01M17 19h.01',
  text: 'M5 7V4h14v3M12 4v16M9 20h6', pen: 'M4 20l1-5L16 4l4 4L9 19zM14 6l4 4',
  rect: 'M4 6h16v12H4z', ellipse: 'M12 5a9 7 0 1 0 0 14a9 7 0 0 0 0-14', line: 'M5 19L19 5', arrow: 'M5 19L19 5M10 5h9v9',
  note: 'M5 4h14v11l-5 5H5zM14 20v-5h5', eraser: 'M4 16l9-9 6 6-6 6H8zM10 10l6 6M3 20h18', redact: 'M3 8h18v8H3zM3 12h18',
  sign: 'M3 16c3-6 5-9 7-9s0 8 2 8 3-4 5-4 2 2 4 2M3 20h18', stamp: 'M9 4h6v5l2 4H7l2-4zM5 13h14v4H5zM5 20h14',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4', grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  window: 'M4 5h16v14H4zM4 9h16M7 7h.01', paste: 'M9 4h6v3H9zM9 5H6v15h12V5h-3M9 12h6M9 16h4',
  cut: 'M6 6a2.5 2.5 0 1 0 0 5a2.5 2.5 0 0 0 0-5M6 13a2.5 2.5 0 1 0 0 5a2.5 2.5 0 0 0 0-5M8 10l12 8M8 14l12-8',
  saveas: 'M10 4v9m0 0l-3.5-3.5M10 13l3.5-3.5M4 19h8M15 20l5-5 2 2-5 5h-2z', export: 'M12 15V4m0 0L8 8m4-4l4 4M5 14v5h14v-5',
  help: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 1-1 1.7M12 17h.01', eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12M12 9a3 3 0 1 0 0 6a3 3 0 0 0 0-6', command: 'M4 7h16M4 12h10M4 17h13',
  rotl: 'M4 4v6h6M4.6 10A8 8 0 1 1 6 17', rotr: 'M20 4v6h-6M19.4 10A8 8 0 1 0 18 17',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6', copy: 'M8 8h12v12H8zM16 8V4H4v12h4',
  plus: 'M12 5v14M5 12h14', scan: 'M4 8V5h3M20 8V5h-3M4 16v3h3M20 16v3h-3M3 12h18', wand: 'M5 19L16 8M14 6l4 4M17 3v3M19 5h-3M8 4v2M9 5H7M19 13v2M20 14h-2', spark: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z', edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4M13 20h7', ocr: 'M4 8V5h3M20 8V5h-3M4 16v3h3M20 16v3h-3M8 12h8M8 9h5M8 15h6', extract: 'M12 14V3m0 0L8 7m4-4l4 4M5 13v7h14v-7', blank: 'M7 3h7l5 5v13H7zM14 3v5h5',
};
const icon = (name) => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor');
  s.setAttribute('stroke-width', name === 'more' ? 3 : 1.7); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', ICONS[name] || ''); s.append(p);
  return s;
};

// ---------- Dialogues ----------
function dialog({ title, body, ok = 'Valider', cancel = 'Annuler', onOk, extra, id }) {
  return new Promise((resolve) => {
    let result = null;
    const okBtn = h('button', { class: 'primary', type: 'submit', text: ok });
    const d = h('dialog', { id }, h('form', { method: 'dialog' },
      title ? h('h2', { text: title }) : null,
      h('div', { class: 'dbody' }, body),
      h('div', { class: 'dfoot' },
        cancel ? h('button', { type: 'button', class: 'ghost', text: cancel, onclick: () => d.close() }) : null,
        extra ? h('button', { type: 'button', class: 'ghost', text: extra.label, onclick: () => { result = extra.value; d.close(); } }) : null,
        ok ? okBtn : null)));
    d.querySelector('form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const r = onOk ? await onOk() : true;
      if (r === false) return;
      result = r ?? true; d.close();
    });
    d.addEventListener('close', () => { d.remove(); resolve(result); });
    d.addEventListener('keydown', (e) => e.stopPropagation());
    document.body.append(d); d.showModal();
  });
}
const field = (label, input) => h('label', { class: 'field' }, label, input);
const confirmBox = (title, text, ok, extra) => dialog({ title, body: h('p', { text }), ok, extra });

setPasswordPrompt((name, wrong) => {
  const inp = h('input', { type: 'password', id: 'pw-input', autocomplete: 'off' });
  return dialog({
    title: 'Document protégé',
    body: [h('p', { text: wrong ? 'Mot de passe incorrect. Réessayez.' : `« ${name} » est protégé par un mot de passe.` }), field('Mot de passe', inp)],
    ok: 'Ouvrir', onOk: () => inp.value || false,
  });
});

// ---------- Ouverture ----------
async function openDocument(files) {
  await busy('Ouverture', async () => {
    const loaded = [];
    for (const f of files) { const r = await loadFile(f); if (r) loaded.push(r); }
    if (!loaded.length) return;
    for (const s of S.sources.values()) if (!loaded.some((l) => l.src === s)) { try { s.pdf.loadingTask.destroy(); } catch {} }
    S.sources = new Map(loaded.map((l) => [l.src.id, l.src]));
    S.reg = new Map(); S.pages = loaded.flatMap((l) => l.pages); for (const p of S.pages) S.reg.set(p.id, p);
    await adopt(loaded[0].src, files[0].name.replace(/\.[^.]+$/, '') + '.pdf', false);
  });
}
async function adopt(src, name, sample, quiet = false) {
  S.primary = src.id; S.name = name; S.sample = sample; S.sel = null; S.selPages.clear(); S.meta = null; S.saveHandle = null;
  document.title = sample ? 'Folio PDF' : name + ' · Folio';
  try {
    const { info } = await src.pdf.getMetadata();
    S.meta = { title: info?.Title ?? '', author: info?.Author ?? '', subject: info?.Subject ?? '', keywords: info?.Keywords ?? '', _orig: true };
  } catch {}
  resetHistory();
  S.zoomMode = 'fit-width';
  $('#viewer').scrollTop = 0;
  $('#docname').value = S.name; $('#sample-chip').hidden = !sample;
  rebuild(false); renderThumbs(); emit('doc'); emit('annots-edited'); emit('page', 0); renderTabs();
  if (!sample && !quiet) (async () => {
    const first = S.pages.slice(0, 3); let n = 0;
    for (const p of first) n += await textLength(p);
    if (n === 0 && S.pages[0] === first[0]) toast('Ce document semble scanné : cliquez sur « OCR » pour rendre son texte sélectionnable et cherchable.');
  })();
}
// ---------- Onglets : plusieurs documents dans la même fenêtre ----------
// Le document affiché vit dans S ; les autres sont rangés dans leur onglet et repris tels quels au retour.
const tabs = []; let cur = { id: uid() }; tabs.push(cur);
let boot = null;   // démarrage terminé (session restaurée ou exemple affiché)
let welcome = null;
const DOCKEYS = ['sources', 'reg', 'pages', 'primary', 'name', 'sample', 'meta', 'saveHandle', 'dirty', 'zoomMode', 'scale'];
function stash() {
  if (!cur) return;
  for (const k of DOCKEYS) cur[k] = S[k];
  cur.scroll = $('#viewer').scrollTop; cur.hist = takeHistory();
}
const tabName = (t) => (t === cur ? S.name : t.name) || '';
const tabDirty = (t) => (t === cur ? S.dirty && !S.sample : t.dirty && !t.sample);
const anyDirty = () => tabs.some(tabDirty);
function closeSources(map) { for (const s of map?.values() || []) { try { s.pdf.loadingTask.destroy(); } catch {} } }
function activate(tab) {
  if (!tab || tab === cur) return;
  select(null); if (S.tool !== 'select') setTool('select');
  stash(); cur = tab;
  for (const k of DOCKEYS) S[k] = tab[k];
  S.sel = null; S.selPages.clear();
  setHistory(tab.hist); tab.hist = null;
  $('#docname').value = S.name; $('#sample-chip').hidden = !S.sample; document.title = S.sample ? 'Folio PDF' : S.name + ' · Folio';
  rebuild(false); renderThumbs(); emit('doc'); emit('annots-edited'); emit('page', 0); emit('zoom'); renderTabs();
  if ($('#search').value) runSearch($('#search').value);
  const y = tab.scroll || 0; requestAnimationFrame(() => { $('#viewer').scrollTop = y; });
}
// Ouvre un fichier dans un nouvel onglet ; si l'ouverture échoue, on revient à l'onglet précédent.
async function openInTab(file) {
  const prev = cur;
  stash(); cur = { id: uid() }; tabs.push(cur);
  S.sources = new Map(); S.reg = new Map(); S.pages = []; S.dirty = false; S.sample = false; S.saveHandle = null; setHistory(null);
  rebuild(false); renderThumbs();
  await openDocument([file]);
  if (S.pages.length) return cur;
  const failed = cur; tabs.splice(tabs.indexOf(failed), 1); cur = null; activate(prev);
  return null;
}
async function closeTab(tab = cur) {
  if (tabDirty(tab) && !(await confirmBox('Fermer ce document ?', `« ${tabName(tab)} » contient des modifications non enregistrées.`, 'Fermer sans enregistrer'))) return;
  const i = tabs.indexOf(tab); if (i < 0) return;
  if (tab !== cur) { closeSources(tab.sources); tabs.splice(i, 1); renderTabs(); return; }
  select(null);
  if (tabs.length === 1) {   // dernier document : retour à l'exemple d'accueil
    closeSources(S.sources); S.sources = new Map(); S.reg = new Map(); S.pages = [];
    await welcome(); return;
  }
  closeSources(S.sources); tabs.splice(i, 1); cur = null;
  activate(tabs[Math.min(i, tabs.length - 1)]);
}
function stepTab(d) { if (tabs.length > 1) activate(tabs[(tabs.indexOf(cur) + d + tabs.length) % tabs.length]); }
function renderTabs() {
  const bar = $('#tabs'); if (!bar) return;
  scheduleSession();
  bar.hidden = tabs.length < 2;
  if (bar.hidden) { bar.replaceChildren(); return; }
  bar.replaceChildren(...tabs.map((t) => h('div', { class: 'tab' + (t === cur ? ' on' : '') + (tabDirty(t) ? ' dirty' : ''), role: 'tab', tabindex: '0', 'aria-selected': String(t === cur), title: tabName(t), dataset: { tab: t.id },
    onclick: (e) => { if (!e.target.closest('.tclose')) activate(t); },
    onauxclick: (e) => { if (e.button === 1) { e.preventDefault(); closeTab(t); } },
    onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); activate(t); } } },
    h('span', { class: 'tname', text: tabName(t).replace(/\.pdf$/i, '') }),
    h('button', { type: 'button', class: 'tclose', 'aria-label': 'Fermer le document', title: 'Fermer le document', text: '×', onclick: () => closeTab(t) }))),
    h('button', { type: 'button', class: 'tadd', 'aria-label': 'Ouvrir un autre document', title: 'Ouvrir un autre document', text: '+', onclick: () => $('#file-open').click() }));
  bar.querySelector('.tab.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
// ---------- Session : les documents ouverts sont rouverts au prochain lancement ----------
// Tout est gardé dans le navigateur de cet appareil (IndexedDB). Les fichiers d'origine et les images ne sont écrits qu'une fois.
const isChild = /^#w-/.test(location.hash);   // fenêtre secondaire : ne touche pas à la session
let sessionOn = true; try { sessionOn = localStorage.getItem('folio.session') !== 'off'; } catch {}
let stored = null, restoring = false, sessionTimer = 0, sessionWarned = false;
const docOf = (t) => (t === cur ? S : t);
function scheduleSession() { if (!sessionOn || isChild || restoring) return; clearTimeout(sessionTimer); sessionTimer = setTimeout(saveSession, 1200); }
async function saveSession() {
  clearTimeout(sessionTimer);
  if (!sessionOn || isChild || restoring) return;
  try {
    stored ??= new Set(await sessionKeys());
    const docs = tabs.filter((t) => !docOf(t).sample && docOf(t).pages?.length);
    const need = new Map();   // clé → valeur à écrire si elle n'y est pas déjà
    const state = { v: 1, active: Math.max(0, docs.indexOf(cur)), tabs: docs.map((t) => {
      const d = docOf(t), used = [...new Set(d.pages.map((p) => p.src))];
      for (const p of d.pages) for (const a of p.annots) if (a.asset && S.assets.has(a.asset)) need.set('asset:' + a.asset, S.assets.get(a.asset));
      return {
        name: d.name, meta: d.meta, dirty: !!d.dirty, primary: d.primary, zoomMode: d.zoomMode, scale: d.scale, scroll: t === cur ? $('#viewer').scrollTop : t.scroll || 0,
        saveHandle: typeof FileSystemFileHandle !== 'undefined' && d.saveHandle instanceof FileSystemFileHandle ? d.saveHandle : null,
        sources: used.map((id) => {
          const s = d.sources.get(id); need.set('src:' + id, { bytes: s.bytes, name: s.name, password: s.password });
          let forms = null; try { forms = s.pdf.annotationStorage.size > 0 ? structuredClone(Object.fromEntries([...s.pdf.annotationStorage])) : null; } catch {}
          const ocr = {}; for (const p of d.pages) if (p.src === id && pageOcr(p)) ocr[p.index] = pageOcr(p);
          return { id, forms, ocr };
        }),
        pages: d.pages.map((p) => ({ src: p.src, index: p.index, rot: p.rot, annots: p.annots })),
      };
    }) };
    const puts = [['state', state]], dels = [];
    for (const [k, v] of need) if (!stored.has(k)) puts.push([k, v]);
    for (const k of stored) if (k !== 'state' && !need.has(k)) dels.push(k);
    await sessionWrite(puts, dels);
    stored = new Set(['state', ...need.keys()]);
  } catch (e) {
    console.warn('session', e);
    if (!sessionWarned && e?.name === 'QuotaExceededError') { sessionWarned = true; toast('Espace de stockage insuffisant : la session ne pourra pas être restaurée entièrement.'); }
  }
}
async function restoreSession() {
  if (!sessionOn || isChild) return false;
  let st; try { st = await sessionGet('state'); stored = new Set(await sessionKeys()); } catch { return false; }
  if (!st?.tabs?.length) return false;
  restoring = true;
  const made = [];
  try {
    await busy('Restauration de la session', async () => {
      for (const k of stored) if (k.startsWith('asset:')) { const v = await sessionGet(k); if (v) S.assets.set(k.slice(6), v); }
      for (const t of st.tabs) {
        try {
          if (S.pages.length) { stash(); cur = { id: uid() }; tabs.push(cur); }
          S.sources = new Map(); S.reg = new Map(); S.pages = []; S.sample = false; setHistory(null);
          const bySrc = new Map(), usedOnce = new Set();
          for (const s of t.sources) {
            const rec = await sessionGet('src:' + s.id); if (!rec) continue;
            const r = await addSource(rec.bytes, rec.name, rec.password, s.id); if (!r) continue;
            bySrc.set(s.id, r.pages);
            if (s.forms) for (const [k, v] of Object.entries(s.forms)) { try { r.src.pdf.annotationStorage.setValue(k, v); } catch {} }
            for (const [i, words] of Object.entries(s.ocr || {})) if (r.pages[i]) applyOcr(r.pages[i], words);
          }
          S.pages = t.pages.map((pg) => {
            const base = bySrc.get(pg.src)?.[pg.index]; if (!base) return null;
            const p = usedOnce.has(base) ? makePage(base.src, base.index, base.proxy) : base; usedOnce.add(base);   // page dupliquée : second exemplaire
            p.rot = pg.rot || 0; p.annots = pg.annots || [];
            return p;
          }).filter(Boolean);
          if (!S.pages.length) continue;
          await adopt(S.sources.get(t.primary) || S.sources.get(S.pages[0].src), t.name, false, true);
          if (t.meta) S.meta = t.meta;
          S.dirty = !!t.dirty; S.saveHandle = t.saveHandle || null;
          if (t.zoomMode === 'custom' && t.scale) setScale(t.scale); else if (t.zoomMode) fit(t.zoomMode);
          made.push({ tab: cur, active: st.tabs.indexOf(t) === st.active, scroll: t.scroll || 0 });
        } catch (e) { console.warn('session : document non restauré', e); S.pages = []; }
      }
      if (!S.pages.length && tabs.length > 1) { const dead = cur; tabs.splice(tabs.indexOf(dead), 1); cur = null; activate(tabs[tabs.length - 1]); }
    });
  } finally { restoring = false; }
  if (!made.length) return false;
  const pick = made.find((m) => m.active) || made[made.length - 1];
  if (pick.tab !== cur) activate(pick.tab);
  for (const m of made) if (m.tab !== cur) m.tab.scroll = m.scroll;
  renderTabs(); requestAnimationFrame(() => requestAnimationFrame(() => { $('#viewer').scrollTop = pick.scroll; }));
  toast(made.length > 1 ? `Session restaurée : ${made.length} documents rouverts.` : 'Session restaurée : votre document a été rouvert.', 'ok');
  return true;
}
async function toggleSession() {
  sessionOn = !sessionOn;
  try { localStorage.setItem('folio.session', sessionOn ? 'on' : 'off'); } catch {}
  if (sessionOn) { await saveSession(); toast('Restauration de session activée : vos documents ouverts seront rouverts au prochain lancement. Ils sont gardés uniquement sur cet appareil.', 'ok'); }
  else { clearTimeout(sessionTimer); stored = null; try { await sessionClear(); } catch {} toast('Restauration de session désactivée : les documents gardés en mémoire ont été effacés de cet appareil.'); }
}

// Chaque fichier ouvert reçoit son onglet ; le premier remplace l'exemple d'accueil.
// Un document déjà ouvert n'est jamais remplacé. « Ouvrir dans une nouvelle fenêtre » reste possible à la demande.
async function requestOpen(files, windows = false) {
  files = [...files]; if (!files.length) return;
  if (windows && !inHost) { const blocked = files.filter((f) => !newWindow(f)); if (blocked.length) await blockedDialog(blocked); return; }
  let first = null;
  for (const f of files) {
    if (S.sample || !S.pages.length) { await openDocument([f]); if (!S.sample && S.pages.length) first ??= cur; }
    else { const t = await openInTab(f); first ??= t; }
  }
  if (first && files.length > 1) activate(first);
}
const sent = new Map();   // jeton de fenêtre → fichier à lui transmettre (ou null)
function newWindow(file = null) {
  const token = uid(); sent.set(token, file);
  let w = null;
  try { w = window.open(location.pathname + location.search + '#w-' + token, '_blank', `popup=yes,width=${Math.min(1320, screen.availWidth)},height=${Math.min(880, screen.availHeight)},left=${40 + (sent.size % 6) * 32},top=${30 + (sent.size % 6) * 32}`); } catch {}
  if (!w) sent.delete(token);
  return !!w;
}
async function blockedDialog(files) {
  const list = h('div', { class: 'winlist' }, files.map((f) => h('button', { type: 'button', onclick: (e) => {
    const b = e.currentTarget;
    if (newWindow(f)) { b.disabled = true; b.classList.add('done'); }
    else toast('Le navigateur bloque les nouvelles fenêtres : autorisez-les pour ce site (icône dans la barre d\'adresse).', 'error');
  } }, icon('window'), h('span', { text: f.name }))));
  const r = await dialog({
    id: 'win-dialog', title: files.length > 1 ? 'Ouvrir chaque document dans sa fenêtre' : 'Ouvrir dans une nouvelle fenêtre',
    body: [h('p', { text: 'Le navigateur n\'ouvre qu\'une fenêtre par clic. Cliquez sur chaque document pour l\'ouvrir dans sa propre fenêtre.' }), list],
    ok: 'Fermer', cancel: null, extra: { label: 'Ouvrir en onglets', value: 'here' },
  });
  if (r === 'here') await requestOpen(files);
}

async function makeSample() {
  const { PDFDocument, StandardFonts, rgb } = PDFLib;
  const doc = await PDFDocument.create();
  const reg = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold), it = await doc.embedFont(StandardFonts.TimesRomanItalic);
  const ink = rgb(0.09, 0.13, 0.11), grey = rgb(0.36, 0.42, 0.39), green = rgb(0.06, 0.42, 0.31);
  const W = 595.28, H = 841.89, M = 64;
  const mk = (title, kicker) => {
    const p = doc.addPage([W, H]);
    const draw = p.drawText.bind(p); p.drawText = (t, o) => draw(tr(t), o);   // document d'exemple dans la langue de l'interface
    p.drawText(kicker, { x: M, y: H - 70, size: 9, font: bold, color: green });
    p.drawText(title, { x: M, y: H - 112, size: 34, font: it, color: ink });
    p.drawLine({ start: { x: M, y: H - 128 }, end: { x: W - M, y: H - 128 }, thickness: 0.8, color: grey });
    return p;
  };
  const para = (p, y, lines, o = {}) => { for (const l of lines) { p.drawText(l, { x: o.x ?? M, y, size: o.size ?? 11.5, font: o.font ?? reg, color: o.color ?? ink }); y -= o.lh ?? 18; } return y; };

  let p = mk('Bienvenue dans Folio', 'DOCUMENT D\'EXEMPLE  ·  1 / 3');
  let y = para(p, H - 164, [
    'Ce document sert de terrain d\'essai. Rien de ce que vous ouvrez ici ne quitte votre',
    'appareil : la lecture, l\'annotation et l\'export se font entièrement dans votre navigateur.']);
  y = para(p, y - 16, ['À essayer tout de suite'], { font: bold, size: 14 });
  const items = [
    ['Surligner', 'choisissez « Surligner » puis sélectionnez cette phrase à la souris.'],
    ['Annoter', 'ajoutez du texte, une note, une flèche ou un dessin libre où vous voulez.'],
    ['Signer', 'dessinez votre signature une fois, elle reste disponible pour la suite.'],
    ['Organiser', 'réordonnez, pivotez, dupliquez, supprimez ou extrayez des pages.'],
    ['Fusionner', 'déposez d\'autres PDF ou des images dans la colonne des pages.'],
    ['Caviarder', 'le contenu masqué est réellement supprimé du fichier enregistré.'],
    ['Rechercher', 'Ctrl + F pour chercher, Ctrl + K pour toutes les commandes.'],
  ];
  y -= 6;
  for (const [a, b] of items) {
    p.drawRectangle({ x: M, y: y - 3, width: 5, height: 12, color: rgb(1, 0.88, 0.3) });
    p.drawText(a, { x: M + 14, y, size: 11.5, font: bold, color: ink });
    p.drawText(b, { x: M + 92, y, size: 11.5, font: reg, color: ink });
    y -= 24;
  }
  para(p, y - 14, ['Pour travailler sur vos propres fichiers, cliquez sur « Ouvrir » ou déposez un PDF', 'n\'importe où dans la fenêtre.'], { color: grey });

  p = mk('Formulaire d\'essai', 'DOCUMENT D\'EXEMPLE  ·  2 / 3');
  para(p, H - 164, ['Les champs ci-dessous sont de vrais champs PDF : cliquez dedans pour les remplir.', 'Les valeurs saisies sont conservées dans le fichier enregistré.']);
  const form = doc.getForm();
  const tf = (name, label, yy, w = 300) => {
    p.drawText(label, { x: M, y: yy + 7, size: 11, font: bold, color: ink });
    const f = form.createTextField(name); f.addToPage(p, { x: M + 130, y: yy, width: w, height: 24, borderWidth: 0.8, borderColor: grey, font: reg }); f.setFontSize(11);
  };
  tf('nom', 'Nom et prénom', H - 250); tf('societe', 'Société', H - 290); tf('date', 'Date', H - 330, 120);
  const cb = form.createCheckBox('accord'); cb.addToPage(p, { x: M, y: H - 380, width: 14, height: 14, borderWidth: 0.8, borderColor: grey });
  p.drawText('J\'ai lu et j\'accepte les conditions décrites dans ce document.', { x: M + 24, y: H - 377, size: 11, font: reg, color: ink });
  p.drawText('Signature', { x: M, y: H - 470, size: 11, font: bold, color: ink });
  p.drawLine({ start: { x: M + 130, y: H - 474 }, end: { x: M + 430, y: H - 474 }, thickness: 0.8, color: grey });
  para(p, H - 500, ['Utilisez l\'outil « Signer » puis cliquez au-dessus de la ligne.'], { color: grey, x: M + 130, size: 10 });

  p = mk('Données à caviarder', 'DOCUMENT D\'EXEMPLE  ·  3 / 3');
  y = para(p, H - 164, [
    'Cette page contient des informations fictives. Tracez un rectangle « Caviarder » sur les',
    'lignes sensibles, enregistrez, puis rouvrez le fichier : le texte masqué a disparu,',
    'il ne peut plus être ni copié ni retrouvé par une recherche.']);
  y = para(p, y - 18, ['Titulaire du compte : Camille Martin', 'IBAN : FR76 3000 4000 0312 3456 7890 143', 'Téléphone : 06 12 34 56 78', 'Adresse : 14 rue des Tanneurs, 69005 Lyon'], { font: bold, lh: 22 });
  para(p, y - 18, [
    'À l\'inverse, l\'outil « Correcteur » pose un simple cache blanc : pratique pour masquer une',
    'mention avant d\'écrire par-dessus, mais le contenu d\'origine reste dans le fichier.'], { color: grey });
  doc.setTitle(tr('Bienvenue dans Folio')); doc.setAuthor('Folio PDF');
  return doc.save();
}

// ---------- Images à placer : signature, tampon, image ----------
async function placeImage(dataURL, width) {
  const n = await normalizeImage(dataURL);
  const w = Math.min(width, n.w), hh = w * (n.h / n.w);
  setTool('place', { asset: addAsset(n.dataURL), w, h: hh });
  toast('Cliquez sur la page à l\'endroit voulu.');
}

function trimCanvas(c) {
  const ctx = c.getContext('2d'), { width: w, height: hh } = c, d = ctx.getImageData(0, 0, w, hh).data;
  let x0 = w, y0 = hh, x1 = -1, y1 = -1;
  for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return null;
  const pad = 6; x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(hh - 1, y1 + pad);
  const o = h('canvas'); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1;
  o.getContext('2d').drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
  return o.toDataURL('image/png');
}

const SIG_KEY = 'folio.signatures';
const loadSigs = () => { try { return JSON.parse(localStorage.getItem(SIG_KEY)) || []; } catch { return []; } };
const storeSigs = (l) => { try { localStorage.setItem(SIG_KEY, JSON.stringify(l.slice(0, 6))); } catch {} };

async function signDialog() {
  let mode = 'draw', imported = null, drawn = false;
  const pad = h('canvas', { id: 'sigpad', width: 920, height: 340 });
  const ctx = pad.getContext('2d'); ctx.lineWidth = 4.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#14213d';
  let last = null;
  const pos = (e) => { const r = pad.getBoundingClientRect(); return [(e.clientX - r.left) * pad.width / r.width, (e.clientY - r.top) * pad.height / r.height]; };
  pad.addEventListener('pointerdown', (e) => { pad.setPointerCapture(e.pointerId); last = pos(e); drawn = true; ctx.beginPath(); ctx.arc(last[0], last[1], 1.6, 0, 7); ctx.fillStyle = ctx.strokeStyle; ctx.fill(); });
  pad.addEventListener('pointermove', (e) => { if (!last) return; const p = pos(e), m = [(last[0] + p[0]) / 2, (last[1] + p[1]) / 2]; ctx.beginPath(); ctx.moveTo(...(pad._m || last)); ctx.quadraticCurveTo(last[0], last[1], m[0], m[1]); ctx.stroke(); pad._m = m; last = p; });
  const end = () => { last = null; pad._m = null; };
  pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);
  const typed = h('input', { type: 'text', id: 'sig-typed', placeholder: 'Votre nom', style: 'font: italic 30px "Brush Script MT", "Segoe Script", "Snell Roundhand", cursive; height: 60px' });
  const fileIn = h('input', { type: 'file', id: 'sig-file', accept: 'image/*' });
  fileIn.addEventListener('change', async () => { if (fileIn.files[0]) imported = await fileToDataURL(fileIn.files[0]); });
  const color = h('select', { id: 'sig-color' }, h('option', { value: '#14213d', text: 'Bleu nuit' }), h('option', { value: '#000000', text: 'Noir' }), h('option', { value: '#1c4fd8', text: 'Bleu' }));
  color.addEventListener('change', () => { ctx.strokeStyle = color.value; });
  const panes = {
    draw: h('div', null, pad, h('div', { class: 'row', style: 'margin-top:8px' }, field('Encre', color), h('button', { type: 'button', class: 'ghost', text: 'Effacer', onclick: () => { ctx.clearRect(0, 0, pad.width, pad.height); drawn = false; } }))),
    type: h('div', { hidden: true }, field('Signature saisie au clavier', typed)),
    file: h('div', { hidden: true }, field('Image de votre signature (PNG à fond transparent de préférence)', fileIn)),
  };
  const seg = h('div', { class: 'seg' }, [['draw', 'Dessiner'], ['type', 'Saisir'], ['file', 'Importer']].map(([k, l]) => h('button', { type: 'button', class: k === 'draw' ? 'on' : '', text: l, onclick: (e) => {
    mode = k; for (const [n, el] of Object.entries(panes)) el.hidden = n !== k; $$('button', seg).forEach((b) => b.classList.toggle('on', b === e.currentTarget));
  } })));
  const savedBox = h('div', { class: 'saved' });
  let picked = null, dlg;
  const renderSaved = () => savedBox.replaceChildren(...loadSigs().map((u, i) => h('div', { class: 'item', title: 'Utiliser cette signature', onclick: () => { picked = u; $('dialog[open]')?.close(); } },
    h('img', { src: u, alt: 'Signature enregistrée' }), h('button', { type: 'button', class: 'x', text: '×', 'aria-label': 'Supprimer', onclick: (e) => { e.stopPropagation(); const l = loadSigs(); l.splice(i, 1); storeSigs(l); renderSaved(); } }))));
  renderSaved();
  const keep = h('input', { type: 'checkbox', id: 'sig-keep', checked: true });
  const res = await dialog({
    title: 'Signer le document', ok: 'Placer la signature',
    body: [loadSigs().length ? h('div', null, h('p', { text: 'Signatures enregistrées sur cet appareil' }), savedBox) : null, seg, panes.draw, panes.type, panes.file,
      h('label', { class: 'pg' }, keep, h('span', { text: 'Conserver cette signature sur cet appareil' }))],
    onOk: () => {
      let url = null;
      if (mode === 'draw') url = drawn ? trimCanvas(pad) : null;
      else if (mode === 'type' && typed.value.trim()) {
        const c = h('canvas'); c.width = 1200; c.height = 300; const x = c.getContext('2d');
        x.font = 'italic 150px "Brush Script MT", "Segoe Script", "Snell Roundhand", cursive'; x.fillStyle = '#14213d'; x.textBaseline = 'middle'; x.fillText(typed.value.trim(), 20, 150, 1160);
        url = trimCanvas(c);
      } else if (mode === 'file') url = imported;
      if (!url) { toast('Tracez, saisissez ou importez d\'abord une signature.'); return false; }
      if (keep.checked) storeSigs([url, ...loadSigs().filter((u) => u !== url)]);
      return url;
    },
  });
  const url = picked || (typeof res === 'string' ? res : null);
  if (url) placeImage(url, 170);
}

function stampImage(text, color, sub) {
  const c = h('canvas'), x = c.getContext('2d'), fs = 64;
  x.font = `800 ${fs}px "Hanken Grotesk", Arial, sans-serif`;
  const tw = x.measureText(text).width; c.width = Math.ceil(tw + 90); c.height = sub ? 170 : 124;
  x.strokeStyle = x.fillStyle = color; x.lineWidth = 7;
  x.beginPath(); x.roundRect(6, 6, c.width - 12, c.height - 12, 16); x.stroke();
  x.lineWidth = 2; x.beginPath(); x.roundRect(17, 17, c.width - 34, c.height - 34, 9); x.stroke();
  x.font = `800 ${fs}px "Hanken Grotesk", Arial, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, c.width / 2, sub ? 68 : c.height / 2 + 3);
  if (sub) { x.font = '600 30px "JetBrains Mono", monospace'; x.fillText(sub, c.width / 2, 126); }
  return c.toDataURL('image/png');
}
async function stampDialog() {
  const today = new Date().toLocaleDateString(locale());
  const presets = [['APPROUVÉ', '#2b8a3e'], ['REFUSÉ', '#c92a2a'], ['BROUILLON', '#5c677d'], ['CONFIDENTIEL', '#c92a2a'], ['PAYÉ', '#1864ab'], ['COPIE', '#5c677d'], ['URGENT', '#d9480f'], ['REÇU', '#1864ab', today], ['VALIDÉ', '#2b8a3e', today]];
  let chosen = null;
  const custom = h('input', { type: 'text', id: 'stamp-text', placeholder: 'Texte libre, par exemple « À RÉVISER »', maxlength: '28' });
  const col = h('select', { id: 'stamp-color' }, [['#c92a2a', 'Rouge'], ['#2b8a3e', 'Vert'], ['#1864ab', 'Bleu'], ['#5c677d', 'Gris'], ['#17201c', 'Noir']].map(([v, t]) => h('option', { value: v, text: t })));
  const res = await dialog({
    title: 'Apposer un tampon', ok: 'Créer ce tampon',
    body: [h('div', { class: 'stamps' }, presets.map(([t0, c, s]) => { const t = tr(t0), u = stampImage(t, c, s); return h('button', { type: 'button', onclick: () => { chosen = u; $('dialog[open]')?.close(); } }, h('img', { src: u, alt: t + (s ? ' ' + s : '') })); })),
      h('div', { class: 'row' }, field('Tampon personnalisé', custom), field('Couleur', col))],
    onOk: () => (custom.value.trim() ? stampImage(custom.value.trim().toUpperCase(), col.value) : (toast('Choisissez un modèle ou saisissez un texte.'), false)),
  });
  const u = chosen || (typeof res === 'string' ? res : null);
  if (u) placeImage(u, 150);
}

// ---------- Filigrane, numérotation, propriétés, export ----------
function addTextToPages(pages, make) {
  pushUndo();
  pages.forEach((p, i) => { const a = make(p, i); if (a) p.annots.push({ id: uid(), type: 'text', opacity: 1, ...a }); });
  redrawAll(); emit('annots-edited');
}
const scopeSelect = (id) => h('select', { id }, h('option', { value: 'all', text: 'Toutes les pages' }), h('option', { value: 'sel', text: 'Pages sélectionnées (ou page courante)' }));
const scopePages = (v) => (v === 'sel' ? targets() : S.pages);

async function watermarkDialog() {
  const text = h('input', { type: 'text', id: 'wm-text', value: tr('CONFIDENTIEL') }), size = h('input', { type: 'number', id: 'wm-size', value: '64', min: '8', max: '200' });
  const angle = h('input', { type: 'number', id: 'wm-angle', value: '45', min: '-90', max: '90' }), op = h('input', { type: 'range', id: 'wm-op', min: '0.05', max: '1', step: '0.05', value: '0.18' });
  const color = h('input', { type: 'color', id: 'wm-color', value: '#c92a2a', style: 'height:34px;padding:2px' }), scope = scopeSelect('wm-scope');
  const ok = await dialog({ title: 'Ajouter un filigrane', ok: 'Ajouter',
    body: [field('Texte', text), h('div', { class: 'row' }, field('Taille', size), field('Angle (°)', angle), field('Couleur', color)), field('Opacité', op), field('Appliquer à', scope),
      h('p', { text: 'Le filigrane reste modifiable : sélectionnez-le sur une page pour le déplacer ou le supprimer.' })] });
  if (!ok || !text.value.trim()) return;
  const s = +size.value || 64, t = text.value.trim();
  addTextToPages(scopePages(scope.value), (p) => {
    const tw = textWidth(t, s), hh = s * LH, deg = (+angle.value || 0) + p.rot, th = (deg * Math.PI) / 180;
    return { text: t, size: s, color: color.value, opacity: +op.value, angle: deg,
      x: p.w / 2 - (tw / 2 * Math.cos(th) + hh / 2 * Math.sin(th)), y: p.h / 2 - (-tw / 2 * Math.sin(th) + hh / 2 * Math.cos(th)) };
  });
  toast('Filigrane ajouté', 'ok');
}
async function numberDialog() {
  const fmt = h('select', { id: 'num-fmt' }, [['n', '1'], ['n/N', '1 / 12'], ['page', 'Page 1 sur 12']].map(([v, t]) => h('option', { value: v, text: t })));
  const pos = h('select', { id: 'num-pos' }, [['bc', 'En bas, au centre'], ['br', 'En bas, à droite'], ['tr', 'En haut, à droite']].map(([v, t]) => h('option', { value: v, text: t })));
  const start = h('input', { type: 'number', id: 'num-start', value: '1', min: '0' }), size = h('input', { type: 'number', id: 'num-size', value: '10', min: '6', max: '36' });
  const ok = await dialog({ title: 'Numéroter les pages', ok: 'Numéroter', body: [h('div', { class: 'row' }, field('Format', fmt), field('Position', pos)), h('div', { class: 'row' }, field('Premier numéro', start), field('Taille', size))] });
  if (!ok) return;
  const N = S.pages.length + (+start.value || 1) - 1, s = +size.value || 10;
  addTextToPages(S.pages, (p, i) => {
    const n = i + (+start.value || 1), t = fmt.value === 'n' ? String(n) : fmt.value === 'n/N' ? `${n} / ${N}` : tr(`Page ${n} sur ${N}`), tw = textWidth(t, s);
    const [dw, dh] = dispSize(p), [x, y] = d2b(p, pos.value === 'bc' ? (dw - tw) / 2 : dw - tw - 36, pos.value === 'tr' ? 24 : dh - 30 - s);
    return { text: t, size: s, color: '#333333', x, y, angle: p.rot };
  });
  toast('Pages numérotées', 'ok');
}
async function metaDialog() {
  const m = S.meta || {}, mk = (id, v) => h('input', { type: 'text', id, value: v || '' });
  const t = mk('m-title', m.title), a = mk('m-author', m.author), s = mk('m-subject', m.subject), k = mk('m-keys', m.keywords);
  const ok = await dialog({ title: 'Propriétés du document', ok: 'Appliquer', body: [field('Titre', t), field('Auteur', a), field('Sujet', s), field('Mots-clés (séparés par des virgules)', k),
    h('p', { text: `${S.pages.length} page${S.pages.length > 1 ? 's' : ''} · ${S.sources.size} fichier${S.sources.size > 1 ? 's' : ''} source` })] });
  if (ok) { S.meta = { title: t.value, author: a.value, subject: s.value, keywords: k.value }; S.dirty = true; scheduleSession(); toast('Propriétés mises à jour', 'ok'); }
}

const pdfName = (suffix = '') => (S.name.trim() || 'document').replace(/\.pdf$/i, '') + suffix + '.pdf';
const fmtSize = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1).replace('.', ',') + ' Mo' : Math.max(1, Math.round(n / 1024)) + ' ko');
const canPick = !inHost && typeof window.showSaveFilePicker === 'function';
function setName(n) { S.name = n; $('#docname').value = n; document.title = n + ' · Folio'; renderTabs(); }
// Où écrire : { handle } (fichier choisi sur le disque), { name } (téléchargement) ou null (abandon).
// Le sélecteur est appelé avant la préparation du PDF, tant que le clic de l'utilisateur est encore « frais ».
async function saveTarget(opts, as) {
  const suggested = pdfName(opts?.suffix);
  if (canPick) {
    if (!opts && !as && S.saveHandle) return { handle: S.saveHandle };
    try { return { handle: await window.showSaveFilePicker({ suggestedName: suggested, types: [{ description: 'Document PDF', accept: { 'application/pdf': ['.pdf'] } }] }) }; }
    catch (e) { if (e?.name === 'AbortError') return null; }   // sélecteur refusé par le navigateur : téléchargement classique
  }
  if (!as) return { name: suggested };
  const inp = h('input', { type: 'text', id: 'saveas-name', value: suggested, spellcheck: 'false' });
  setTimeout(() => { inp.focus(); inp.setSelectionRange(0, suggested.length - 4); }, 30);
  const name = await dialog({
    id: 'saveas-dialog', title: 'Enregistrer sous', ok: 'Enregistrer',
    body: [field('Nom du fichier', inp), h('p', { class: 'hint', text: inHost ? 'Vous choisirez ensuite l\'emplacement du fichier.' : 'Le fichier sera placé dans le dossier des téléchargements, ou à l\'emplacement que votre navigateur vous demandera.' })],
    onOk: () => { const v = inp.value.trim().replace(/[\\/:*?"<>|]+/g, ' ').trim(); return v ? v.replace(/\.pdf$/i, '') + '.pdf' : false; },
  });
  return name ? { name } : null;
}
async function save(opts, as = false) {
  const target = await saveTarget(opts, as); if (!target) return;
  const saveFile = async (blob, suggested) => {   // écrit dans le fichier choisi, sinon télécharge
    let fname = target.name || suggested;
    if (target.handle) {
      try { const w = await target.handle.createWritable(); await w.write(blob); await w.close(); toast('Fichier enregistré : ' + target.handle.name, 'ok'); done(target.handle.name); return true; }
      catch (e) { console.warn(e); if (S.saveHandle === target.handle) S.saveHandle = null; fname = target.handle.name || suggested; target.handle = null; }
    }
    const ok = await saveFileBase(blob, fname); if (ok) done(fname);
    return ok;
  };
  const done = (fname) => { if (opts) return; S.saveHandle = target.handle || null; setName(fname); if (S.sample) { S.sample = false; $('#sample-chip').hidden = true; } };
  await busy('Préparation du PDF', async () => {
    const hasRedact = S.pages.some((p) => p.annots.some((a) => a.type === 'redact'));
    let bytes = await buildPdf(S.pages, opts), note = null;
    if (opts?.compress) {
      // point de comparaison : le poids des fichiers d'origine dont viennent les pages
      const base = [...new Set(S.pages.map((p) => p.src))].reduce((n, id) => n + S.sources.get(id).bytes.length, 0);
      if (bytes.length >= base * 0.97) {   // aucun gain : on n'abîme pas les images pour rien
        bytes = await buildPdf(S.pages, { ...opts, compress: null });
        note = `Ce document est déjà optimisé : la compression n'apporte pas de gain (${fmtSize(bytes.length)}). Il a été enregistré sans perte de qualité.`;
      } else note = `PDF compressé : ${fmtSize(base)} → ${fmtSize(bytes.length)} (−${Math.round((1 - bytes.length / base) * 100)} %).`;
    }
    const okSave = await saveFile(new Blob([bytes], { type: 'application/pdf' }), pdfName(opts?.suffix));
    if (okSave && note) toast(note, 'ok');
    if (okSave && opts?.sign) toast('Document signé par ' + opts.sign.cert.name + (opts.sign.tsa ? ', avec horodatage certifié' : '') + '. Ne le modifiez plus : toute modification invaliderait la signature.', 'ok');
    if (okSave && opts?.password) toast('PDF protégé par mot de passe.', 'ok');
    if (okSave && exportInfo.ocrSkipped) toast(`${exportInfo.ocrSkipped} mots reconnus par OCR n'ont pas pu être inscrits dans le PDF (écriture sans police intégrable).`);
    if (okSave) { S.dirty = false; renderTabs(); if (hasRedact) toast('Les zones caviardées ont été supprimées du fichier (pages concernées converties en image).', 'ok'); }
  });
}
async function convertTo(format) {
  await busy('Conversion en ' + FORMATS[format], async () => {
    if ((await convert(format)) === false) toast('Ce document ne contient pas de texte à convertir. S\'il est scanné, lancez d\'abord « OCR » dans la barre d\'outils.', 'error');
  });
}
async function certDialog() {
  const { openCertificate, createCertificate, TSA_SERVICES, defaultRelay } = await import('./sign.js');
  let p12 = null;
  const fileIn = h('input', { type: 'file', id: 'cs-file', accept: '.p12,.pfx,application/x-pkcs12' }), pw = h('input', { type: 'password', id: 'cs-pw', autocomplete: 'off' });
  const status = h('p', { id: 'cs-status', text: 'Aucun certificat chargé.' });
  fileIn.addEventListener('change', async () => { if (fileIn.files[0]) { p12 = new Uint8Array(await fileIn.files[0].arrayBuffer()); status.textContent = 'Certificat chargé : ' + fileIn.files[0].name; } });
  const reason = h('input', { type: 'text', id: 'cs-reason', placeholder: 'par exemple : Approbation du rapport' }), loc = h('input', { type: 'text', id: 'cs-loc', placeholder: 'par exemple : Lyon' });
  const visible = h('input', { type: 'checkbox', id: 'cs-visible', checked: true });
  const where = h('select', { id: 'cs-where' }, [['last-left', 'Dernière page, en bas à gauche'], ['last-right', 'Dernière page, en bas à droite'], ['first-left', 'Première page, en bas à gauche'], ['first-right', 'Première page, en bas à droite']].map(([v, t]) => h('option', { value: v, text: t })));
  let relaySaved = ''; try { relaySaved = localStorage.getItem('folio.tsaRelay') || ''; } catch {}
  const tsaOn = h('input', { type: 'checkbox', id: 'cs-tsa', checked: !inHost && !!relaySaved }), tsaSvc = h('select', { id: 'cs-tsa-svc' }, Object.entries(TSA_SERVICES).map(([v, t]) => h('option', { value: v, text: t })));
  const tsaRelay = h('input', { type: 'text', id: 'cs-tsa-relay', value: relaySaved, placeholder: defaultRelay(), inputmode: 'url', spellcheck: 'false' });
  const tsaBox = h('div', { hidden: !tsaOn.checked }, h('div', { class: 'row' }, field('Service d\'horodatage', tsaSvc), field('Adresse du relais', tsaRelay)),
    h('p', { style: 'margin-top:8px', text: 'Un tiers atteste la date et l\'heure de la signature ; seule une empreinte lui est envoyée, jamais le document. La demande passe par le relais de Folio : laissez l\'adresse vide pour utiliser celui par défaut.' }));
  tsaOn.addEventListener('change', () => { tsaBox.hidden = !tsaOn.checked; });
  const makeBtn = h('button', { type: 'button', class: 'ghost', text: 'Je n\'ai pas de certificat : en créer un', onclick: async () => {
    const n = h('input', { type: 'text', id: 'cc-name' }), o = h('input', { type: 'text', id: 'cc-org' }), e = h('input', { type: 'text', id: 'cc-mail', inputmode: 'email' }), c = h('input', { type: 'text', id: 'cc-country', value: 'FR', maxlength: '2' });
    const p1 = h('input', { type: 'password', id: 'cc-pw', autocomplete: 'new-password' }), p2 = h('input', { type: 'password', id: 'cc-pw2', autocomplete: 'new-password' });
    const made = await dialog({ title: 'Créer un certificat personnel', ok: 'Créer et télécharger',
      body: [h('p', { text: 'Un certificat auto-signé prouve que le document n\'a pas été modifié après signature, mais votre identité n\'est attestée par aucun tiers : les lecteurs PDF afficheront « validité inconnue » tant que le destinataire ne vous a pas ajouté à ses identités de confiance.' }),
        field('Nom et prénom', n), h('div', { class: 'row' }, field('Organisation (facultatif)', o), field('Pays', c)), field('Adresse e-mail (facultatif)', e),
        h('div', { class: 'row' }, field('Mot de passe du certificat', p1), field('Confirmer', p2))],
      onOk: async () => {
        if (!n.value.trim()) { toast('Indiquez votre nom.', 'error'); return false; }
        if (p1.value.length < 4 || p1.value !== p2.value) { toast('Choisissez un mot de passe d\'au moins 4 caractères, saisi deux fois à l\'identique.', 'error'); return false; }
        return (await busy('Création du certificat', () => createCertificate({ name: n.value.trim(), org: o.value.trim(), email: e.value.trim(), country: c.value.trim(), password: p1.value }))) || false;
      } });
    if (!(made instanceof Uint8Array)) return;
    p12 = made; pw.value = p1.value; status.textContent = 'Certificat créé pour ' + n.value.trim() + ' (valable 3 ans).';
    await saveFileBase(new Blob([made], { type: 'application/x-pkcs12' }), 'certificat-' + n.value.trim().replace(/[^\p{L}\p{N}]+/gu, '-') + '.p12');
    toast('Conservez ce fichier .p12 et son mot de passe : ils vous serviront pour les prochaines signatures.');
  } });
  const res = await dialog({ title: 'Signer avec un certificat', ok: 'Signer et enregistrer',
    body: [h('p', { text: 'La signature numérique scelle le document : toute modification ultérieure est détectée par les lecteurs PDF. Votre certificat et sa clé restent sur cet appareil.' }),
      field('Certificat (.p12 ou .pfx)', fileIn), status, field('Mot de passe du certificat', pw), makeBtn,
      h('div', { class: 'row' }, field('Motif (facultatif)', reason), field('Lieu (facultatif)', loc)),
      h('label', { class: 'pg' }, visible, h('span', { text: 'Afficher une mention de signature sur le document' })), field('Emplacement de la mention', where),
      h('label', { class: 'pg' }, tsaOn, h('span', { text: 'Ajouter un horodatage certifié (RFC 3161)' })), tsaBox,
      h('p', { text: 'Niveau juridique : la valeur de la signature dépend du certificat. Avec un certificat délivré par un prestataire reconnu, c\'est une signature avancée. Une signature « qualifiée » au sens du règlement eIDAS exige un dispositif certifié (carte, clé ou service distant) que Folio ne peut pas piloter.' })],
    onOk: async () => {
      if (!p12) { toast('Chargez un certificat .p12 ou créez-en un.', 'error'); return false; }
      try { return await openCertificate(p12, pw.value); } catch (e) { toast(e.message, 'error'); return false; }
    } });
  if (!res || !res.cert) return;
  if (res.expired) toast('Attention : ce certificat a expiré le ' + res.notAfter.toLocaleDateString(locale()) + '. La signature sera signalée comme non valide.', 'error');
  const [pg, corner] = where.value.split('-');
  let tsa = null;
  if (tsaOn.checked) {
    const relay = tsaRelay.value.trim();
    if (relay && !/^https?:\/\//i.test(relay)) { toast('L\'adresse du relais doit commencer par https://', 'error'); return; }
    try { localStorage.setItem('folio.tsaRelay', relay); } catch {}
    tsa = { service: tsaSvc.value, relay: relay || null };
  }
  await save({ sign: { tsa, cert: res, reason: reason.value.trim(), location: loc.value.trim(), visible: visible.checked, page: pg, corner, date: new Date() }, suffix: lang === 'fr' ? '-signé' : '-signed' });
}
async function exportDialog(preset) {
  if (typeof preset !== 'string') preset = null;
  const mode = h('select', { id: 'ex-mode' },
    h('option', { value: 'std', text: 'PDF standard : texte sélectionnable, formulaires conservés' }),
    h('option', { value: 'cmp', text: 'PDF compressé : images allégées, texte conservé' }),
    h('option', { value: 'img', text: 'PDF aplati en images : rien n\'est modifiable ni copiable' }),
    h('option', { value: 'docx', text: 'Word (.docx) : titres, paragraphes, listes et tableaux' }),
    h('option', { value: 'xlsx', text: 'Excel (.xlsx) : une feuille par page, tableaux en colonnes' }),
    h('option', { value: 'md', text: 'Markdown (.md) : texte structuré' }),
    h('option', { value: 'txt', text: 'Texte brut (.txt)' }));
  const dpi = h('select', { id: 'ex-dpi' }, [['100', '100 ppp, fichier léger'], ['150', '150 ppp, équilibré'], ['220', '220 ppp, impression']].map(([v, t]) => h('option', { value: v, text: t, selected: v === '150' })));
  const dpiF = field('Résolution des pages aplaties', dpi); dpiF.hidden = true;
  const pw1 = h('input', { type: 'password', id: 'ex-pw', autocomplete: 'new-password', placeholder: 'Laisser vide pour ne pas protéger' }), pw2 = h('input', { type: 'password', id: 'ex-pw2', autocomplete: 'new-password' });
  const pwF = h('div', { class: 'row' }, field('Mot de passe d\'ouverture', pw1), field('Confirmer', pw2));
  const pwNote = h('p', { text: 'Le fichier est chiffré (AES 256 bits) : sans le mot de passe, il ne peut pas être ouvert, et il n\'existe aucun moyen de le récupérer en cas d\'oubli.' });
  const note = h('p', { hidden: true, text: 'La conversion reprend le texte du PDF et reconstruit sa structure d\'après la position des lignes. Les images, les polices et la mise en page exacte ne sont pas reprises ; les pages scannées et les mises en page sur plusieurs colonnes donnent un résultat approximatif.' });
  const level = h('select', { id: 'ex-level' }, [['200,0.8', 'Légère : 200 ppp, idéale pour l\'impression'], ['150,0.7', 'Équilibrée : 150 ppp, lecture à l\'écran et envoi par courriel'], ['100,0.55', 'Forte : 100 ppp, fichier le plus léger']].map(([v, t]) => h('option', { value: v, text: t, selected: v === '150,0.7' })));
  const levelF = field('Niveau de compression', level); levelF.hidden = preset !== 'cmp';
  const cmpNote = h('p', { hidden: preset !== 'cmp', text: 'Les images (pages scannées, photos) sont rééchantillonnées et recompressées. Le texte, les polices et les formulaires restent intacts. Un document sans image, ou déjà optimisé, ne gagne rien.' });
  if (preset) mode.value = preset;
  mode.addEventListener('change', () => { const pdf = ['std', 'img', 'cmp'].includes(mode.value); dpiF.hidden = mode.value !== 'img'; levelF.hidden = cmpNote.hidden = mode.value !== 'cmp'; note.hidden = !(mode.value in FORMATS); pwF.hidden = pwNote.hidden = !pdf; });
  const ok = await dialog({ title: 'Exporter le document', ok: 'Exporter', body: [field('Format', mode), dpiF, levelF, cmpNote, pwF, pwNote, note],
    onOk: () => {
      if (pwF.hidden || (!pw1.value && !pw2.value)) return true;
      if (pw1.value !== pw2.value) { toast('Les deux mots de passe ne sont pas identiques.', 'error'); pw2.focus(); return false; }
      return true;
    } });
  if (!ok) return;
  if (mode.value in FORMATS) convertTo(mode.value);
  else if (mode.value === 'txt') busy('Extraction du texte', exportText);
  else if (mode.value === 'cmp') {
    const [d, q] = level.value.split(',').map(Number);
    save({ compress: { dpi: d, quality: q }, password: pw1.value || undefined, suffix: lang === 'fr' ? '-compressé' : '-compressed',
      onProgress: (i, n) => { $('#busy-label').textContent = `Compression des images : ${i} sur ${n}`; } });
  } else save({ ...(mode.value === 'img' ? { raster: true, dpi: +dpi.value, quality: 0.82 } : {}), password: pw1.value || undefined });
}
async function splitDialog() {
  const n = S.pages.length;
  const ranges = h('input', { type: 'text', id: 'sp-ranges', placeholder: `par exemple : 1-${Math.max(1, Math.ceil(n / 2))}, ${Math.min(n, Math.ceil(n / 2) + 1)}-${n}` });
  const every = h('input', { type: 'number', id: 'sp-every', min: '1', max: String(n), placeholder: 'par exemple : 1' });
  const res = await dialog({ title: 'Diviser le document', ok: 'Diviser',
    body: [h('p', { text: `Le document compte ${n} page${n > 1 ? 's' : ''}. Chaque partie devient un fichier PDF distinct.` }), field('Plages de pages', ranges), field('ou un fichier toutes les N pages', every)],
    onOk: () => {
      let parts = null;
      if (ranges.value.trim()) parts = parseRanges(ranges.value, n);
      else if (+every.value >= 1) { parts = []; for (let i = 0; i < n; i += +every.value) parts.push(Array.from({ length: Math.min(+every.value, n - i) }, (_, k) => i + k)); }
      if (!parts) { toast(`Indiquez des plages valides entre 1 et ${n}, par exemple « 1-3, 5 ».`, 'error'); return false; }
      return parts;
    } });
  if (!Array.isArray(res)) return;
  await busy('Division du document', async () => {
    for (const part of res) {
      const label = part.length === 1 ? `page-${part[0] + 1}` : `pages-${part[0] + 1}-${part[part.length - 1] + 1}`;
      const okSave = await saveFileBase(new Blob([await buildPdf(part.map((i) => S.pages[i]))], { type: 'application/pdf' }), `${baseName()}-${label}.pdf`);
      if (!okSave) break;
      await new Promise((r) => setTimeout(r, 350));
    }
  });
}

async function ocrDialog() {
  if (!ocrAvailable()) {
    dialog({ title: 'Reconnaissance de texte (OCR)', ok: 'Compris', cancel: null, body: [
      h('p', { text: 'Le moteur de reconnaissance ne peut pas être chargé dans cette vue. Il est disponible dans la version web et dans l\'application installée :' }),
      h('p', null, h('a', { href: 'https://dko2026.github.io/folio-pdf/', target: '_blank', rel: 'noopener', text: 'https://dko2026.github.io/folio-pdf/' }))] });
    return;
  }
  const scope = h('select', { id: 'ocr-scope' }, h('option', { value: 'scan', text: 'Toutes les pages sans texte' }), h('option', { value: 'sel', text: 'Pages sélectionnées (ou page courante)' }));
  let saved = ['fra', 'eng']; try { const l = JSON.parse(localStorage.getItem('folio.ocrLangs')); if (Array.isArray(l) && l.length) saved = l.filter((x) => x in OCR_LANGS); } catch {}
  const boxes = Object.entries(OCR_LANGS).map(([v, t]) => h('label', { class: 'pg' }, h('input', { type: 'checkbox', id: 'ocr-l-' + v, value: v, checked: saved.includes(v) }), h('span', { text: t })));
  const langBox = h('div', { class: 'langs' }, boxes);
  const lang = { get value() { return $$('input:checked', langBox).map((i) => i.value).join('+'); } };
  const ok = await dialog({ title: 'Reconnaître le texte (OCR)', ok: 'Lancer la reconnaissance',
    body: [h('p', { text: 'Le texte des pages scannées devient sélectionnable, cherchable, surlignable et exportable. Tout se passe sur votre appareil ; comptez quelques secondes par page.' }),
      field('Pages', scope), h('div', { class: 'field' }, 'Langues présentes dans le document', langBox),
      h('p', { text: 'Ne cochez que les langues réellement présentes : chaque langue ajoutée ralentit la reconnaissance. Pour l\'arabe, le chinois et le japonais, le texte reconnu est utilisable à l\'écran et dans les exports Word, Excel et Markdown, mais n\'est pas inscrit dans le PDF enregistré.' })],
    onOk: () => (lang.value ? true : (toast('Cochez au moins une langue.', 'error'), false)) });
  if (!ok) return;
  try { localStorage.setItem('folio.ocrLangs', JSON.stringify(lang.value.split('+'))); } catch {}
  const cand = [...new Map((scope.value === 'sel' ? targets() : S.pages).map((p) => [p.proxy, p])).values()], todo = [];
  let skipped = 0;
  for (const p of cand) { if (pageOcr(p) ? scope.value === 'sel' : (await textLength(p)) < 10) todo.push(p); else skipped++; }
  if (!todo.length) { toast(scope.value === 'scan' ? 'Toutes les pages contiennent déjà du texte : rien à reconnaître.' : 'Ces pages contiennent déjà du texte : rien à reconnaître.'); return; }
  let stop = false;
  const stopBtn = h('button', { class: 'sm', id: 'ocr-stop', text: 'Arrêter', style: 'color:inherit;border-color:currentColor', onclick: () => { stop = true; stopBtn.disabled = true; } });
  await busy('Reconnaissance du texte', async () => {
    $('#busy').append(stopBtn);
    try {
      const r = await recognizePages(todo, lang.value, (i, n, f) => { $('#busy-label').textContent = `Reconnaissance du texte : page ${i + 1} sur ${n}` + (f ? ` (${Math.round(f * 100)} %)` : ''); }, () => stop);
      const same = new Set(todo.map((p) => p.proxy));
      if (r.rotated.length) {   // pages scannées de travers : redressées (annulable)
        pushUndo();
        for (const { p, r: rot } of r.rotated) for (const q of S.pages) if (q.proxy === p.proxy) q.rot = rot;
        emit('structure');
      } else refreshPages(S.pages.filter((p) => same.has(p.proxy)));
      emit('text');   // le texte du document vient de changer : l'assistant et la recherche doivent le relire
      if (search.query) runSearch(search.query);
      if (r.done) S.dirty = true;
      toast(`${r.done} page${r.done > 1 ? 's' : ''} reconnue${r.done > 1 ? 's' : ''}, ${r.words} mots.` + (skipped ? ` ${skipped} page${skipped > 1 ? 's' : ''} déjà textuelle${skipped > 1 ? 's' : ''} ignorée${skipped > 1 ? 's' : ''}.` : '') + (r.rotated.length ? ` ${r.rotated.length} page${r.rotated.length > 1 ? 's' : ''} redressée${r.rotated.length > 1 ? 's' : ''}.` : '') + (stop ? ' Arrêté avant la fin.' : ''), r.words ? 'ok' : '');
    } finally { stopBtn.remove(); }
  });
}

let speaking = false;
async function readAloud() {
  if (!('speechSynthesis' in window)) { toast('La lecture à voix haute n\'est pas disponible dans ce navigateur.'); return; }
  if (speaking) { speechSynthesis.cancel(); speaking = false; toast('Lecture arrêtée'); return; }
  const tc = await pageText(S.pages[currentPage()]);
  const text = tc.items.map((i) => ('str' in i ? i.str + (i.hasEOL ? '\n' : '') : '')).join('').trim();
  if (!text) { toast('Cette page ne contient pas de texte lisible (document scanné ?).'); return; }
  const u = new SpeechSynthesisUtterance(text); u.lang = document.documentElement.lang || 'fr-FR'; u.onend = u.onerror = () => { speaking = false; };
  speaking = true; speechSynthesis.speak(u); toast('Lecture de la page en cours. Relancez la commande pour arrêter.');
}
function toggleTheme() {
  const r = document.documentElement, dark = r.dataset.theme ? r.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  r.dataset.theme = dark ? 'light' : 'dark';
}
function shortcutsDialog() {
  const rows = CMDS.filter((c) => c.key).map((c) => [h('kbd', { text: c.key }), h('span', { text: c.label })]).flat();
  dialog({ title: 'Raccourcis clavier', ok: 'Fermer', cancel: null, body: h('div', { class: 'keys' }, rows) });
}

// ---------- Commandes ----------
const tool = (t) => () => setTool(S.tool === t && t !== 'select' ? 'select' : t);
const CMDS = [
  { id: 'open', label: 'Ouvrir un fichier…', key: 'Ctrl+O', run: () => $('#file-open').click() },
  { id: 'open-new', label: 'Ouvrir dans une nouvelle fenêtre…', key: 'Ctrl+Maj+O', run: () => $('#file-open-new').click() },
  { id: 'new-window', label: 'Nouvelle fenêtre', run: () => { if (!newWindow()) toast('Le navigateur bloque les nouvelles fenêtres : autorisez-les pour ce site (icône dans la barre d\'adresse).', 'error'); } },
  { id: 'close-tab', label: 'Fermer le document', run: () => closeTab() },
  { id: 'session', get label() { return sessionOn ? 'Rouvrir mes documents au lancement : activé' : 'Rouvrir mes documents au lancement : désactivé'; }, run: toggleSession },
  { id: 'next-tab', label: 'Document suivant', key: 'F6', run: () => stepTab(1) }, { id: 'prev-tab', label: 'Document précédent', key: 'Maj+F6', run: () => stepTab(-1) },
  { id: 'save', label: 'Enregistrer le PDF', key: 'Ctrl+S', run: () => save() },
  { id: 'save-as', label: 'Enregistrer sous…', key: 'Ctrl+Maj+S', run: () => save(undefined, true) },
  { id: 'cut', label: 'Couper', key: 'Ctrl+X', run: () => copyCmd(true) }, { id: 'copy', label: 'Copier', key: 'Ctrl+C', run: () => copyCmd(false) },
  { id: 'paste', label: 'Coller', key: 'Ctrl+V', run: () => pasteCmd() },
  { id: 'export', label: 'Exporter… (PDF protégé, Word, Excel, Markdown)', run: () => exportDialog() },
  { id: 'export-pw', label: 'Enregistrer avec un mot de passe…', run: () => exportDialog() },
  { id: 'compress', label: 'Compresser le PDF…', run: () => exportDialog('cmp') },
  { id: 'export-docx', label: 'Exporter en Word (.docx)', run: () => convertTo('docx') },
  { id: 'export-xlsx', label: 'Exporter en Excel (.xlsx)', run: () => convertTo('xlsx') },
  { id: 'export-md', label: 'Exporter en Markdown (.md)', run: () => convertTo('md') },
  { id: 'print', label: 'Imprimer', key: 'Ctrl+P', run: () => busy('Préparation de l\'impression', printPdf) },
  { id: 'undo', label: 'Annuler', key: 'Ctrl+Z', run: undo }, { id: 'redo', label: 'Rétablir', key: 'Ctrl+Y', run: redo },
  { id: 'search-focus', label: 'Rechercher dans le document', key: 'Ctrl+F', run: () => { $('#search').focus(); $('#search').select(); } },
  { id: 'search-next', label: 'Résultat suivant', run: () => stepSearch(1) }, { id: 'search-prev', label: 'Résultat précédent', run: () => stepSearch(-1) },
  { id: 'palette', label: 'Palette de commandes', key: 'Ctrl+K', run: palette },
  { id: 'prev', label: 'Page précédente', run: () => scrollToPage(currentPage() - 1) }, { id: 'next', label: 'Page suivante', run: () => scrollToPage(currentPage() + 1) },
  { id: 'zoomin', label: 'Zoom avant', key: '+', run: () => zoomBy(1.2) }, { id: 'zoomout', label: 'Zoom arrière', key: '-', run: () => zoomBy(1 / 1.2) },
  { id: 'fit-width', label: 'Ajuster à la largeur', run: () => fit('fit-width') }, { id: 'fit-page', label: 'Afficher la page entière', run: () => fit('fit-page') },
  { id: 't-select', label: 'Outil : sélection', key: 'V', run: tool('select') }, { id: 't-highlight', label: 'Outil : surligner le texte', key: 'H', run: () => { if (!highlightSelection()) tool('highlight')(); } },
  { id: 't-edit', label: 'Outil : modifier le texte existant', key: 'E', run: tool('edittext') },
  { id: 't-area', label: 'Outil : surligner une zone', run: tool('area') },
  { id: 't-text', label: 'Outil : texte', key: 'T', run: tool('text') }, { id: 't-note', label: 'Outil : note', key: 'N', run: tool('note') },
  { id: 't-ink', label: 'Outil : dessin libre', key: 'D', run: tool('ink') }, { id: 't-rect', label: 'Outil : rectangle', key: 'R', run: tool('rect') },
  { id: 't-ellipse', label: 'Outil : ellipse', key: 'O', run: tool('ellipse') }, { id: 't-line', label: 'Outil : ligne', key: 'L', run: tool('line') },
  { id: 't-arrow', label: 'Outil : flèche', key: 'A', run: tool('arrow') }, { id: 't-whiteout', label: 'Outil : correcteur blanc', run: tool('whiteout') },
  { id: 't-redact', label: 'Outil : caviarder', run: tool('redact') },
  { id: 'scan', label: 'Numériser un document papier (photos)…', run: () => scanDialog({ open: (file) => openDocument([file]) }) },
  { id: 'clean', label: 'Nettoyer les pages scannées…', run: cleanDialog },
  { id: 'ocr', label: 'Reconnaître le texte des pages scannées (OCR)…', run: ocrDialog },
  { id: 'sign', label: 'Signer… (signature manuscrite)', run: signDialog },
  { id: 'certsign', label: 'Signer avec un certificat (signature numérique)…', run: certDialog }, { id: 'stamp', label: 'Apposer un tampon…', run: stampDialog },
  { id: 'image', label: 'Insérer une image…', run: () => $('#file-image').click() },
  { id: 'delete', label: 'Supprimer l\'annotation sélectionnée', key: 'Suppr', run: deleteSelected },
  { id: 'dup-annot', label: 'Dupliquer l\'annotation sélectionnée', key: 'Ctrl+D', run: duplicateSelected },
  { id: 'organize', label: 'Organiser les pages', key: 'G', run: () => { document.body.classList.toggle('organize'); setTool('select'); emit('mode'); } },
  { id: 'rotate-left', label: 'Pivoter la page de 90° vers la gauche', key: 'Ctrl+Maj+←', run: () => rotatePages(-90) }, { id: 'rotate-right', label: 'Pivoter la page de 90° vers la droite', key: 'Ctrl+Maj+→', run: () => rotatePages(90) },
  { id: 'duplicate-pages', label: 'Dupliquer les pages', run: duplicatePages }, { id: 'delete-pages', label: 'Supprimer les pages', run: deletePages },
  { id: 'extract', label: 'Extraire les pages dans un nouveau PDF', run: extractPages }, { id: 'insert-blank', label: 'Insérer une page vierge', run: insertBlank },
  { id: 'insert-files', label: 'Ajouter des PDF ou des images (fusionner)…', run: () => $('#file-insert').click() },
  { id: 'split', label: 'Diviser le document…', run: splitDialog },
  { id: 'assistant', label: 'Assistant : résumer le document, poser une question', key: 'I', run: () => toggleAssistant() },
  { id: 'compare', label: 'Comparer avec un autre PDF…', run: () => $('#file-compare').click() },
  { id: 'watermark', label: 'Ajouter un filigrane…', run: watermarkDialog }, { id: 'number', label: 'Numéroter les pages…', run: numberDialog },
  { id: 'meta', label: 'Propriétés du document…', run: metaDialog },
  { id: 'export-text', label: 'Exporter le texte (.txt)', run: () => busy('Extraction du texte', exportText) },
  { id: 'export-png', label: 'Exporter la page courante en image (.png)', run: () => busy('Création de l\'image', () => exportPng(S.pages[currentPage()], currentPage() + 1)) },
  { id: 'read', label: 'Lire la page à voix haute', run: readAloud },
  { id: 'night', label: 'Lecture de nuit (pages inversées)', run: () => document.body.classList.toggle('night') },
  { id: 'theme', label: 'Basculer thème clair / sombre', run: toggleTheme },
  { id: 'fullscreen', label: 'Plein écran', run: () => { (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())?.catch?.(() => toast('Plein écran indisponible ici.')); } },
  { id: 'lang', label: lang === 'fr' ? 'Language: English' : 'Langue : Français', run: () => setLang(lang === 'fr' ? 'en' : 'fr') },
  { id: 'update', label: `Rechercher une mise à jour (version ${VERSION})`, run: () => checkUpdate(true) },
  { id: 'reload', label: 'Recharger l\'application', run: applyUpdate },
  { id: 'shortcuts', label: 'Raccourcis clavier', key: '?', run: shortcutsDialog },
  { id: 'install', label: 'Installer sur le bureau…', run: () => installApp() },
];
const cmd = (id) => CMDS.find((c) => c.id === id);
const run = (id) => { const c = cmd(id); if (c) Promise.resolve(c.run()).catch((e) => { console.error(e); toast('Action impossible : ' + (e?.message || e), 'error'); }); };

// ---------- Presse-papiers ----------
const organizing = () => document.body.classList.contains('organize');
let clipPages = [];
function copyPages() { clipPages = [...S.selPages]; toast(clipPages.length > 1 ? `${clipPages.length} pages copiées.` : 'Page copiée.'); }
function pastePages() {
  const ids = clipPages.filter((id) => S.pages.some((p) => p.id === id));
  if (!ids.length) { toast('Rien à coller : copiez d\'abord des pages.'); return; }
  S.selPages = new Set(ids); duplicatePages();
  toast(ids.length > 1 ? `${ids.length} pages collées.` : 'Page collée.', 'ok');
}
async function pasteImage(blob) {
  try { const n = await normalizeImage(await fileToDataURL(blob)); if (pasteImageAsset(addAsset(n.dataURL), n.w, n.h)) toast('Image collée.', 'ok'); }
  catch { toast('Image illisible.', 'error'); }
}
function copyCmd(cut) {
  if (S.sel) { navigator.clipboard?.writeText(findAnnot(S.sel)?.a.text || ' ').catch(() => {}); copySelected(cut); return; }
  if (organizing() && S.selPages.size) { copyPages(); return; }
  const t = String(getSelection());
  if (t) { navigator.clipboard?.writeText(t).then(() => toast('Texte copié.'), () => toast('Copie impossible ici : utilisez Ctrl+C.', 'error')); return; }
  toast('Sélectionnez d\'abord une annotation, des pages ou du texte.');
}
async function pasteCmd() {
  if (organizing()) return pastePages();
  if (hasClip()) { pasteAnnot(); return; }
  try {
    for (const it of await navigator.clipboard.read()) { const t = it.types.find((x) => x.startsWith('image/')); if (t) return pasteImage(await it.getType(t)); }
  } catch {}
  toast('Rien à coller : copiez d\'abord une annotation ou une image.');
}
function initClipboard() {
  const typing = (e) => (e.target.closest ? e.target : e.target.parentElement)?.closest('input, textarea, select, [contenteditable], dialog');
  for (const type of ['copy', 'cut']) document.addEventListener(type, (e) => {
    if (typing(e)) return;
    if (S.sel) { e.clipboardData.setData('text/plain', findAnnot(S.sel)?.a.text || ' '); e.preventDefault(); copySelected(type === 'cut'); }
    else if (organizing() && S.selPages.size && !String(getSelection())) { e.preventDefault(); copyPages(); }
  });
  document.addEventListener('paste', (e) => {
    if (typing(e)) return;
    const img = [...(e.clipboardData?.files || [])].find((f) => f.type.startsWith('image/'));
    if (organizing()) { if (clipPages.length) { e.preventDefault(); pastePages(); } return; }
    if (img) { e.preventDefault(); pasteImage(img); return; }   // une image dans le presse-papiers du système est toujours plus récente que la dernière copie faite dans Folio
    if (pasteAnnot()) e.preventDefault();
  });
}

// ---------- Barre de menus ----------
const MENUS = [
  ['Fichier', ['open', 'open-new', 'new-window', 'scan', 'close-tab', '-', 'save', 'save-as', 'export', 'compress', '-', '#Exporter vers', 'export-docx', 'export-xlsx', 'export-md', 'export-text', 'export-png', '-', 'print', 'meta', '-', 'session']],
  ['Édition', ['undo', 'redo', '-', 'cut', 'copy', 'paste', 'dup-annot', 'delete', '-', 'search-focus', 'palette']],
  ['Affichage', ['zoomin', 'zoomout', 'fit-width', 'fit-page', '-', 'night', 'theme', 'fullscreen', '-', 'next-tab', 'prev-tab', '-', 'read', 'lang']],
  ['Pages', ['organize', '-', 'rotate-left', 'rotate-right', '-', 'insert-blank', 'insert-files', 'duplicate-pages', 'delete-pages', '-', 'extract', 'split', '-', 'number', 'watermark']],
  ['Outils', ['assistant', '-', 'ocr', 'clean', 'compare', '-', '#Signer et marquer', 'sign', 'certsign', 'stamp', 'image', '-', '#Corriger', 't-edit', 't-whiteout', 't-redact']],
  ['Aide', ['shortcuts', '-', 'install', 'update', 'reload']],
];
// libellés courts et icônes propres aux menus
const MLABEL = { export: 'Exporter, protéger par mot de passe…', scan: 'Numériser à partir de photos…', ocr: 'Reconnaissance de texte (OCR)…', sign: 'Signature manuscrite…', certsign: 'Signature numérique (certificat)…',
  't-edit': 'Modifier le texte existant', 't-whiteout': 'Correcteur blanc', 't-redact': 'Caviarder', delete: 'Supprimer l\'annotation', 'dup-annot': 'Dupliquer l\'annotation',
  assistant: 'Assistant : résumé, questions, données', 'export-docx': 'Word (.docx)', 'export-xlsx': 'Excel (.xlsx)', 'export-md': 'Markdown (.md)', 'export-text': 'Texte brut (.txt)', 'export-png': 'Page courante en image (.png)' };
const MICON = { open: 'open', 'open-new': 'window', 'new-window': 'window', scan: 'scan', save: 'save', 'save-as': 'saveas', export: 'export', print: 'print', undo: 'undo', redo: 'redo', cut: 'cut', copy: 'copy', paste: 'paste',
  'dup-annot': 'copy', delete: 'trash', 'search-focus': 'search', palette: 'command', zoomin: 'zoomin', zoomout: 'zoomout', night: 'eye', organize: 'grid', 'rotate-left': 'rotl', 'rotate-right': 'rotr', 'insert-blank': 'plus',
  'duplicate-pages': 'copy', 'delete-pages': 'trash', assistant: 'spark', ocr: 'scan', clean: 'wand', sign: 'sign', certsign: 'sign', stamp: 'stamp', image: 'image', 't-edit': 'text', 't-whiteout': 'eraser', 't-redact': 'redact', shortcuts: 'help' };
let menuBtn = null;
function closeMenu() { $('#menu').hidden = true; menuBtn?.classList.remove('open'); menuBtn?.setAttribute('aria-expanded', 'false'); menuBtn = null; }
function showMenu(btn, focusFirst = false) {
  const m = $('#menu'), ids = MENUS[+btn.dataset.menu][1];
  const off = { undo: !canUndo(), redo: !canRedo(), cut: !S.sel, 'dup-annot': !S.sel, delete: !S.sel, print: inHost, 'new-window': inHost, 'open-new': inHost, 'next-tab': tabs.length < 2, 'prev-tab': tabs.length < 2, 'close-tab': S.sample && tabs.length < 2,
    'duplicate-pages': !S.pages.length, 'delete-pages': !S.pages.length };
  m.replaceChildren(...ids.map((id) => {
    if (id === '-') return h('hr');
    if (id[0] === '#') return h('div', { class: 'mhead', text: id.slice(1) });
    const c = cmd(id);
    return h('button', { type: 'button', role: 'menuitem', disabled: !!off[id], dataset: { item: id }, onclick: () => { closeMenu(); run(id); } },
      h('span', { class: 'mi' }, MICON[id] ? icon(MICON[id]) : null), h('span', { text: MLABEL[id] || c.label }), c.key ? h('kbd', { text: c.key }) : null);
  }));
  menuBtn?.classList.remove('open'); menuBtn?.setAttribute('aria-expanded', 'false');
  menuBtn = btn; btn.classList.add('open'); btn.setAttribute('aria-expanded', 'true');
  m.hidden = false;
  const r = btn.getBoundingClientRect();
  m.style.top = r.bottom + 5 + 'px'; m.style.right = 'auto'; m.style.left = Math.max(6, Math.min(r.left, innerWidth - m.offsetWidth - 6)) + 'px';
  if (focusFirst) m.querySelector('button:not(:disabled)')?.focus();
}
function initMenus() {
  const bar = $('#menus');
  bar.append(...MENUS.map(([label], i) => h('button', { type: 'button', dataset: { menu: i }, 'aria-haspopup': 'menu', 'aria-expanded': 'false', text: label })));
  bar.addEventListener('pointerover', (e) => { const b = e.target.closest('[data-menu]'); if (b && menuBtn && menuBtn !== b) showMenu(b); });
  bar.addEventListener('keydown', (e) => { const b = e.target.closest('[data-menu]'); if (b && e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); showMenu(b, true); } });
  // clavier dans un menu ouvert : flèches, Échap
  addEventListener('keydown', (e) => {
    if (!menuBtn) return;
    const items = $$('#menu button:not(:disabled)'), i = items.indexOf(document.activeElement), btns = $$('#menus [data-menu]');
    const stop = () => { e.preventDefault(); e.stopPropagation(); };
    if (e.key === 'Escape') { stop(); const b = menuBtn; closeMenu(); b.focus(); }
    else if (e.key === 'ArrowDown') { stop(); items[(i + 1) % items.length]?.focus(); }
    else if (e.key === 'ArrowUp') { stop(); items[(i <= 0 ? items.length : i) - 1]?.focus(); }
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { stop(); showMenu(btns[(btns.indexOf(menuBtn) + (e.key === 'ArrowRight' ? 1 : -1) + btns.length) % btns.length], true); }
  }, true);
  addEventListener('blur', closeMenu); addEventListener('resize', closeMenu);
}

function palette() {
  if ($('#palette')) return;
  const input = h('input', { type: 'text', id: 'palette-input', placeholder: 'Que voulez-vous faire ?', autocomplete: 'off' }), list = h('div', { class: 'list' });
  const d = h('dialog', { id: 'palette' }, input, list);
  let items = [], idx = 0;
  const norm = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const draw = () => {
    const q = norm(input.value).split(/\s+/).filter(Boolean);
    items = CMDS.filter((c) => !c.hidden && c.id !== 'palette' && q.every((w) => norm(tr(c.label)).includes(w)));
    idx = Math.min(idx, Math.max(0, items.length - 1));
    list.replaceChildren(...items.map((c, i) => h('button', { type: 'button', class: i === idx ? 'on' : '', onclick: () => { d.close(); run(c.id); } }, c.label, c.key ? h('kbd', { text: c.key }) : null)));
    if (!items.length) list.append(h('p', { class: 'empty', text: 'Aucune commande ne correspond.' }));
    list.children[idx]?.scrollIntoView({ block: 'nearest' });
  };
  input.addEventListener('input', () => { idx = 0; draw(); });
  d.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'ArrowDown') { idx = Math.min(items.length - 1, idx + 1); draw(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { idx = Math.max(0, idx - 1); draw(); e.preventDefault(); }
    else if (e.key === 'Enter' && items[idx]) { e.preventDefault(); const c = items[idx]; d.close(); run(c.id); }
  });
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  d.addEventListener('close', () => d.remove());
  document.body.append(d); d.showModal(); draw();
}

// ---------- Mise à jour de l'interface ----------
const SHAPES = ['ink', 'rect', 'ellipse', 'line', 'arrow'];
function updateProps() {
  const f = findAnnot(S.sel), type = f ? f.a.type : S.tool;
  const show = {
    color: [...SHAPES, 'text', 'edit'].includes(type), hl: ['highlight', 'area'].includes(type), width: SHAPES.includes(type), size: type === 'text' || type === 'edit',
    opacity: [...SHAPES, 'text', 'image'].includes(type), fill: ['rect', 'ellipse'].includes(type), del: !!f,
  };
  for (const g of $$('#props .pg')) g.hidden = !show[g.dataset.p];
  const HINT = { select: 'Cliquez sur une annotation pour la modifier, ou choisissez un outil ci-dessus.', note: 'Cliquez sur la page pour y épingler une note.', whiteout: 'Tracez un rectangle : la zone est recouverte de blanc (le contenu reste dans le fichier).',
    redact: 'Tracez un rectangle : le contenu sera définitivement supprimé à l\'enregistrement.', place: 'Cliquez sur la page pour placer l\'élément.', highlight: 'Sélectionnez du texte pour le surligner.', edittext: 'Cliquez sur une ligne de texte pour la réécrire. Entrée pour valider, Échap pour annuler la saisie en cours.', area: 'Tracez un rectangle pour surligner une zone.' };
  $('#props-hint').textContent = f ? '' : HINT[S.tool] || '';
  const st = f ? { ...S.style, ...f.a, hl: f.a.color } : S.style;
  $('#p-width').value = st.width ?? 2; $('#p-width-v').textContent = st.width ?? 2;
  $('#p-size').value = Math.round(st.size ?? 14); $('#p-opacity').value = st.opacity ?? 1; $('#p-fill').checked = !!st.fill;
  for (const b of $$('#sw-color button')) b.classList.toggle('on', b.dataset.c === st.color);
  for (const b of $$('#sw-hl button')) b.classList.toggle('on', b.dataset.c === st.hl);
}
function updateTools() {
  for (const b of $$('.tools [data-tool]')) b.classList.toggle('on', b.dataset.tool === S.tool);
  updateProps();
}
function updateZoom() {
  const sel = $('#zoomsel'), c = sel.querySelector('[value=custom]');
  if (S.zoomMode !== 'custom') { sel.value = S.zoomMode; return; }
  const exact = [...sel.options].find((o) => Math.abs(+o.value - S.scale) < 0.004);
  if (exact) sel.value = exact.value; else { c.hidden = false; c.textContent = Math.round(S.scale * 100) + ' %'; sel.value = 'custom'; }
}

function init() {
  initI18n();
  for (const b of $$('[data-icon]')) b.prepend(icon(b.dataset.icon));
  for (const b of $$('[data-icon-only]')) b.append(icon(b.dataset.iconOnly));
  for (const b of $$('button[aria-label]:not([title])')) b.title = b.getAttribute('aria-label');
  if (inHost) $('[data-cmd=print]').hidden = true;
  initViewer(); initAnnots(); initSidebar(); initMenus(); initClipboard();

  document.addEventListener('click', (e) => {
    const mb = e.target.closest('#menus [data-menu]'); if (mb) { if (menuBtn === mb) closeMenu(); else showMenu(mb); return; }
    const c = e.target.closest('[data-cmd]'); if (c) { closeMenu(); run(c.dataset.cmd); return; }
    const t = e.target.closest('.tools [data-tool]'); if (t) { tool(t.dataset.tool)(); return; }
    if (!e.target.closest('#menu')) closeMenu();
  });
  for (const t of $$('.tabs [data-tab]')) t.addEventListener('click', () => {
    for (const x of $$('.tabs [data-tab]')) x.classList.toggle('on', x === t);
    for (const p of $$('.panel')) p.classList.toggle('on', p.dataset.panel === t.dataset.tab);
  });

  // fichiers
  $('#file-open').addEventListener('change', (e) => { requestOpen(e.target.files); e.target.value = ''; });
  $('#file-open-new').addEventListener('change', (e) => { requestOpen(e.target.files, true); e.target.value = ''; });
  $('#file-compare').addEventListener('change', (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) compareWith(f); });
  $('#file-insert').addEventListener('change', (e) => { insertFiles([...e.target.files]); e.target.value = ''; });
  $('#file-image').addEventListener('change', async (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) placeImage(await fileToDataURL(f), 240).catch(() => toast('Image illisible.', 'error')); });
  let depth = 0; const dz = $('#dropzone'), hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  addEventListener('dragenter', (e) => { if (hasFiles(e)) { depth++; dz.hidden = false; } });
  addEventListener('dragleave', (e) => { if (hasFiles(e) && --depth <= 0) { depth = 0; dz.hidden = true; } });
  addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
  addEventListener('drop', (e) => { depth = 0; dz.hidden = true; if (!hasFiles(e)) return; e.preventDefault(); requestOpen(e.dataTransfer.files); });
  $('#thumbs').addEventListener('drop', () => { depth = 0; dz.hidden = true; }, true);

  // navigation, zoom, recherche
  $('#docname').addEventListener('change', (e) => { S.name = e.target.value.trim() || 'document.pdf'; S.saveHandle = null; document.title = S.name + ' · Folio'; renderTabs(); });   // nouveau nom : le prochain enregistrement redemandera l'emplacement
  $('#docname').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });
  $('#pageno').addEventListener('change', (e) => { const n = parseInt(e.target.value, 10); if (n >= 1) scrollToPage(n - 1); else e.target.value = currentPage() + 1; });
  $('#pageno').addEventListener('focus', (e) => e.target.select());
  $('#zoomsel').addEventListener('change', (e) => { const v = e.target.value; if (v.startsWith('fit')) fit(v); else setScale(+v); });
  let st = 0;
  $('#search').addEventListener('input', (e) => { clearTimeout(st); st = setTimeout(() => runSearch(e.target.value), 220); });
  $('#search').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); stepSearch(e.shiftKey ? -1 : 1); } else if (e.key === 'Escape') { e.target.value = ''; runSearch(''); e.target.blur(); } });

  // propriétés
  const sw = (box, colors, key) => {
    box.append(...colors.map((c) => h('button', { type: 'button', dataset: { c }, style: `background:${c}`, 'aria-label': 'Couleur ' + c, onclick: () => { applyStyle(key, c); updateProps(); } })));
    if (key === 'color') box.append(h('input', { type: 'color', id: 'p-color-custom', 'aria-label': 'Autre couleur', value: S.style.color, onchange: (e) => { applyStyle('color', e.target.value); updateProps(); } }));
  };
  sw($('#sw-color'), ['#17201c', '#d6336c', '#e8590c', '#2f9e44', '#1971c2', '#7048e8'], 'color');
  sw($('#sw-hl'), ['#ffe14d', '#8ce99a', '#74c0fc', '#ffa8a8', '#eebefa'], 'hl');
  $('#p-width').addEventListener('change', (e) => { applyStyle('width', +e.target.value); updateProps(); });
  $('#p-width').addEventListener('input', (e) => { $('#p-width-v').textContent = e.target.value; });
  $('#p-size').addEventListener('change', (e) => applyStyle('size', Math.min(144, Math.max(6, +e.target.value || 14))));
  $('#p-opacity').addEventListener('change', (e) => applyStyle('opacity', +e.target.value));
  $('#p-fill').addEventListener('change', (e) => applyStyle('fill', e.target.checked));

  on('tool', updateTools); on('selection', updateProps); on('zoom', updateZoom);
  on('history', () => { $('[data-cmd=undo]').disabled = !canUndo(); $('[data-cmd=redo]').disabled = !canRedo(); });
  on('page', (i) => { if (document.activeElement !== $('#pageno')) $('#pageno').value = S.pages.length ? i + 1 : 0; $('#pagetotal').textContent = '/ ' + S.pages.length; });
  on('search', () => { $('#search-count').textContent = search.query ? (search.hits.length ? `${search.cur + 1}/${search.hits.length}` : '0') : ''; });
  on('mode', () => { if (!document.body.classList.contains('organize')) requestAnimationFrame(() => { rebuild(); }); });
  on('structure', () => emit('page', currentPage()));

  // clavier
  addEventListener('keydown', (e) => {
    const typing = e.target.closest?.('input, textarea, select, [contenteditable]');
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    if (e.key === 'F6' && !mod && !e.altKey && tabs.length > 1) { e.preventDefault(); stepTab(e.shiftKey ? -1 : 1); return; }
    if (mod) {
      const map = e.shiftKey ? { o: 'open-new', s: 'save-as' } : { o: 'open', s: 'save', p: 'print', k: 'palette', f: 'search-focus' };
      if (map[k]) { e.preventDefault(); run(map[k]); return; }
      if (typing) return;
      if (e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); run(e.key === 'ArrowLeft' ? 'rotate-left' : 'rotate-right'); return; }
      if (k === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); } else if (k === 'y') { e.preventDefault(); redo(); }
      else if (k === 'd') { e.preventDefault(); duplicateSelected(); }
      else if (k === '=' || k === '+') { e.preventDefault(); zoomBy(1.2); } else if (k === '-') { e.preventDefault(); zoomBy(1 / 1.2); }
      else if (k === '0') { e.preventDefault(); fit('fit-width'); }
      else if (k === 'a' && document.body.classList.contains('organize')) { e.preventDefault(); S.selPages = new Set(S.pages.map((p) => p.id)); emit('page', currentPage()); }
      return;
    }
    if (typing || e.altKey) return;
    if (e.key === 'Delete' || e.key === 'Backspace') { if (deleteSelected()) e.preventDefault(); else if (document.body.classList.contains('organize') && S.selPages.size) deletePages(); return; }
    if (e.key === 'Escape') { closeMenu(); if (S.sel) select(null); else if (S.tool !== 'select') setTool('select'); else if (document.body.classList.contains('organize')) run('organize'); return; }
    if (e.key.startsWith('Arrow') && S.sel) { const d = e.shiftKey ? 10 : 1, v = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key]; if (nudge(...v)) e.preventDefault(); return; }
    const keys = { i: 'assistant', v: 't-select', e: 't-edit', h: 't-highlight', t: 't-text', n: 't-note', d: 't-ink', r: 't-rect', o: 't-ellipse', l: 't-line', a: 't-arrow', g: 'organize', '+': 'zoomin', '=': 'zoomin', '-': 'zoomout', '?': 'shortcuts' };
    if (keys[k]) { e.preventDefault(); run(keys[k]); }
  });
  addEventListener('beforeunload', (e) => { if (anyDirty() && !inHost) e.preventDefault(); });
  for (const ev of ['history', 'structure', 'annots-edited', 'text', 'zoom']) on(ev, scheduleSession);
  $('#pages').addEventListener('change', scheduleSession);
  let scrollT = 0; $('#viewer').addEventListener('scroll', () => { clearTimeout(scrollT); scrollT = setTimeout(scheduleSession, 1500); }, { passive: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveSession(); });
  addEventListener('pagehide', () => { saveSession(); });
  let wasDirty = false; on('history', () => { if (tabs.length > 1 && S.dirty !== wasDirty) renderTabs(); wasDirty = S.dirty; });

  updateTools(); emit('history');
  welcome = () => busy('Préparation', async () => {
    const r = await addSource(await makeSample(), tr('Bienvenue dans Folio.pdf'));
    S.pages = r.pages;
    await adopt(r.src, tr('Bienvenue dans Folio.pdf'), true);
  });
  // Fenêtres indépendantes : la fenêtre qui en ouvre une autre lui transmet le fichier à afficher.
  let receive = null;
  addEventListener('message', (e) => {
    if (e.origin !== location.origin || !e.data) return;
    const d = e.data;
    if (d.type === 'folio-hello' && sent.has(d.token)) { e.source.postMessage({ type: 'folio-file', file: sent.get(d.token) }, location.origin); sent.delete(d.token); }
    else if (d.type === 'folio-file' && e.source === window.opener && receive) { receive(d.file instanceof File ? d.file : null); receive = null; }
  });
  const token = /^#w-(\w+)$/.exec(location.hash)?.[1];
  if (token) history.replaceState(null, '', location.pathname + location.search);
  if (token && window.opener) {
    new Promise((res) => { receive = res; setTimeout(() => res(null), 3000); try { window.opener.postMessage({ type: 'folio-hello', token }, location.origin); } catch { res(null); } })
      .then((file) => (file ? openDocument([file]).then(() => { if (!S.pages.length) return welcome(); }) : welcome()));
  } else boot = restoreSession().catch((e) => { console.warn(e); return false; }).then((ok) => (ok && S.pages.length ? null : welcome()));
}
init();

// ---------- Application de bureau (installée depuis l'app Claude) ----------
function drawIcon() {
  const c = h('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#0f6b4f'; x.beginPath(); x.roundRect(8, 8, 240, 240, 54); x.fill();
  x.fillStyle = '#fbfcfb'; x.beginPath(); x.moveTo(74, 48); x.lineTo(150, 48); x.lineTo(186, 84); x.lineTo(186, 208); x.lineTo(74, 208); x.closePath(); x.fill();
  x.fillStyle = '#cfe3da'; x.beginPath(); x.moveTo(150, 48); x.lineTo(150, 84); x.lineTo(186, 84); x.closePath(); x.fill();
  x.fillStyle = '#ffe14d'; x.fillRect(74, 150, 112, 34);
  x.fillStyle = '#17201c'; x.fillRect(90, 104, 80, 7); x.fillRect(90, 124, 56, 7);
  return c.toDataURL('image/png');
}
let deskApi = null, deskState = 'loading', inApp = false;
let pwaPrompt = null;
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
// ---------- Mises à jour ----------
// L'application installée n'a pas de bouton « Actualiser » : Folio vérifie lui-même si une version plus récente est en ligne.
let lastCheck = 0;
async function checkUpdate(manual) {
  if (inHost) { if (manual) toast('Dans cette vue, la mise à jour se fait en rechargeant la page.'); return; }
  if (!manual && Date.now() - lastCheck < 120000) return;
  lastCheck = Date.now();
  let latest = null;
  try { const t = await (await fetch('sw.js', { cache: 'no-store' })).text(); latest = +(t.match(/folio-v(\d+)/) || [])[1] || null; } catch {}
  if (latest && latest > VERSION) {
    if ($('#update-bar')) return;
    document.body.prepend(h('div', { id: 'update-bar' }, h('span', { text: `Une nouvelle version de Folio est disponible (version ${latest}, vous utilisez la ${VERSION}).` }),
      h('button', { class: 'sm', type: 'button', id: 'update-now', text: 'Mettre à jour', onclick: applyUpdate }), h('button', { class: 'sm icon', type: 'button', 'aria-label': 'Plus tard', text: '×', onclick: () => $('#update-bar').remove() })));
  } else if (manual) toast(latest ? `Folio est à jour (version ${VERSION}).` : 'Impossible de vérifier : pas de connexion.', latest ? 'ok' : '');
}
async function applyUpdate() {
  if (anyDirty()) {
    const ok = await confirmBox('Mettre à jour Folio ?', 'La mise à jour recharge l\'application : les modifications non enregistrées des documents ouverts seront perdues. Enregistrez d\'abord si besoin.', 'Mettre à jour maintenant');
    if (!ok) return;
  }
  S.dirty = false; for (const t of tabs) t.dirty = false;
  try { const reg = await navigator.serviceWorker?.getRegistration(); await reg?.update(); } catch {}
  location.reload();
}
function initUpdates() {
  if (inHost) return;
  setTimeout(() => checkUpdate(false), 4000);
  addEventListener('focus', () => checkUpdate(false));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkUpdate(false); });
  setInterval(() => checkUpdate(false), 15 * 60000);
}

function initPwa() {
  if (inHost || !('serviceWorker' in navigator) || !(location.protocol === 'https:' || location.hostname === 'localhost')) return;
  navigator.serviceWorker.register('sw.js').catch(() => {});
  const btn = h('button', { class: 'ghost', id: 'btn-install-pwa', text: 'Installer', hidden: true, onclick: () => installApp() });
  $('#menubar .group.end').prepend(btn);
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); pwaPrompt = e; btn.hidden = false; });
  addEventListener('appinstalled', () => { pwaPrompt = null; btn.hidden = true; toast('Folio est installé sur cet appareil.', 'ok'); });
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (ios && !standalone()) btn.hidden = false;
  // fichiers PDF ouverts depuis le système (application installée)
  if ('launchQueue' in window) window.launchQueue.setConsumer(async (params) => {
    const files = await Promise.all((params.files || []).map((f) => f.getFile()));
    if (files.length) Promise.resolve(boot).then(() => setTimeout(() => requestOpen(files), 300));
  });
}
function installApp() {
  if (!inHost) {
    if (standalone()) { toast('Folio est déjà installé : vous êtes dans l\'application.'); return; }
    if (pwaPrompt) { pwaPrompt.prompt(); pwaPrompt.userChoice.finally(() => { pwaPrompt = null; }); return; }
    dialog({ title: 'Installer Folio', ok: 'Compris', cancel: null, body: h('div', { class: 'keys' },
      h('b', { text: 'iPhone, iPad' }), h('span', { text: 'Dans Safari : bouton Partager, puis « Sur l\'écran d\'accueil ».' }),
      h('b', { text: 'Chrome, Edge' }), h('span', { text: 'Icône d\'installation à droite de la barre d\'adresse, ou menu ⋮ puis « Installer Folio PDF ».' }),
      h('b', { text: 'Safari (Mac)' }), h('span', { text: 'Menu Fichier, puis « Ajouter au Dock ».' }),
      h('b', { text: 'Firefox' }), h('span', { text: 'L\'installation n\'y est pas proposée : utilisez Chrome, Edge ou Safari.' })) });
    return;
  }
  if (inApp) { toast('Vous êtes déjà dans l\'application installée.'); return; }
  const open = deskState === 'installed' && deskApi?.install?.open;
  if (open || deskState === 'available') {
    deskApi.install[open ? 'open' : 'request']().then((r) => { if (r === 'failed' || r === 'unavailable') toast('Claude n\'a pas pu installer l\'application (' + r + ').', 'error'); }, (e) => toast('Installation refusée : ' + (e?.message || e), 'error'));
    return;
  }
  const why = deskState === 'loading' ? 'La vérification est encore en cours, réessayez dans quelques secondes.'
    : deskState === 'none' ? 'Cette vue ne propose pas l\'installation : ouvrez Folio dans l\'application Claude pour ordinateur (Mac ou Windows), et vérifiez que les applications de bureau sont activées pour votre compte.'
    : deskState === 'installed' ? 'L\'application est déjà installée sur cet ordinateur : ouvrez-la depuis vos applications.'
    : 'L\'installation n\'est pas disponible ici (navigateur, mobile ou fenêtre détachée). Ouvrez Folio dans la fenêtre principale de l\'application Claude pour ordinateur.';
  dialog({ title: 'Installation sur le bureau', body: h('p', { text: why + ' (état : ' + deskState + ')' }), ok: 'Compris', cancel: null });
}
async function initDesktop() {
  let desktop = null;
  try { desktop = await window.claude?.use?.('desktop'); } catch {}
  deskApi = desktop;
  if (!desktop) { deskState = 'none'; return; }
  if (desktop.window && desktop.app?.dock) {   // fenêtre de l'application installée
    desktop.app.dock.setIcon(drawIcon()).catch(() => {});
    desktop.window.setOptions({ width: 1320, height: 880, minWidth: 760, minHeight: 520 }).catch(() => {});
    inApp = true; deskState = 'app';
    return;
  }
  const btn = h('button', { class: 'ghost', id: 'btn-install', hidden: true });
  $('#menubar .group.end').prepend(btn);
  const offer = (state) => {
    if (state === 'opened' || state === 'cancelled') return;
    deskState = state || 'unavailable';
    const open = state === 'installed' && desktop.install.open;
    if (!open && state !== 'available') { btn.hidden = true; return; }
    btn.hidden = false; btn.textContent = open ? 'Ouvrir l\'application' : 'Installer sur le bureau';
    btn.onclick = () => desktop.install[open ? 'open' : 'request']().then(offer, () => toast('Installation impossible depuis cette vue.', 'error'));
  };
  try { offer(await desktop.install?.state()); } catch { deskState = 'unavailable'; }
}
initDesktop();
initPwa();
initUpdates();
