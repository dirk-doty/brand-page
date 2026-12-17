// Attio helpers shared by /api/dadscore and the one time backfill.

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
export async function toAttio(key, { email, first_name, values, stage = 'Lead' }) {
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
      data: { parent_record_id: id, parent_object: 'people', entry_values: { stage, source: 'Dad Score', ...values } },
    })).status;
    out.new_entry = true;
  }
  return out;
}
