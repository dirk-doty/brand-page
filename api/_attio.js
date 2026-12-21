// Attio helpers shared by /api/dadscore and /api/join (leads), /api/stripe-webhook and /api/oto (buyers).

const ATTIO_LIST = 'dads';

async function attio(key, method, path, body) {
  try {
    const r = await fetch('https://api.attio.com/v2' + path, {
      method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` }, body: body ? JSON.stringify(body) : undefined,
    });
    let json = null;
    try { json = await r.json(); } catch (e) { /* no body */ }
    return { status: r.status, json };
  } catch (e) {
    return { status: 599, json: null };
  }
}

// Find the person by email, or make him. A person who is already in Attio keeps the name he has there
// (a buyer's full name is never cut down to the first name he typed on the scorecard).
// Then put him on the Dads list, or update his entry. A dad already on the list keeps his stage and source.
// source: an option on the Dads list "Source" select.
export async function toAttio(key, { email, first_name, values, stage = 'Lead', source = 'Dad Score' }) {
  const out = {};
  const found = await attio(key, 'POST', '/objects/people/records/query', { filter: { email_addresses: email }, limit: 1 });
  let id = found.json && found.json.data && found.json.data[0] && found.json.data[0].id.record_id;
  if (id) {
    out.person = found.status;
  } else {
    const name = first_name ? [{ first_name, last_name: '', full_name: first_name }] : undefined;
    const made = await attio(key, 'PUT', '/objects/people/records?matching_attribute=email_addresses&multiselect_values=add', {
      data: { values: name ? { email_addresses: [email], name } : { email_addresses: [email] } },
    });
    out.person = made.status;
    out.new_person = true;
    id = made.json && made.json.data && made.json.data.id && made.json.data.id.record_id;
  }
  if (!id) return out;
  const entries = await attio(key, 'GET', `/objects/people/records/${id}/entries`);
  const list = (entries.json && entries.json.data) || [];
  const mine = list.find((e) => e.list_api_slug === ATTIO_LIST);
  if (mine && mine.entry_id) {
    out.entry = (await attio(key, 'PATCH', `/lists/${ATTIO_LIST}/entries/${mine.entry_id}`, { data: { entry_values: values } })).status;
  } else {
    out.entry = (await attio(key, 'POST', `/lists/${ATTIO_LIST}/entries`, {
      data: { parent_record_id: id, parent_object: 'people', entry_values: { stage, source, ...values } },
    })).status;
    out.new_entry = true;
  }
  return out;
}

// A buyer (20 Dec 2026, Dirk: "Why doesnt Attio just sync?"). Called after every paid Stripe order: the checkout webhook and the one click offers.
// Finds or makes the person (an existing person keeps his name), then puts him on the Dads list as a Buyer:
// stage Buyer, the products he bought added to "Products bought" (never removed), "First bought on" kept from his first order,
// "Last bought on" moved forward. A new entry gets Source "Direct purchase"; an existing entry keeps its source.
// Safe to run twice for the same order (Stripe retries): nothing is counted, products are only added if missing.
// products: titles of options on the Dads list "Products bought" select. date: 'YYYY-MM-DD'.
export async function buyerToAttio(key, { email, name, products = [], date }) {
  const out = {};
  if (!key || !email) return out;
  const found = await attio(key, 'POST', '/objects/people/records/query', { filter: { email_addresses: email }, limit: 1 });
  let id = found.json && found.json.data && found.json.data[0] && found.json.data[0].id.record_id;
  if (id) {
    out.person = found.status;
  } else {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    const values = { email_addresses: [email] };
    if (parts.length) values.name = [{ first_name: parts[0], last_name: parts.slice(1).join(' '), full_name: parts.join(' ') }];
    const made = await attio(key, 'PUT', '/objects/people/records?matching_attribute=email_addresses&multiselect_values=add', { data: { values } });
    out.person = made.status;
    out.new_person = true;
    id = made.json && made.json.data && made.json.data.id && made.json.data.id.record_id;
  }
  if (!id) return out;
  const entries = await attio(key, 'GET', `/objects/people/records/${id}/entries`);
  const mine = ((entries.json && entries.json.data) || []).find((e) => e.list_api_slug === ATTIO_LIST);
  if (mine && mine.entry_id) {
    const cur = await attio(key, 'GET', `/lists/${ATTIO_LIST}/entries/${mine.entry_id}`);
    const ev = (cur.json && cur.json.data && cur.json.data.entry_values) || {};
    const have = new Set((ev.products || []).map((v) => v.option && v.option.title).filter(Boolean));
    const first = ev.first_bought && ev.first_bought[0] && ev.first_bought[0].value;
    const last = ev.last_bought && ev.last_bought[0] && ev.last_bought[0].value;
    const values = { stage: 'Buyer' };
    const add = products.filter((p) => !have.has(p));
    if (add.length) values.products = add; // PATCH adds to a multiselect, it doesn't replace
    if (date && (!first || date < first)) values.first_bought = date;
    if (date && (!last || date > last)) values.last_bought = date;
    const r = await attio(key, 'PATCH', `/lists/${ATTIO_LIST}/entries/${mine.entry_id}`, { data: { entry_values: values } });
    out.entry = r.status;
    if (r.status >= 300) out.entry_error = r.json && r.json.message;
  } else {
    const values = { stage: 'Buyer', source: 'Direct purchase', products };
    if (date) { values.first_bought = date; values.last_bought = date; }
    const r = await attio(key, 'POST', `/lists/${ATTIO_LIST}/entries`, { data: { parent_record_id: id, parent_object: 'people', entry_values: values } });
    out.entry = r.status;
    out.new_entry = true;
    if (r.status >= 300) out.entry_error = r.json && r.json.message;
  }
  return out;
}

// Stripe time (seconds) to the date in Mountain Time, the day Dirk would call it.
export const mtDate = (s) => new Date((s || Date.now() / 1000) * 1000).toLocaleDateString('en-CA', { timeZone: 'America/Denver' });
