// What a Stripe order holds, and the notes that keep it counted once in Meta (22 Dec 2026). Not a route: Vercel skips files in api/ that start with "_".
// Meta joins two copies of a sale only when one comes from the page and the other from our server. Two copies from two pages count twice, and so do
// two from the server. So the page may send a sale once and the server may send it once. The order itself remembers, in the metadata of its payment in Stripe:
//   meta_server      when Meta took the order from our server (api/stripe-webhook.js)
//   meta_page        the key of the one browser tab that may send its sales from the page (api/ours.js)
//   sold_<offer>     when a one click offer was charged on this order (api/oto.js)

export const PRICES = {
  price_1UUtpoRSkOmNEmoxmnO1G44Z: 'deck',   // Dad Shift $29
  price_1UUtpxRSkOmNEmoxjumeVMCo: 'phone',  // The Phone Talk $19
  price_1UVdfQRSkOmNEmoxE3vxHq7a: 'reset',  // The Reset $149
  price_1Uccm1RSkOmNEmoxXwJRoG9D: 'both',   // Dad Shift and The Phone Talk $39 (the bundle tile)
  price_1UhEquRSkOmNEmoxU1nwndPS: 'b52',    // 52 Saturday Mornings That Will Live Forever $29 (sold on its own)
  price_1UiMjhRSkOmNEmox8j13oWIt: 'rainy',  // The Rainy Day $12 (add on to the 52 offer, 2 Dec 2026)
  price_1UiMjiRSkOmNEmoxmJHx7tDz: 'council', // The Dad Council $39 (after checkout, 2 Dec 2026)
  price_1UhveWRSkOmNEmoxYsf1xlSl: 'all',    // 52 Saturday Mornings, with Dad Shift and The Phone Talk $29 (offer B, 1 Dec 2026)
};
const NAMES = { deck: 'Dad Shift', phone: 'The Phone Talk', reset: 'The Reset', b52: '52 Saturday Mornings', rainy: 'The Rainy Day', council: 'The Dad Council' };

// The products in an order. "system" is The Saturday System: the 52 mornings with Dad Shift and The Phone Talk.
export function cart(session) {
  const bought = new Set();
  let system = false;
  for (const li of session.line_items?.data || []) {
    const k = PRICES[li.price?.id];
    if (k === 'both') { bought.add('deck'); bought.add('phone'); }
    else if (k === 'all') { bought.add('b52'); bought.add('deck'); bought.add('phone'); system = true; }
    else if (k) bought.add(k);
  }
  return { bought, system };
}

// The order as Meta hears it. The page and the server both build it here, so the id, the value and the name always match.
export function orderSale(session) {
  const { bought, system } = cart(session);
  // A Dad Council card checkout has its own id, the same one its one click version uses (api/oto.js).
  const councilOnly = bought.size === 1 && bought.has('council');
  const name = system ? (bought.has('rainy') ? '52 Saturday Mornings with bonuses and The Rainy Day' : '52 Saturday Mornings with bonuses')
    : [...bought].map((k) => NAMES[k]).join(' and ') || (session.line_items?.data || []).map((li) => li.description).join(' and ');
  return { id: (councilOnly ? 'purchase_council_' : 'purchase_') + session.id, value: (session.amount_total || 0) / 100, name };
}

// Writes one note on an order's payment. The first one to write it wins: Stripe refuses a different value sent under the same idempotency key.
// Answers 'saved', 'taken' (someone else wrote it first) or 'failed'. It never throws, so an order never stops here.
// The page and the webhook can reach for the same payment in the same second, so a busy answer (409 or 429) is tried again.
export async function note(stripeKey, payment, name, value) {
  let status = 0, type = null;
  for (let i = 0; i < 3; i++) {
    if (i) await new Promise((next) => setTimeout(next, 300));
    try {
      const r = await fetch(`https://api.stripe.com/v1/payment_intents/${payment}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${stripeKey}`, 'Content-Type': 'application/x-www-form-urlencoded', 'Idempotency-Key': `${name}-${payment}` },
        body: new URLSearchParams({ [`metadata[${name}]`]: value }).toString(),
        signal: AbortSignal.timeout(3000), // a dad may be waiting on this
      });
      if (r.ok) return 'saved';
      status = r.status;
      const j = await r.json().catch(() => null);
      type = j?.error?.type || null;
    } catch (e) { status = 0; type = String(e && e.message); }
    if (status !== 409 && status !== 429) break;
  }
  if (status === 409 || type === 'idempotency_error') return 'taken';
  console.error('order note failed', name, payment, status, type);
  return 'failed';
}
