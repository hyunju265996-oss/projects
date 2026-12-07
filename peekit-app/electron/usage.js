const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

function createUsage({ origin, profile, post = fetch }) {
  let endpoint;
  try {
    const url = new URL('/usage', origin);
    if (url.protocol === 'https:' || (url.protocol === 'http:' && url.hostname === '127.0.0.1')) endpoint = url;
  } catch { /* Collection stays off until a server is configured. */ }
  let client, enabled = false, launched = false;
  const session = Math.floor(Date.now() / 1000);
  const written = new Set();
  const hasText = n => [n.title, n.text].some(value => typeof value === 'string' && value.trim());
  function track(name) {
    if (!enabled || !endpoint) return;
    try {
      if (!client) {
        const file = path.join(profile, 'usage-id');
        if (fs.existsSync(file)) client = fs.readFileSync(file, 'utf8').trim();
        if (!/^[0-9a-f-]{36}$/.test(client || '')) {
          const id = randomUUID();
          fs.writeFileSync(file, id, { mode: 0o600 });
          client = id;
        }
      }
      void post(endpoint, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5000),
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ client, session, name }) }).catch(() => {});
    } catch { /* Analytics must never interrupt a local action. */ }
  }
  function observe(state, baseline) {
    enabled = state?.settings?.usageStats === true;
    if (enabled && !launched) { launched = true; track('desktop_app_open'); }
    for (const item of Array.isArray(state?.trash) ? state.trash : []) if (item?.note?.id) written.add(item.note.id);
    for (const note of Array.isArray(state?.notes) ? state.notes : []) {
      if (!note?.id || written.has(note.id) || !hasText(note)) continue;
      written.add(note.id);
      if (!baseline) track('memo_written');
    }
  }
  return { observe, petChanged: () => track('pet_changed') };
}

module.exports = { createUsage };
