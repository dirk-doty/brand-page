// Vercel serverless function: POST /api/join
// The Join Free box at the bottom of the home page (21 Dec 2026), in place of Formspree.
//
//   { email, consent, terms_effective, privacy_effective }
//     -> Kit: active subscriber, tagged home-page-signup, with what he agreed to and when on his record (signup_consent).
//        Nothing is emailed from here. A buyer or a Dad Score dad who joins keeps his name, his tags and his state.
//     -> Attio: the person, on the Dads list as a Lead from the home page. A dad already on the list keeps his stage and source.
//
// The box says "You're in" only when this answers 200. If Kit fails we answer an error, so he sees "Please try again"
// and no signup is lost quietly. Safe to send twice: the subscriber, the tag and the Attio entry are found, never doubled.
//
// A dad who unsubscribed before stays unsubscribed: Kit won't email him until he confirms from his own inbox. We answer
// active: false and the box asks him to write to howdy@. To bring him back, add him to a Kit form (Newsletter site,
// 10144460). Kit then emails him a link to confirm.
//
// Needs KIT_API_KEY. ATTIO_API_KEY is optional: without it Attio is skipped and Kit still works.

import { toAttio } from './_attio.js';

const TAG = 27679769;           // home-page-signup
const SITES = ['https://doty.media', 'https://www.doty.media'];
const KIT_WAIT = 6000;          // ms for one Kit call
const ATTIO_WAIT = 5000;        // ms for Attio in all. He never waits longer than this on our contact list.

function ok(email) { return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim()) && email.length < 200; }

async function kit(key, method, path, body) {
  try {
    const r = await fetch('https://api.kit.com/v4' + path, {
      method, headers: { 'Content-Type': 'application/json', 'X-Kit-Api-Key': key }, body: JSON.stringify(body), signal: AbortSignal.timeout(KIT_WAIT),
    });
    let json = null;
    try { json = await r.json(); } catch (e) { /* no body */ }
    return { status: r.status, json };
  } catch (e) {
    return { status: 599, json: null };
  }
}

async function readBody(req) {
  let b = req.body;
  if (b === undefined) {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    b = Buffer.concat(chunks).toString('utf8');
  }
  if (Buffer.isBuffer(b)) b = b.toString('utf8');
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { return {}; } }
  return b || {};
}

// One line for his Kit record. The words and the dates come from the page he had open, the time is ours.
function consentLine(body) {
  const clean = (v, max) => (typeof v === 'string' ? v.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max) : '');
  return `${new Date().toISOString()}, doty.media home page: "${clean(body.consent, 400)}" Terms of Use ${clean(body.terms_effective, 10)}, Privacy Policy ${clean(body.privacy_effective, 10)}`;
}

async function contactList(key, person) {
  let timer;
  const late = new Promise((done) => { timer = setTimeout(() => done({ person: 599 }), ATTIO_WAIT); });
  const out = await Promise.race([toAttio(key, person), late]);
  clearTimeout(timer);
  return out;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).end();
  const origin = req.headers.origin;
  if (origin && !SITES.includes(origin) && !/^https:\/\/brand-page-[a-z0-9-]+\.vercel\.app$/.test(origin)) return res.status(403).end();

  const body = await readBody(req);
  if (body._gotcha) return res.status(200).json({ ok: true }); // the hidden field only a bot fills in
  const email = ok(body.email) ? body.email.trim().toLowerCase() : null;
  if (!email) return res.status(400).json({ error: 'email' });

  const kitKey = process.env.KIT_API_KEY;
  if (!kitKey) {
    console.error('join: KIT_API_KEY is missing');
    return res.status(500).json({ error: 'setup' });
  }

  const fields = { signup_consent: consentLine(body) };
  const made = await kit(kitKey, 'POST', '/subscribers', { email_address: email, state: 'active', fields });
  const dad = made.json && made.json.subscriber;
  const out = { subscriber: made.status, kit_id: dad && dad.id, state: dad && dad.state };
  if (!dad || !dad.id) {
    console.error('join: Kit did not take the signup', JSON.stringify(out));
    return res.status(502).json({ error: 'kit' });
  }

  const attioKey = process.env.ATTIO_API_KEY;
  const [tag, saved, attio] = await Promise.all([
    kit(kitKey, 'POST', `/tags/${TAG}/subscribers`, { email_address: email }),
    // The create call does not rewrite fields on someone who already exists, so set them by id when they aren't there yet.
    (dad.fields && dad.fields.signup_consent === fields.signup_consent) ? null : kit(kitKey, 'PUT', `/subscribers/${dad.id}`, { fields }),
    attioKey ? contactList(attioKey, { email, source: 'Home page', values: { kit_id: String(dad.id) } }) : null,
  ]);
  out.tag = tag.status;
  if (saved) out.fields = saved.status;
  if (attio) out.attio = attio;
  if ([out.tag, out.fields, attio && attio.person, attio && attio.entry].some((c) => typeof c === 'number' && c >= 300)) console.error('join: a call failed', JSON.stringify(out));
  const active = dad.state === 'active';
  if (!active) console.warn('join: signed up again but Kit has him as not active', JSON.stringify(out));

  // Without the tag he would sit in Kit where no one looks, so that counts as a failure too.
  if (out.tag >= 300) return res.status(502).json({ error: 'kit' });
  return res.status(200).json(active ? { ok: true } : { ok: true, active: false });
}
