// Vercel serverless function: /api/summit-checkout
// The order form for DOTY Summit at the founding prices, on the page /summit-founding (23 Dec 2026).
// That page is for a dad who already owns 52 Saturday Mornings. He comes from an email, so nothing is ever charged in one click
// (Dirk, 23 Dec: a forwarded email must not be able to charge a saved card). Stripe's own form takes his card.
//   POST { offer: 'summit' | 'monthly' }   opens the form (Stripe embedded Checkout) and answers { clientSecret }.
//   GET  ?session_id=cs_...                tells the page he comes back to whether that form was paid: { status, offer }. No buyer details.
//                                        status is complete, open, expired, none (no such Summit form) or unknown (Stripe couldn't say).
// summit   $197 once, all 13 challenges of 2027.
// monthly  $47 today for the next challenge to start. The form saves the card, and when Stripe posts the paid order to
//          api/stripe-webhook.js, api/_summit-form.js starts the $47 plan on the start date after that one, as a one click yes does in api/oto.js.
//          It can't be a plain subscription form: Stripe's form would call the wait before the plan's first $47 a free trial.
// Needs in Vercel env: STRIPE_KEY (the restricted key, with Checkout Sessions set to Write).
import { OFFERS, nextCharge, C2, STEP } from './oto.js';

const FORM = ['summit', 'monthly'];
const SITES = ['https://doty.media', 'https://www.doty.media'];
// A Vercel preview shows the form on its own address, so we can look at it before it is live. Production only answers our own site.
const PREVIEW = /^https:\/\/[a-z0-9-]+\.vercel\.app$/;

// The words under the form's button. They are the page's own lines, with the dates worked out the way the charge is.
export function terms(which, nowS) {
  if (which === 'summit') return '$197 is one time and doesn’t renew.';
  const next = nextCharge(nowS);
  const day = new Date(next * 1000).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'America/Denver' });
  return `$47 today is for Challenge ${challenge(nowS)}. Your next $47 is on ${day}, then every four weeks. Cancel any time at doty.media/manage.`;
}
// The number of the challenge today's $47 pays for: the next one to start.
export function challenge(nowS) { return Math.round((nextCharge(nowS) - C2) / STEP) + 1; }

async function paid(req, res, key) {
  const sid = String((req.query && req.query.session_id) || '');
  if (!/^cs_[A-Za-z0-9_]+$/.test(sid)) return res.status(400).json({ status: 'unknown', offer: null });
  // 'none' means there is no such Summit form, so the page shows the offer. 'unknown' means Stripe couldn't tell us, and the page takes
  // Stripe's word that it sent him back paid.
  let s = null, gone = false;
  try {
    const r = await fetch(`https://api.stripe.com/v1/checkout/sessions/${sid}`, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(5000) });
    if (r.ok) s = await r.json(); else gone = r.status === 404;
  } catch (e) {}
  if (gone) return res.status(200).json({ status: 'none', offer: null });
  if (!s) return res.status(502).json({ status: 'unknown', offer: null });
  const offer = s.metadata && FORM.includes(s.metadata.summit_offer) ? s.metadata.summit_offer : null;
  if (!offer) return res.status(200).json({ status: 'none', offer: null });
  return res.status(200).json({ status: s.status === 'complete' && s.payment_status === 'paid' ? 'complete' : s.status === 'expired' ? 'expired' : 'open', offer });
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const key = process.env.STRIPE_KEY;
  if (req.method === 'GET') return key ? paid(req, res, key) : res.status(503).json({ status: 'unknown', offer: null });
  if (req.method !== 'POST') return res.status(405).end();
  const origin = req.headers.origin;
  const preview = process.env.VERCEL_ENV === 'preview' && PREVIEW.test(origin || '');
  if (origin && !SITES.includes(origin) && !preview) return res.status(403).end();
  if (!key) return res.status(503).json({ error: 'not-configured' });

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  const which = body && FORM.includes(body.offer) ? body.offer : null;
  if (!which) return res.status(400).json({ error: 'bad-offer' });
  const O = OFFERS[which];
  const now = Math.floor(Date.now() / 1000);
  const site = preview ? origin : 'https://doty.media';

  const p = new URLSearchParams();
  p.set('mode', 'payment');
  p.set('ui_mode', 'embedded');
  p.set('line_items[0][quantity]', '1');
  p.set('line_items[0][price_data][currency]', 'usd');
  p.set('line_items[0][price_data][unit_amount]', String(O.cents));
  p.set('line_items[0][price_data][product_data][name]', which === 'summit' ? 'DOTY Summit founding member' : 'DOTY Summit Challenge ' + challenge(now));
  p.set('custom_text[submit][message]', terms(which, now));
  p.set('customer_creation', 'always');
  // The $47 plan is charged on the saved card from the next start date on, so the form asks for that and says so.
  if (O.price) p.set('payment_intent_data[setup_future_usage]', 'off_session');
  p.set('payment_intent_data[description]', O.name);
  p.set('payment_intent_data[metadata][doty_sku]', O.sku);
  // The note that tells api/stripe-webhook.js, api/oto.js and this file's GET what this order is.
  p.set('metadata[summit_offer]', which);
  // The buyer's Meta browser details ride on the order, as in api/checkout.js, so the server Purchase can carry them.
  const ck = {};
  String(req.headers.cookie || '').split(';').forEach((c) => { const i = c.indexOf('='); if (i > 0) ck[c.slice(0, i).trim()] = c.slice(i + 1).trim(); });
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  const ua = String(req.headers['user-agent'] || '');
  if (/^fb\.\d\.\d+\.[\w.-]+$/.test(ck._fbp || '')) p.set('metadata[fbp]', ck._fbp.slice(0, 200));
  if (/^fb\.\d\.\d+\.[\w.-]+$/.test(ck._fbc || '')) p.set('metadata[fbc]', ck._fbc.slice(0, 500));
  if (ip) p.set('metadata[ip]', ip.slice(0, 64));
  if (ua) p.set('metadata[ua]', ua.slice(0, 500));
  p.set('return_url', `${site}/summit-founding?done=${which}&session_id={CHECKOUT_SESSION_ID}`);

  let r, j = null;
  try {
    r = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        'Stripe-Version': '2024-06-20', // pinned, as in api/checkout.js: on this version the embedded form is ui_mode "embedded"
      },
      body: p.toString(),
    });
    j = await r.json();
  } catch (e) {
    return res.status(502).json({ error: 'stripe-unreachable' });
  }
  if (!r.ok || !j || !j.client_secret) {
    console.error('summit form failed to open', r.status, j && j.error ? j.error.type : null, j && j.error ? j.error.code || null : null);
    return res.status(502).json({ error: 'stripe', type: j && j.error ? j.error.type : null, code: j && j.error ? (j.error.code || null) : null });
  }
  return res.status(200).json({ clientSecret: j.client_secret });
}
