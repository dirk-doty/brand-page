// Vercel serverless function: POST /api/checkout
// Opens a Stripe Checkout Session for the card form that sits inside the offer box (embedded Checkout).
// Body: { bump: true | false }, { offer: 'b', rainy: true | false } or { offer: 'council' }. Three carts: Dad Shift, Dad Shift and The Phone Talk (the $39 bundle price),
// or the offer test's B side: 52 Saturday Mornings with Dad Shift and The Phone Talk as bonuses ($29, 1 Dec 2026).
// Needs in Vercel env: STRIPE_KEY (the restricted key, with Checkout Sessions set to Write).
// Fulfilment does not change: Stripe still sends checkout.session.completed to api/stripe-webhook.js, which reads the same price ids.

const PRICE = {
  deck: 'price_1UUtpoRSkOmNEmoxmnO1G44Z', // Dad Shift $29
  both: 'price_1Uccm1RSkOmNEmoxXwJRoG9D', // Dad Shift and The Phone Talk $39
  all: 'price_1UhveWRSkOmNEmoxYsf1xlSl', // 52 Saturday Mornings, with Dad Shift and The Phone Talk $29 (offer B)
  rainy: 'price_1UiMjhRSkOmNEmox8j13oWIt', // The Rainy Day $12, the add on to the 52 offer (2 Dec 2026)
  council: 'price_1UiMjiRSkOmNEmoxmJHx7tDz', // The Dad Council $39, offered on the thank you page after a 52 order (2 Dec 2026)
};
const SITES = ['https://doty.media', 'https://www.doty.media'];

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).end();
  const origin = req.headers.origin;
  if (origin && !SITES.includes(origin)) return res.status(403).end();
  const key = process.env.STRIPE_KEY;
  if (!key) return res.status(503).json({ error: 'not-configured' });

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  const cart = body && body.offer === 'council' ? 'council' : body && body.offer === 'b' ? 'all' : body && body.bump === true ? 'both' : 'deck';
  const rainy = cart === 'all' && body.rainy === true;

  const p = new URLSearchParams();
  p.set('mode', 'payment');
  p.set('ui_mode', 'embedded');
  p.set('line_items[0][price]', PRICE[cart]);
  p.set('line_items[0][quantity]', '1');
  if (rainy) { p.set('line_items[1][price]', PRICE.rainy); p.set('line_items[1][quantity]', '1'); }
  // The buyer's Meta browser details ride on the session, so the server Purchase from api/stripe-webhook.js
  // can carry the same browser id, click id, IP and browser as the Pixel event (11 Dec 2026).
  const ck = {};
  String(req.headers.cookie || '').split(';').forEach((c) => { const i = c.indexOf('='); if (i > 0) ck[c.slice(0, i).trim()] = c.slice(i + 1).trim(); });
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  const ua = String(req.headers['user-agent'] || '');
  if (/^fb\.\d\.\d+\.[\w.-]+$/.test(ck._fbp || '')) p.set('metadata[fbp]', ck._fbp.slice(0, 200));
  if (/^fb\.\d\.\d+\.[\w.-]+$/.test(ck._fbc || '')) p.set('metadata[fbc]', ck._fbc.slice(0, 500));
  if (ip) p.set('metadata[ip]', ip.slice(0, 64));
  if (ua) p.set('metadata[ua]', ua.slice(0, 500));
  p.set('allow_promotion_codes', 'true'); // the test orders use a 100 percent off code
  if (cart === 'all') {
    // The Saturday System: save the card so the DOTY Summit founding year can be added in one click on /summit, then /start (8 Dec 2026; /summit replaced /council 17 Dec 2026).
    p.set('customer_creation', 'always');
    p.set('payment_intent_data[setup_future_usage]', 'off_session');
    p.set('return_url', 'https://doty.media/summit?p=all&' + (rainy ? 'r=1&' : '') + 'session_id={CHECKOUT_SESSION_ID}');
    // Checkout recovery (Dirk's OK, 21 Dec 2026; no opt in box, his call 12:13pm MT): an unpaid form closes after
    // 30 minutes (Stripe's shortest, Max's timing), and Stripe makes a link that reopens the same order for 30 days.
    // api/stripe-webhook.js gets checkout.session.expired and hands opted in dads to the Kit recovery emails.
    p.set('after_expiration[recovery][enabled]', 'true');
    p.set('after_expiration[recovery][allow_promotion_codes]', 'false');
    p.set('expires_at', String(Math.floor(Date.now() / 1000) + 31 * 60));
    // The email field test (preview, Dec 2026). Half the dads get our own email field above the card form (ef 'b'); the order notes which half.
    // His email goes on the order, so Stripe's form shows it filled in, and if he walks away api/stripe-webhook.js finds it and starts the
    // recovery emails (it already reads customer_email). keep: he was already in Stripe's form, so this order is never shown; it only waits
    // with his email and closes in 31 minutes. If he bought, the webhook skips him: he has the buyer tag by then.
    if (body.ef === 'a' || body.ef === 'b') p.set('metadata[ef]', body.ef);
    const email = typeof body.email === 'string' ? body.email.trim() : '';
    if (email && email.length <= 254 && /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(email)) p.set('customer_email', email);
    if (body.keep === true) {
      if (!p.has('customer_email') || !origin) return res.status(400).json({ error: 'email' });
      p.set('metadata[ef_keep]', '1');
    }
  } else {
    p.set('return_url', 'https://doty.media/thanks?' + (cart === 'both' ? 'p=both&' : cart === 'council' ? 'p=council&' : '') + 'session_id={CHECKOUT_SESSION_ID}');
  }

  let r, j = null;
  try {
    r = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        'Stripe-Version': '2024-06-20', // pinned: on this version the embedded form is ui_mode "embedded"
      },
      body: p.toString(),
    });
    j = await r.json();
  } catch (e) {
    return res.status(502).json({ error: 'stripe-unreachable' });
  }
  if (!r.ok || !j || !j.client_secret) {
    return res.status(502).json({ error: 'stripe', type: j && j.error ? j.error.type : null, code: j && j.error ? (j.error.code || null) : null });
  }
  if (body.keep === true) return res.status(200).json({ saved: true });
  return res.status(200).json({ clientSecret: j.client_secret });
}
