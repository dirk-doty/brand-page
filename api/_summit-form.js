// A paid DOTY Summit order from its own order form (api/summit-checkout.js, page /summit-founding, 23 Dec 2026).
// Not a route: Vercel skips files in api/ that start with "_". api/stripe-webhook.js hands the order here.
// It does what a one click yes does in api/oto.js, once: tags the dad in Kit so the offer's emails reach him, adds the offer in Attio,
// marks the payment sold_summit or sold_monthly, tells Meta of one Purchase under the offer's own id and name, and starts the $47 plan.
// HE PAID ON STRIPE'S FORM BEFORE WE HEAR OF IT. So his tag and his welcome email come first, and a plan that can't start holds nothing back:
// the payment gets a summit_plan_owed note for a person to find, the rest still runs, and we answer 500 so Stripe posts the order again.
// Stripe can post an order more than once (a retry, or a resend by hand). Every step here is safe to run again.
import { OURS, userData, sendEvent } from './_meta.js';
import { buyerToAttio, mtDate } from './_attio.js';
import { note } from './_sales.js';
import { OFFERS, nextCharge } from './oto.js';

export const FORM_OFFERS = ['summit', 'monthly'];
const TITLE = { summit: 'DOTY Summit founding member', monthly: 'DOTY Summit monthly' }; // the names api/oto.js gives Attio

async function stripe(path, key, opts = {}) {
  try {
    const r = await fetch('https://api.stripe.com/v1' + path, {
      method: opts.method || 'GET',
      headers: Object.assign({ Authorization: `Bearer ${key}`, 'Content-Type': 'application/x-www-form-urlencoded' }, opts.headers || {}),
      body: opts.body,
      signal: AbortSignal.timeout(6000), // a line that stays open must not hold up the steps after it
    });
    let j = null;
    try { j = await r.json(); } catch (e) {}
    return { ok: r.ok, status: r.status, j };
  } catch (e) { return { ok: false, status: 0, j: null }; }
}

// The $47 plan. The form took today's $47 and saved the card. The plan's own $47 starts on the start date after the challenge he just paid for,
// counted from the minute the form opened, so he is charged on the day the form showed him. Stripe won't take a billing_cycle_anchor
// more than one period away, so the wait is set with trial_end, as in api/oto.js. Nothing is charged here.
// A note on the payment and Stripe's idempotency key keep a second post from starting a second plan.
// Answers { plan } when he has one, or { error } when it couldn't start this time, with the payment's notes as it just read them.
async function startPlan(session, O, payment, stripeKey) {
  const id = session.id;
  const pi = await stripe(`/payment_intents/${payment}`, stripeKey);
  if (!pi.ok || !pi.j) { console.error('summit form: payment not readable', id, pi.status); return { error: 'summit-payment' }; }
  const notes = pi.j.metadata || {};
  if (notes.summit_plan) return { plan: notes.summit_plan, notes };
  const customer = typeof session.customer === 'string' ? session.customer : session.customer && session.customer.id;
  const pm = typeof pi.j.payment_method === 'string' ? pi.j.payment_method : pi.j.payment_method && pi.j.payment_method.id;
  if (!customer || !pm) { console.error('summit form: no saved card on a paid monthly order', id); return { error: 'summit-no-card', notes }; }
  const q = new URLSearchParams();
  q.set('customer', customer);
  q.set('default_payment_method', pm);
  q.set('items[0][price]', O.price);
  q.set('trial_end', String(nextCharge(session.created)));
  q.set('off_session', 'true');
  q.set('description', O.name);
  q.set('metadata[doty_sku]', O.sku);
  q.set('metadata[from_session]', id);
  // Stripe forgets an idempotency key after a day, and the note can be missing if Stripe was down when we wrote it. So a late post looks for the
  // plan first. The form made this customer, so any plan on him is this order's. If our key may not look (403), we go on.
  let found = null;
  if (Date.now() / 1000 - session.created > 20 * 3600) {
    const on = await stripe(`/subscriptions?customer=${customer}&status=all&limit=1`, stripeKey);
    if (!on.ok && on.status !== 403) { console.error('summit form: plans not readable', id, on.status); return { error: 'summit-plan-check', notes }; }
    found = on.ok && on.j && on.j.data && on.j.data[0] ? on.j.data[0] : null;
  }
  const sub = found ? { ok: true, status: 200, j: found } : await stripe('/subscriptions', stripeKey, { method: 'POST', body: q.toString(), headers: { 'Idempotency-Key': 'form-monthly-' + id } });
  if (!sub.ok || !sub.j || !sub.j.id) {
    const e = sub.j && sub.j.error ? sub.j.error : {};
    console.error('summit form: plan not started', id, sub.status, e.type || null, e.code || null);
    return { error: 'summit-plan', notes };
  }
  await note(stripeKey, payment, 'summit_plan', sub.j.id);
  return { plan: sub.j.id, notes };
}

// kit and alreadySent are the webhook's own helpers, so both kinds of order reach Kit and Meta the same way.
export async function summitFormOrder(session, { email, name, stripeKey, kitKey, kit, alreadySent }) {
  const which = session.metadata.summit_offer;
  const O = OFFERS[which];
  const id = session.id;
  const payment = typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent && session.payment_intent.id;
  // The form takes no promotion codes, so a real order always has a payment.
  if (session.payment_status !== 'paid' || !payment) return { status: 200, body: { skipped: 'summit-unpaid' } };
  const out = { bought: [which], form: true, tags: {} }; // no buyer details: anyone holding his order link can post it here and read our answer

  // Kit: the buyer, then the offer's tag, which starts its emails.
  const sub = await kit('/subscribers', kitKey, { email_address: email, first_name: name, state: 'active' });
  out.subscriber = (sub.json && sub.json.subscriber && sub.json.subscriber.id) || null;
  const t = await kit(`/tags/${O.tag}/subscribers`, kitKey, { email_address: email });
  out.tags[which] = t.status;

  // Attio: the offer on the buyer's Dads list entry. Our own orders stay out, except a +attiotest address.
  const ours = OURS(email);
  const attioKey = process.env.ATTIO_API_KEY;
  if (attioKey && (!ours || /\+attiotest@/i.test(email))) {
    try { out.attio = await buyerToAttio(attioKey, { email, name: session.customer_details && session.customer_details.name, products: [TITLE[which]], date: mtDate(session.created) }); }
    catch (e) { out.attio = { error: String((e && e.message) || e) }; }
  }

  // Only a dad who paid for DOTY Summit owns it, and this mark on the payment is how we tell. The first writer wins, so a second post changes nothing.
  if (!ours) await note(stripeKey, payment, 'sold_' + which, new Date().toISOString());

  // The $47 plan. It comes after his tag, so his welcome email never waits on it, and what follows runs whether or not it started.
  let owed = null, hold = false, notes = {};
  // Writes a note with no idempotency key. Under a key Stripe repeats a failed first try for a day, and these have to get on as soon as it can save.
  const mark = async (name, value) => (await stripe(`/payment_intents/${payment}`, stripeKey, { method: 'POST', body: new URLSearchParams({ [`metadata[${name}]`]: value }).toString() })).ok;
  if (O.price) {
    const p = await startPlan(session, O, payment, stripeKey);
    notes = p.notes || {};
    if (p.error) {
      // He paid and has what he paid for, but no plan will charge him on the next start date. The note is how a person finds him the same day
      // (the 8am and 2pm runs look for it). Stripe posts the order again for three days, and each post tries again.
      owed = p.error;
      const since = String(notes.summit_plan_owed || '').split(' ')[1] || new Date().toISOString();
      const saved = await mark('summit_plan_owed', p.error + ' ' + since); // why it failed this time, then since when
      hold = !p.notes || !saved;
    } else {
      out.plan = p.plan;
      // A plan that started late: take the note off, so nobody chases a dad who is fine. A reader also checks that summit_plan is missing.
      if (notes.summit_plan_owed) await mark('summit_plan_owed', '');
    }
  }

  // One server Purchase for Meta, under the same id and name a one click yes uses, so Meta's reports and custom conversions read both the same way.
  // The page he comes back to sends nothing, so this copy counts alone. Our own orders go to Test Events only.
  // While his plan is owed Stripe posts this order about ten times, and Meta counts every copy we send. So a post sends the sale only when it could read
  // the payment's notes and Stripe can save one right now. If not, it holds the sale and the next post sends it.
  // (A $197 order has no plan step: it sends, as a 52 Saturdays order does.)
  if (hold) out.meta = 'held';
  else if (!ours && (notes.meta_server || (await alreadySent(session, stripeKey)))) out.meta = 'already-sent';
  else {
    const sale = {
      event_name: 'Purchase',
      event_time: Math.floor(Date.now() / 1000),
      event_id: O.event + id,
      action_source: 'website',
      event_source_url: 'https://doty.media/summit-founding',
      user_data: userData(session),
      custom_data: { currency: 'USD', value: O.cents / 100, content_name: O.name, order_id: id },
    };
    let sent = await sendEvent(sale, { test: ours });
    // The page sends no copy of this sale, so ours is the only one. When Meta stumbles, we try twice more, a second apart.
    for (let i = 0; i < 2 && !ours && (sent.status === 'error' || sent.status === 429 || sent.status >= 500); i++) {
      await new Promise((next) => setTimeout(next, 1000));
      sent = await sendEvent(sale);
    }
    out.meta = sent.status;
    if (sent.error) out.meta_error = sent.error;
    if (!ours && sent.status === 200) {
      const now = new Date().toISOString();
      if (!owed) await note(stripeKey, payment, 'meta_server', now);
      else for (let i = 0; i < 3 && !(await mark('meta_server', now)); i++) await new Promise((next) => setTimeout(next, 500));
    }
  }

  // Only the plan can make us answer 500. Everything else is done, and a second post does none of it twice.
  if (owed) return { status: 500, body: { error: owed, delivered: true, tags: out.tags, meta: out.meta } };
  return { status: 200, body: out };
}
