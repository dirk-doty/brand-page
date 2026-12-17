// ONE TIME, 17 Dec 2026: copy the Dad Score dads already in Kit (ScoreApp days) into Attio's Dads list.
// Remove this file once the backfill has run.
// POST { token, tag, after } -> works through one page of the tag's subscribers, answers { results, next }.

import crypto from 'node:crypto';
import { toAttio } from './_attio.js';

const HASH = '66833ca1334d2fedc9caa78f56d1062c16f850897fbe30041ac861b205df2352';
const TAGS = [25434785, 27468417]; // assessment-taken, assessment-started

async function kit(key, path) {
  const r = await fetch('https://api.kit.com/v4' + path, { headers: { 'X-Kit-Api-Key': key } });
  return { status: r.status, json: await r.json().catch(() => null) };
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } }
  b = b || {};
  const h = crypto.createHash('sha256').update(String(b.token || '')).digest('hex');
  if (h !== HASH) return res.status(404).end();
  const tag = Number(b.tag);
  if (!TAGS.includes(tag)) return res.status(400).json({ error: 'tag' });
  const kitKey = process.env.KIT_API_KEY, attioKey = process.env.ATTIO_API_KEY;
  if (!kitKey || !attioKey) return res.status(500).json({ error: 'keys' });

  const page = await kit(kitKey, `/tags/${tag}/subscribers?per_page=8&status=all${b.after ? '&after=' + encodeURIComponent(b.after) : ''}`);
  const subs = (page.json && page.json.subscribers) || [];
  const results = [];
  for (const s of subs) {
    const email = String(s.email_address || '').toLowerCase();
    if (!email || /@doty\.media$/.test(email)) { results.push({ email, skipped: 'ours' }); continue; }
    const one = await kit(kitKey, `/subscribers/${s.id}`);
    const sub = (one.json && one.json.subscriber) || {};
    const f = sub.fields || {};
    const values = { kit_id: String(s.id) };
    const score = parseInt(f.assessment_score, 10);
    if (!Number.isNaN(score)) values.dad_score = score;
    if (f.assessment_band) values.score_band = f.assessment_band;
    if (f.assessment_lowest_section) values.lowest_section = f.assessment_lowest_section;
    if (/^\d{4}-\d{2}-\d{2}$/.test(f.assessment_date || '')) values.scored_on = f.assessment_date;
    if (/^https:\/\/doty\.media\//.test(f.assessment_results_link || '')) values.results_link = f.assessment_results_link;
    const out = await toAttio(attioKey, { email, first_name: (s.first_name || '').trim(), values, stage: s.state === 'active' ? 'Lead' : 'Unsubscribed' });
    results.push({ email, state: s.state, score: values.dad_score, ...out });
  }
  const p = (page.json && page.json.pagination) || {};
  return res.status(200).json({ kit: page.status, results, next: p.has_next_page ? p.end_cursor : null });
}
