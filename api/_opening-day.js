// A paid Opening Day order from its own order form (api/opening-day-checkout.js, page /opening-day, 1 Jan 2027).
// Not a route: Vercel skips files in api/ that start with "_". api/stripe-webhook.js hands the order here.
// Built the way api/_summit-form.js is, and it does the same things once: tags the dad in Kit, adds the product in Attio,
// marks the payment sold_opening_day, tells Meta of one Purchase, and for the 5 payment plan starts the other four payments.
// HE PAID ON STRIPE'S FORM BEFORE WE HEAR OF IT. So his tag comes first, and a plan that can't start holds nothing back:
// the payment gets an opening_day_plan_owed note for a person to find, the rest still runs, and we answer 500 so Stripe posts the order again.
// Stripe can post an order more than once (a retry, or a resend by hand). Every step here is safe to run again.
import { OURS, userData, sendEvent } from './_meta.js';
import { buyerToAttio, mtDate } from './_attio.js';
import { note } from './_sales.js';

export const WAYS = ['full', 'plan'];
// full  $1,995 once (Stripe price price_1UsxwZRSkOmNEmoxLmYKwXsa).
// plan  5 payments of $495, three weeks apart (Dirk, 31 Dec 2026). The form takes the first today. The other four come from a Stripe plan on
//       price_1UsxwbRSkOmNEmoxNt14BGU0 ($495 every 3 weeks), which starts 21 days after the form opened and stops itself after its fourth charge.
export const PAY = {
  full: { cents: 199500, price: 'price_1UsxwZRSkOmNEmoxLmYKwXsa', sku: 'opening-day-full', name: 'Opening Day', line: 'Opening Day' },
  plan: { cents: 49500, plan: 'price_1UsxwbRSkOmNEmoxNt14BGU0', sku: 'opening-day-plan', name: 'Opening Day, 5 payments', line: 'Opening Day, payment 1 of 5' },
};
export const GAP = 21 * 86400; // three weeks between payments
export const MORE = 4; // payments after the first
export const PLAN_SPOTS = 10; // how many dads can be on the plan at once. Our number until Dirk sets his.
const TAG = 28099237; // Kit tag opening-day-buyer (made 1 Jan 2027). No email hangs on it yet: Dirk OKs every email first.
const TITLE = 'Opening Day'; // the name Attio gets

// When the plan charges, counted from the second the form opened: days 21, 42, 63 and 84.
export function planDates(createdS) { return Array.from({ length: MORE }, (x, i) => createdS + (i + 1) * GAP); }
// When the plan stops. One second before a sixth payment would come due (day 105), so Stripe ends the plan and never bills it.
// It has to sit at the end of the last paid stretch: Stripe cuts the last payment down when a plan ends part way through one.
export function planEnd(createdS) { return createdS + (MORE + 1) * GAP - 1; }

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

// The other four payments. The form took today's $495 and saved the card. Stripe's plan charges $495 on days 21, 42, 63 and 84 and then ends.
// The wait before its first charge is set with trial_end, as api/_summit-form.js does. Nothing is charged here.
// A note on the payment and Stripe's idempotency key keep a second post from starting a second plan.
// Answers { plan } when he has one, or { error } when it couldn't start this time, with the payment's notes as it just read them.
async function startPlan(session, payment, stripeKey) {
  const id = session.id;
  const pi = await stripe(`/payment_intents/${payment}`, stripeKey);
  if (!pi.ok || !pi.j) { console.error('opening day: payment not readable', id, pi.status); return { error: 'opening-day-payment' }; }
  const notes = pi.j.metadata || {};
  if (notes.opening_day_plan) return { plan: notes.opening_day_plan, notes };
  const customer = typeof session.customer === 'string' ? session.customer : session.customer && session.customer.id;
  const pm = typeof pi.j.payment_method === 'string' ? pi.j.payment_method : pi.j.payment_method && pi.j.payment_method.id;
  if (!customer || !pm) { console.error('opening day: no saved card on a paid plan order', id); return { error: 'opening-day-no-card', notes }; }
  const q = new URLSearchParams();
  q.set('customer', customer);
  q.set('default_payment_method', pm);
  q.set('items[0][price]', PAY.plan.plan);
  q.set('trial_end', String(session.created + GAP));
  q.set('cancel_at', String(planEnd(session.created)));
  q.set('off_session', 'true');
  q.set('description', PAY.plan.name);
  q.set('metadata[doty_sku]', PAY.plan.sku);
  q.set('metadata[from_session]', id);
  // Stripe forgets an idempotency key after a day, and the note can be missing if Stripe was down when we wrote it. So a late post looks for the
  // plan first. The form made this customer, so any plan on him is this order's. If our key may not look (403), we go on.
  let found = null;
  if (Date.now() / 1000 - session.created > 20 * 3600) {
    const on = await stripe(`/subscriptions?customer=${customer}&status=all&limit=1`, stripeKey);
    if (!on.ok && on.status !== 403) { console.error('opening day: plans not readable', id, on.status); return { error: 'opening-day-plan-check', notes }; }
    found = on.ok && on.j && on.j.data && on.j.data[0] ? on.j.data[0] : null;
  }
  const sub = found ? { ok: true, status: 200, j: found } : await stripe('/subscriptions', stripeKey, { method: 'POST', body: q.toString(), headers: { 'Idempotency-Key': 'opening-day-plan-' + id } });
  if (!sub.ok || !sub.j || !sub.j.id) {
    const e = sub.j && sub.j.error ? sub.j.error : {};
    console.error('opening day: plan not started', id, sub.status, e.type || null, e.code || null);
    return { error: 'opening-day-plan', notes };
  }
  await note(stripeKey, payment, 'opening_day_plan', sub.j.id);
  return { plan: sub.j.id, notes };
}

// kit and alreadySent are the webhook's own helpers, so every kind of order reaches Kit and Meta the same way.
export async function openingDayOrder(session, { email, name, stripeKey, kitKey, kit, alreadySent }) {
  const which = session.metadata.opening_day;
  const O = PAY[which];
  const id = session.id;
  const payment = typeof session.payment_intent === 'string' ? session.payment_intent : session.payment_intent && session.payment_intent.id;
  // The form takes no promotion codes, so a real order always has a payment.
  if (session.payment_status !== 'paid' || !payment) return { status: 200, body: { skipped: 'opening-day-unpaid' } };
  const out = { bought: ['opening-day-' + which], form: true, tags: {} }; // no buyer details: anyone holding his order link can post it here and read our answer

  // Kit: the buyer, then his tag.
  const sub = await kit('/subscribers', kitKey, { email_address: email, first_name: name, state: 'active' });
  out.subscriber = (sub.json && sub.json.subscriber && sub.json.subscriber.id) || null;
  const t = await kit(`/tags/${TAG}/subscribers`, kitKey, { email_address: email });
  out.tags.opening_day = t.status;

  // Attio: the product on the buyer's Dads list entry. Our own orders stay out, except a +attiotest address.
  const ours = OURS(email);
  const attioKey = process.env.ATTIO_API_KEY;
  if (attioKey && (!ours || /\+attiotest@/i.test(email))) {
    try { out.attio = await buyerToAttio(attioKey, { email, name: session.customer_details && session.customer_details.name, products: [TITLE], date: mtDate(session.created) }); }
    catch (e) { out.attio = { error: String((e && e.message) || e) }; }
  }

  // The mark on the payment that says this dad bought Opening Day, and how he pays. The first writer wins, so a second post changes nothing.
  if (!ours) await note(stripeKey, payment, 'sold_opening_day', which + ' ' + new Date().toISOString());

  // The other four payments. They come after his tag, and what follows runs whether or not the plan started.
  let owed = null, hold = false, notes = {};
  // Writes a note with no idempotency key. Under a key Stripe repeats a failed first try for a day, and these have to get on as soon as it can save.
  const mark = async (n, value) => (await stripe(`/payment_intents/${payment}`, stripeKey, { method: 'POST', body: new URLSearchParams({ [`metadata[${n}]`]: value }).toString() })).ok;
  if (which === 'plan') {
    const p = await startPlan(session, payment, stripeKey);
    notes = p.notes || {};
    if (p.error) {
      // He paid the first $495 and is in, but nothing will charge the other four. The note is how a person finds him the same day.
      // Stripe posts the order again for three days, and each post tries again.
      owed = p.error;
      const since = String(notes.opening_day_plan_owed || '').split(' ')[1] || new Date().toISOString();
      const saved = await mark('opening_day_plan_owed', p.error + ' ' + since); // why it failed this time, then since when
      hold = !p.notes || !saved;
    } else {
      out.plan = p.plan;
      // A plan that started late: take the note off, so nobody chases a dad who is fine. A reader also checks that opening_day_plan is missing.
      if (notes.opening_day_plan_owed) await mark('opening_day_plan_owed', '');
    }
  }

  // One server Purchase for Meta. The page he comes back to sends nothing, so this copy counts alone. Our own orders go to Test Events only.
  // The value is what he paid today: $1,995, or the first $495 of the plan.
  // While his plan is owed Stripe posts this order about ten times, and Meta counts every copy we send. So a post sends the sale only when it could read
  // the payment's notes and Stripe can save one right now. If not, it holds the sale and the next post sends it.
  if (hold) out.meta = 'held';
  else if (!ours && (notes.meta_server || (await alreadySent(session, stripeKey)))) out.meta = 'already-sent';
  else {
    const sale = {
      event_name: 'Purchase',
      event_time: Math.floor(Date.now() / 1000),
      event_id: 'purchase_opening_day_' + id,
      action_source: 'website',
      event_source_url: 'https://doty.media/opening-day',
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
