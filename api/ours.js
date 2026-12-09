// Vercel serverless function: GET /api/ours?session_id=cs_...
// Says whether a checkout was one of our own test orders, so the Meta Pixel on the thank you pages
// doesn't send a Purchase for it (9 Dec 2026). Our own: any @doty.media address or dirk.watters@gmail.com.
const OURS = (e) => /@doty\.media$/i.test(e || '') || /^dirk\.watters@gmail\.com$/i.test(e || '');
export default async function handler(req, res) {
  const sid = String((req.query && req.query.session_id) || '');
  res.setHeader('Cache-Control', 'no-store');
  if (!/^cs_[A-Za-z0-9_]+$/.test(sid)) return res.status(400).json({ ours: false });
  const key = process.env.STRIPE_KEY;
  if (!key) return res.status(200).json({ ours: false });
  try {
    const r = await fetch('https://api.stripe.com/v1/checkout/sessions/' + encodeURIComponent(sid), { headers: { Authorization: `Bearer ${key}` } });
    const s = await r.json();
    return res.status(200).json({ ours: !!(r.ok && OURS(s.customer_details && s.customer_details.email)) });
  } catch (e) { return res.status(200).json({ ours: false }); }
}
