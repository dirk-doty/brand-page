// Vercel serverless function: POST /api/dadscore
// Our own Dad Score (16 Dec 2026), in place of the ScoreApp scorecard. The page at /whatsyourdadscore calls it twice:
//
//   { step: 'start', first_name, email }
//     -> Kit: active subscriber, tagged assessment-started (no emails yet)
//     -> Attio: the person, on the Dads list as a Lead from the Dad Score
//   { step: 'finish', first_name, email, answers: [12 numbers, 0 to 3] }
//     -> we score it here, never in the browser
//     -> Kit: score, band, lowest section, results link and date on his record, tag assessment-taken,
//        then the scorecard follow-up sequence (email 1 reads the fields). Same as api/assessment.js did for ScoreApp.
//     -> Attio: the scores, his answers and the results link on his Dads list entry
//     -> answers { url } for the results page
//
// Needs KIT_API_KEY. ATTIO_API_KEY is optional: without it Attio is skipped and Kit still works.

import { QUESTIONS, scoreOf } from './_dadscore.js';

const SEQUENCE = 2958113;       // scorecard follow-up
const TAG = 25434785;           // assessment-taken
const STARTED_TAG = 27468417;   // assessment-started
const SITES = ['https://doty.media', 'https://www.doty.media'];
const ATTIO_LIST = 'dads';

function ok(email) { return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim()) && email.length < 200; }

async function call(base, method, path, headers, body) {
  try {
    const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body ? JSON.stringify(body) : undefined });
    let json = null;
    try { json = await r.json(); } catch (e) { /* no body */ }
    return { status: r.status, json };
  } catch (e) {
    return { status: 599, json: null };
  }
}
const kit = (key, method, path, body) => call('https://api.kit.com/v4', method, path, { 'X-Kit-Api-Key': key }, body);
const attio = (key, method, path, body) => call('https://api.attio.com/v2', method, path, { Authorization: `Bearer ${key}` }, body);

async function readBody(req) {
  let b = req.body;
  if (b === undefined) {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    b = Buffer.concat(chunks).toString('utf8');
  }
  if (Buffer.isBuffer(b)) b = b.toString('utf8');
  if (typeof b === 'string') { try { return JSON.parse(b); } catch (e) { return {}; } }
  return b || {};
}

// Attio: find or make the person by email, then put him on the Dads list (or update his entry).
// A dad already on the list keeps his stage (a Buyer stays a Buyer).
async function toAttio(key, { email, first_name, values }) {
  const out = {};
  const name = first_name ? [{ first_name, last_name: '', full_name: first_name }] : undefined;
  const person = await attio(key, 'PUT', '/objects/people/records?matching_attribute=email_addresses&multiselect_values=add', {
    data: { values: name ? { email_addresses: [email], name } : { email_addresses: [email] } },
  });
  out.person = person.status;
  const id = person.json && person.json.data && person.json.data.id && person.json.data.id.record_id;
  if (!id) return out;
  const entries = await attio(key, 'GET', `/objects/people/records/${id}/entries`);
  const list = (entries.json && entries.json.data) || [];
  const mine = list.find((e) => e.list_api_slug === ATTIO_LIST);
  if (mine && mine.entry_id) {
    out.entry = (await attio(key, 'PATCH', `/lists/${ATTIO_LIST}/entries/${mine.entry_id}`, { data: { entry_values: values } })).status;
  } else {
    out.entry = (await attio(key, 'POST', `/lists/${ATTIO_LIST}/entries`, {
      data: { parent_record_id: id, parent_object: 'people', entry_values: { stage: 'Lead', source: 'Dad Score', ...values } },
    })).status;
  }
  return out;
}

function report(out) {
  const codes = [out.subscriber, out.fields, out.tag, out.sequence, out.attio && out.attio.person, out.attio && out.attio.entry];
  if (codes.some((c) => typeof c === 'number' && c >= 300)) console.error('dadscore: a call failed', JSON.stringify(out));
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).end();
  const origin = req.headers.origin;
  if (origin && !SITES.includes(origin) && !/^https:\/\/brand-page-[a-z0-9-]+\.vercel\.app$/.test(origin)) return res.status(403).end();

  const body = await readBody(req);
  if (body.website) return res.status(200).json({ ok: true }); // the hidden field only a bot fills in
  const email = ok(body.email) ? body.email.trim().toLowerCase() : null;
  if (!email) return res.status(400).json({ error: 'email' });
  const first_name = (typeof body.first_name === 'string' && body.first_name.trim()) ? body.first_name.trim().replace(/[<>]/g, '').slice(0, 40) : undefined;
  const step = body.step === 'finish' ? 'finish' : 'start';

  const kitKey = process.env.KIT_API_KEY;
  const attioKey = process.env.ATTIO_API_KEY;
  const out = { step };
  const today = new Date().toISOString().slice(0, 10);

  if (step === 'start') {
    if (kitKey) {
      out.subscriber = (await kit(kitKey, 'POST', '/subscribers', { email_address: email, first_name, state: 'active' })).status;
      out.tag = (await kit(kitKey, 'POST', `/tags/${STARTED_TAG}/subscribers`, { email_address: email })).status;
    }
    if (attioKey) out.attio = await toAttio(attioKey, { email, first_name, values: {} });
    report(out);
    return res.status(200).json(out);
  }

  const s = scoreOf(body.answers);
  if (!s) return res.status(400).json({ error: 'answers' });
  const q = new URLSearchParams({ t: s.t, f: s.f, m: s.m, c: s.c, a: s.code });
  if (first_name) q.set('n', first_name);
  const url = `https://doty.media/your-score?${q.toString()}`;
  out.url = url;

  if (kitKey) {
    const fields = {
      assessment_date: today,
      assessment_score: String(s.t),
      assessment_band: s.band,
      assessment_lowest_section: s.lowName,
      assessment_results_link: url,
    };
    const made = await kit(kitKey, 'POST', '/subscribers', { email_address: email, first_name, state: 'active', fields });
    out.subscriber = made.status;
    const id = made.json && made.json.subscriber && made.json.subscriber.id;
    out.kit_id = id;
    // The create call does not rewrite fields on someone who already exists, so set them by id as well.
    if (id) out.fields = (await kit(kitKey, 'PUT', `/subscribers/${id}`, { fields })).status;
    out.tag = (await kit(kitKey, 'POST', `/tags/${TAG}/subscribers`, { email_address: email })).status;
    // Last, so the fields are on his record before email 1 goes out.
    out.sequence = (await kit(kitKey, 'POST', `/sequences/${SEQUENCE}/subscribers`, { email_address: email })).status;
  }

  if (attioKey) {
    const answers = QUESTIONS.map((x, i) => `${i + 1}. ${x.q}\n   ${x.a[Number(body.answers[i])]} (${body.answers[i]} of 3)`).join('\n');
    const values = {
      dad_score: s.t, score_fuse: s.f, score_time: s.m, score_corner: s.c,
      score_band: s.band, lowest_section: s.lowName, results_link: url, scored_on: today, score_answers: answers,
    };
    if (out.kit_id) values.kit_id = String(out.kit_id);
    out.attio = await toAttio(attioKey, { email, first_name, values });
  }

  // The dad always gets his results, even if Kit or Attio had a bad moment. A bad moment goes to the Vercel log.
  report(out);
  delete out.kit_id;
  return res.status(200).json(out);
}
