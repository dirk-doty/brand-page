// Vercel serverless function: GET /api/f100
// How many of the first 100 founding spots are left: 100 minus paid 52 Saturday Mornings orders since launch (7 Dec 2026, 10pm MT).
// Counts Stripe Checkout Sessions that are complete, paid and over $0: the card form on /saturdays (return to /council or /thanks with p=all)
// and the Saturday System payment links. $0 test orders don't count.
const SINCE = 1796706000;
const LINKS = ['plink_1UkAq5RSkOmNEmoxycJm4GvB', 'plink_1UkApwRSkOmNEmox8rzHTgqP', 'plink_1UiMyDRSkOmNEmoxH9VLHjvi', 'plink_1UhvhARSkOmNEmoxaERX3Plp'];
const TOTAL = 100;
// Our own test orders don't take a founding spot.
const OURS = (e) => /@doty\.media$/i.test(e || '') || /^dirk\.watters@gmail\.com$/i.test(e || '');

export default async function handler(req, res) {
  const key = process.env.STRIPE_KEY;
  if (!key) return res.status(503).json({ error: 'not-configured' });
  let n = 0, after = '', pages = 0;
  try {
    while (pages < 5) {
      const q = new URLSearchParams({ limit: '100', status: 'complete', 'created[gte]': String(SINCE) });
      if (after) q.set('starting_after', after);
      const r = await fetch('https://api.stripe.com/v1/checkout/sessions?' + q, { headers: { Authorization: `Bearer ${key}` } });
      const j = await r.json();
      if (!r.ok || !j.data) return res.status(502).json({ error: 'stripe' });
      for (const s of j.data) {
        if (s.payment_status !== 'paid' || !(s.amount_total > 0)) continue;
        if (OURS(s.customer_details && s.customer_details.email)) continue;
        const ru = s.return_url || '';
        if (/[?&]p=all(&|$)/.test(ru) || LINKS.includes(s.payment_link)) n++;
      }
      pages++;
      if (!j.has_more || !j.data.length) break;
      after = j.data[j.data.length - 1].id;
    }
  } catch (e) { return res.status(502).json({ error: 'stripe' }); }
  const left = Math.max(0, TOTAL - n);
  res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=300');
  return res.status(200).json({ taken: n, left });
}
