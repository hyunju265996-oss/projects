import { usageRoute } from '../../server/usage.js';

export const config = {
  path: '/usage',
  rateLimit: { action: 'rate_limit', windowLimit: 120, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};

export default async function usage(request) {
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } });
  const respond = (status, body) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
  try {
    return await usageRoute(request.body ?? [], respond, fetch);
  } catch {
    return respond(502, { ok: false });
  }
}
