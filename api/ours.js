// Vercel serverless function: POST /api/ours  { session_id: 'cs_...', key: '...' }
// An order page asks which sales it may tell Meta about (public/px.js). Only one browser tab ever gets them (22 Dec 2026):
// before that, each new phone or computer that opened the order link sent the Purchase again, and Meta counted orders nobody placed.
//   key    a random word the page keeps for its tab. The first one to ask owns the order, and the order remembers it (api/_sales.js).
//   ours   one of our own test orders: any @doty.media address or dirk.watters@gmail.com (9 Dec 2026). The page sends nothing at all.
//   sales  what the page may send now, with the same id, value and name as the server Purchase. Empty for free, unpaid and old orders.
//   ud     the buyer's details, hashed (SHA-256, Meta's rules), for the Pixel's advanced matching (11 Dec 2026). Only the browser that owns the order gets them.
import { OURS, hashedCustomer } from './_meta.js';
import { orderSale, note } from './_sales.js';
import { OFFERS } from './oto.js';

// Meta joins the page's copy of a sale with the server's when they come within about five minutes of each other. Later than that it counts both,
// so once the server's copy is four minutes old the page stays quiet. If the server never sent it, the page has an hour from the payment.
const JOINED = 4 * 60;
const UNSENT = 60 * 60;

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).end();
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  const sid = String((body && body.session_id) || '');
  const me = String((body && body.key) || '');
  const nothing = { ours: false, sales: [] };
  if (!/^cs_[A-Za-z0-9_]+$/.test(sid) || !/^[a-z0-9]{16,64}$/.test(me)) return res.status(400).json(nothing);
  const key = process.env.STRIPE_KEY;
  if (!key) return res.status(503).json(nothing);

  let s = null;
  try {
    const r = await fetch(`https://api.stripe.com/v1/checkout/sessions/${sid}?expand[]=line_items&expand[]=payment_intent`, { headers: { Authorization: `Bearer ${key}` } });
    if (r.ok) s = await r.json();
  } catch (e) {}
  if (!s) return res.status(502).json(nothing);
  if (OURS(s.customer_details?.email || s.customer_email)) return res.status(200).json({ ours: true, sales: [] });
  // An order from the Summit order form is counted by our server alone (api/_summit-form.js), so no page ever sends it (23 Dec 2026).
  if (s.metadata?.summit_offer) return res.status(200).json(nothing);
  // The same goes for an order from the Opening Day order form (api/_opening-day.js, 1 Jan 2027).
  if (s.metadata?.opening_day) return res.status(200).json(nothing);
  const pay = s.payment_intent; // none on a subscription checkout. With nowhere to keep the note, the server's copy counts it alone.
  if (s.payment_status !== 'paid' || !(s.amount_total > 0) || !pay) return res.status(200).json(nothing);

  const now = Date.now() / 1000;
  const notes = pay.metadata || {};
  const recent = (name) => now - Date.parse(notes[name]) / 1000 < JOINED;
  const sales = [];
  if (notes.meta_server ? recent('meta_server') : now - pay.created < UNSENT) sales.push(orderSale(s));
  for (const [offer, O] of Object.entries(OFFERS)) if (recent('sold_' + offer)) sales.push({ id: O.event + sid, value: O.cents / 100, name: O.name });

  // If Stripe can't save the key we still count: losing an order is worse, and the tab remembers what it sent.
  const mine = notes.meta_page ? notes.meta_page === me : sales.length > 0 && (await note(key, pay.id, 'meta_page', me)) !== 'taken';
  return res.status(200).json(mine ? { ours: false, sales, ud: hashedCustomer(s) } : nothing);
}
