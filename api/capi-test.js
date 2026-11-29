// Temporary: sends one Meta Conversions API TEST event (needs a test_event_code from Events Manager > Test events).
// Test events never count toward ads or reports. Remove after the check.
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const code = String((req.query && req.query.code) || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 20);
  const token = process.env.META_CAPI_TOKEN;
  if (!code) return res.status(400).json({ ok: false, why: 'no code' });
  if (!token) return res.status(200).json({ ok: false, why: 'no token in env' });
  const r = await fetch(`https://graph.facebook.com/v21.0/3008122299534568/events?access_token=${encodeURIComponent(token)}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ test_event_code: code, data: [{ event_name: 'Purchase', event_time: Math.floor(Date.now() / 1000), event_id: 'purchase_test_' + Date.now(), action_source: 'website', event_source_url: 'https://doty.media/thanks', user_data: { em: ['b4c9a289323b21a01c3e940f150eb9b8c542587f1abfd8f0e1cc1ffc5e475514'] }, custom_data: { currency: 'USD', value: 29, content_name: 'Dad Shift' } }] }),
  });
  const j = await r.json().catch(() => ({}));
  return res.status(200).json({ ok: r.ok, status: r.status, events_received: j.events_received, error: j.error && j.error.message });
}
