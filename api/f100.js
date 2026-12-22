// Vercel serverless function: GET /api/f100
// How many of the first 100 founding spots are left: 100 minus paid 52 Saturday Mornings orders since launch (7 Dec 2026, 10pm MT).
// Counts Stripe Checkout Sessions that are complete, paid and over $0: the card form on /saturdays (return to /council or /thanks with p=all)
// and the Saturday System payment links. $0 test orders don't count.
//
// full_at is when the founding bonus stops (22 Dec 2026): null while spots are left, then one fixed time that every page, email and the app follow.
// An order whose card form opened before it gets the bonus. It's the 100th payment plus 15 minutes, because the number a dad sees can be six
// minutes old (the cache line at the bottom). A dad who saw a spot left gets one.
// The day after it fills, write the time here as a fixed value: Stripe lists the newest orders first, and past 2,000 of them the 100th would move.
const SINCE = 1796706000;
const LINKS = ['plink_1UkAq5RSkOmNEmoxycJm4GvB', 'plink_1UkApwRSkOmNEmox8rzHTgqP', 'plink_1UiMyDRSkOmNEmoxH9VLHjvi', 'plink_1UhvhARSkOmNEmoxaERX3Plp'];
const TOTAL = 100;
const LAST_CALL = 15 * 60;
// Our own test orders don't take a founding spot.
const OURS = (e) => /@doty\.media$/i.test(e || '') || /^dirk\.watters@gmail\.com$/i.test(e || '');

export default async function handler(req, res) {
  const key = process.env.STRIPE_KEY;
  if (!key) return res.status(503).json({ error: 'not-configured' });
  const paid = []; // when each counted order was paid
  let after = '', pages = 0;
  try {
    while (pages < 20) {
      const q = new URLSearchParams({ limit: '100', status: 'complete', 'created[gte]': String(SINCE), 'expand[]': 'data.payment_intent' });
      if (after) q.set('starting_after', after);
      const r = await fetch('https://api.stripe.com/v1/checkout/sessions?' + q, { headers: { Authorization: `Bearer ${key}` } });
      const j = await r.json();
      if (!r.ok || !j.data) return res.status(502).json({ error: 'stripe' });
      for (const s of j.data) {
        if (s.payment_status !== 'paid' || !(s.amount_total > 0)) continue;
        if (OURS(s.customer_details && s.customer_details.email)) continue;
        const ru = s.return_url || '';
        if (/[?&]p=all(&|$)/.test(ru) || LINKS.includes(s.payment_link)) paid.push((s.payment_intent && s.payment_intent.created) || s.created);
      }
      pages++;
      if (!j.has_more || !j.data.length) break;
      after = j.data[j.data.length - 1].id;
    }
  } catch (e) { return res.status(502).json({ error: 'stripe' }); }
  const left = Math.max(0, TOTAL - paid.length);
  const last = paid.sort((a, b) => a - b)[TOTAL - 1];
  const full_at = last ? new Date((last + LAST_CALL) * 1000).toISOString() : null;
  res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300');
  return res.status(200).json({ taken: paid.length, left, full_at });
}
