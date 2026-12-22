// Vercel cron (Pro plan, checked 21 Dec): GET /api/gift-send, four times a day (02:15, 08:15, 14:15, 20:15 UTC) and every half hour across
// Christmas morning (Dec 24 17:00 to Dec 25 19:30 UTC). See api/_gift.js.
// Sends every gift still pending whose day has come: Christmas gifts once Fri Dec 25 7am MT has passed, and any
// "now" gift that Kit failed to send at the time. Vercel signs the call with CRON_SECRET; without it nothing runs.
import { GIFT, ready, kit, giftOf, deliver } from './_gift.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) return res.status(401).end();
  const key = process.env.KIT_API_KEY;
  if (!key || !ready()) return res.status(503).json({ error: 'not-set-up' });

  const out = { sent: [], waiting: 0, failed: [], blocked: [] };
  const stopAt = Date.now() + 30000; // leave room inside the 60 second limit; the next run picks up the rest
  let after = '';
  for (let page = 0; page < 20; page++) {
    // status=all: Kit lists only active subscribers by default, and a buyer who unsubscribed after picking Christmas must still get her gift sent.
    const l = await kit('GET', `/tags/${GIFT.PENDING_TAG}/subscribers?status=all&per_page=500${after ? '&after=' + encodeURIComponent(after) : ''}`, key, null, true);
    if (!l.ok) return res.status(502).json(Object.assign(out, { error: 'kit-list' }));
    for (const row of (l.j && l.j.subscribers) || []) {
      if (Date.now() > stopAt) { out.more = true; break; }
      const s = await kit('GET', `/subscribers/${row.id}`, key, null, true);
      const giver = s.j && s.j.subscriber;
      const gift = giver && giftOf(giver.fields);
      if (!gift || gift.status !== 'pending') { await kit('DELETE', `/tags/${GIFT.PENDING_TAG}/subscribers/${row.id}`, key, null, true); continue; }
      if (gift.when === 'christmas' && Date.now() < gift.at) { out.waiting++; continue; }
      const d = await deliver(key, giver, gift, true);
      if (d.ok) out.sent.push(row.id); else if (d.blocked) out.blocked.push(row.id); else {
        out.failed.push({ id: row.id, step: d.step, status: d.status });
        // Still pending, so the next run tries again. The stuck tag lets the daily runs see it in the meantime.
        await kit('POST', `/tags/${GIFT.STUCK_TAG}/subscribers`, key, { email_address: giver.email_address }, true);
      }
    }
    const p = l.j && l.j.pagination;
    if (out.more || !p || !p.has_next_page) break;
    after = p.end_cursor;
  }
  return res.status(200).json(out);
}
