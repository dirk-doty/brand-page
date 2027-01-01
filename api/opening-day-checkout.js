// Vercel serverless function: /api/opening-day-checkout
// The order form for Opening Day on its own page, /opening-day (1 Jan 2027). Built the way api/summit-checkout.js is: Stripe's own form takes the card,
// and nothing is charged until he pays on it.
//   POST { pay: 'full' | 'plan' }   opens the form (Stripe embedded Checkout) and answers { clientSecret }.
//                                   409 { error: 'plan-full' } when the 5 payment spots are taken.
//   GET  ?session_id=cs_...         tells the page he comes back to whether that form was paid: { status, pay, start, next }. No buyer details.
//                                   status is complete, open, expired, none (no such Opening Day form) or unknown (Stripe couldn't say).
// full  $1,995 once.
// plan  $495 today, then $495 four more times, three weeks apart. The form takes the first and saves the card. When Stripe posts the paid order to
//       api/stripe-webhook.js, api/_opening-day.js starts a plan for the other four, and that plan stops itself after its fourth charge.
//       It can't be a plain subscription form: it would have no end, and the page promises five payments.
// Needs in Vercel env: STRIPE_KEY (the restricted key, with Checkout Sessions set to Write).
// OPENING_DAY_TICK=1 in Vercel env adds a box he has to tick ("All sales are final"). It is OFF until Dirk has seen how it looks on the live form
// (his rule, 21 Dec 2026: no new box, field or step on a checkout without his OK). Stripe only shows the box when the account has a Terms of Service
// address in its settings. If Stripe refuses the box, the form opens without it.
import { WAYS, PAY, PLAN_SPOTS, planDates } from './_opening-day.js';

const SITES = ['https://doty.media', 'https://www.doty.media'];
// A Vercel preview shows the form on its own address, so we can look at it before it is live. Production only answers our own site.
const PREVIEW = /^https:\/\/[a-z0-9-]+\.vercel\.app$/;
const DENVER = 'America/Denver';
const FIRST = Date.UTC(2027, 0, 18, 7) / 1000; // Monday, January 18, 2027, midnight in Denver: the first group's first day

const dayOf = (s) => new Date(s * 1000).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: DENVER });
const list = (a) => (a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0] || '');

// The words under the form's button. The dates are worked out the way the charges are, from the second the form opened.
export function terms(which, nowS) {
  if (which === 'full') return 'One payment of $1,995. All sales are final.';
  return `This is payment 1 of 5. The next four are $495 each, on ${list(planDates(nowS).map(dayOf))}. That’s $2,475 in all. All sales are final.`;
}

// The Monday his 90 days start. The first group starts Monday, January 18. A dad who joins after that starts the Monday after he joins.
export function startDay(createdS) {
  if (createdS >= FIRST) {
    const [m, d, y] = new Date(createdS * 1000).toLocaleDateString('en-US', { timeZone: DENVER }).split('/').map(Number);
    const noon = new Date(Date.UTC(y, m - 1, d, 12));
    noon.setUTCDate(noon.getUTCDate() + (((8 - noon.getUTCDay()) % 7) || 7));
    return noon.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
  }
  return new Date(FIRST * 1000).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: DENVER });
}

async function paid(req, res, key) {
  const sid = String((req.query && req.query.session_id) || '');
  if (!/^cs_[A-Za-z0-9_]+$/.test(sid)) return res.status(400).json({ status: 'unknown', pay: null });
  // 'none' means there is no such Opening Day form, so the page shows the offer. 'unknown' means Stripe couldn't tell us, and the page takes
  // Stripe's word that it sent him back paid.
  let s = null, gone = false;
  try {
    const r = await fetch(`https://api.stripe.com/v1/checkout/sessions/${sid}`, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(5000) });
    if (r.ok) s = await r.json(); else gone = r.status === 404;
  } catch (e) {}
  if (gone) return res.status(200).json({ status: 'none', pay: null });
  if (!s) return res.status(502).json({ status: 'unknown', pay: null });
  const pay = s.metadata && WAYS.includes(s.metadata.opening_day) ? s.metadata.opening_day : null;
  if (!pay) return res.status(200).json({ status: 'none', pay: null });
  const status = s.status === 'complete' && s.payment_status === 'paid' ? 'complete' : s.status === 'expired' ? 'expired' : 'open';
  return res.status(200).json({ status, pay, start: startDay(s.created), next: pay === 'plan' ? planDates(s.created).map(dayOf) : [] });
}

// How many dads are on the 5 payment plan. Every plan ever started counts, finished ones too. If our key may not look, or Stripe is slow,
// we let him through: a missed count is better than a dad who can't pay.
async function planTaken(key) {
  try {
    const r = await fetch(`https://api.stripe.com/v1/subscriptions?price=${PAY.plan.plan}&status=all&limit=100`, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(4000) });
    if (!r.ok) return 0;
    const j = await r.json();
    return ((j && j.data) || []).filter((x) => x.status !== 'incomplete_expired').length;
  } catch (e) { return 0; }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const key = process.env.STRIPE_KEY;
  if (req.method === 'GET') return key ? paid(req, res, key) : res.status(503).json({ status: 'unknown', pay: null });
  if (req.method !== 'POST') return res.status(405).end();
  const origin = req.headers.origin;
  const preview = process.env.VERCEL_ENV === 'preview' && PREVIEW.test(origin || '');
  if (origin && !SITES.includes(origin) && !preview) return res.status(403).end();
  if (!key) return res.status(503).json({ error: 'not-configured' });

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  const which = body && WAYS.includes(body.pay) ? body.pay : null;
  if (!which) return res.status(400).json({ error: 'bad-pay' });
  const O = PAY[which];
  if (which === 'plan' && (await planTaken(key)) >= PLAN_SPOTS) return res.status(409).json({ error: 'plan-full' });
  const now = Math.floor(Date.now() / 1000);
  const site = preview ? origin : 'https://doty.media';

  const p = new URLSearchParams();
  p.set('mode', 'payment');
  p.set('ui_mode', 'embedded');
  p.set('line_items[0][quantity]', '1');
  p.set('line_items[0][price_data][currency]', 'usd');
  p.set('line_items[0][price_data][unit_amount]', String(O.cents));
  p.set('line_items[0][price_data][product_data][name]', O.line);
  p.set('custom_text[submit][message]', terms(which, now));
  p.set('customer_creation', 'always');
  // The other four payments are charged on the saved card, so the form asks for that and says so.
  if (which === 'plan') p.set('payment_intent_data[setup_future_usage]', 'off_session');
  p.set('payment_intent_data[description]', O.name);
  p.set('payment_intent_data[metadata][doty_sku]', O.sku);
  // The note that tells api/stripe-webhook.js and this file's GET what this order is.
  p.set('metadata[opening_day]', which);
  // The buyer's Meta browser details ride on the order, as in api/checkout.js, so the server Purchase can carry them.
  const ck = {};
  String(req.headers.cookie || '').split(';').forEach((c) => { const i = c.indexOf('='); if (i > 0) ck[c.slice(0, i).trim()] = c.slice(i + 1).trim(); });
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  const ua = String(req.headers['user-agent'] || '');
  if (/^fb\.\d\.\d+\.[\w.-]+$/.test(ck._fbp || '')) p.set('metadata[fbp]', ck._fbp.slice(0, 200));
  if (/^fb\.\d\.\d+\.[\w.-]+$/.test(ck._fbc || '')) p.set('metadata[fbc]', ck._fbc.slice(0, 500));
  if (ip) p.set('metadata[ip]', ip.slice(0, 64));
  if (ua) p.set('metadata[ua]', ua.slice(0, 500));
  p.set('return_url', `${site}/opening-day?done=${which}&session_id={CHECKOUT_SESSION_ID}`);

  const open = async (form) => {
    try {
      const r = await fetch('https://api.stripe.com/v1/checkout/sessions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/x-www-form-urlencoded',
          'Stripe-Version': '2024-06-20', // pinned, as in api/checkout.js: on this version the embedded form is ui_mode "embedded"
        },
        body: form.toString(),
      });
      return { r, j: await r.json() };
    } catch (e) { return null; }
  };

  // The box he ticks, when it is switched on. Stripe refuses it on an account with no Terms of Service address, so a refused form opens again without it.
  let tick = process.env.OPENING_DAY_TICK === '1';
  let got = null;
  if (tick) {
    const withBox = new URLSearchParams(p);
    withBox.set('consent_collection[terms_of_service]', 'required');
    withBox.set('custom_text[terms_of_service_acceptance][message]', 'I agree to the [Terms](https://doty.media/terms). All sales are final.');
    got = await open(withBox);
    if (got && !got.r.ok && got.r.status === 400) { console.error('opening day form: Stripe refused the tick box', got.j && got.j.error ? got.j.error.code || got.j.error.type : null); tick = false; got = null; }
  }
  if (!got) got = await open(p);
  if (!got) return res.status(502).json({ error: 'stripe-unreachable' });
  const { r, j } = got;
  if (!r.ok || !j || !j.client_secret) {
    console.error('opening day form failed to open', r.status, j && j.error ? j.error.type : null, j && j.error ? j.error.code || null : null);
    return res.status(502).json({ error: 'stripe', type: j && j.error ? j.error.type : null, code: j && j.error ? (j.error.code || null) : null });
  }
  return res.status(200).json({ clientSecret: j.client_secret });
}
