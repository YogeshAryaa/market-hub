import test from 'node:test';
import assert from 'node:assert/strict';
process.env.JWT_SECRET = 'test-secret-test-secret-1234';
process.env.ENCRYPTION_KEY = 'test-key-test-key-test-key-1234';
process.env.NODE_ENV = 'test';
const { applyTracking, readClickToken, readOpenToken, openToken, clickToken } = await import('../src/services/email/tracking.js');
const { computeScore, scoreLabel } = await import('../src/services/contacts/score.js');
const { classifyInbound, extractBouncedRecipients, isUnsubscribeRequest, referencedMessageId } = await import('../src/services/inbox/classify.js');
const { effectiveDailyLimit } = await import('../src/services/email/limits.js');

const mail = (o) => ({ from: { value: [{ address: o.from || 'a@b.co' }] }, subject: o.subject || 'Re: hi', headers: new Map(Object.entries(o.headers || {})), text: o.text || '', inReplyTo: o.inReplyTo, references: o.references });

test('click tracking rewrites only http(s) links and tokens cannot be forged or redirected elsewhere', () => {
  const out = applyTracking('<p><a href="https://x.com/a?b=1&amp;c=2">x</a> <a href="mailto:a@b.co">m</a></p>', 'abc', { clicks: true, opens: true });
  assert.ok(/public\/c\//.test(out)); assert.ok(out.includes('mailto:a@b.co')); assert.ok(/public\/o\/.+\.gif/.test(out));
  const tok = out.match(/public\/c\/([^"]+)"/)[1]; assert.deepEqual(readClickToken(tok), { id: 'abc', url: 'https://x.com/a?b=1&c=2' });
  assert.equal(readClickToken(tok.slice(0, -2) + 'zz'), null);
  assert.equal(readClickToken(clickToken('abc', 'javascript:alert(1)')), null);
  assert.equal(readOpenToken(openToken('abc')), 'abc'); assert.equal(readOpenToken('x.y'), null);
});
test('no tracking markup unless enabled', () => { assert.equal(applyTracking('<a href="https://x.com">x</a>', 'a', {}), '<a href="https://x.com">x</a>'); });
test('engagement score and labels', () => {
  assert.equal(computeScore({ replies: 1, clicks: 1, opens: 2 }), 56); assert.equal(scoreLabel(56), 'Hot');
  assert.equal(scoreLabel(computeScore({ opens: 5 })), 'Warm'); assert.equal(scoreLabel(0), 'Cold');
  assert.equal(computeScore({ bounced: 1 }), -50); assert.equal(computeScore({ unsubscribed: true, replies: 3 }), -100);
});
test('inbound classification: reply, auto-reply, bounce', () => {
  assert.equal(classifyInbound(mail({ text: 'Sounds good' })), 'reply');
  assert.equal(classifyInbound(mail({ subject: 'Out of office' })), 'auto_reply');
  assert.equal(classifyInbound(mail({ headers: { 'auto-submitted': 'auto-replied' } })), 'auto_reply');
  assert.equal(classifyInbound(mail({ from: 'MAILER-DAEMON@mx.google.com', subject: 'Delivery Status Notification (Failure)' })), 'bounce');
});
test('bounce recipient extraction ignores our own and daemon addresses', () => {
  assert.deepEqual(extractBouncedRecipients('Delivery to bad@x.com failed. From me@mine.com via mailer-daemon@g.com', ['me@mine.com']), ['bad@x.com']);
});
test('unsubscribe-by-reply detection', () => {
  assert.ok(isUnsubscribeRequest('Unsubscribe\n\n> quoted')); assert.ok(isUnsubscribeRequest('> old\nSTOP')); assert.ok(!isUnsubscribeRequest('Please stop by our office tomorrow'));
});
test('reply matching via our Message-ID', () => { assert.equal(referencedMessageId(mail({ inReplyTo: '<64b7f0f2a1b2c3d4e5f60718@marketinghub.local>' })), '64b7f0f2a1b2c3d4e5f60718'); assert.equal(referencedMessageId(mail({})), null); });
test('warm-up ramps gradually and respects the cap', () => {
  const start = new Date('2026-01-01'); const i = { dailyLimit: 200, warmupEnabled: true, warmupStartedAt: start };
  assert.equal(effectiveDailyLimit(i, new Date('2026-01-01T10:00:00Z')), 20); assert.equal(effectiveDailyLimit(i, new Date('2026-01-04T10:00:00Z')), 55);
  assert.equal(effectiveDailyLimit(i, new Date('2026-03-01')), 200); assert.equal(effectiveDailyLimit({ dailyLimit: 150 }), 150);
});
