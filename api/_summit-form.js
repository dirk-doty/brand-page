// A paid DOTY Summit order from its own order form (api/summit-checkout.js, page /summit-founding, 23 Dec 2026).
// Not a route: Vercel skips files in api/ that start with "_". api/stripe-webhook.js hands the order here.
// It does what a one click yes does in api/oto.js, once: starts the $47 plan, tags the dad in Kit so the offer's emails reach him,
// adds the offer in Attio, marks the payment sold_summit or sold_monthly, and tells Meta of one Purchase under the offer's own id and name.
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
    });
    let j = null;
    try { j = await r.json(); } catch (e) {}
    return { ok: r.ok, status: r.status, j };
  } catch (e) { return { ok: false, status: 0, j: null }; }
}

// kit and alreadySent are the webhook's own helpers, so both kinds of order reach Kit and Meta the same way.
export async function summitFormOrder(session, { email, name, stripeKey, kitKey, kit, alreadySent }) {
  const which = session.metadata.summit_offer;
  const O = OFFERS[which];
  const id = session.id;
  const payment = typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent && session.payment_intent.id;
  // The form takes no promotion codes, so a real order always has a payment.
  if (session.payment_status !== 'paid' || !payment) return { status: 200, body: { skipped: 'summit-unpaid' } };
  const out = { email, bought: [which], form: true, tags: {} };

  if (O.price) {
    // The form took today's $47 and saved the card. The plan's own $47 starts on the start date after the challenge he just paid for,
    // counted from the minute the form opened, so he is charged on the day the form showed him. Stripe won't take a billing_cycle_anchor
    // more than one period away, so the wait is set with trial_end, as in api/oto.js. Nothing is charged here.
    // If the plan can't be started we answer 500 and Stripe posts the order again. A note on the payment and Stripe's idempotency key
    // keep a second post from starting a second plan.
    const pi = await stripe(`/payment_intents/${payment}`, stripeKey);
    if (!pi.ok || !pi.j) { console.error('summit form: payment not readable', id, pi.status); return { status: 500, body: { error: 'summit-payment' } }; }
    const had = pi.j.metadata && pi.j.metadata.summit_plan;
    if (had) out.plan = had;
    else {
      const customer = typeof session.customer === 'string' ? session.customer : session.customer && session.customer.id;
      const pm = typeof pi.j.payment_method === 'string' ? pi.j.payment_method : pi.j.payment_method && pi.j.payment_method.id;
      if (!customer || !pm) { console.error('summit form: no saved card on a paid monthly order', id); return { status: 500, body: { error: 'summit-no-card' } }; }
      const q = new URLSearchParams();
      q.set('customer', customer);
      q.set('default_payment_method', pm);
      q.set('items[0][price]', O.price);
      q.set('trial_end', String(nextCharge(session.created)));
      q.set('off_session', 'true');
      q.set('description', O.name);
      q.set('metadata[doty_sku]', O.sku);
      q.set('metadata[from_session]', id);
      const sub = await stripe('/subscriptions', stripeKey, { method: 'POST', body: q.toString(), headers: { 'Idempotency-Key': 'form-monthly-' + id } });
      if (!sub.ok || !sub.j || !sub.j.id) {
        const e = sub.j && sub.j.error ? sub.j.error : {};
        console.error('summit form: plan not started', id, sub.status, e.type || null, e.code || null);
        return { status: 500, body: { error: 'summit-plan' } };
      }
      out.plan = sub.j.id;
      await note(stripeKey, payment, 'summit_plan', sub.j.id);
    }
  }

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

  // One server Purchase for Meta, under the same id and name a one click yes uses, so Meta's reports and custom conversions read both the same way.
  // The page he comes back to sends nothing, so this copy counts alone. Our own orders go to Test Events only.
  if (!ours && (await alreadySent(session, stripeKey))) out.meta = 'already-sent';
  else {
    const sent = await sendEvent({
      event_name: 'Purchase',
      event_time: Math.floor(Date.now() / 1000),
      event_id: O.event + id,
      action_source: 'website',
      event_source_url: 'https://doty.media/summit-founding',
      user_data: userData(session),
      custom_data: { currency: 'USD', value: O.cents / 100, content_name: O.name, order_id: id },
    }, { test: ours });
    out.meta = sent.status;
    if (sent.error) out.meta_error = sent.error;
    if (!ours && sent.status === 200) await note(stripeKey, payment, 'meta_server', new Date().toISOString());
  }
  return { status: 200, body: out };
}
