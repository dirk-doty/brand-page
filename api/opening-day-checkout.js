// Vercel serverless function: /api/opening-day-checkout
// The order form for Opening Day on its own page, /opening-day (1 Jan 2027). Built the way api/summit-checkout.js is: Stripe's own form takes the card,
// and nothing is charged until he pays on it.
//   POST { pay: 'full' | 'plan' }   opens the form (Stripe embedded Checkout) and answers { clientSecret }.
//                                   409 { error: 'plan-full' } when the 5 payment spots are taken, or the crew has started.
//                                   503 { error: 'plan-not-ready' } while the plan's price is not made in Stripe (see api/_opening-day.js).
//   GET  ?session_id=cs_...         tells the page he comes back to whether that form was paid: { status, pay, start, call, next }. No buyer details.
//                                   status is complete, open, expired, none (no such Opening Day form) or unknown (Stripe couldn't say).
// full  $1,995 once.
// plan  $495 today, then $495 on January 21, February 4, February 18 and March 4. The form takes the first and saves the card. When Stripe posts the
//       paid order to api/stripe-webhook.js, api/_opening-day.js starts a plan for the other four, and that plan stops itself after its fourth charge.
//       It can't be a plain subscription form: it would have no end, and the page promises five payments.
// Needs in Vercel env: STRIPE_KEY (the restricted key, with Checkout Sessions set to Write), and OPENING_DAY_PLAN_PRICE for the 5 payment plan.
// THE BOX HE TICKS ("All sales are final. No refunds.") IS ON. Our read of the card networks' guidance (1 Jan 2027) is that a no refund policy only
// holds up when the buyer agreed to it at checkout. Stripe only shows the box when the account has a Terms of Service address in its settings, and
// Dirk sees how it looks on the live form before a dad does (his rule, 21 Dec 2026: no new box on a checkout without his OK). If Stripe refuses the
// box, the form opens without it and says so in the log. OPENING_DAY_TICK=0 in Vercel env switches the box off.
import { WAYS, PAY, PLAN_SPOTS, PLAN_CLOSES, FIRST, T, planDates } from './_opening-day.js';

const SITES = ['https://doty.media', 'https://www.doty.media'];
// A Vercel preview shows the form on its own address, so we can look at it before it is live. Production only answers our own site.
const PREVIEW = /^https:\/\/[a-z0-9-]+\.vercel\.app$/;
const DENVER = 'America/Denver';
const CREW_DAYS = 14; // a new crew starts every two weeks (Dirk, 1 Jan 2027: "We should start a new group every two weeks, right?")

const dayOf = (s) => new Date(s * 1000).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: DENVER });
const list = (a) => (a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0] || '');

// The words under the form's button. Everything the plan asks of him is here, before he pays: the four dates, the total, that we charge the card
// by ourselves, and how to stop.
// "No refunds" is said once on our sheet, right above the form, and once where he agrees to it. With the box to tick on, the box says it, so
// the words under the button don't say it a third time (box true). Without the box, the words under the button say it.
const FINAL = 'All sales are final. No refunds.';
export function terms(which, box) {
  if (which === 'full') return box ? '' : 'One payment of $1,995. ' + FINAL;
  const plan = `This is payment 1 of 5. The next 4 are $495 each, on ${list(planDates().map(dayOf))}. That’s $2,475 in all. We charge this card on each date. You can stop before any payment, but you give up your spot. To stop, email howdy@doty.media.`;
  return box ? plan : plan + ' ' + FINAL;
}

// The Monday his crew starts, as a date at noon. The first crew starts Monday, January 18, and a new one starts every two weeks.
// A dad who orders once a crew has started is in the next one. The days are counted on Denver's calendar, so a clock change can't move a Monday.
function crewNoon(createdS) {
  const first = new Date(Date.UTC(2027, 0, 18, 12));
  if (createdS < FIRST) return first;
  const [m, d, y] = new Date(createdS * 1000).toLocaleDateString('en-US', { timeZone: DENVER }).split('/').map(Number);
  const days = Math.round((Date.UTC(y, m - 1, d, 12) - first.getTime()) / 86400000);
  first.setUTCDate(first.getUTCDate() + (Math.floor(days / CREW_DAYS) + 1) * CREW_DAYS);
  return first;
}
const longDay = (noon) => noon.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
export function startDay(createdS) { return longDay(crewNoon(createdS)); }
// His first call: the Thursday of his first week.
export function callDay(createdS) { const t = crewNoon(createdS); t.setUTCDate(t.getUTCDate() + 3); return longDay(t); }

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
  return res.status(200).json({ status, pay, start: startDay(s.created), call: callDay(s.created), next: pay === 'plan' ? planDates().map(dayOf) : [] });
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
  if (which === 'plan') {
    // No price for the plan yet: no form, so no dad pays a first $495 with nothing behind it to take the other four.
    if (!O.plan) return res.status(503).json({ error: 'plan-not-ready' });
    if (T.now() >= PLAN_CLOSES || (await planTaken(key)) >= PLAN_SPOTS) return res.status(409).json({ error: 'plan-full' });
  }
  const site = preview ? origin : 'https://doty.media';

  const p = new URLSearchParams();
  p.set('mode', 'payment');
  p.set('ui_mode', 'embedded');
  p.set('line_items[0][quantity]', '1');
  p.set('line_items[0][price_data][currency]', 'usd');
  p.set('line_items[0][price_data][unit_amount]', String(O.cents));
  p.set('line_items[0][price_data][product_data][name]', O.line);
  p.set('custom_text[submit][message]', terms(which, false));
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

  // The box he ticks. Stripe refuses it on an account with no Terms of Service address, so a refused form opens again without it.
  let tick = process.env.OPENING_DAY_TICK !== '0';
  let got = null;
  if (tick) {
    const withBox = new URLSearchParams(p);
    withBox.set('consent_collection[terms_of_service]', 'required');
    withBox.set('custom_text[terms_of_service_acceptance][message]', 'I agree to the [Terms](https://doty.media/terms). ' + FINAL);
    const under = terms(which, true);
    if (under) withBox.set('custom_text[submit][message]', under); else withBox.delete('custom_text[submit][message]');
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
