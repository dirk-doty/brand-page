// Vercel serverless function: POST /api/crew
// The email step on doty.media/crew: a dad invited into a Dad Council enters his email and gets his copy of
// 52 Saturday Mornings That Will Live Forever (Dirk, 12 Dec 2026: "Its a list building opportunity.").
//
// OFF. With TAG or SEQUENCE at 0 this answers ok with off:true and touches nothing. The page then shows the open button
// without the line that says we emailed his copy, so it never claims an email that wasn't sent.
// To switch on after Dirk's OK: make the Kit tag for invited dads (NOT 52-saturdays-buyer, and left out of every
// 52 Saturdays sales send), make the one email sequence (delay 0 hours, published), put both ids below, then test with a real inbox.
//
// Needs KIT_API_KEY in Vercel env (already there for the other functions).

const TAG = 0;      // Kit tag: invited dads
const SEQUENCE = 0; // Kit sequence: delivers his copy

async function kit(method, path, key, body) {
  try {
    const r = await fetch(`https://api.kit.com/v4${path}`, {
      method,
      headers: { 'X-Kit-Api-Key': key, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: r.status };
  } catch (e) {
    return { status: 599 };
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
  if (typeof b === 'string') {
    try { return JSON.parse(b); } catch (e) { return {}; }
  }
  return (b && typeof b === 'object') ? b : {};
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).end();
  const body = await readBody(req);
  const email = (typeof body.email === 'string') ? body.email.trim().toLowerCase() : '';
  if (email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) return res.status(400).json({ ok: false });
  // The hidden field is only ever filled by a bot. Answer ok and do nothing.
  if (typeof body.company === 'string' && body.company.trim()) return res.status(200).json({ ok: true });

  const key = process.env.KIT_API_KEY;
  if (!TAG || !SEQUENCE || !key) return res.status(200).json({ ok: true, off: true });

  const made = await kit('POST', '/subscribers', key, { email_address: email, state: 'active' });
  const tag = await kit('POST', `/tags/${TAG}/subscribers`, key, { email_address: email });
  // Last, so he is tagged before the email goes out.
  const seq = await kit('POST', `/sequences/${SEQUENCE}/subscribers`, key, { email_address: email });
  const codes = [made.status, tag.status, seq.status];
  if (codes.some((c) => c >= 500 || c === 429 || c === 401)) return res.status(502).json({ ok: false });
  return res.status(200).json({ ok: true });
}
