const events = new Set(['desktop_app_open', 'memo_written', 'pet_changed']);

async function usageRoute(req, send, provider) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 512) return send(413, { ok: false });
    chunks.push(chunk);
  }
  let data;
  try { data = JSON.parse(Buffer.concat(chunks).toString()); } catch {}
  if (!events.has(data?.name) || typeof data.client !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(data.client) ||
      !Number.isSafeInteger(data.session) || data.session <= 0) return send(400, { ok: false });
  const { GA4_MEASUREMENT_ID, GA4_API_SECRET } = process.env;
  if (!GA4_MEASUREMENT_ID || !GA4_API_SECRET) return send(503, { ok: false });
  const url = new URL('https://www.google-analytics.com/mp/collect');
  url.searchParams.set('measurement_id', GA4_MEASUREMENT_ID);
  url.searchParams.set('api_secret', GA4_API_SECRET);
  const result = await provider(url, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(4000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: data.client, events: [{ name: data.name, params: { session_id: data.session, engagement_time_msec: 1 } }] }) });
  return send(result.ok ? 200 : 502, { ok: result.ok });
}

module.exports = { usageRoute };
