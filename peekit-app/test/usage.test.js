const test = require('node:test');
const assert = require('node:assert/strict');
const { Readable } = require('node:stream');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createUsage } = require('../electron/usage');
const { usageRoute } = require('../server/usage');

test('consent, persisted notes and real changes yield only the three expected events', async t => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'peekit-usage-'));
  t.after(() => fs.rmSync(profile, { recursive: true, force: true }));
  const sent = [];
  const tracker = createUsage({ origin: 'https://example.org', profile,
    post: async (url, options) => { assert.equal(url.pathname, '/usage'); sent.push(JSON.parse(options.body)); } });
  const state = { settings: {}, notes: [{ id: 'old', text: 'private' }] };
  tracker.observe(state, true);
  tracker.petChanged();
  assert.equal(sent.length, 0);
  state.settings.usageStats = true;
  tracker.observe(state, false);
  state.notes.push({ id: 'new', text: '  ' });
  tracker.observe(state, false);
  state.notes[1].text = 'private';
  tracker.observe(state, false);
  tracker.observe(state, false);
  tracker.petChanged();
  state.settings.usageStats = false;
  tracker.observe(state, false);
  tracker.petChanged();
  assert.deepEqual(sent.map(e => e.name), ['desktop_app_open', 'memo_written', 'pet_changed']);
  assert.equal(new Set(sent.map(e => e.client)).size, 1);
  assert.deepEqual(Object.keys(sent[1]).sort(), ['client', 'name', 'session']);
  for (const [key, value] of Object.entries({ GA4_MEASUREMENT_ID: 'G-TEST', GA4_API_SECRET: 'test-only' })) {
    const previous = process.env[key];
    t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous; });
    process.env[key] = value;
  }
  const forwarded = [];
  async function deliver(data) {
    let status;
    await usageRoute(Readable.from([Buffer.from(JSON.stringify(data))]), code => { status = code; },
      async (url, opts) => { assert.equal(url.searchParams.get('api_secret'), 'test-only'); forwarded.push(JSON.parse(opts.body)); return { ok: true }; });
    return status;
  }
  for (const event of sent) assert.equal(await deliver({ ...event, text: 'private' }), 200);
  assert.equal(await deliver({ ...sent[0], name: 'unapproved' }), 400);
  assert.deepEqual(forwarded.map(data => data.events[0].name), sent.map(e => e.name));
  assert.ok(!JSON.stringify(forwarded).includes('private'));
});
