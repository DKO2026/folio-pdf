// Assistant d'analyse : résumé du document ouvert et réponses à des questions, en français et en anglais.
// Deux moteurs : une analyse rapide par extraction (instantanée, partout), et une IA open source exécutée
// sur l'appareil via WebGPU (modèle téléchargé une fois, aucun envoi du document).
import { S, $, h, on, toast, inHost, saveFile, baseName } from './core.js';
import { _test as conv, tableToXlsx } from './convert.js';
import { extractData, CATEGORIES } from './extract.js';
import { scrollToPage } from './viewer.js';
import { tr, lang as uiLang } from './i18n.js';

// ---------- Texte du document ----------
let cache = null;
const invalidate = () => { cache = null; };

async function passages() {
  if (cache) return cache;
  const pages = await conv.analyze();
  const out = [], headings = [];
  if (pages) for (const pg of pages) {
    let head = '';
    for (const b of pg.blocks) {
      if (b.type === 'heading') { head = b.text; headings.push({ text: b.text, page: pg.n, level: b.level }); continue; }
      const text = b.type === 'table' ? b.rows.map((r) => r.filter(Boolean).join(' | ')).join('\n') : b.text;
      if (!text || text.trim().length < 3) continue;
      // les longs paragraphes sont découpés en morceaux d'environ 700 caractères, à la phrase près
      const parts = []; let cur = '';
      for (const s of b.type === 'table' ? [text] : sentences(text)) { if (cur && cur.length + s.length > 700) { parts.push(cur); cur = ''; } cur += (cur ? ' ' : '') + s; }
      if (cur) parts.push(cur);
      for (const t of parts) out.push({ text: t, page: pg.n, head, kind: b.type });
      head = '';
    }
  }
  const full = out.map((p) => p.text).join(' ');
  const doc = { list: out, headings, chars: full.length, words: full.split(/\s+/).filter(Boolean).length, lang: detectLang(full.slice(0, 20000)) };
  if (out.length) cache = doc;   // un document sans texte n'est jamais mémorisé : il peut en recevoir par OCR
  return doc;
}

// découpage sur la ponctuation suivie d'un espace : un point interne (courriel, « DTU 40.21 », « 1.5 ») ne coupe pas la phrase et rien n'est perdu
const sentences = (t) => t.split(/(?<=[.!?…])\s+/).map((s) => s.trim()).filter(Boolean);

const STOP_FR = 'a à au aux avec ce ces cet cette dans de des du elle elles en et est été être eu il ils je la le les leur leurs lui ma mais me mes moi mon ne nos notre nous on ont ou où par pas pour qu que qui sa se ses si son sont sur ta te tes toi ton tu un une vos votre vous y d l j n s c m t plus moins très tout tous toute toutes comme ainsi donc car ni cela ceci celui celle ceux aussi alors entre sous sans vers chez dont peut fait faire été avoir sera ont avait étaient soit afin lors selon'.split(' ');
const STOP_EN = 'a an and are as at be been but by for from had has have he her his i if in into is it its of on or our she so than that the their them then there these they this to was we were what when which who will with would you your not no can could should may might do does did about over under between after before also such any all each more most other some only own same too very'.split(' ');
const STOP = new Set([...STOP_FR, ...STOP_EN]);
const fold = (s) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
function tokens(s) {
  const out = [];
  for (let w of fold(s).split(/[^a-z0-9]+/)) {
    if (w.length < 2 || STOP.has(w)) continue;
    // racine approximative : « responsable » et « responsabilité », « désordre » et « désordres » doivent se rejoindre
    if (w.length > 6 && !/\d/.test(w)) w = w.slice(0, 6); else if (w.length > 4) w = w.replace(/(es|s|x)$/, '');
    out.push(w);
  }
  return out;
}
export function detectLang(text) {
  const ws = fold(text).split(/[^a-z]+/); let fr = 0, en = 0; const F = new Set(STOP_FR.map(fold)), E = new Set(STOP_EN);
  for (const w of ws) { if (F.has(w)) fr++; if (E.has(w)) en++; }
  return en > fr * 1.15 ? 'en' : 'fr';
}

// ---------- Analyse rapide (extraction) ----------
function keySentences(doc, k) {
  const tf = new Map(); const sents = [];
  doc.list.forEach((p, pi) => { if (p.kind === 'table') return; for (const s of sentences(p.text)) if (s.length >= 40 && s.length <= 420) sents.push({ text: s, page: p.page, afterHead: !!p.head, pi }); });
  for (const s of sents) { s.tok = [...new Set(tokens(s.text))]; for (const w of s.tok) tf.set(w, (tf.get(w) || 0) + 1); }
  sents.forEach((s, i) => {
    let sc = 0; for (const w of s.tok) { const f = tf.get(w); if (f > 1) sc += Math.log(1 + f); }
    s.score = (sc / Math.pow(Math.max(6, s.tok.length), 0.55)) * (i < sents.length * 0.15 ? 1.25 : 1) * (s.afterHead ? 1.15 : 1) * (/\d/.test(s.text) ? 1.08 : 1);
    s.i = i;
  });
  const picked = [];
  for (const s of [...sents].sort((a, b) => b.score - a.score)) {
    if (picked.length >= k) break;
    const set = new Set(s.tok);
    if (picked.some((q) => { let c = 0; for (const w of q.tok) if (set.has(w)) c++; return c / Math.max(1, Math.min(q.tok.length, s.tok.length)) > 0.55; })) continue;
    picked.push(s);
  }
  return picked.sort((a, b) => a.i - b.i);
}

function rank(doc, question, limit = 6) {
  const q = [...new Set(tokens(question))]; if (!q.length) return [];
  const N = doc.list.length, df = new Map(), toks = doc.list.map((p) => tokens(p.text + ' ' + p.head));
  for (const t of toks) for (const w of new Set(t)) df.set(w, (df.get(w) || 0) + 1);
  const avg = toks.reduce((s, t) => s + t.length, 0) / Math.max(1, N), phrase = fold(question).replace(/[^a-z0-9 ]+/g, ' ').trim();
  const scored = doc.list.map((p, i) => {
    const t = toks[i]; let sc = 0, hit = 0;
    for (const w of q) { const f = t.filter((x) => x === w).length; if (!f) continue; hit++; const idf = Math.log(1 + (N - (df.get(w) || 0) + 0.5) / ((df.get(w) || 0) + 0.5)); sc += (idf * f * 2.4) / (f + 1.4 * (0.25 + 0.75 * t.length / avg)); }
    if (hit > 1) sc *= 1 + 0.25 * (hit / q.length);
    if (phrase.length > 8 && fold(p.text).includes(phrase)) sc *= 1.6;
    return { p, sc, hit };
  }).filter((x) => x.sc > 0).sort((a, b) => b.sc - a.sc);
  return scored.slice(0, limit);
}
function bestSentence(text, question) {
  const q = new Set(tokens(question)); let best = null, bs = 0;
  for (const s of sentences(text)) { const t = tokens(s); let c = 0; for (const w of new Set(t)) if (q.has(w)) c++; const sc = c / Math.pow(Math.max(5, t.length), 0.3); if (sc > bs) { bs = sc; best = s; } }
  return best;
}

const T = {
  fr: { noText: 'Ce document ne contient pas de texte exploitable. S\'il est scanné, lancez d\'abord « OCR » dans la barre d\'outils.', sum: 'Résumé par extraction', sumIntro: (d) => `Document de ${d.pages} page${d.pages > 1 ? 's' : ''}, environ ${d.words.toLocaleString('fr-FR')} mots. Phrases les plus représentatives, dans l'ordre du texte :`, plan: 'Plan détecté', none: 'Je n\'ai trouvé aucun passage correspondant à cette question dans le document. Essayez avec d\'autres mots, ceux employés dans le texte.', best: 'Passage le plus pertinent', others: 'Autres passages liés', quick: 'Analyse rapide : ces réponses sont des extraits du document, sans reformulation.' },
  en: { noText: 'This document has no usable text. If it is a scan, run "OCR" from the toolbar first.', sum: 'Extractive summary', sumIntro: (d) => `${d.pages}-page document, about ${d.words.toLocaleString('en-US')} words. Most representative sentences, in reading order:`, plan: 'Detected outline', none: 'I found no passage matching this question in the document. Try other words, the ones used in the text.', best: 'Most relevant passage', others: 'Other related passages', quick: 'Quick analysis: these answers are excerpts from the document, not rewritten.' },
};

async function quickSummary(lang) {
  const doc = await passages(); const L = T[lang || doc.lang];
  if (!doc.list.length) return L.noText;
  const pts = keySentences(doc, Math.max(4, Math.min(8, Math.round(doc.words / 220))));
  let out = `**${L.sum}**\n${L.sumIntro({ pages: S.pages.length, words: doc.words })}\n` + pts.map((s) => `- ${s.text} [p. ${s.page}]`).join('\n');
  const heads = doc.headings.filter((x) => x.level <= 2).slice(0, 10);
  if (heads.length > 1) out += `\n\n**${L.plan}**\n` + heads.map((x) => `- ${x.text} [p. ${x.page}]`).join('\n');
  return out;
}
async function quickAnswer(question, lang) {
  const doc = await passages(); const L = T[lang || detectQ(question, doc.lang)];
  if (!doc.list.length) return L.noText;
  const top = rank(doc, question, 3);
  if (!top.length) return L.none;
  const first = top[0].p, s = bestSentence(first.text, question);
  let out = `**${L.best}** [p. ${first.page}]\n` + (s && s.length < first.text.length * 0.8 ? `« ${s} »\n\n${first.text}` : first.text);
  if (top.length > 1) out += `\n\n**${L.others}**\n` + top.slice(1).map((x) => `- ${x.p.text.length > 260 ? x.p.text.slice(0, 260) + '…' : x.p.text} [p. ${x.p.page}]`).join('\n');
  return out;
}
// langue d'une question courte : indices lexicaux, sinon langue du document
function detectQ(q, fallback) {
  const f = ' ' + fold(q) + ' ';
  if (/ (what|who|when|where|which|how|why|does|is|are|the|of) /.test(f) && !/ (le|la|les|des|est|quel|quelle|que|qui|comment|pourquoi|du) /.test(f)) return 'en';
  if (/ (le|la|les|des|est|quel|quelle|quels|que|qui|comment|pourquoi|combien|du|une|un) /.test(f)) return 'fr';
  return fallback;
}

// ---------- IA locale (WebLLM, WebGPU) ----------
export const MODELS = {
  quick: { label: 'Analyse rapide, instantanée (sans IA)' },
  'Qwen2.5-0.5B-Instruct': { label: 'IA locale très légère : Qwen2.5 0.5B (≈ 400 Mo, qualité limitée)', size: '400 Mo', budget: 3600 },
  'Qwen2.5-1.5B-Instruct': { label: 'IA locale : Qwen2.5 1.5B (≈ 1 Go)', size: '1 Go', budget: 6000 },
  'Phi-3.5-mini-instruct': { label: 'IA locale plus précise : Phi-3.5 mini (≈ 2,3 Go)', size: '2,3 Go', budget: 8200 },
};
let engine = null, engineKey = null, webllm = null, worker = null;
const ORDER = ['Phi-3.5-mini-instruct', 'Qwen2.5-1.5B-Instruct', 'Qwen2.5-0.5B-Instruct', 'quick'];   // du plus exigeant au plus léger
const shortName = (key) => (key === 'quick' ? MODELS.quick.label : MODELS[key].label.split(':').pop().trim());

// Arrête le modèle en cours et libère la carte graphique. Ne peut pas rester bloqué : on coupe le fil d'exécution.
function dropEngine() {
  try { worker?.terminate(); } catch {}
  worker = null; engine = null; engineKey = null;
}

async function loadModel(key, onProgress) {
  if (engine && engineKey === key) return engine;
  if (!navigator.gpu) throw new Error('Ce navigateur ne prend pas en charge WebGPU, nécessaire à l\'IA locale. Utilisez Chrome ou Edge récent sur ordinateur, ou restez sur l\'analyse rapide.');
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('Aucune carte graphique utilisable n\'a été trouvée pour l\'IA locale. Restez sur l\'analyse rapide.');
  webllm ??= await import('../vendor/web-llm.js');
  dropEngine();
  const f16 = adapter.features.has('shader-f16'), v = MODELS[key]?.variant;
  const id = key + (v ? (f16 ? v.f16 : v.f32) : f16 ? '-q4f16_1-MLC' : '-q4f32_1-MLC');
  worker = new Worker(new URL('./llm-worker.js', import.meta.url), { type: 'module' });
  const mine = worker;
  const crashed = new Promise((_, rej) => { mine.onerror = (e) => { const err = new Error(e.message || 'device was lost'); rej(err); abortNow?.(err); }; });
  crashed.catch(() => {});
  const eng = await Promise.race([webllm.CreateWebWorkerMLCEngine(mine, id, { initProgressCallback: (r) => onProgress?.(r.progress || 0, r.text || '') }), crashed]);
  if (worker !== mine) throw new Error('chargement interrompu');
  engine = eng; engineKey = key;
  return engine;
}

const SYS = {
  fr: 'Tu es un assistant d\'analyse de documents. Tu réponds uniquement à partir des extraits fournis, sans rien inventer. Si l\'information ne figure pas dans les extraits, dis-le clairement. Indique les pages concernées sous la forme [p. N]. Réponds en français, de façon concise.',
  en: 'You are a document analysis assistant. Answer only from the excerpts provided, never invent anything. If the information is not in the excerpts, say so clearly. Cite the relevant pages as [p. N]. Answer in English, concisely.',
};
const BUDGET = 8200;   // caractères d'extraits envoyés au modèle (fenêtre de 4 096 jetons)

async function llmContextForSummary(doc, BUDGET) {
  if (doc.chars <= BUDGET) return doc.list.map((p) => `[p. ${p.page}] ${p.head ? p.head + ' — ' : ''}${p.text}`).join('\n');
  // document long : on garde les titres et les phrases les plus représentatives, dans l'ordre
  const pts = keySentences(doc, 60); let out = '', used = 0;
  for (const s of pts) { const line = `[p. ${s.page}] ${s.text}\n`; if (used + line.length > BUDGET) break; out += line; used += line.length; }
  return out;
}

let abortNow = null;                                   // rejette l'attente en cours (arrêt demandé ou fil d'exécution tombé)
const guarded = (p) => { const a = new Promise((_, rej) => { abortNow = rej; }); a.catch(() => {}); return Promise.race([p, a]); };
async function* generate(messages) {
  const stream = await guarded(engine.chat.completions.create({ messages, stream: true, temperature: 0.2, max_tokens: 600 }));
  const it = stream[Symbol.asyncIterator]();
  for (;;) {
    const r = await guarded(it.next());
    if (r.done) break;
    const t = r.value.choices?.[0]?.delta?.content; if (t) yield t;
  }
}

for (const ev of ['structure', 'doc', 'annots-edited', 'text']) on(ev, invalidate);

// ---------- Interface ----------
let panel = null, busyNow = false, stopFlag = false;
const pref = (k, v) => { try { if (v === undefined) return localStorage.getItem('folio.ai.' + k); localStorage.setItem('folio.ai.' + k, v); } catch {} return null; };

function render(el, text) {
  el.replaceChildren();
  let ul = null;
  const inline = (parent, s) => {
    for (const part of s.split(/(\*\*[^*]+\*\*|\[p\.\s?\d+\])/g)) {
      if (!part) continue;
      const b = part.match(/^\*\*([^*]+)\*\*$/), pg = part.match(/^\[p\.\s?(\d+)\]$/);
      if (b) parent.append(h('strong', { text: b[1] }));
      else if (pg) parent.append(h('button', { class: 'pgchip', type: 'button', text: 'p. ' + pg[1], title: tr('Aller à la page ' + pg[1]), onclick: () => { scrollToPage(+pg[1] - 1); if (innerWidth < 760) toggle(false); } }));
      else parent.append(part);
    }
  };
  for (const line of text.split('\n')) {
    const li = line.match(/^\s*(?:[-•*]|\d+[.)])\s+(.*)$/);
    if (li) { if (!ul) { ul = h('ul'); el.append(ul); } const item = h('li'); inline(item, li[1]); ul.append(item); continue; }
    ul = null;
    if (!line.trim()) continue;
    const p = h('p'); inline(p, line.replace(/^#+\s*/, '')); el.append(p);
  }
}
function addMsg(who, text) {
  const body = h('div', { class: 'ai-body' }), m = h('div', { class: 'ai-msg ' + who }, body);
  if (who === 'user') body.textContent = text; else render(body, text);
  const log = $('#ai-log'); log.append(m); log.scrollTop = log.scrollHeight;
  return body;
}

let lastExtract = null;
const pageChip = (n) => h('button', { class: 'pgchip', type: 'button', text: 'p. ' + n, title: tr('Aller à la page ' + n), onclick: () => { scrollToPage(n - 1); if (innerWidth < 760) toggle(false); } });

function exportExtract() {
  if (!lastExtract?.length) return;
  const rows = lastExtract.map((it) => {
    let value = it.norm, unit = '';
    if (it.cat === 'Montants') { const [n, cur] = String(it.norm).split(' '); value = +n; unit = cur; }
    else if (it.cat === 'Pourcentages') { value = parseFloat(it.norm); unit = '%'; }
    else if (it.cat !== 'Dates') value = '';
    return [tr(it.cat), it.value, value, unit, it.pages.join(', '), it.context];
  });
  saveFile(tableToXlsx(tr('Données'), ['Catégorie', 'Valeur', 'Valeur normalisée', 'Unité', 'Pages', 'Contexte'].map((t) => tr(t)), rows), `${baseName()}-${uiLang === 'fr' ? 'données' : 'data'}.xlsx`);
}

async function extractNow() {
  if (busyNow || !S.pages.length) return;
  addMsg('user', tr('Extraire les données'));
  const out = addMsg('bot', '…'), doc = await passages();
  if (!doc.list.length) { render(out, T[uiLang].noText); return; }
  // les titres sont relus avec le paragraphe qu'ils introduisent : ils portent souvent une date ou une référence
  lastExtract = extractData(doc.list.map((p) => ({ text: (p.head ? p.head + '. ' : '') + p.text, page: p.page })));
  out.replaceChildren();
  if (!lastExtract.length) { render(out, tr('Aucune donnée structurée (date, montant, référence, nom…) n\'a été relevée dans ce document.')); return; }
  out.append(h('p', null, h('strong', { text: tr(`${lastExtract.length} éléments relevés dans le document`) }), ' ', tr('Relevé automatique : vérifiez les valeurs importantes dans le texte.')));
  for (const cat of CATEGORIES) {
    const items = lastExtract.filter((it) => it.cat === cat); if (!items.length) continue;
    const box = h('div', { class: 'ex-cat' }, h('div', { class: 'ex-head' }, h('b', { text: tr(cat) }), h('span', { class: 'count', text: items.length })));
    for (const it of items.slice(0, 15)) box.append(h('div', { class: 'ex-row' }, h('div', null, h('strong', { text: it.value }), ...it.pages.slice(0, 4).map(pageChip)),
      it.context && it.context !== it.value ? h('small', { text: it.context.length > 170 ? it.context.slice(0, 170) + '…' : it.context }) : null));
    if (items.length > 15) box.append(h('small', { class: 'ex-more', text: tr(`${items.length - 15} autres dans l'export Excel`) }));
    out.append(box);
  }
  out.append(h('div', { class: 'ex-actions' }, h('button', { class: 'primary sm', type: 'button', id: 'ex-xlsx', text: tr('Exporter vers Excel'), onclick: exportExtract }),
    h('button', { class: 'ghost sm', type: 'button', id: 'ex-fiche', text: tr('Rédiger une fiche de synthèse'), onclick: () => ask('fiche') })));
  const log = $('#ai-log'); log.scrollTop = log.scrollHeight;
}

async function ask(kind, question) {
  if (busyNow) return;
  const model = $('#ai-model').value, langSel = $('#ai-lang').value;
  if (!S.pages.length) return;
  if (kind === 'fiche' && !lastExtract?.length) return;
  if (kind === 'fiche' && model === 'quick') { addMsg('bot', tr('La fiche de synthèse est rédigée par une IA locale : choisissez-en une dans le menu du haut de ce panneau, puis cliquez de nouveau. Le relevé ci-dessus, lui, ne dépend d\'aucune IA.')); return; }
  let ticker = 0;
  busyNow = true; stopFlag = false; $('#ai-send').disabled = $('#ai-sum').disabled = true;
  addMsg('user', kind === 'fiche' ? tr('Rédiger une fiche de synthèse') : kind === 'sum' ? (langSel === 'en' || (langSel === 'auto' && uiLang === 'en') ? 'Summarise this document' : 'Résumer ce document') : question);
  const out = addMsg('bot', '…');
  try {
    const doc = await passages();
    const lang = langSel !== 'auto' ? langSel : kind === 'qa' ? detectQ(question, doc.lang) : doc.lang;
    if (model === 'quick' || !doc.list.length) {
      render(out, kind === 'sum' ? await quickSummary(lang) : await quickAnswer(question, lang));
    } else {
      const status = $('#ai-status');
      $('#ai-stop').hidden = false;
      await guarded(loadModel(model, (f, t) => { status.hidden = false; status.textContent = f < 1 ? `Chargement du modèle : ${Math.round(f * 100)} %` + (/cache/i.test(t) ? ' (depuis le cache)' : ' (téléchargement unique)') : 'Modèle prêt.'; }));
      status.textContent = 'Modèle prêt : ' + shortName(model); $('#ai-stop').hidden = false;
      const BUDGET = MODELS[model].budget || 6000;
      let ctx, user;
      if (kind === 'fiche') {
        // la fiche s'appuie sur le relevé (fiable) et sur le début du document (nature, objet)
        ctx = ''; for (const it of lastExtract) { const line = `- ${it.cat} : ${it.value} [p. ${it.pages[0]}] — ${it.context.slice(0, 140)}\n`; if (ctx.length + line.length > BUDGET * 0.6) break; ctx += line; }
        const intro = doc.list.slice(0, 6).map((p) => `[p. ${p.page}] ${p.head ? p.head + ' — ' : ''}${p.text}`).join('\n').slice(0, BUDGET * 0.3);
        user = lang === 'en' ? `Beginning of the document "${S.name}":\n${intro}\n\nData extracted from the whole document:\n${ctx}\nWrite a short fact sheet with these headings: Nature of the document, Parties and their role, Purpose, Main amounts, Key dates and deadlines. Use only the elements above.`
          : `Début du document « ${S.name} » :\n${intro}\n\nDonnées relevées dans l'ensemble du document :\n${ctx}\nRédige une fiche de synthèse courte avec ces rubriques : Nature du document, Parties et leur rôle, Objet, Montants principaux, Dates et échéances clés. N'utilise que les éléments ci-dessus.`;
      } else if (kind === 'sum') {
        ctx = await llmContextForSummary(doc, BUDGET);
        user = lang === 'en' ? `Excerpts from the document "${S.name}" (${S.pages.length} pages):\n\n${ctx}\n\nWrite a structured summary: one overall sentence, then 4 to 6 key points as a bulleted list, each with its page.`
          : `Extraits du document « ${S.name} » (${S.pages.length} pages) :\n\n${ctx}\n\nRédige un résumé structuré : une phrase d'ensemble, puis 4 à 6 points clés sous forme de liste à puces, chacun avec sa page.`;
      } else {
        const top = rank(doc, question, 12); let used = 0; ctx = '';
        for (const x of top) { const line = `[p. ${x.p.page}] ${x.p.head ? x.p.head + ' — ' : ''}${x.p.text}\n`; if (used + line.length > BUDGET * 0.8) break; ctx += line; used += line.length; }
        if (!ctx) ctx = doc.list.slice(0, 8).map((p) => `[p. ${p.page}] ${p.text}`).join('\n').slice(0, BUDGET * 0.6);
        user = lang === 'en' ? `Excerpts from the document:\n\n${ctx}\n\nQuestion: ${question}` : `Extraits du document :\n\n${ctx}\n\nQuestion : ${question}`;
      }
      let acc = ''; const t0 = Date.now(), wait = (sec) => tr(`Le modèle lit le document… ${sec} s`);
      status.hidden = false; status.textContent = `Le modèle lit le document… 0 s`; render(out, wait(0));
      ticker = setInterval(() => {
        if (acc) return;
        const sec = Math.round((Date.now() - t0) / 1000);
        status.textContent = `Le modèle lit le document… ${sec} s`;
        render(out, wait(sec) + (sec >= 20 ? '\n\n' + tr('C\'est normal sur un ordinateur sans carte graphique dédiée. Pour aller plus vite : choisissez un modèle plus léger, ou l\'analyse rapide, qui est instantanée.') : ''));
      }, 1000);
      let n = 0;
      for await (const t of generate([{ role: 'system', content: SYS[lang] }, { role: 'user', content: user }])) {
        acc += t; n++; status.textContent = 'Rédaction en cours…';
        render(out, acc); const log = $('#ai-log'); log.scrollTop = log.scrollHeight;
        if (stopFlag) { try { engine.interruptGenerate(); } catch {} break; }
      }
      const total = Math.round((Date.now() - t0) / 1000);
      status.textContent = `Modèle prêt : ${shortName(model)} · dernière réponse en ${total} s`;
      if (!acc.trim()) render(out, lang === 'en' ? 'The model returned no answer.' : 'Le modèle n\'a renvoyé aucune réponse.');
    }
  } catch (e) {
    if (stopFlag) {   // arrêt demandé par l'utilisateur : ce n'est pas une erreur
      dropEngine(); $('#ai-status').hidden = true;
      const t = out.textContent.trim(); if (!t || t === '…' || /^(Le modèle lit|The model is reading)/.test(t)) render(out, tr('Demande arrêtée.'));
      return;
    }
    console.error(e);
    const msg = String(e?.message || e);
    const why = /device was lost|GPUBuffer|Instance reference|out of memory|disposed/i.test(msg) ? 'La carte graphique de cet appareil n\'a pas tenu la charge (mémoire insuffisante ou pilote instable). Essayez un modèle plus léger, fermez d\'autres onglets, ou utilisez l\'analyse rapide.'
      : /fetch|network|load/i.test(msg) ? 'Le modèle n\'a pas pu être téléchargé : vérifiez votre connexion, puis réessayez.' : msg;
    dropEngine();   // on repart d'un état propre : le modèle suivant sera chargé à neuf
    // on propose directement le modèle plus léger suivant, déjà sélectionné : il suffit de relancer la demande
    const gpu = /device was lost|GPUBuffer|Instance reference|out of memory|disposed|WebGPU|carte graphique/i.test(msg), sel = $('#ai-model');
    const next = gpu ? ORDER[ORDER.indexOf(model) + 1] : null;
    let hint = tr('L\'analyse rapide reste disponible dans le menu du haut de ce panneau.');
    if (next && sel.querySelector(`[value="${next}"]`)) {
      sel.value = next; sel.dispatchEvent(new Event('change'));
      hint = tr('J\'ai sélectionné à la place :') + ' ' + tr(shortName(next)) + '. ' + tr('Relancez votre demande.');
    }
    const status = $('#ai-status'); status.hidden = true;
    render(out, tr('**Impossible d\'utiliser l\'IA locale.**') + ' ' + tr(why) + '\n\n' + hint);
  } finally { clearInterval(ticker); busyNow = false; $('#ai-send').disabled = $('#ai-sum').disabled = false; $('#ai-stop').hidden = true; }
}

export function toggle(force) {
  build();
  const show = force ?? panel.hidden;
  panel.hidden = !show; document.body.classList.toggle('with-assistant', show);
  if (show) setTimeout(() => $('#ai-q').focus(), 50);
}

function build() {
  if (panel) return;
  const model = h('select', { id: 'ai-model', 'aria-label': 'Moteur d\'analyse' }, Object.entries(MODELS).filter(([k]) => k === 'quick' || !inHost).map(([k, m]) => h('option', { value: k, text: m.label })));
  const saved = pref('model'); if (saved && model.querySelector(`[value="${saved}"]`)) model.value = saved;
  const lang = h('select', { id: 'ai-lang', 'aria-label': 'Langue des réponses' }, h('option', { value: 'auto', text: 'Langue : automatique' }), h('option', { value: 'fr', text: 'Français' }), h('option', { value: 'en', text: 'English' }));
  const note = h('p', { class: 'ai-note', id: 'ai-note' });
  const setNote = () => {
    const v = model.value; pref('model', v);
    note.textContent = v === 'quick' ? 'Extraits du document choisis par calcul : instantané, fonctionne partout, sans reformulation.'
      : `Modèle open source exécuté sur votre appareil : le document n'est envoyé nulle part. Premier usage : téléchargement d'environ ${MODELS[v].size}, conservé ensuite. Demande un ordinateur récent avec Chrome ou Edge. Une IA peut se tromper : vérifiez les points importants dans le texte.`;
  };
  model.addEventListener('change', setNote);
  model.addEventListener('change', () => {
    const st = $('#ai-status'), v = model.value;
    if (v === 'quick' || !st) { if (st) st.hidden = true; return; }
    st.hidden = false;
    st.textContent = engine && engineKey === v ? 'Modèle prêt : ' + shortName(v) : 'Ce modèle sera chargé à la prochaine demande.';
  });
  const q = h('textarea', { id: 'ai-q', rows: '2', placeholder: 'Posez une question sur le document…', 'aria-label': 'Question' });
  const send = h('button', { class: 'primary', id: 'ai-send', type: 'button', text: 'Demander', onclick: () => { const v = q.value.trim(); if (v) { q.value = ''; ask('qa', v); } } });
  q.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send.click(); } });
  panel = h('aside', { id: 'assistant', hidden: true },
    h('div', { class: 'ai-head' }, h('strong', { text: 'Assistant' }), h('span', { class: 'grow' }), h('button', { class: 'icon sm', type: 'button', 'aria-label': 'Fermer l\'assistant', text: '×', onclick: () => toggle(false) })),
    h('div', { class: 'ai-conf' }, model, lang, note, h('p', { class: 'ai-note', id: 'ai-status', hidden: true })),
    h('div', { id: 'ai-log', 'aria-live': 'polite', 'data-empty': tr('Demandez un résumé du document ouvert, ou posez une question précise : l\'assistant répond à partir du texte et indique les pages.') }),
    h('div', { class: 'ai-input' },
      h('div', { class: 'ai-actions' }, h('button', { class: 'ghost sm', id: 'ai-sum', type: 'button', text: 'Résumer', title: 'Résumer le document', onclick: () => ask('sum') }), h('button', { class: 'ghost sm', id: 'ai-extract', type: 'button', text: 'Extraire les données', title: 'Relever les parties, dates, montants, références…', onclick: extractNow }), h('button', { class: 'ghost sm', id: 'ai-stop', type: 'button', text: 'Arrêter', hidden: true, onclick: () => { stopFlag = true; try { engine?.interruptGenerate(); } catch {} setTimeout(() => { if (busyNow && stopFlag) abortNow?.(new Error('arrêt')); }, 2500); } }),
        h('span', { class: 'grow' }), h('button', { class: 'sm', type: 'button', text: 'Effacer', onclick: () => $('#ai-log').replaceChildren() })),
      h('div', { class: 'ai-row' }, q, send)));
  $('#main').append(panel);
  setNote();
  on('doc', () => { $('#ai-log')?.replaceChildren(); lastExtract = null; });
}
export const _test = { passages, quickSummary, quickAnswer, rank, detectQ, extractNow, fail: (m) => abortNow?.(new Error(m)) };
