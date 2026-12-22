import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
process.env.JWT_SECRET = 'test-secret-test-secret-1234';
process.env.ENCRYPTION_KEY = 'test-key-test-key-test-key-1234';
process.env.NODE_ENV = 'test';
const { createApp } = await import('../src/app.js');
let server; let base;
before(async () => { server = createApp().listen(0); await new Promise((r) => server.once('listening', r)); base = `http://127.0.0.1:${server.address().port}`; });
after(() => server.close());
const call = (p, o = {}) => fetch(base + p, { headers: { 'Content-Type': 'application/json' }, ...o }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));

test('protected routes require authentication', async () => {
  for (const p of ['/api/v1/contacts', '/api/v1/campaigns', '/api/v1/analytics/dashboard', '/api/v1/integrations', '/api/v1/ai/status', '/api/v1/auth/me']) assert.equal((await call(p)).status, 401, p);
});
test('invalid or forged tokens are rejected', async () => {
  assert.equal((await call('/api/v1/contacts', { headers: { Authorization: 'Bearer nope' } })).status, 401);
});
test('registration input is validated before touching the database', async () => {
  const r = await call('/api/v1/auth/register', { method: 'POST', body: JSON.stringify({ name: 'A', email: 'not-an-email', password: 'short' }) });
  assert.equal(r.status, 400); assert.equal(r.body.success, false);
});
test('unsubscribe rejects forged tokens', async () => {
  const r = await fetch(`${base}/api/v1/public/unsubscribe/forged.token`, { method: 'POST' }); assert.equal(r.status, 400);
});
test('webhook requires a valid signature', async () => {
  const r = await call('/api/v1/webhooks/email', { method: 'POST', body: JSON.stringify({ events: [] }), headers: { 'Content-Type': 'application/json', 'x-webhook-signature': 'bad' } });
  assert.equal(r.status, 401);
});
test('health endpoint and 404 handler respond', async () => {
  assert.equal((await call('/health')).status, 503); assert.equal((await call('/nope')).status, 404);
});
