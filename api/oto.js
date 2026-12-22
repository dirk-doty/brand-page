// Vercel serverless function: POST /api/oto
// One click: adds The Dad Council ($39) to an order that just went through, using the card the dad just paid with.
// Body: { session_id: 'cs_...' } from the Saturday System checkout.
// Needs: STRIPE_KEY with Checkout Sessions read, PaymentIntents write, Customers read; KIT_API_KEY.
// The Saturday System checkout must save the card (setup_future_usage off_session) and always create a customer.
// One charge per order: Stripe's idempotency key is tied to the first session id.

import { OURS, userData, sendEvent } from './_meta.js';
import { buyerToAttio, mtDate } from './_attio.js';
import { note } from './_sales.js';

// Two one click offers after checkout (17 Dec 2026): The Dad Council, then the DOTY Summit founding year.
const OFFERS = {
  council: { cents: 3900, tag: 26905653, sku: 'dad-council', name: 'The Dad Council', key: 'oto-council-', event: 'purchase_council_', url: 'https://doty.media/council' },
  summit: { cents: 19700, tag: 27516288, sku: 'summit-founding-2027', name: 'DOTY Summit founding member', key: 'oto-summit-', event: 'purchase_summit_', url: 'https://doty.media/summit' },
  // Shown only after a no on the year (Dirk's card, 17 Dec 2026): $47 today, then $47 every four weeks on each challenge start date from Sat Feb 6 2027.
  monthly: { cents: 4700, tag: 27528321, sku: 'summit-monthly-founding', name: 'DOTY Summit founding monthly', key: 'oto-monthly-', event: 'purchase_monthly_', url: 'https://doty.media/summit-monthly',
    price: 'price_1UnpTiRSkOmNEmox5crU9X6O', first: 'price_1UnpTiRSkOmNEmoxit1VXPjq' },
};
// Challenge start dates: Sat Jan 9 2027, then every 28 days, at 10am MT (17:00 UTC).
// The $47 charged today pays for the next challenge to start: the first start date more than two days away (squad sign ups close two days before).
// The plan's own $47 then starts one challenge later. Bought before Thu Jan 7: today's $47 is Challenge 1, the next $47 is Sat Feb 6 (19 Dec 2026 fix:
// the old code set the next charge to Jan 9, so a December buyer would have paid $47 twice before Challenge 2).
const C1 = Date.UTC(2027, 0, 9, 17, 0, 0) / 1000;
const STEP = 28 * 86400;
function nextStart(nowS) { let t = C1; while (t < nowS + 2 * 86400) t += STEP; return t; }
function nextCharge(nowS) { return nextStart(nowS) + STEP; }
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

  const email = (cs.customer_details && cs.customer_details.email) || '';
  const cust = typeof customer === 'string' ? customer : customer.id;
  const pmId = typeof pm === 'string' ? pm : pm.id;
  let paidId = null;
  if (O.price) {
    // Subscription on the saved card: the first invoice carries only the one time $47 (Challenge 1, or the next one), paid now.
    // The plan's own $47 starts on the start date after that one, then every four weeks. Stripe won't take a billing_cycle_anchor
    // more than one period away, so the wait is set with trial_end: Stripe bills the one time $47 now and starts the plan's billing on that date.
    const q = new URLSearchParams();
    q.set('customer', cust);
    q.set('default_payment_method', pmId);
    q.set('items[0][price]', O.price);
    q.set('add_invoice_items[0][price]', O.first);
    q.set('trial_end', String(nextCharge(Math.floor(Date.now() / 1000))));
    q.set('off_session', 'true');
    q.set('payment_behavior', 'error_if_incomplete');
    q.set('description', O.name);
    q.set('metadata[doty_sku]', O.sku);
    q.set('metadata[from_session]', sid);
    q.append('expand[]', 'latest_invoice');
    const sub = await stripe('/subscriptions', key, { method: 'POST', body: q.toString(), headers: { 'Idempotency-Key': O.key + sid } });
    // The plan waits for its first start date, so Stripe answers "trialing" (or "active"). With error_if_incomplete Stripe refuses the
    // whole request if the first $47 can't be paid, so nothing is left behind on a decline. The paid invoice is the proof of payment.
    // If Stripe sends the invoice back as a bare id we read it once. If we still can't see it we trust the status (18 Dec 2026: a charged
    // dad must never be told the charge failed because we couldn't read the invoice).
    const made = sub.ok && sub.j && (sub.j.status === 'active' || sub.j.status === 'trialing');
    let inv = made ? sub.j.latest_invoice : null;
    if (typeof inv === 'string') { const r = await stripe(`/invoices/${inv}`, key); inv = r.ok && r.j ? r.j : null; }
    const invUnpaid = inv && typeof inv === 'object' && inv.status !== 'paid';
    if (!made || invUnpaid) {
      const e = sub.j && sub.j.error ? sub.j.error : {};
      console.error('oto subscription failed', sub.status, e.type || null, e.code || null, sub.j && sub.j.status, inv && inv.status);
      // A plan that exists with an unpaid first invoice must not stay: it would charge him later after we told him it didn't go through.
      if (made && sub.j.id) { try { await stripe(`/subscriptions/${sub.j.id}`, key, { method: 'DELETE' }); } catch (x) {} }
      return res.status(402).json({ error: 'charge', code: e.code || (invUnpaid ? 'invoice_unpaid' : null), decline: e.decline_code || null, type: e.type || null, http: sub.status, email: em0 });
    }
    if (!inv) console.error('oto subscription: invoice not readable, trusting status', sub.j.status, sub.j.id);
    paidId = sub.j.id;
  } else {
  const p = new URLSearchParams();
  p.set('amount', String(O.cents));
  p.set('currency', 'usd');
  p.set('customer', cust);
  p.set('payment_method', pmId);
  p.set('off_session', 'true');
  p.set('confirm', 'true');
  p.set('description', O.name);
  p.set('metadata[doty_sku]', O.sku);
  p.set('metadata[from_session]', sid);
  if (email) p.set('receipt_email', email);

  const c = await stripe('/payment_intents', key, { method: 'POST', body: p.toString(), headers: { 'Idempotency-Key': O.key + sid } });
  if (!c.ok || !c.j || c.j.status !== 'succeeded') {
    const e = c.j && c.j.error ? c.j.error : {};
    console.error('oto charge failed', c.status, e.type || null, e.code || null);
    return res.status(402).json({ error: 'charge', code: e.code || null, decline: e.decline_code || null, type: e.type || null, http: c.status, email: em0 });
  }
  paidId = c.j.id;
  }

  // Tag the buyer in Kit so that offer's emails reach him.
  const kitKey = process.env.KIT_API_KEY;
  if (kitKey && email && O.tag) {
    try {
      await fetch(`https://api.kit.com/v4/tags/${O.tag}/subscribers`, {
        method: 'POST',
        headers: { 'X-Kit-Api-Key': kitKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email_address: email }),
      });
    } catch (e) {}
  }
  // Attio: add this offer to the buyer's Dads list entry (20 Dec 2026). Our own orders stay out, except a +attiotest address.
  const attioKey = process.env.ATTIO_API_KEY;
  if (attioKey && email && (!OURS(email) || /\+attiotest@/i.test(email))) {
    const title = { council: 'The Dad Council', summit: 'DOTY Summit founding member', monthly: 'DOTY Summit monthly' }[which];
    try { await buyerToAttio(attioKey, { email, name: cs.customer_details && cs.customer_details.name, products: [title], date: mtDate() }); } catch (e) {}
  }
  // Server Purchase for Meta, same id as the Pixel event on /start?p=council (purchase_council_<session id>), so it counts once (11 Dec 2026).
  // The original session carries the buyer's details and the browser ids saved when the checkout opened.
  // A second tap gets the first charge back from Stripe, so the sale is also noted on the order: noted means Meta has it already, and the
  // note is how /api/ours knows the page he lands on next may count it (22 Dec 2026). Our own orders go to Test Events every time.
  const ours = OURS(email);
  const sold = 'sold_' + which;
  if (ours || !pi.metadata?.[sold]) {
    await Promise.all([
      sendEvent({
        event_name: 'Purchase',
        event_time: Math.floor(Date.now() / 1000),
        event_id: O.event + sid,
        action_source: 'website',
        event_source_url: O.url,
        user_data: userData(cs),
        custom_data: { currency: 'USD', value: O.cents / 100, content_name: O.name, order_id: paidId },
      }, { test: ours }),
      ours ? null : note(key, pi.id, sold, new Date().toISOString()),
    ]);
  }
  return res.status(200).json({ ok: true, id: paidId });
}

export { OFFERS }; // api/ours.js reads the names and prices from here
