// Gift delivery for The Saturday System (21 Dec 2026, Dirk: "would it not be better for the buyer to get an email after
// purchase where they can designate the buyer and when we get it"). Checkout is untouched. The order email carries a
// "Bought this as a gift?" button that opens doty.media/gift, where the buyer names the dad, his email and the day.
//
// Where things live (all in Kit, nothing new to host):
// - The buyer keeps the gift on her own Kit record: fields gift_to_name, gift_to_email, gift_when, gift_status, and the gift-giver tag.
//   A gift waiting for Christmas morning also has the gift-pending tag.
// - The dad is NOT put in Kit until his gift goes out, so nothing reaches him early and nothing spoils the surprise.
// - Delivery = create him in Kit with gift_from (her first name) and gift_when, tag 52-saturdays-buyer (so every Monday
//   Set for Saturday email reaches him and every selling email leaves him out), tag gift-recipient, and start the gift sequence.
//
// The Kit ids below are filled in when Dirk approves the build (none exist yet). Until then the API answers 'not-set-up'.
export const GIFT = {
  BUYER_TAG: 26601154,      // 52-saturdays-buyer: every Saturday System buyer has it; the Monday emails go to it
  // A real Saturday System buyer also gets these two (api/stripe-webhook.js, the 'all' order), so he does too: same product, and no selling email for them.
  ALSO_TAGS: [25434786, 25434787], // deck-buyer (Dad Shift), phone-talk-buyer (The Phone Talk)
  GIVER_TAG: null,          // gift-giver
  PENDING_TAG: null,        // gift-pending
  RECIPIENT_TAG: null,      // gift-recipient
  STUCK_TAG: null,          // gift-stuck: on her record while her gift needs a look (Kit failed on a scheduled run, or his address is blocked).
                            // The 8am and 2pm daily runs read this tag and report it. It comes off by itself once the gift is sent.
  SEQUENCE: null,           // "Gift: The Saturday System" (one email, sent at once)
};
// Christmas morning: Fri Dec 25 2026, 7am Mountain time (14:00 UTC). It is the fallback when her browser sends no time; the sender (vercel.json crons) picks up each gift once its time has passed.
export const XMAS_AT = Date.UTC(2026, 11, 25, 14, 0, 0); // 7am Mountain time, the fallback when her browser gives no time
// Christmas gifts go at 7am in her own time zone. Her page sends that moment; anything outside the world's
// 7am window (UTC+14 to UTC-12) falls back to XMAS_AT.
export const XMAS_FIRST = Date.UTC(2026, 11, 24, 17, 0, 0);
export const XMAS_LAST = Date.UTC(2026, 11, 25, 19, 0, 0);
export function xmasAt(v) { const n = Number(v); return Number.isFinite(n) && n >= XMAS_FIRST && n <= XMAS_LAST ? n : XMAS_AT; }
export const ready = () => !!(GIFT.GIVER_TAG && GIFT.PENDING_TAG && GIFT.RECIPIENT_TAG && GIFT.STUCK_TAG && GIFT.SEQUENCE);

// Also needs eight Kit custom fields: gift_to_name, gift_to_email, gift_when, gift_at, gift_status, gift_sent_at, gift_claim (on her: which sender run holds the gift), gift_from (on her: the name she typed; on him: who it is from; gift_when too).
const BASE = () => process.env.KIT_BASE || 'https://api.kit.com/v4';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// Kit allows about 120 calls a minute per key. On a 429 or a 5xx, wait and try again (three tries).
// patient = the daily run, which can wait 20 seconds on a 429. The form waits 1.5 seconds at most, so she isn't left hanging.
export async function kit(method, path, key, body, patient) {
  for (let i = 0; ; i++) {
    const r = await fetch(BASE() + path, {
      method,
      headers: { 'X-Kit-Api-Key': key, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    if ((r.status === 429 || r.status >= 500) && i < 2) { await wait(r.status === 429 && patient ? 20000 : 1500); continue; }
    let j = null;
    try { j = await r.json(); } catch (e) {}
    return { ok: r.ok, status: r.status, j };
  }
}

export const cleanEmail = (v) => String(v || '').trim().toLowerCase();
export const okEmail = (v) => /^[^\s@<>"]{1,64}@[^\s@<>"]{1,190}\.[a-z]{2,24}$/i.test(v) && v.length <= 254;
export const cleanName = (v) => String(v || '').replace(/[<>"{}%|\\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
// Stripe card names reach Kit as typed ("kate", "DIRK"). A name in one case is capped like a name; "McKenzie" stays as typed.
export const niceName = (v) => { const n = cleanName(v); return n && (n === n.toLowerCase() || n === n.toUpperCase()) ? n.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (m, a, c) => a + c.toUpperCase()) : n; };
// Her name on his email: what she typed on the gift page, else the first word of her Kit name.
export const giverName = (sub, typed) => niceName(typed) || niceName(((sub && sub.fields && sub.fields.gift_from) || '')) || niceName(((sub && sub.first_name) || '').split(' ')[0]);

// The buyer, checked against Kit: the id in her link must belong to the email in her link, and she must hold the buyer tag.
export async function findGiver(key, sid, email) {
  if (!/^\d{1,12}$/.test(String(sid || ''))) return { error: 'bad-link' };
  const s = await kit('GET', `/subscribers/${sid}`, key);
  const sub = s.j && s.j.subscriber;
  if (!s.ok || !sub) return { error: 'not-found' };
  if (cleanEmail(sub.email_address) !== cleanEmail(email)) return { error: 'not-found' };
  const t = await kit('GET', `/subscribers/${sid}/tags?per_page=1000`, key);
  if (!t.ok) return { error: 'kit' };
  const ids = ((t.j && t.j.tags) || []).map((x) => x.id);
  // Only full Saturday System buyers can give it: a playbook-only buyer also has BUYER_TAG but never bought Dad Shift or The Phone Talk.
  if (![GIFT.BUYER_TAG, ...GIFT.ALSO_TAGS].every((id) => ids.includes(id))) return { error: 'not-a-buyer' };
  // A dad who got it as a gift can't pass it on.
  if (ids.includes(GIFT.RECIPIENT_TAG)) return { error: 'not-a-buyer' };
  return { sub, fields: sub.fields || {}, tags: ids };
}

export function giftOf(fields) {
  const f = fields || {};
  if (!f.gift_to_email) return null;
  return { name: f.gift_to_name || '', from: f.gift_from || '', email: f.gift_to_email, when: f.gift_when || 'now', at: f.gift_when === 'christmas' ? xmasAt(f.gift_at) : 0, status: f.gift_status || 'pending', sent_at: f.gift_sent_at || '' };
}

// Has this address opted out of our email before (unsubscribed, bounced, complained)? Asked the moment she taps the
// button, so she can fix it on the spot. Unknown (Kit didn't answer) counts as no; delivery checks again before sending.
// Only these Kit states mean he told us no (or his inbox did). 'inactive' only means he never confirmed a form, so he can still get it.
const NO = ['cancelled', 'bounced', 'complained'];
export const optedOutState = (had) => !!(had && NO.includes(had.state));
export async function optedOut(key, email) {
  const look = await kit('GET', `/subscribers?email_address=${encodeURIComponent(email)}&status=all`, key);
  const had = look.ok && look.j && (look.j.subscribers || [])[0];
  return optedOutState(had);
}

// Send one gift. Safe to run twice: the tags and the sequence ignore a repeat, and the giver is marked sent last.
export async function deliver(key, giver, gift, patient) {
  const K = (m, p, b) => kit(m, p, key, b, patient);
  const from = giverName(giver, gift.from) || '';
  // A dad already on our list keeps the name he gave us. Her name for him is used only when we have none.
  const look = await K('GET', `/subscribers?email_address=${encodeURIComponent(gift.email)}&status=all`);
  if (!look.ok) return { ok: false, step: 'lookup', status: look.status }; // can't tell if he opted out: wait for the next run
  const had = look.j && (look.j.subscribers || [])[0];
  // He once unsubscribed, bounced or complained: we don't sign him back up. Her gift is marked blocked and gets the
  // gift-stuck tag. Her page shows the blocked screen, where she adds another email for him.
  if (optedOutState(had)) {
    const b = await K('PUT', `/subscribers/${giver.id}`, { email_address: giver.email_address, fields: { gift_status: 'blocked' } });
    if (!b.ok) return { ok: false, step: 'block-mark', status: b.status }; // still pending and tagged: the next run tries again
    await K('DELETE', `/tags/${GIFT.PENDING_TAG}/subscribers/${giver.id}`);
    await K('POST', `/tags/${GIFT.STUCK_TAG}/subscribers`, { email_address: giver.email_address });
    return { ok: false, step: 'blocked', blocked: true };
  }
  const make = await K('POST', '/subscribers', {
    email_address: gift.email,
    first_name: (had && had.first_name) ? undefined : (gift.name || undefined),
    state: 'active',
    fields: { gift_from: from, gift_when: gift.when },
  });
  if (!make.ok) return { ok: false, step: 'subscriber', status: make.status };
  for (const tag of [GIFT.BUYER_TAG, ...GIFT.ALSO_TAGS, GIFT.RECIPIENT_TAG]) {
    const t = await K('POST', `/tags/${tag}/subscribers`, { email_address: gift.email });
    if (!t.ok) return { ok: false, step: 'tag', tag, status: t.status };
  }
  const q = await K('POST', `/sequences/${GIFT.SEQUENCE}/subscribers`, { email_address: gift.email });
  if (!q.ok) return { ok: false, step: 'sequence', status: q.status };
  const when = new Date().toISOString().slice(0, 10);
  const mark = await K('PUT', `/subscribers/${giver.id}`, { email_address: giver.email_address, fields: { gift_status: 'sent', gift_sent_at: when } });
  if (!mark.ok) return { ok: false, step: 'mark', status: mark.status };
  await K('DELETE', `/tags/${GIFT.PENDING_TAG}/subscribers/${giver.id}`);
  await K('DELETE', `/tags/${GIFT.STUCK_TAG}/subscribers/${giver.id}`);
  return { ok: true, sent_at: when };
}
