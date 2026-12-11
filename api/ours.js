// Vercel serverless function: GET /api/ours?session_id=cs_...
// Says whether a checkout was one of our own test orders, so the Meta Pixel on the thank you pages
// doesn't send a Purchase for it (9 Dec 2026). Our own: any @doty.media address or dirk.watters@gmail.com.
// Also says whether the order was free (100 percent off code, amount 0), which is not a Purchase either,
// and gives the amount actually paid so the browser event carries the same value as the server one.
// Also gives the buyer's details, hashed (SHA-256, Meta's rules), for the Pixel's advanced matching on the Purchase (11 Dec 2026).
import { OURS, hashedCustomer } from './_meta.js';
export default async function handler(req, res) {
  const sid = String((req.query && req.query.session_id) || '');
  res.setHeader('Cache-Control', 'no-store');
  if (!/^cs_[A-Za-z0-9_]+$/.test(sid)) return res.status(400).json({ ours: false, free: false });
  const key = process.env.STRIPE_KEY;
  if (!key) return res.status(200).json({ ours: false, free: false });
  try {
    const r = await fetch('https://api.stripe.com/v1/checkout/sessions/' + encodeURIComponent(sid), { headers: { Authorization: `Bearer ${key}` } });
    const s = await r.json();
    if (!r.ok) return res.status(200).json({ ours: false, free: false });
    const paid = typeof s.amount_total === 'number' ? s.amount_total : null;
    return res.status(200).json({ ours: OURS(s.customer_details && s.customer_details.email), free: paid === 0, value: paid === null ? null : paid / 100, ud: hashedCustomer(s) });
  } catch (e) { return res.status(200).json({ ours: false, free: false }); }
}
