// TEMPORARY (20 Dec 2026): one time backfill of Stripe buyers into Attio, and the live test. Removed right after.
import { buyerToAttio } from './_attio.js';
export const config = { maxDuration: 60 };
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).end();
  let b = req.body; if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } }
  if (!b || b.token !== '8d96dd3e601e7a56ac9667db49bd3f79') return res.status(403).end();
  const key = process.env.ATTIO_API_KEY;
  if (!key) return res.status(503).json({ error: 'no-attio-key' });
  if (b.delete_test) {
    const em = String(b.delete_test);
    if (!/\+attiotest@doty\.media$/i.test(em)) return res.status(400).end();
    const h = { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` };
    const f = await (await fetch('https://api.attio.com/v2/objects/people/records/query', { method: 'POST', headers: h, body: JSON.stringify({ filter: { email_addresses: em }, limit: 1 }) })).json();
    const id = f.data && f.data[0] && f.data[0].id.record_id;
    if (!id) return res.status(200).json({ deleted: false });
    const d = await fetch(`https://api.attio.com/v2/objects/people/records/${id}`, { method: 'DELETE', headers: h });
    return res.status(200).json({ deleted: d.status });
  }
  const out = [];
  for (const x of b.buyers || []) {
    const r = await buyerToAttio(key, { email: x.email, name: x.name, products: x.products, date: x.first });
    if (x.last && x.last !== x.first) r.second = await buyerToAttio(key, { email: x.email, name: x.name, products: [], date: x.last });
    out.push({ email: x.email, ...r });
  }
  return res.status(200).json(out);
}
