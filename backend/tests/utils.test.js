import test from 'node:test';
import assert from 'node:assert/strict';
process.env.JWT_SECRET = 'test-secret-test-secret-1234';
process.env.ENCRYPTION_KEY = 'test-key-test-key-test-key-1234';
process.env.NODE_ENV = 'test';
const { personalize, variablesFor, findUnknownVariables } = await import('../src/utils/personalize.js');
const { encrypt, decrypt } = await import('../src/utils/crypto.js');
const { makeUnsubToken, readUnsubToken } = await import('../src/utils/tokens.js');
const { analyzeContent } = await import('../src/utils/contentCheck.js');
const { parseSheet, suggestMapping, toSheetBuffer } = await import('../src/services/contacts/importer.js');
const { classifyError, cleanHtml } = await import('../src/services/email/index.js');

test('personalization fills variables, supports fallbacks and escapes HTML', () => {
  const v = variablesFor({ firstName: 'Ana', company: 'A&B <Co>' }, { name: 'Sam' });
  assert.equal(personalize('Hi {{first_name}} at {{ company_name }}', v), 'Hi Ana at A&B <Co>');
  assert.equal(personalize('Hi {{last_name|there}}', v), 'Hi there');
  assert.equal(personalize('{{company_name}}', v, { html: true }), 'A&amp;B &lt;Co&gt;');
  assert.equal(personalize('{{unknown}}x', v), 'x');
  assert.deepEqual(findUnknownVariables('{{first_name}} {{foo}}'), ['foo']);
});
test('credential encryption round-trips and is non-deterministic', () => {
  const a = encrypt('s3cret!'); assert.notEqual(a, encrypt('s3cret!')); assert.equal(decrypt(a), 's3cret!');
  assert.throws(() => decrypt(a.slice(0, -4) + 'AAAA'));
});
test('unsubscribe tokens are tamper-proof', () => {
  const t = makeUnsubToken('64b7f0f2a1b2c3d4e5f60718');
  assert.equal(readUnsubToken(t), '64b7f0f2a1b2c3d4e5f60718');
  assert.equal(readUnsubToken(t.replace(/.$/, 'x')), null); assert.equal(readUnsubToken('abc'), null);
});
test('content check flags common problems', () => {
  const r = analyzeContent('ACT NOW!! FREE MONEY!!', '<p>Click here</p>');
  assert.ok(r.issues.some((i) => /spammy/.test(i.message))); assert.ok(r.score < 100);
});
test('CSV parsing, mapping suggestion and invalid file handling', () => {
  const csv = Buffer.from('First Name,Email Address,Company\nAna,ana@x.com,Acme\nBob,bad,Foo\n');
  const { headers, rows } = parseSheet(csv); assert.equal(rows.length, 2);
  assert.deepEqual(suggestMapping(headers), { firstName: 'First Name', email: 'Email Address', company: 'Company' });
  assert.throws(() => parseSheet(Buffer.from('only header\n')), /header row/);
});
test('export neutralises spreadsheet formula injection', () => {
  const out = toSheetBuffer([{ firstName: '=HYPERLINK("x")', email: 'a@b.co', consent: { email: { status: 'granted' } } }], 'csv').toString();
  assert.ok(out.includes("'=HYPERLINK"));
});
test('SMTP error classification', () => {
  assert.equal(classifyError({ responseCode: 550 }), 'bounce'); assert.equal(classifyError({ responseCode: 554 }), 'bounce');
  assert.equal(classifyError({ responseCode: 421 }), 'temporary'); assert.equal(classifyError({ code: 'ETIMEDOUT' }), 'temporary');
  assert.equal(classifyError({ code: 'EAUTH' }), 'config'); assert.equal(classifyError({ responseCode: 500 }), 'permanent');
});
test('HTML sanitiser strips scripts and event handlers', () => {
  const c = cleanHtml('<p onclick="x()">Hi</p><script>alert(1)</script><a href="javascript:alert(1)">l</a>');
  assert.ok(!/script|onclick|javascript:/i.test(c));
});
