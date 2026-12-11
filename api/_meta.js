// Shared Meta helpers (11 Dec 2026). Not a route: Vercel skips files in api/ that start with "_".
// One place builds the customer details Meta matches a Purchase on, so the Pixel (through /api/ours)
// and the Conversions API (stripe-webhook, oto) send the same hashed values for the same buyer.
import { createHash } from 'crypto';

export const DATASET = '3008122299534568';
export const OURS = (e) => /@doty\.media$/i.test(e || '') || /^dirk\.watters@gmail\.com$/i.test(e || '');

const sha = (v) => createHash('sha256').update(v).digest('hex');
const clean = (v) => String(v == null ? '' : v).trim().toLowerCase();

// Meta's normalizing rules: https://developers.facebook.com/docs/marketing-api/conversions-api/parameters/customer-information-parameters
// Returns hashed values keyed the way the Pixel's advanced matching wants them (em, ph, fn, ln, ct, st, zp, country, external_id).
export function hashedCustomer(session) {
  const cd = (session && session.customer_details) || {};
  const email = clean(cd.email || (session && session.customer_email));
  const out = {};
  if (!email) return out;
  out.em = sha(email);
  out.external_id = sha(email); // same id on both sides, so Meta can tie the buyer's browser and server events together
  const phone = String(cd.phone || '').replace(/\D/g, '');
  if (phone.length >= 7) out.ph = sha(phone.length === 10 ? '1' + phone : phone); // Stripe gives +1..., a bare 10 digit number is US
  const parts = clean(cd.name).split(/\s+/).filter(Boolean);
  if (parts.length) out.fn = sha(parts[0]);
  if (parts.length > 1) out.ln = sha(parts[parts.length - 1]);
  const a = cd.address || {};
  const ct = clean(a.city).replace(/[^a-z]/g, '');
  if (ct) out.ct = sha(ct);
  const country = clean(a.country).replace(/[^a-z]/g, '');
  if (country.length === 2) out.country = sha(country);
  const st = clean(a.state).replace(/[^a-z]/g, '');
  if (st.length === 2) out.st = sha(st);
  let zp = clean(a.postal_code).replace(/\s/g, '');
  if (country === 'us') zp = zp.replace(/\D/g, '').slice(0, 5);
  if (zp) out.zp = sha(zp);
  return out;
}

// The browser details saved on the Stripe session when the checkout opened (api/checkout.js).
export function browserDetails(session) {
  const md = (session && session.metadata) || {};
  const out = {};
  if (md.fbp) out.fbp = md.fbp;
  if (md.fbc) out.fbc = md.fbc;
  if (md.ip) out.client_ip_address = md.ip;
  if (md.ua) out.client_user_agent = md.ua;
  return out;
}

// Conversions API user_data: hashed fields go in arrays, browser fields as plain strings.
export function userData(session) {
  const h = hashedCustomer(session);
  const u = {};
  for (const k of Object.keys(h)) u[k] = [h[k]];
  return Object.assign(u, browserDetails(session));
}

// Sends one server event. META_TEST_CODE (optional) marks it as a Test Events event; tests only ever pass it for our own orders.
export async function sendEvent(event, opts = {}) {
  const token = process.env.META_CAPI_TOKEN;
  if (!token) return { status: 'no-token' };
  const body = { data: [event] };
  if (opts.test) {
    if (!process.env.META_TEST_CODE) return { status: 'skipped-ours' };
    body.test_event_code = process.env.META_TEST_CODE;
  }
  try {
    const r = await fetch(`https://graph.facebook.com/v21.0/${DATASET}/events?access_token=${encodeURIComponent(token)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    let j = null;
    try { j = await r.json(); } catch (e) {}
    const keys = Object.keys(event.user_data || {}).sort().join(',');
    // Logged so the Vercel logs show every send and which match keys went with it (never the values).
    console.log('meta capi', event.event_name, event.event_id, r.status, j && j.error ? (j.error.message || j.error.code) : 'ok', 'keys=' + keys, opts.test ? 'test' : 'live');
    return { status: r.status, error: j && j.error ? (j.error.message || j.error.code) : undefined, keys };
  } catch (e) {
    console.log('meta capi error', event.event_id, String(e && e.message));
    return { status: 'error' };
  }
}
