// Vercel serverless function: POST /api/stripe-webhook
// Stripe sends checkout.session.completed here. We treat the event as a hint only:
// we re-fetch the session from Stripe with our own key, so a forged post can't do anything.
// Then: create or find the buyer in Kit, tag by product, and start the Dad Shift welcome sequence.
// Needs in Vercel env: STRIPE_KEY (restricted key, read Checkout Sessions) and KIT_API_KEY.
// Optional: META_CAPI_TOKEN (Events Manager > dataset > Conversions API token). When set, each paid order
// is also sent to Meta as a server Purchase with event_id purchase_<session id>, matching the browser Pixel.
// Optional: META_TEST_CODE (Events Manager > Test events). While set, our own orders show up there as test events.
import { OURS, userData, sendEvent } from './_meta.js';
import { buyerToAttio, mtDate } from './_attio.js';
// Optional: ATTIO_API_KEY. When set, every real paid order puts the buyer on the Attio Dads list as a Buyer (20 Dec 2026).

const PRICES = {
  price_1UUtpoRSkOmNEmoxmnO1G44Z: 'deck',   // Dad Shift $29
  price_1UUtpxRSkOmNEmoxjumeVMCo: 'phone',  // The Phone Talk $19
  price_1UVdfQRSkOmNEmoxE3vxHq7a: 'reset',  // The Reset $149
  price_1Uccm1RSkOmNEmoxXwJRoG9D: 'both',   // Dad Shift and The Phone Talk $39 (the bundle tile)
  price_1UhEquRSkOmNEmoxU1nwndPS: 'b52',    // 52 Saturday Mornings That Will Live Forever $29 (sold on its own)
  price_1UiMjhRSkOmNEmox8j13oWIt: 'rainy',  // The Rainy Day $12 (add on to the 52 offer, 2 Dec 2026)
  price_1UiMjiRSkOmNEmoxmJHx7tDz: 'council', // The Dad Council $39 (after checkout, 2 Dec 2026)
  price_1UhveWRSkOmNEmoxYsf1xlSl: 'all',    // 52 Saturday Mornings, with Dad Shift and The Phone Talk $29 (offer B, 1 Dec 2026)
};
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
  const email = (s.customer_details?.email || s.customer_email || '').trim();
  if (!url || !email) return res.status(200).json({ skipped: 'no-email-or-link' });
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
  if (!sr.ok) return res.status(200).json({ skipped: 'stripe', status: sr.status });
  const session = await sr.json();
  // 'no_payment_required' is an order made free by a 100 percent off promotion code (our test orders).
  if (session.payment_status !== 'paid' && session.payment_status !== 'no_payment_required') return res.status(200).json({ skipped: 'unpaid' });
  const email = session.customer_details?.email || session.customer_email;
  if (!email) return res.status(200).json({ skipped: 'no-email' });
  const name = (session.customer_details?.name || '').split(' ')[0] || undefined;
  const bought = new Set();
  let system = false;
  for (const li of session.line_items?.data || []) {
    const k = PRICES[li.price?.id];
    if (k === 'both') { bought.add('deck'); bought.add('phone'); }
    else if (k === 'all') { bought.add('b52'); bought.add('deck'); bought.add('phone'); system = true; }
    else if (k) bought.add(k);
  }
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
  if (paid || ours) {
    const names = { deck: 'Dad Shift', phone: 'The Phone Talk', reset: 'The Reset', b52: '52 Saturday Mornings', rainy: 'The Rainy Day', council: 'The Dad Council' };
    // A Dad Council card checkout lands on /thanks?p=council, whose Pixel event id is purchase_council_<session id>. Same id here, so Meta counts it once.
    const councilOnly = bought.size === 1 && bought.has('council');
    const sent = await sendEvent({
      event_name: 'Purchase',
      event_time: Math.floor(Date.now() / 1000),
      event_id: (councilOnly ? 'purchase_council_' : 'purchase_') + id,
      action_source: 'website',
      event_source_url: (system ? 'https://doty.media/summit' : 'https://doty.media/thanks'),
      user_data: userData(session),
      custom_data: { currency: 'USD', value: (session.amount_total || 0) / 100, content_name: system ? (bought.has('rainy') ? '52 Saturday Mornings with bonuses and The Rainy Day' : '52 Saturday Mornings with bonuses') : [...bought].map((k) => names[k]).join(' and '), order_id: id },
    }, { test: ours || !paid });
    out.meta = sent.status;
    out.meta_keys = sent.keys;
    if (sent.error) out.meta_error = sent.error;
  }
  return res.status(200).json(out);
}
