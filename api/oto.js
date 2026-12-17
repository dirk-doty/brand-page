// Vercel serverless function: POST /api/oto
// One click: adds The Dad Council ($39) to an order that just went through, using the card the dad just paid with.
// Body: { session_id: 'cs_...' } from the Saturday System checkout.
// Needs: STRIPE_KEY with Checkout Sessions read, PaymentIntents write, Customers read; KIT_API_KEY.
// The Saturday System checkout must save the card (setup_future_usage off_session) and always create a customer.
// One charge per order: Stripe's idempotency key is tied to the first session id.

import { OURS, userData, sendEvent } from './_meta.js';

// Two one click offers after checkout (17 Dec 2026): The Dad Council, then the DOTY Summit founding year.
const OFFERS = {
  council: { cents: 3900, tag: 26905653, sku: 'dad-council', name: 'The Dad Council', key: 'oto-council-', event: 'purchase_council_', url: 'https://doty.media/council' },
  summit: { cents: 19700, tag: 27516288, sku: 'summit-founding-2027', name: 'DOTY Summit founding year', key: 'oto-summit-', event: 'purchase_summit_', url: 'https://doty.media/summit' },
};
const SITES = ['https://doty.media', 'https://www.doty.media'];
const MAX_AGE_S = 2 * 60 * 60; // the offer only works within two hours of the order

async function stripe(path, key, opts = {}) {
  const r = await fetch('https://api.stripe.com/v1' + path, {
    method: opts.method || 'GET',
    headers: Object.assign({ Authorization: `Bearer ${key}`, 'Content-Type': 'application/x-www-form-urlencoded' }, opts.headers || {}),
    body: opts.body,
  });
  let j = null;
  try { j = await r.json(); } catch (e) {}
  return { ok: r.ok, status: r.status, j };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).end();
  const origin = req.headers.origin;
  if (origin && !SITES.includes(origin)) return res.status(403).end();
  const key = process.env.STRIPE_KEY;
  if (!key) return res.status(503).json({ error: 'not-configured' });

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  const sid = body && body.session_id;
  const which = (body && body.offer) || 'council';
  const O = Object.prototype.hasOwnProperty.call(OFFERS, which) ? OFFERS[which] : null;
  if (!O) return res.status(400).json({ error: 'bad-offer' });
  if (!sid || !/^cs_[A-Za-z0-9_]+$/.test(sid)) return res.status(400).json({ error: 'bad-session' });

  const s = await stripe(`/checkout/sessions/${sid}?expand[]=payment_intent`, key);
  if (!s.ok || !s.j) return res.status(502).json({ error: 'session-lookup' });
  const cs = s.j;
  const em0 = (cs.customer_details && cs.customer_details.email) || '';
  if (cs.payment_status !== 'paid') return res.status(409).json({ error: 'not-paid', email: em0 });
  if (Date.now() / 1000 - cs.created > MAX_AGE_S) return res.status(410).json({ error: 'expired', email: em0 });
  const pi = cs.payment_intent || {};
  const customer = cs.customer || pi.customer;
  const pm = pi.payment_method;
  if (!customer || !pm) return res.status(409).json({ error: 'no-saved-card', email: em0 });

  const p = new URLSearchParams();
  p.set('amount', String(O.cents));
  p.set('currency', 'usd');
  p.set('customer', typeof customer === 'string' ? customer : customer.id);
  p.set('payment_method', typeof pm === 'string' ? pm : pm.id);
  p.set('off_session', 'true');
  p.set('confirm', 'true');
  p.set('description', O.name);
  p.set('metadata[doty_sku]', O.sku);
  p.set('metadata[from_session]', sid);
  const email = (cs.customer_details && cs.customer_details.email) || '';
  if (email) p.set('receipt_email', email);

  const c = await stripe('/payment_intents', key, { method: 'POST', body: p.toString(), headers: { 'Idempotency-Key': O.key + sid } });
  if (!c.ok || !c.j || c.j.status !== 'succeeded') {
    const e = c.j && c.j.error ? c.j.error : {};
    console.error('oto charge failed', c.status, e.type || null, e.code || null);
    return res.status(402).json({ error: 'charge', code: e.code || null, decline: e.decline_code || null, email: em0 });
  }

  // Tag the buyer in Kit so that offer's emails reach him.
  const kitKey = process.env.KIT_API_KEY;
  if (kitKey && email) {
    try {
      await fetch(`https://api.kit.com/v4/tags/${O.tag}/subscribers`, {
        method: 'POST',
        headers: { 'X-Kit-Api-Key': kitKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email_address: email }),
      });
    } catch (e) {}
  }
  // Server Purchase for Meta, same id as the Pixel event on /start?p=council (purchase_council_<session id>), so it counts once (11 Dec 2026).
  // The original session carries the buyer's details and the browser ids saved when the checkout opened.
  await sendEvent({
    event_name: 'Purchase',
    event_time: Math.floor(Date.now() / 1000),
    event_id: O.event + sid,
    action_source: 'website',
    event_source_url: O.url,
    user_data: userData(cs),
    custom_data: { currency: 'USD', value: O.cents / 100, content_name: O.name, order_id: c.j.id },
  }, { test: OURS(email) });
  return res.status(200).json({ ok: true, payment_intent: c.j.id });
}
