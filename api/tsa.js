// Relais d'horodatage (RFC 3161) pour Folio PDF.
// Les services d'horodatage n'acceptent pas les appels venant d'un navigateur ; ce relais transmet la requête
// telle quelle et renvoie la réponse. Il ne reçoit qu'une empreinte (32 octets), jamais le document.
// Déploiement : importer ce dépôt dans Vercel — la fonction est alors servie à l'adresse /api/tsa.
const UPSTREAM = {
  sectigo: 'https://timestamp.sectigo.com',
  freetsa: 'https://freetsa.org/tsr',
  digicert: 'http://timestamp.digicert.com',
};

async function readBody(req) {
  if (Buffer.isBuffer(req.body)) return req.body;
  const chunks = []; let size = 0;
  for await (const c of req) { size += c.length; if (size > 8192) throw new Error('too large'); chunks.push(c); }
  return Buffer.concat(chunks);
}

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Max-Age', '86400');
  res.setHeader('Cache-Control', 'no-store');
  const fail = (code, msg) => { res.statusCode = code; res.setHeader('Content-Type', 'text/plain; charset=utf-8'); res.end(msg); };
  if (req.method === 'OPTIONS') { res.statusCode = 204; return res.end(); }
  if (req.method !== 'POST') return fail(405, 'POST attendu');

  const name = new URL(req.url, 'http://relais').searchParams.get('tsa') || 'sectigo';
  // service personnalisé (par exemple un prestataire qualifié) : variables d'environnement TSA_URL et, si besoin, TSA_AUTH (identifiant:motdepasse)
  const target = name === 'custom' ? process.env.TSA_URL : UPSTREAM[name];
  if (!target) return fail(400, 'service d\'horodatage inconnu');

  let body;
  try { body = await readBody(req); } catch { return fail(413, 'requête trop volumineuse'); }
  if (body.length < 30 || body.length > 4096 || body[0] !== 0x30) return fail(400, 'requête d\'horodatage invalide');

  const headers = { 'Content-Type': 'application/timestamp-query' };
  if (name === 'custom' && process.env.TSA_AUTH) headers.Authorization = 'Basic ' + Buffer.from(process.env.TSA_AUTH).toString('base64');
  try {
    const r = await fetch(target, { method: 'POST', headers, body, signal: AbortSignal.timeout(15000) });
    const buf = Buffer.from(await r.arrayBuffer());
    if (!r.ok || buf[0] !== 0x30) return fail(502, 'le service d\'horodatage a répondu ' + r.status);
    res.statusCode = 200; res.setHeader('Content-Type', 'application/timestamp-reply'); res.end(buf);
  } catch (e) { fail(504, 'service d\'horodatage injoignable'); }
};
