// Signature numérique du PDF avec un certificat (PKCS#7 détaché, SHA-256) — tout se fait localement.
// Le certificat (.p12 / .pfx) et sa clé privée ne quittent jamais l'appareil et ne sont pas conservés.
import { h } from './core.js';
import { tr, lang, locale } from './i18n.js';

const SIG_HEX = 44000;   // place réservée pour la signature et son horodatage (22 000 octets)

export const TSA_SERVICES = { sectigo: 'Sectigo', freetsa: 'FreeTSA', digicert: 'DigiCert' };   // services gratuits uniquement
// Le relais vit sur le déploiement Vercel ; les autres hébergements (GitHub Pages, version Claude) l'appellent à cette adresse.
const RELAY = 'https://folio-pdf-three.vercel.app/api/tsa';
export const defaultRelay = () => (/\.vercel\.app$|^localhost$/.test(location.hostname) ? new URL('../api/tsa', import.meta.url).href : RELAY);
let loading = null;
function forgeLib() {
  loading ??= new Promise((res, rej) => {
    if (window.forge) return res(window.forge);
    const s = h('script', { src: new URL('../vendor/forge.min.js', import.meta.url).href });
    s.onload = () => res(window.forge); s.onerror = () => { loading = null; rej(new Error('bibliothèque de signature introuvable')); };
    document.head.append(s);
  });
  return loading;
}
const toBin = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return s; };
const fromBin = (s) => { const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };

/** Ouvre un fichier .p12/.pfx. → {key, cert, chain, name, issuer, selfSigned, notAfter} ; lève une erreur lisible sinon. */
export async function openCertificate(bytes, password) {
  const forge = await forgeLib();
  let p12;
  try { p12 = forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(toBin(bytes)), false, password || ''); }
  catch (e) { throw new Error(/mac|password|Invalid/i.test(e.message) ? 'Mot de passe du certificat incorrect.' : 'Fichier de certificat illisible (attendu : .p12 ou .pfx).'); }
  const keyBags = [...(p12.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag })[forge.pki.oids.pkcs8ShroudedKeyBag] || []), ...(p12.getBags({ bagType: forge.pki.oids.keyBag })[forge.pki.oids.keyBag] || [])];
  const key = keyBags.find((b) => b.key)?.key;
  if (!key) throw new Error('Ce certificat ne contient pas de clé privée RSA utilisable (les clés à courbe elliptique ne sont pas prises en charge).');
  const certs = (p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] || []).map((b) => b.cert).filter(Boolean);
  // la bibliothèque lit les noms UTF-8 sans les décoder puis les ré-encode à l'écriture : sans cette correction,
  // un certificat au nom accentué serait altéré dans la signature et celle-ci rejetée
  for (const c of certs) for (const dn of [c.subject, c.issuer]) for (const a of dn.attributes) {
    if (a.valueTagClass === forge.asn1.Type.UTF8 && typeof a.value === 'string') { try { a.value = forge.util.decodeUtf8(a.value); } catch {} }
  }
  const cert = certs.find((c) => c.publicKey?.n && c.publicKey.n.compareTo(key.n) === 0);
  if (!cert) throw new Error('Aucun certificat ne correspond à la clé privée du fichier.');
  const attr = (c, n) => c.getField(n)?.value || '';
  return { forge, key, cert, chain: certs.filter((c) => c !== cert), name: attr(cert.subject, 'CN') || attr(cert.subject, 'O') || 'Signataire',
    issuer: attr(cert.issuer, 'CN') || attr(cert.issuer, 'O'), selfSigned: cert.isIssuer(cert), notAfter: cert.validity.notAfter, expired: cert.validity.notAfter < new Date() };
}

/** Crée un certificat auto-signé (RSA 2048, 3 ans) et le renvoie au format .p12 protégé par mot de passe. */
export async function createCertificate({ name, org, email, country, password }) {
  const forge = await forgeLib();
  const keys = await new Promise((res, rej) => forge.pki.rsa.generateKeyPair({ bits: 2048, workers: -1 }, (e, k) => (e ? rej(e) : res(k))));
  const cert = forge.pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = '00' + forge.util.bytesToHex(forge.random.getBytesSync(9));
  cert.validity.notBefore = new Date(Date.now() - 3600e3);
  cert.validity.notAfter = new Date(Date.now() + 3 * 365 * 86400e3);
  // noms avec accents ou ligatures (é, œ…) : encodés en UTF-8, sinon le fichier produit est illisible
  const utf8 = (n, value) => ({ name: n, value, valueTagClass: forge.asn1.Type.UTF8 });
  const attrs = [utf8('commonName', name)];
  if (org) attrs.push(utf8('organizationName', org));
  if (country) attrs.push({ name: 'countryName', value: country.toUpperCase().slice(0, 2) });
  if (email) attrs.push({ name: 'emailAddress', value: email });
  cert.setSubject(attrs); cert.setIssuer(attrs);
  cert.setExtensions([{ name: 'basicConstraints', cA: false }, { name: 'keyUsage', digitalSignature: true, nonRepudiation: true },
    { name: 'subjectKeyIdentifier' }, ...(email ? [{ name: 'subjectAltName', altNames: [{ type: 1, value: email }] }] : [])]);
  cert.sign(keys.privateKey, forge.md.sha256.create());
  const asn1 = forge.pkcs12.toPkcs12Asn1(keys.privateKey, [cert], password, { algorithm: '3des' });
  return fromBin(forge.asn1.toDer(asn1).getBytes());
}

/** Ajoute au document le champ de signature (avec sa mention visible si demandée) et la place réservée. */
export async function addPlaceholder(out, page, sign, PDFLib) {
  const { PDFArray, PDFNumber, PDFName, PDFHexString, PDFString, StandardFonts, rgb } = PDFLib;
  const ctx = out.context, c = sign.cert;
  const byteRange = PDFArray.withContext(ctx);
  byteRange.push(PDFNumber.of(0)); for (let i = 0; i < 3; i++) byteRange.push(PDFName.of('**********'));
  const dict = { Type: 'Sig', Filter: 'Adobe.PPKLite', SubFilter: 'adbe.pkcs7.detached', ByteRange: byteRange, Contents: PDFHexString.of('0'.repeat(SIG_HEX)),
    Name: PDFHexString.fromText(c.name), M: PDFString.fromDate(sign.date) };
  if (sign.reason) dict.Reason = PDFHexString.fromText(sign.reason);
  if (sign.location) dict.Location = PDFHexString.fromText(sign.location);
  const sigRef = ctx.register(ctx.obj(dict));

  let rect = [0, 0, 0, 0], ap = null;
  if (sign.visible) {
    const w = 214, hh = 50 + (sign.reason ? 12 : 0) + (sign.tsa ? 12 : 0), m = 28, { width: pw } = page.getSize();
    const x = sign.corner === 'right' ? Math.max(m, pw - w - m) : m;
    rect = [x, m, x + w, m + hh];
    const font = await out.embedFont(StandardFonts.Helvetica), bold = await out.embedFont(StandardFonts.HelveticaBold);
    const safe = (s, f) => { const set = new Set(f.getCharacterSet()); return [...s].map((ch) => (set.has(ch.codePointAt(0)) ? ch : '?')).join(''); };
    const fit = (s, f, size, max) => { s = safe(s, f); while (s.length > 4 && f.widthOfTextAtSize(s, size) > max) s = s.slice(0, -2); return s; };
    const day = sign.date.toLocaleDateString(locale()), hour = sign.date.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
    const lines = [['F1', 7, tr('Signé numériquement par'), font], ['F2', 10.5, c.name, bold],
      ['F1', 7, (lang === 'fr' ? 'Le ' + day + ' à ' + hour : day + ' at ' + hour) + (sign.location ? ' · ' + sign.location : ''), font]];
    if (sign.reason) lines.push(['F1', 7, tr('Motif : ' + sign.reason), font]);
    if (sign.tsa) lines.push(['F1', 7, tr('Horodatage certifié : ' + (TSA_SERVICES[sign.tsa.service] || sign.tsa.service)), font]);
    const o = PDFLib, ops = [o.pushGraphicsState(), o.setLineWidth(0.8), o.setStrokingColor(rgb(0.06, 0.42, 0.31)), o.setFillingColor(rgb(0.97, 0.99, 0.98)),
      o.rectangle(0.5, 0.5, w - 1, hh - 1), o.fillAndStroke(), o.setFillingColor(rgb(0.06, 0.42, 0.31)), o.rectangle(0.5, 0.5, 4, hh - 1), o.fill(),
      o.setFillingColor(rgb(0.09, 0.13, 0.11)), o.beginText(), o.moveText(12, hh - 4)];
    for (const [key, size, text, f] of lines) ops.push(o.setFontAndSize(key, size), o.moveText(0, -(size + 4.5)), o.showText(f.encodeText(fit(text, f, size, w - 20))));
    ops.push(o.endText(), o.popGraphicsState());
    ap = ctx.register(ctx.formXObject(ops, { BBox: [0, 0, w, hh], Resources: { Font: { F1: font.ref, F2: bold.ref } } }));
  }
  const form = out.getForm();
  const n = form.getFields().length + 1;
  const widget = { Type: 'Annot', Subtype: 'Widget', FT: 'Sig', Rect: rect, V: sigRef, T: PDFString.of('Signature' + n + '_' + Date.now().toString(36)), F: 132, P: page.ref };
  if (ap) widget.AP = { N: ap };
  const wRef = ctx.register(ctx.obj(widget));
  page.node.addAnnot(wRef);
  form.acroForm.addField(wRef);
  form.acroForm.dict.set(PDFName.of('SigFlags'), PDFNumber.of(3));
}

const find = (hay, needle, from = 0) => { outer: for (let i = from; i <= hay.length - needle.length; i++) { for (let j = 0; j < needle.length; j++) if (hay[i + j] !== needle[j]) continue outer; return i; } return -1; };
const enc = (s) => new TextEncoder().encode(s);

/** Calcule la signature sur les octets définitifs et l'inscrit dans la place réservée. */
// Horodatage RFC 3161 : on fait horodater l'empreinte de la signature par un tiers, puis on joint son jeton à la signature.
async function timestampToken(forge, signature, tsa) {
  const a = forge.asn1, md = forge.md.sha256.create(); md.update(signature);
  const req = a.create(a.Class.UNIVERSAL, a.Type.SEQUENCE, true, [
    a.create(a.Class.UNIVERSAL, a.Type.INTEGER, false, a.integerToDer(1).getBytes()),
    a.create(a.Class.UNIVERSAL, a.Type.SEQUENCE, true, [
      a.create(a.Class.UNIVERSAL, a.Type.SEQUENCE, true, [a.create(a.Class.UNIVERSAL, a.Type.OID, false, a.oidToDer(forge.pki.oids.sha256).getBytes()), a.create(a.Class.UNIVERSAL, a.Type.NULL, false, '')]),
      a.create(a.Class.UNIVERSAL, a.Type.OCTETSTRING, false, md.digest().getBytes())]),
    a.create(a.Class.UNIVERSAL, a.Type.INTEGER, false, forge.util.hexToBytes('00' + forge.util.bytesToHex(forge.random.getBytesSync(8)))),
    a.create(a.Class.UNIVERSAL, a.Type.BOOLEAN, false, String.fromCharCode(0xff))]);
  const url = new URL(tsa.relay || defaultRelay()); url.searchParams.set('tsa', tsa.service);
  let res;
  try { res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/timestamp-query' }, body: fromBin(a.toDer(req).getBytes()), signal: AbortSignal.timeout(25000) }); }
  catch { throw new Error('Horodatage impossible : le relais d\'horodatage est injoignable (' + url.host + ').'); }
  if (!res.ok) throw new Error('Horodatage impossible : ' + (res.status === 404 || res.status === 405 ? 'aucun relais d\'horodatage à cette adresse (' + url.host + url.pathname + ').' : 'le relais a répondu ' + res.status + '.'));
  let resp;
  try { resp = a.fromDer(toBin(new Uint8Array(await res.arrayBuffer()))); } catch { throw new Error('Horodatage impossible : réponse illisible.'); }
  const status = resp.value?.[0]?.value?.[0]?.value, token = resp.value?.[1];
  if (!token || !status || status.charCodeAt(status.length - 1) > 1) throw new Error('Horodatage refusé par le service.');
  return token;
}

export async function signBytes(bytes, sign) {
  const { forge, key, cert, chain } = sign.cert;
  const brAt = find(bytes, enc('/ByteRange'));
  const open = find(bytes, enc('['), brAt), close = find(bytes, enc(']'), open);
  const cStart = find(bytes, enc('<' + '0'.repeat(64)), close);            // « < » ouvrant de /Contents
  const cEnd = cStart + SIG_HEX + 2;
  if (brAt < 0 || cStart < 0 || bytes[cEnd - 1] !== 0x3e) throw new Error('place réservée de signature introuvable');
  const range = [0, cStart, cEnd, bytes.length - cEnd];
  const text = ' ' + range.join(' ') + ' ';
  if (text.length > close - open - 1) throw new Error('document trop volumineux pour la plage de signature');
  bytes.set(enc(text.padEnd(close - open - 1, ' ')), open + 1);

  const data = new Uint8Array(range[1] + range[3]);
  data.set(bytes.subarray(0, cStart), 0); data.set(bytes.subarray(cEnd), cStart);
  const p7 = forge.pkcs7.createSignedData();
  p7.content = forge.util.createBuffer(toBin(data));
  p7.addCertificate(cert); for (const c of chain) p7.addCertificate(c);
  p7.addSigner({ key, certificate: cert, digestAlgorithm: forge.pki.oids.sha256,
    authenticatedAttributes: [{ type: forge.pki.oids.contentType, value: forge.pki.oids.data }, { type: forge.pki.oids.signingTime, value: sign.date }, { type: forge.pki.oids.messageDigest }] });
  p7.sign({ detached: true });
  const p7asn = p7.toAsn1();
  if (sign.tsa) {
    const a = forge.asn1, token = await timestampToken(forge, p7.signers[0].signature, sign.tsa);
    const signed = p7asn.value[1].value[0].value, signerInfo = signed[signed.length - 1].value[0];
    signerInfo.value.push(a.create(a.Class.CONTEXT_SPECIFIC, 1, true, [a.create(a.Class.UNIVERSAL, a.Type.SEQUENCE, true, [
      a.create(a.Class.UNIVERSAL, a.Type.OID, false, a.oidToDer('1.2.840.113549.1.9.16.2.14').getBytes()), a.create(a.Class.UNIVERSAL, a.Type.SET, true, [token])])]));
  }
  const hex = forge.util.bytesToHex(forge.asn1.toDer(p7asn).getBytes());
  if (hex.length > SIG_HEX) throw new Error('chaîne de certificats trop longue pour la place réservée');
  bytes.set(enc(hex.padEnd(SIG_HEX, '0')), cStart + 1);
  return bytes;
}
