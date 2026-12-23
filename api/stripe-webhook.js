// Vercel serverless function: POST /api/stripe-webhook
// Stripe sends checkout.session.completed here. We treat the event as a hint only:
// we re-fetch the session from Stripe with our own key, so a forged post can't do anything.
// Then: create or find the buyer in Kit, tag by product, and start the Dad Shift welcome sequence.
// Needs in Vercel env: STRIPE_KEY (restricted key, read Checkout Sessions, write PaymentIntents) and KIT_API_KEY.
// Optional: META_CAPI_TOKEN (Events Manager > dataset > Conversions API token). When set, each paid order
// is also sent to Meta as a server Purchase with event_id purchase_<session id>, matching the browser Pixel.
// Optional: META_TEST_CODE (Events Manager > Test events). While set, our own orders show up there as test events.
import { OURS, userData, sendEvent } from './_meta.js';
import { buyerToAttio, mtDate } from './_attio.js';
import { PRICES, cart, orderSale, note } from './_sales.js';
// Optional: ATTIO_API_KEY. When set, every real paid order puts the buyer on the Attio Dads list as a Buyer (20 Dec 2026).

const TAGS = { deck: 25434786, phone: 25434787, reset: 25434788, b52: 26601154, rainy: 26905652, council: 26905653 };
const WELCOME_SEQUENCE = 2958112; // Dad Shift welcome
const PHONE_TALK_SEQUENCE = 2974405; // The Phone Talk welcome, for a dad who bought only The Phone Talk
const RAINY_SEQUENCE = 3007737; // The Rainy Day delivery email (9 Dec 2026)
const SYSTEM_SEQUENCE = 3000512; // The Saturday System welcome, for the 52 offer with Dad Shift and The Phone Talk (4 Dec 2026). Its email must be published in Kit before this goes live.
const PLAYBOOK_SEQUENCE = 2991521; // 52 Saturday Mornings welcome, for a dad who bought only the playbook

// Checkout recovery (Dirk's OK, 21 Dec 2026). An expired Saturday System form with an email and a recovery
// link gets the recovery_link field, then the checkout-abandoned tag. The tag starts Kit automation 2463471, which sends
// the four recovery emails and stops as soon as he has the 52-saturdays-buyer tag.
// Never resubscribes a dad who unsubscribed, skips buyers and our own addresses (a +recoverytest@doty.media address is let
// through for the live proof), and never restarts the emails for a dad already in them.
const ABANDON_TAG = 27430876; // checkout-abandoned
const BUYER_TAG = 26601154; // 52-saturdays-buyer

async function kitGet(path, key) {
  const r = await fetch(`https://api.kit.com/v4${path}`, { headers: { 'X-Kit-Api-Key': key } });
  let j = null;
  try { j = await r.json(); } catch (e) {}
  return { ok: r.ok, status: r.status, json: j };
}

async function recover(id, stripeKey, kitKey, res) {
  const sr = await fetch(`https://api.stripe.com/v1/checkout/sessions/${id}?expand[]=line_items`, {
    headers: { Authorization: `Bearer ${stripeKey}` },
  });
  if (!sr.ok) return res.status(200).json({ skipped: 'stripe', status: sr.status });
  const s = await sr.json();
  if (s.status !== 'expired') return res.status(200).json({ skipped: 'not-expired' });
  const url = s.after_expiration?.recovery?.url;
  const email = (s.customer_details?.email || s.customer_email || s.metadata?.ef_email || '').trim(); // ef_email: our own email box on /saturdays (Dec 2026)
  if (!url || !email) return res.status(200).json({ skipped: 'no-email-or-link' });
  // Our email box's note is used only when Stripe has no email. If any order from the same browser was paid, with any email, he bought: skip.
  if (!s.customer_details?.email && !s.customer_email && s.metadata?.ef_bid && (await paidFromBrowser(s.metadata.ef_bid, stripeKey))) return res.status(200).json({ skipped: 'bought-in-this-browser' });
  // No opt in box on checkout (Dirk, 21 Dec 12:16pm MT): any walkaway who typed his email gets the emails. Every Kit email has an unsubscribe link.
  if (OURS(email) && !/\+recoverytest\d*@doty\.media$/i.test(email)) return res.status(200).json({ skipped: 'ours' });
  const items = (s.line_items?.data || []).map((li) => PRICES[li.price?.id]);
  if (!items.includes('all')) return res.status(200).json({ skipped: 'not-saturday-system' });

  // Look him up across every state, so an unsubscribed or bounced dad is found and left alone.
  const found = await kitGet(`/subscribers?status=all&email_address=${encodeURIComponent(email)}`, kitKey);
  if (!found.ok) return res.status(200).json({ skipped: 'kit-lookup', status: found.status });
  const existing = found.json?.subscribers?.[0];
  let tags = [];
  if (existing) {
    if (existing.state && existing.state !== 'active') return res.status(200).json({ skipped: 'not-active', state: existing.state });
    const t = await kitGet(`/subscribers/${existing.id}/tags?per_page=100`, kitKey);
    tags = (t.json?.tags || []).map((x) => x.id);
    if (tags.includes(BUYER_TAG)) return res.status(200).json({ skipped: 'already-bought' });
  }
  const name = (s.customer_details?.name || '').split(' ')[0] || undefined;
  const body = { email_address: email, fields: { recovery_link: url } };
  if (name && !existing?.first_name) body.first_name = name;
  const sub = await kit('/subscribers', kitKey, body);
  if (tags.includes(ABANDON_TAG)) return res.status(200).json({ recovery: 'link-updated', subscriber: sub.status });
  const tg = await kit(`/tags/${ABANDON_TAG}/subscribers`, kitKey, { email_address: email });
  return res.status(200).json({ recovery: 'started', subscriber: sub.status, tag: tg.status });
}

// True when a paid order carries this browser's id (set on the payment by api/checkout.js). If Stripe can't answer, we treat it as paid and send nothing.
async function paidFromBrowser(bid, stripeKey) {
  if (!/^[a-z0-9]{16}$/.test(bid)) return true;
  try {
    const q = encodeURIComponent(`metadata['ef_bid']:'${bid}' AND status:'succeeded'`);
    const r = await fetch(`https://api.stripe.com/v1/payment_intents/search?query=${q}&limit=1`, { headers: { Authorization: `Bearer ${stripeKey}` }, signal: AbortSignal.timeout(4000) });
    if (!r.ok) return true;
    return ((await r.json()).data || []).length > 0;
  } catch (e) { return true; }
}

async function kit(path, key, body) {
  const r = await fetch(`https://api.kit.com/v4${path}`, {
    method: 'POST',
    headers: { 'X-Kit-Api-Key': key, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  let j = null;
  try { j = await r.json(); } catch (e) {}
  return { ok: r.ok, status: r.status, json: j };
}

// True when Meta must not get this order from us again (22 Dec 2026). Stripe can post an order here twice: a retry, or a resend by hand.
// The order's payment keeps a note of our first send. Two more cases are too late to send: an order older than four days (Stripe stops its own
// retries after three), and one the page counted about two days ago, because Meta only joins our copy with the page's within 48 hours.
// If Stripe can't answer, we send: losing an order is worse.
async function alreadySent(session, stripeKey) {
  const hours = (Date.now() / 1000 - session.created) / 3600;
  if (hours > 96) return true;
  try {
    const r = await fetch(`https://api.stripe.com/v1/payment_intents/${session.payment_intent}`, { headers: { Authorization: `Bearer ${stripeKey}` }, signal: AbortSignal.timeout(3000) });
    const notes = (r.ok && (await r.json()).metadata) || {};
    return Boolean(notes.meta_server || (notes.meta_page && hours > 47));
  } catch (e) { return false; }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).end();
  const stripeKey = process.env.STRIPE_KEY;
  const kitKey = process.env.KIT_API_KEY;
  if (!stripeKey || !kitKey) return res.status(200).json({ skipped: 'env' });

  let event = req.body;
  if (typeof event === 'string') { try { event = JSON.parse(event); } catch (e) { return res.status(400).end(); } }
  if (!event || (event.type !== 'checkout.session.completed' && event.type !== 'checkout.session.expired')) return res.status(200).json({ ignored: true });
  const id = String(event.data?.object?.id || '');
  if (!/^cs_[A-Za-z0-9_]+$/.test(id)) return res.status(400).end();
  if (event.type === 'checkout.session.expired') return recover(id, stripeKey, kitKey, res);

  // Truth comes from Stripe, not from the post.
  const sr = await fetch(`https://api.stripe.com/v1/checkout/sessions/${id}?expand[]=line_items`, {
    headers: { Authorization: `Bearer ${stripeKey}` },
  });
  // Stripe down for a moment: answer 500, so Stripe posts the order again later (22 Dec 2026). A 200 here ended it, and the buyer got no email.
  if (!sr.ok) return res.status(sr.status === 429 || sr.status >= 500 ? 500 : 200).json({ skipped: 'stripe', status: sr.status });
  const session = await sr.json();
  // 'no_payment_required' is an order made free by a 100 percent off promotion code (our test orders).
  if (session.payment_status !== 'paid' && session.payment_status !== 'no_payment_required') return res.status(200).json({ skipped: 'unpaid' });
  const email = session.customer_details?.email || session.customer_email;
  if (!email) return res.status(200).json({ skipped: 'no-email' });
  const name = (session.customer_details?.name || '').split(' ')[0] || undefined;
  const { bought, system } = cart(session);
  if (!bought.size) return res.status(200).json({ skipped: 'no-known-product' });

  // Create or update the subscriber, then tag and sequence.
  const sub = await kit('/subscribers', kitKey, { email_address: email, first_name: name, state: 'active' });
  const sid = sub.json?.subscriber?.id;
  const out = { email, bought: [...bought], subscriber: sid || null, tags: {}, sequence: null };
  for (const k of bought) {
    if (!TAGS[k]) { out.tags[k] = 'no-tag-yet'; continue; } // rainy and council get their Kit tags before go live
    const t = await kit(`/tags/${TAGS[k]}/subscribers`, kitKey, { email_address: email });
    out.tags[k] = t.status;
  }
  // The Dad Shift welcome email also carries The Phone Talk link for anyone tagged phone-talk-buyer,
  // so a dad who bought both gets one email. Only a Phone Talk only buyer gets the Phone Talk welcome.
  if (system) {
    const q = await kit(`/sequences/${SYSTEM_SEQUENCE}/subscribers`, kitKey, { email_address: email });
    out.sequence = q.status;
    if (bought.has('rainy')) {
      const r = await kit(`/sequences/${RAINY_SEQUENCE}/subscribers`, kitKey, { email_address: email });
      out.rainy = r.status;
    }
  } else if (bought.has('deck')) {
    const q = await kit(`/sequences/${WELCOME_SEQUENCE}/subscribers`, kitKey, { email_address: email });
    out.sequence = q.status;
  } else if (bought.has('phone')) {
    const q = await kit(`/sequences/${PHONE_TALK_SEQUENCE}/subscribers`, kitKey, { email_address: email });
    out.sequence = q.status;
  } else if (bought.has('b52')) {
    const q = await kit(`/sequences/${PLAYBOOK_SEQUENCE}/subscribers`, kitKey, { email_address: email });
    out.sequence = q.status;
  }
  if (session.recovered_from) console.log('checkout recovery: order', id, 'came back from', session.recovered_from); // proof that a recovery email brought an order back
  // Attio: the buyer on the Dads list, stage Buyer, with what he bought (20 Dec 2026). Our own and free test orders stay out,
  // except a +attiotest address, which is how we test this step. Attio trouble never stops the order.
  const attioKey = process.env.ATTIO_API_KEY;
  const realOrder = session.payment_status === 'paid' && (session.amount_total || 0) > 0 && !OURS(email);
  if (attioKey && (realOrder || /\+attiotest@/i.test(email))) {
    const titles = { deck: 'Dad Shift', phone: 'The Phone Talk', reset: 'The Reset', b52: '52 Saturday Mornings', rainy: 'The Rainy Day', council: 'The Dad Council' };
    const products = system ? ['The Saturday System', ...(bought.has('rainy') ? ['The Rainy Day'] : [])] : [...bought].map((k) => titles[k]);
    try { out.attio = await buyerToAttio(attioKey, { email, name: session.customer_details?.name, products, date: mtDate(session.created) }); }
    catch (e) { out.attio = { error: String(e && e.message || e) }; }
  }
  // Server side Purchase for Meta, with every customer detail Stripe has, hashed (11 Dec 2026: Meta flagged Purchases without email).
  // Free test orders (100 percent off code, amount 0) and our own orders (any @doty.media address or dirk.watters@gmail.com) are not
  // sent as real events (9 Dec 2026). Our own orders go to Meta's Test Events only, and only while META_TEST_CODE is set.
  const ours = OURS(email);
  const paid = session.payment_status === 'paid' && (session.amount_total || 0) > 0;
  if (paid && !ours && (await alreadySent(session, stripeKey))) out.meta = 'already-sent';
  else if (paid || ours) {
    const sale = orderSale(session);
    const sent = await sendEvent({
      event_name: 'Purchase',
      event_time: Math.floor(Date.now() / 1000),
      event_id: sale.id,
      action_source: 'website',
      event_source_url: (system ? 'https://doty.media/summit' : 'https://doty.media/thanks'),
      user_data: userData(session),
      custom_data: { currency: 'USD', value: sale.value, content_name: sale.name, order_id: id },
    }, { test: ours || !paid });
    out.meta = sent.status;
    out.meta_keys = sent.keys;
    if (sent.error) out.meta_error = sent.error;
    if (!ours && sent.status === 200) await note(stripeKey, session.payment_intent, 'meta_server', new Date().toISOString());
  }
  return res.status(200).json(out);
}
