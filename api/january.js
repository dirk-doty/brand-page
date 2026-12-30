// Vercel serverless function: POST /api/january
// The SATURDAY comment bot (30 Dec 2026). A dad comments SATURDAY, the bot asks for his email, and Manychat posts it here.
//
//   { email }
//     -> Kit: subscriber, tagged january-mornings-free, added to the "January mornings delivery" sequence (Kit's name for it), which emails
//        him the four Saturday mornings right away. The sequence sends nothing until its email is published in Kit.
//
// This keeps the Kit key on our side, so Manychat never holds it.
// Safe to send twice: the subscriber and the tag are found, never doubled, and Kit doesn't restart a sequence he finished.
// Every dad who gives an email is subscribed right then, with no confirm link, and gets the email (Dirk, 30 Dec 2026).
// A dad who unsubscribed before: Kit won't let our API turn him back on. We add him to our Kit form, Kit sends its own
// "confirm your subscription" email right away (tested 30 Dec 2026 on our own address). Its link puts him back on the list.
// A dad who marked us as spam, or whose address bounced, stays off. We never work around that.
// We answer with what the bot does next:
//   next: 'email'  he's on the list and the email is on its way.
//   next: 'pdf'    Kit can't send him our email right now, so the bot gives him the PDF in the chat.
// Open to the web the way /api/dadscore is: one address can only ever get this one email, once.
//
// Needs KIT_API_KEY.

const TAG = 28048533;           // january-mornings-free
const SEQUENCE = 3037503;       // January mornings delivery
const FORM = 10144460;          // Newsletter site. Its confirm email is Kit's own default.
const SITES = ['https://doty.media', 'https://www.doty.media'];
const KIT_WAIT = 3500;          // ms for one Kit call. Two rounds at most, so the bot has its answer in 7 seconds.

function ok(email) { return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim()) && email.length < 200; }

async function kit(key, path, body) {
  try {
    const r = await fetch('https://api.kit.com/v4' + path, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Kit-Api-Key': key }, body: JSON.stringify(body), signal: AbortSignal.timeout(KIT_WAIT),
    });
    let json = null;
    try { json = await r.json(); } catch (e) { /* no body */ }
    return { status: r.status, json };
  } catch (e) {
    return { status: 599, json: null };
  }
}

async function readBody(req) {
  let b = req.body;
  if (b === undefined) {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    b = Buffer.concat(chunks).toString('utf8');
  }
  if (Buffer.isBuffer(b)) b = b.toString('utf8');
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { return {}; } }
  return b || {};
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).end();
  const origin = req.headers.origin; // Manychat sends none. A web page that isn't ours is turned away.
  if (origin && !SITES.includes(origin)) return res.status(403).end();

  const body = await readBody(req);
  // The bot sends his whole reply, so "it's joe@example.com, thanks!" works too.
  const said = typeof body.email === 'string' ? body.email.slice(0, 1000) : '';
  const found = (said.match(/[^\s@<>()\[\],;:"']+@[^\s@<>()\[\],;:"']+/) || [said])[0].replace(/[.!?]+$/, '');
  const email = ok(found) ? found.trim().toLowerCase() : null;
  if (!email) return res.status(400).json({ error: 'email' });

  const key = process.env.KIT_API_KEY;
  if (!key) {
    console.error('january: KIT_API_KEY is missing');
    return res.status(500).json({ error: 'setup' });
  }

  const made = await kit(key, '/subscribers', { email_address: email, state: 'active' });
  const dad = made.json && made.json.subscriber;
  if (made.status === 422) return res.status(400).json({ error: 'email' }); // Kit says it isn't a real address
  if (!dad || !dad.id) {
    console.error('january: Kit did not take the email', made.status);
    return res.status(502).json({ error: 'kit' });
  }

  if (dad.state !== 'active') {
    const back = ['cancelled', 'inactive'].includes(dad.state) ? (await kit(key, `/forms/${FORM}/subscribers`, { email_address: email })).status : null;
    console.warn('january: Kit has this one as not active', JSON.stringify({ kit_id: dad.id, state: dad.state, confirm_email: back }));
    return res.status(200).json({ ok: true, active: false, next: 'pdf' });
  }

  const [tag, seq] = await Promise.all([
    kit(key, `/tags/${TAG}/subscribers`, { email_address: email }),
    kit(key, `/sequences/${SEQUENCE}/subscribers`, { email_address: email }),
  ]);
  if (tag.status >= 300 || seq.status >= 300) console.error('january: check this one', JSON.stringify({ kit_id: dad.id, tag: tag.status, sequence: seq.status }));

  // The sequence is what sends his mornings, so without it this counts as a failure.
  if (seq.status >= 300) return res.status(502).json({ error: 'kit' });
  return res.status(200).json({ ok: true, active: true, next: 'email' });
}
