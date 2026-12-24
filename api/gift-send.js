// Vercel cron (Pro plan, checked 21 Dec): GET /api/gift-send, four times a day (02:15, 08:15, 14:15, 20:15 UTC). See api/_gift.js.
// Sends every gift still pending whose day has come: Christmas gifts once Fri Dec 25 7am MT has passed, and any
// "now" gift that Kit failed to send at the time.
// Who may run it: with CRON_SECRET set, only a call signed with it (Vercel signs its own cron calls).
// Without it (no one can add the secret before Dec 28), only a call that says it is Vercel's cron AND comes within
// 3 minutes of one of the cron slots in vercel.json. Any other call returns at once and never touches Kit, so a
// stranger can't use up our Kit limit (the order webhook shares the key). Inside a slot, each gift is claimed before
// it is sent, so two runs at the same moment can't both send it.
import { GIFT, ready, kit, giftOf, deliver } from './_gift.js';

const SLACK = 3 * 60 * 1000;
// The cron slots in vercel.json, in UTC: 02:15, 08:15, 14:15, 20:15 every day. The Christmas morning half hours below are past
// (the gift option goes live after Christmas) and vercel.json no longer calls them; they stay so the Christmas tests still run.
export function inSlot(t) {
  for (const d of [-1, 0, 1]) {
    const day = new Date(t + d * 86400000);
    const y = day.getUTCFullYear(), m = day.getUTCMonth(), dd = day.getUTCDate();
    for (const h of [2, 8, 14, 20]) if (Math.abs(t - Date.UTC(y, m, dd, h, 15)) <= SLACK) return true;
  }
  const first = Date.UTC(2026, 11, 24, 17, 0), last = Date.UTC(2026, 11, 25, 19, 30);
  for (let s = first; s <= last; s += 30 * 60000) if (Math.abs(t - s) <= SLACK) return true;
  return false;
}
export function allowed(req, now) {
  const secret = process.env.CRON_SECRET;
  const h = req.headers || {};
  if (secret) return h.authorization === `Bearer ${secret}`;
  return /^vercel-cron\//i.test(String(h['user-agent'] || '')) && inSlot(now);
}
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const CLAIM_WAIT = () => Number(process.env.GIFT_CLAIM_WAIT_MS || 3000);
const CLAIM_LIFE = 10 * 60 * 1000;

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!allowed(req, Date.now())) return res.status(process.env.CRON_SECRET ? 401 : 204).end();
  const run = Math.random().toString(36).slice(2, 10);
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
      // Claim it: skip a gift another run claimed in the last 10 minutes, write our run id, wait, read it back,
      // and send only if our id is still the one on her record.
      const held = String((giver.fields || {}).gift_claim || '').split(':');
      if (held[0] && held[0] !== run && Date.now() - Number(held[1] || 0) < CLAIM_LIFE) { out.claimed = (out.claimed || 0) + 1; continue; }
      const c = await kit('PUT', `/subscribers/${giver.id}`, key, { email_address: giver.email_address, fields: { gift_claim: `${run}:${Date.now()}` } }, true);
      if (!c.ok) { out.failed.push({ id: row.id, step: 'claim', status: c.status }); continue; }
      await pause(CLAIM_WAIT());
      const again = await kit('GET', `/subscribers/${row.id}`, key, null, true);
      const now2 = again.j && again.j.subscriber;
      if (!now2 || String((now2.fields || {}).gift_claim || '').split(':')[0] !== run) { out.claimed = (out.claimed || 0) + 1; continue; }
      const gift2 = giftOf(now2.fields);
      if (!gift2 || gift2.status !== 'pending') continue;
      const d = await deliver(key, now2, gift2, true);
      if (d.ok) out.sent.push(row.id); else if (d.blocked) out.blocked.push(row.id); else {
        out.failed.push({ id: row.id, step: d.step, status: d.status });
        // Let go of it, so the next run can try at once.
        await kit('PUT', `/subscribers/${giver.id}`, key, { email_address: giver.email_address, fields: { gift_claim: '' } }, true);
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
