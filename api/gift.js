// Vercel serverless function: /api/gift (21 Dec 2026). See api/_gift.js for how a gift works.
// GET  /api/gift?s=<kit subscriber id>&e=<her email>  -> what the page should show (a form, a gift waiting, or a gift sent)
// POST /api/gift { s, e, from, name, email, when: 'now' | 'christmas', at: her 7am on Dec 25 in ms } -> saves the gift, and sends it at once when when = 'now'
// The link comes from the order email, which Kit fills with her subscriber id and email. Both must match a Saturday System buyer.
// Needs KIT_API_KEY.
import { GIFT, XMAS_LAST, xmasAt, optedOut, ready, kit, cleanEmail, okEmail, cleanName, niceName, giverName, findGiver, giftOf, deliver } from './_gift.js';

const SITES = ['https://doty.media', 'https://www.doty.media'];

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const key = process.env.KIT_API_KEY;
  if (!key || !ready()) return res.status(503).json({ error: 'not-set-up' });

  if (req.method === 'GET') {
    const g = await findGiver(key, req.query.s, req.query.e);
    if (g.error) return res.status(g.error === 'kit' ? 502 : 404).json({ error: g.error });
    return res.status(200).json({ ok: true, xmas: Date.now() < XMAS_LAST, from: giverName(g.sub), gift: giftOf(g.fields) });
  }
  if (req.method !== 'POST') return res.status(405).end();
  // Browsers always send Origin on this POST. No Origin, or another site's, is refused.
  const origin = req.headers.origin;
  if (!origin || !SITES.includes(origin) && !/^https:\/\/brand-page-[a-z0-9-]+-doty-s-projects\.vercel\.app$/.test(origin)) return res.status(403).end();

  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } }
  b = b || {};
  const name = cleanName(b.name);
  const fromTyped = niceName(b.from);
  const email = cleanEmail(b.email);
  let when = b.when === 'christmas' ? 'christmas' : 'now';
  const at = when === 'christmas' ? xmasAt(b.at) : 0;
  if (when === 'christmas' && Date.now() >= at) when = 'now';
  if (!name) return res.status(400).json({ error: 'name' });
  if (!okEmail(email)) return res.status(400).json({ error: 'email' });

  const g = await findGiver(key, b.s, b.e);
  if (g.error) return res.status(g.error === 'kit' ? 502 : 404).json({ error: g.error });
  if (email === cleanEmail(g.sub.email_address)) return res.status(400).json({ error: 'same-email' });
  const from = giverName(g.sub, fromTyped);
  if (!from) return res.status(400).json({ error: 'from' });
  const had = giftOf(g.fields);
  // A blocked gift can be pointed at another address by her, so no one has to step in. A sent gift can't change.
  if (had && had.status === 'sent') return res.status(409).json({ error: 'already-' + had.status, gift: had });

  // An address that opted out before can't get the gift. Tell her now, on both paths, so a Christmas gift never fails quietly on the day.
  if (await optedOut(key, email)) {
    // She was changing a waiting gift: stop the old one too, so nothing goes out that her screen doesn't show.
    if (had && had.status === 'pending') {
      await kit('PUT', `/subscribers/${g.sub.id}`, key, { email_address: g.sub.email_address, fields: { gift_to_name: name, gift_from: from, gift_to_email: email, gift_when: when, gift_at: '', gift_status: 'blocked', gift_sent_at: '' } });
      await kit('DELETE', `/tags/${GIFT.PENDING_TAG}/subscribers/${g.sub.id}`, key);
    }
    return res.status(200).json({ ok: true, gift: { name, email, when, status: 'blocked', sent_at: '' } });
  }

  // Save the gift on her record first, so a failure later still leaves it for the daily run to send.
  const save = await kit('PUT', `/subscribers/${g.sub.id}`, key, {
    email_address: g.sub.email_address,
    fields: { gift_to_name: name, gift_from: from, gift_to_email: email, gift_when: when, gift_at: when === 'christmas' ? String(at) : '', gift_status: 'pending', gift_sent_at: '' },
  });
  if (!save.ok) return res.status(502).json({ error: 'kit' });
  const giv = await kit('POST', `/tags/${GIFT.GIVER_TAG}/subscribers`, key, { email_address: g.sub.email_address });
  if (!giv.ok) return res.status(502).json({ error: 'kit' });
  // The daily run finds waiting gifts by this tag. If it doesn't stick, tell her now, so no gift is lost quietly.
  const pend = await kit('POST', `/tags/${GIFT.PENDING_TAG}/subscribers`, key, { email_address: g.sub.email_address });
  if (!pend.ok) return res.status(502).json({ error: 'kit' });
  const gift = { name, from, email, when, at: when === 'christmas' ? at : 0, status: 'pending', sent_at: '' };

  if (when === 'christmas') return res.status(200).json({ ok: true, gift });
  const d = await deliver(key, g.sub, gift);
  // If Kit stumbles here, the gift stays pending and the daily run sends it. She still sees a done screen.
  if (d.blocked) return res.status(200).json({ ok: true, gift: Object.assign(gift, { status: 'blocked' }) });
  if (!d.ok) return res.status(200).json({ ok: true, gift, queued: true });
  return res.status(200).json({ ok: true, gift: Object.assign(gift, { status: 'sent', sent_at: d.sent_at }) });
}
