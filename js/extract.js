// Extraction de données d'un document : parties, personnes, dates, montants, délais, références, identifiants, coordonnées.
// Relevé par règles (français et anglais), déterministe : chaque valeur renvoie à sa page et à sa phrase d'origine.

const MONTHS_FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MONTHS_EN = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const strip = (s) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
const pad = (n) => String(n).padStart(2, '0');
const iso = (y, m, d) => { y = +y; if (y < 100) y += y < 50 ? 2000 : 1900; m = +m; d = +d; return m >= 1 && m <= 12 && d >= 1 && d <= 31 && y >= 1900 && y <= 2100 ? `${y}-${pad(m)}-${pad(d)}` : null; };

// « 1 200,50 », « 5,000.00 », « 350 000 » → nombre
function toNumber(raw) {
  let s = raw.replace(/[\s  ]/g, '');
  const c = s.lastIndexOf(','), p = s.lastIndexOf('.');
  if (c >= 0 && p >= 0) s = c > p ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (c >= 0) s = /,\d{3}(,|$)/.test(s) && !/,\d{1,2}$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.');
  else if (p >= 0 && /^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : null;
}

const NUM = String.raw`\d{1,3}(?:[   .,]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?`;
const CUR = { '€': 'EUR', eur: 'EUR', euro: 'EUR', euros: 'EUR', '$': 'USD', usd: 'USD', dollar: 'USD', dollars: 'USD', '£': 'GBP', gbp: 'GBP', pounds: 'GBP', pound: 'GBP', livres: 'GBP', chf: 'CHF', francs: 'CHF' };
const CAPS = String.raw`[A-ZÀ-Ý0-9][A-ZÀ-Ý0-9&'’.\-]*`;
const NAME = String.raw`(?:[A-ZÀ-Ý][a-zà-ÿ]+(?:-[A-ZÀ-Ý][a-zà-ÿ]+)?|[A-ZÀ-Ý]{2,}(?:-[A-ZÀ-Ý]{2,})?)`;
const FORMS = 'SASU|SAS|SARL|EURL|SCI|SNC|SELARL|SCP|GIE|SA';
const WORDNUM = 'un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|onze|douze|quinze|vingt|trente|quarante|soixante|quatre-vingt-dix|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|twenty|thirty|sixty|ninety';

const orgKey = (v) => strip(v).replace(new RegExp(`^(?:${FORMS.toLowerCase()})\\s+`), '').replace(/\s+(sas|sarl|sa|ltd\.?|llc|inc\.?|gmbh|plc|limited)$/, '').trim();

export const CATEGORIES = ['Sociétés et organismes', 'Personnes', 'Dates', 'Montants', 'Pourcentages', 'Durées et délais', 'Références', 'Identifiants', 'Coordonnées'];

/**
 * passages : [{text, page}] → [{cat, value, norm, pages:[…], context}] dans l'ordre des catégories puis d'apparition.
 */
export function extractData(passages) {
  const found = new Map();
  const add = (cat, value, norm, page, text, at) => {
    value = value.replace(/\s+/g, ' ').replace(/[\s,;:.\-–]+$/, '').trim(); if (value.length < 2) return;
    const key = cat + '|' + String(norm ?? value).toLowerCase();
    let it = found.get(key);
    if (!it) {
      // contexte : la phrase (ou la portion de ligne) qui contient la valeur
      let a = Math.max(0, at - 90), b = Math.min(text.length, at + value.length + 90);
      const before = text.slice(a, at), cut = Math.max(before.lastIndexOf('. '), before.lastIndexOf(' | '), before.lastIndexOf('\n')); if (cut >= 0) a += cut + 2;
      let pre = '', post = '';
      if (cut < 0 && a > 0) { const sp = text.indexOf(' ', a); if (sp > 0 && sp < at) a = sp + 1; pre = '… '; }   // on ne coupe pas au milieu d'un mot
      const after = text.slice(at + value.length, b), end = after.search(/\. |\n| \| /); if (end >= 0) b = at + value.length + end + 1;
      else if (b < text.length) { const sp = text.lastIndexOf(' ', b); if (sp > at + value.length) b = sp; post = ' …'; }
      it = { cat, value, norm: norm ?? value, pages: [], context: pre + text.slice(a, b).replace(/\s+/g, ' ').trim() + post, order: found.size };
      found.set(key, it);
    }
    if (!it.pages.includes(page)) it.pages.push(page);
  };
  const each = (text, re, fn) => { for (const m of text.matchAll(re)) fn(m); };

  for (const { text: raw, page } of passages) {
    const text = raw.replace(/[  ]/g, ' ');

    // --- dates
    each(text, /\b(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4}|\d{2})\b/g, (m) => { const d = iso(m[3], m[2], m[1]); if (d) add('Dates', m[0], d, page, text, m.index); });
    each(text, new RegExp(String.raw`\b(1er|\d{1,2})\s+(${MONTHS_FR.join('|')}|fevrier|aout|decembre)\s+(\d{4})\b`, 'gi'), (m) => { const mi = MONTHS_FR.map(strip).indexOf(strip(m[2])) + 1, d = iso(m[3], mi, m[1] === '1er' ? 1 : m[1]); if (d) add('Dates', m[0], d, page, text, m.index); });
    each(text, new RegExp(String.raw`\b(${MONTHS_EN.join('|')})\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b`, 'gi'), (m) => { const d = iso(m[3], MONTHS_EN.indexOf(m[1].toLowerCase()) + 1, m[2]); if (d) add('Dates', m[0], d, page, text, m.index); });
    each(text, new RegExp(String.raw`\b(\d{1,2})(?:st|nd|rd|th)?\s+(${MONTHS_EN.join('|')})\s+(\d{4})\b`, 'gi'), (m) => { const d = iso(m[3], MONTHS_EN.indexOf(m[2].toLowerCase()) + 1, m[1]); if (d) add('Dates', m[0], d, page, text, m.index); });

    // --- montants (devise après ou avant le nombre), avec mention HT / TTC
    each(text, new RegExp(String.raw`(${NUM})\s?(?:\([^)]{2,70}\)\s?)?(€|euros?|EUR|\$|USD|dollars?|£|GBP|pounds?|livres|CHF|francs suisses)(?![A-Za-z])(\s*(?:HT|TTC|H\.T\.|T\.T\.C\.|hors taxes?|toutes taxes comprises|excluding tax|including tax))?`, 'gi'), (m) => {
      const n = toNumber(m[1]); if (n == null) return; const cur = CUR[m[2].toLowerCase().split(' ')[0]] || m[2].toUpperCase();
      add('Montants', m[0], `${n} ${cur}`, page, text, m.index);
    });
    each(text, new RegExp(String.raw`(€|\$|£|EUR|USD|GBP)\s?(${NUM})(?!\s?(?:€|euros?|EUR|%))`, 'g'), (m) => { const n = toNumber(m[2]); if (n != null) add('Montants', m[0], `${n} ${CUR[m[1].toLowerCase()] || m[1]}`, page, text, m.index); });

    // --- pourcentages
    each(text, /(\d+(?:[.,]\d+)?)\s?(?:%|pour cent|per cent|percent)/gi, (m) => add('Pourcentages', m[0], toNumber(m[1]) + ' %', page, text, m.index));

    // --- durées et délais
    each(text, new RegExp(String.raw`\b(\d{1,4}|${WORDNUM})\s*(?:\(\s*\d+\s*\)\s*)?(jours?(?:\s(?:ouvrés|ouvrables|calendaires|francs))?|semaines?|mois|ans|années?|heures?|days?|weeks?|months?|years?|hours?)\b`, 'gi'), (m) => {
      if (/^(an|ans)$/i.test(m[2]) && /^(un|une)$/i.test(m[1]) === false && +m[1] > 150) return;   // « 2026 ans » n'existe pas : c'était une année
      add('Durées et délais', m[0], strip(m[0]).replace(/\s*\(\s*\d+\s*\)\s*/, ' '), page, text, m.index);
    });

    // --- identifiants : SIREN / SIRET, IBAN
    each(text, /\b(\d{3}\s?\d{3}\s?\d{3}(?:\s?\d{5})?)\s*(R\.?C\.?S\.?(?:\s+(?:de\s+)?[A-ZÀ-Ý][A-Za-zÀ-ÿ\-]+)?)/g, (m) => add('Identifiants', `${m[1]} ${m[2]}`, m[1].replace(/\s/g, ''), page, text, m.index));
    each(text, /\b(?:R\.?C\.?S\.?(?:\s+(?:de\s+)?[A-ZÀ-Ý][A-Za-zÀ-ÿ\-]+)?|SIRE[NT]|immatriculée?\s+sous\s+le\s+numéro|numéro\s+RCS)\s*:?\s*(\d{3}\s?\d{3}\s?\d{3}(?:\s?\d{5})?)\b/gi, (m) => add('Identifiants', m[0], m[1].replace(/\s/g, ''), page, text, m.index));
    each(text, /\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){3,7}(?:\s?[A-Z0-9]{1,3})?\b/g, (m) => { if (m[0].replace(/\s/g, '').length >= 15) add('Identifiants', 'IBAN ' + m[0], m[0].replace(/\s/g, ''), page, text, m.index); });

    // --- références : numéro de sinistre, de police, de contrat, de dossier, de facture…
    each(text, /\b((?:N°|No\.?|Numéro|Réf(?:érence)?\.?|Votre référence|Notre référence|Référence à rappeler|Police|Contrat|Dossier|Sinistre|Facture|Devis|Commande|Reference|Ref\.?|Invoice|Policy|Claim|Order)(?:\s+(?:n°|no\.?|de sinistre|de police|de contrat|de dossier|de facture|de commande|number|à rappeler))?)\s*[:#]?\s*([A-Z0-9][A-Z0-9\/\-_.]{3,40})/gi, (m) => {
      const v = m[2].replace(/[.\-\/]+$/, ''); if (!/\d/.test(v) || /^\d{1,3}$/.test(v) || /^\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4}$/.test(v)) return;
      add('Références', `${m[1].replace(/\s+/g, ' ')} : ${v}`, v, page, text, m.index);
    });

    // --- coordonnées : adresses postales françaises, téléphones, courriels
    each(text, /\b(\d{1,4}(?:\s?(?:bis|ter))?,?\s+(?:rue|avenue|av\.|boulevard|bd|quai|place|chemin|impasse|allée|route|cours|passage|square|villa|voie)\s+[^,|\n]{3,60}?)[,\s|]+(\d{2}\s?\d{3})\s+([A-ZÀ-Ý][A-Za-zÀ-ÿ'’\-]+(?:[ \-][A-ZÀ-Ý][A-Za-zÀ-ÿ'’\-]+){0,3})/gi, (m) => add('Coordonnées', `${m[1]}, ${m[2].replace(/\s/g, '')} ${m[3]}`, strip(`${m[1]} ${m[2]}`).replace(/[\s,]/g, ''), page, text, m.index));
    each(text, /(?:\+33\s?|\b0)[1-9](?:[\s.\-]?\d{2}){4}\b/g, (m) => add('Coordonnées', m[0], m[0].replace(/[\s.\-]/g, ''), page, text, m.index));
    each(text, /\b[\w.+\-]+@[\w\-]+(?:\.[\w\-]+)+\b/g, (m) => add('Coordonnées', m[0], m[0].toLowerCase(), page, text, m.index));

    // --- sociétés et organismes
    each(text, new RegExp(String.raw`\b(?:[Ll]a |[Tt]he )?(?:[Ss]ociété|SOCIETE|SOCIÉTÉ|[Cc]ompany)\s+((?:${CAPS})(?:\s${CAPS}){0,5})`, 'g'), (m) => { const v = m[1].trim(); if (/[A-ZÀ-Ý]{2}/.test(v) && !/^(PAR|ANONYME|CIVILE|A|À)\b/.test(v)) add('Sociétés et organismes', v, orgKey(v), page, text, m.index); });
    each(text, new RegExp(String.raw`\b((?:${FORMS})\s+(?:${CAPS})(?:\s${CAPS}){0,4})`, 'g'), (m) => { if (/[A-ZÀ-Ý]{2}/.test(m[1].replace(/^\S+\s/, ''))) add('Sociétés et organismes', m[1], orgKey(m[1]), page, text, m.index); });
    each(text, /\b((?:[A-Z][A-Za-z0-9&'’.\-]*\s){1,5}(?:S\.A\.S\.?|S\.A\.R\.L\.?|SAS|SARL|Ltd\.?|LLC|Inc\.?|GmbH|PLC|Limited|Corp\.?))(?![A-Za-z])/g, (m) => add('Sociétés et organismes', m[1], strip(m[1]), page, text, m.index));

    // --- organismes introduits par leur rôle : « Votre Assureur : SMABTP », « Client : … »
    each(text, /\b((?:Votre |Notre |L[e'’]\s?)?(?:Assureur|Assuré|Assurée|Client|Cliente|Fournisseur|Entreprise|Maître d[’']ouvrage|Maître d[’']œuvre|Maître d[’']oeuvre|Bailleur|Preneur|Locataire|Vendeur|Acquéreur|Syndic|Expert|Insurer|Insured|Customer|Supplier|Landlord|Tenant|Buyer|Seller))\s*:\s*([A-ZÀ-Ý0-9][^|\n.;:]{1,60})/g, (m) => {
      const v = m[2].trim(); if (v.length < 2 || /^\d+$/.test(v)) return;
      add('Sociétés et organismes', `${v} (${m[1].replace(/^(Votre |Notre |L[e'’]\s?)/, '').toLowerCase()})`, orgKey(v), page, text, m.index);
    });

    // --- personnes (civilité suivie d'un nom)
    each(text, new RegExp(String.raw`\b(Monsieur|Madame|Mademoiselle|Maître|Me|M\.|Mme|MME|Mlle|Mr\.?|Mrs\.?|Ms\.?|Dr\.?)\s+(${NAME}(?:\s+${NAME}){0,3})`, 'g'), (m) => {
      if (/^(Le|La|Les|Et|Ou|De|Du|Des|Pour|Par|The|And|Of)$/.test(m[2].split(' ')[0])) return;
      add('Personnes', `${m[1]} ${m[2]}`, strip(m[2]), page, text, m.index);
    });
  }
  return [...found.values()].sort((a, b) => CATEGORIES.indexOf(a.cat) - CATEGORIES.indexOf(b.cat) || a.order - b.order);
}
