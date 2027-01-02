// Vercel serverless function: POST /api/oto
// One click: adds The Dad Council ($39) to an order that just went through, using the card the dad just paid with.
// Body: { session_id: 'cs_...' } from the Saturday System checkout.
// Needs: STRIPE_KEY with Checkout Sessions read, PaymentIntents write, Customers read; KIT_API_KEY.
// The Saturday System checkout must save the card (setup_future_usage off_session) and always create a customer.
// One charge per order: Stripe's idempotency key is tied to the first session id.
// One DOTY Summit per order: the year and the monthly sit on one page (22 Dec 2026), and the first one he takes holds the order.

import { OURS, userData, sendEvent } from './_meta.js';
import { buyerToAttio, mtDate } from './_attio.js';
import { note } from './_sales.js';

// Two one click offers after checkout (17 Dec 2026): The Dad Council, then the DOTY Summit founding year.
const OFFERS = {
  council: { cents: 3900, tag: 26905653, sku: 'dad-council', name: 'The Dad Council', key: 'oto-council-', event: 'purchase_council_', url: 'https://doty.media/council' },
  summit: { cents: 19700, tag: 27516288, sku: 'summit-founding-2027', name: 'DOTY Summit founding member', key: 'oto-summit-', event: 'purchase_summit_', url: 'https://doty.media/summit' },
  // $47 today, then $47 every four weeks on each challenge start date from Sat Feb 6 2027 (Dirk's card, 17 Dec 2026).
  // Since 22 Dec 2026 it sits beside the year on /summit. /summit-monthly still works for a link already out there.
  monthly: { cents: 4700, tag: 27528321, sku: 'summit-monthly-founding', name: 'DOTY Summit founding monthly', key: 'oto-monthly-', event: 'purchase_monthly_', url: 'https://doty.media/summit-monthly',
    price: 'price_1UnpTiRSkOmNEmox5crU9X6O', first: 'price_1UnpTiRSkOmNEmoxit1VXPjq' },
};
// Challenge start dates, at 10am MT (17:00 UTC): Challenge 1 is Sat Jan 16 2027, Challenge 2 is Sat Feb 6 2027, then every 28 days.
// (Challenge 1 was Sat Jan 9. It moved back a week on 1 Jan 2027. Feb 6 and every later date stayed.)
// The $47 charged today pays for the next challenge to start: the first start date more than two days away (squad sign ups close two days before).
// The plan's own $47 then starts one challenge later. Bought before Thu Jan 14: today's $47 is Challenge 1, the next $47 is Sat Feb 6 (19 Dec 2026 fix:
// the old code set the next charge to Jan 9, so a December buyer would have paid $47 twice before Challenge 2).
const C1 = Date.UTC(2027, 0, 16, 17, 0, 0) / 1000;
const C2 = Date.UTC(2027, 1, 6, 17, 0, 0) / 1000;
const STEP = 28 * 86400;
function nextStart(nowS) { if (C1 >= nowS + 2 * 86400) return C1; let t = C2; while (t < nowS + 2 * 86400) t += STEP; return t; }
function nextCharge(nowS) { const s = nextStart(nowS); return s === C1 ? C2 : s + STEP; }
// The two ways to buy DOTY Summit. A dad gets one of them on an order, never both.
const SUMMIT_OTHER = { summit: 'monthly', monthly: 'summit' };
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
  // Refusals never carry the buyer's details: anyone holding his order link can ask (22 Dec 2026).
  if (cs.payment_status !== 'paid') return res.status(409).json({ error: 'not-paid' });
  if (Date.now() / 1000 - cs.created > MAX_AGE_S) return res.status(410).json({ error: 'expired' });
  const pi = cs.payment_intent || {};
  const customer = cs.customer || pi.customer;
  const pm = pi.payment_method;
  if (!customer || !pm) return res.status(409).json({ error: 'no-saved-card' });

  const email = (cs.customer_details && cs.customer_details.email) || '';
  const cust = typeof customer === 'string' ? customer : customer.id;
  const pmId = typeof pm === 'string' ? pm : pm.id;

  // One DOTY Summit per order (22 Dec 2026). He can tap the year, press Back and tap the monthly, or tap both in two tabs.
  // The first offer to write its pick on the order's payment wins: Stripe refuses a different value under the same key, even in the same second.
  // The same offer again passes, and its own idempotency key below hands back the first charge. A declined card opens the pick again
  // under the next number, so the other offer is still his to take. If Stripe can't save a pick at all, the charge goes ahead as before.
  const other = SUMMIT_OTHER[which];
  // An order from the Summit order form (api/summit-checkout.js) already is DOTY Summit, so there is nothing to add to it in one click (23 Dec 2026).
  if (cs.metadata && SUMMIT_OTHER[cs.metadata.summit_offer]) return res.status(409).json({ error: 'already', has: cs.metadata.summit_offer });
  // An order from the Opening Day order form (api/opening-day-checkout.js) is never offered a one click charge, so none can be made on it (1 Jan 2027).
  if (cs.metadata && cs.metadata.opening_day) return res.status(409).json({ error: 'not-this-order' });
  let tries = 0, notesDown = false; // notesDown: Stripe didn't answer a note, so we don't make him wait on another one
  if (other) {
    const m = pi.metadata || {};
    if (m['sold_' + other]) return res.status(409).json({ error: 'already', has: other });
    tries = Object.keys(m).filter((k) => /^summit_open_\d+$/.test(k)).length;
    const picked = await note(key, pi.id, 'summit_pick_' + tries, which);
    if (picked === 'failed') notesDown = true;
    if (picked === 'taken') {
      // Someone holds this pick. Read who: the same offer from another tab may go on, the other offer may not.
      const held = await stripe(`/payment_intents/${pi.id}`, key);
      const who = held.ok && held.j && held.j.metadata ? held.j.metadata['summit_pick_' + tries] : null;
      if (who !== which) {
        // He has the other one only once its charge went through (sold_). Until then that yes is still on its way, or it never finished:
        // nothing is his yet, so his page is never told that it is.
        const has = SUMMIT_OTHER[who] && held.j.metadata['sold_' + who] ? who : null;
        return res.status(409).json(has ? { error: 'already', has } : { error: 'busy' });
      }
    }
  }
  const reopen = async () => { if (other && !notesDown) await note(key, pi.id, 'summit_open_' + tries, '1'); };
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
      await reopen();
      return res.status(402).json({ error: 'charge', code: e.code || (invUnpaid ? 'invoice_unpaid' : null), decline: e.decline_code || null, type: e.type || null, http: sub.status });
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
    await reopen();
    return res.status(402).json({ error: 'charge', code: e.code || null, decline: e.decline_code || null, type: e.type || null, http: c.status });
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
  // The sale is noted on the order first (22 Dec 2026). A second tap gets the first charge back from Stripe, finds the note and sends nothing.
  // The note also tells /api/ours that the page he lands on next may count this sale. Our own orders go to Test Events every time, with no note.
  const ours = OURS(email);
  const sold = 'sold_' + which;
  const first = ours || (!pi.metadata?.[sold] && (notesDown || (await note(key, pi.id, sold, new Date().toISOString())) !== 'taken'));
  if (first) await sendEvent({
    event_name: 'Purchase',
    event_time: Math.floor(Date.now() / 1000),
    event_id: O.event + sid,
    action_source: 'website',
    event_source_url: O.url,
    user_data: userData(cs),
    custom_data: { currency: 'USD', value: O.cents / 100, content_name: O.name, order_id: paidId },
  }, { test: ours });
  return res.status(200).json({ ok: true, id: paidId });
}

export { OFFERS, nextCharge, C1, C2, STEP }; // api/ours.js reads the names and prices from here; the Summit order form (api/summit-checkout.js, api/_summit-form.js) reads the start dates too
