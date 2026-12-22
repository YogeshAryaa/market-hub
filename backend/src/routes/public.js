import { Router } from 'express';
import { Message } from '../models/Message.js';
import { Contact } from '../models/Contact.js';
import { Suppression } from '../models/SuppressionList.js';
import { ConsentRecord } from '../models/ConsentRecord.js';
import { readUnsubToken } from '../utils/tokens.js';
import { wrap } from '../utils/http.js';
import { readOpenToken, readClickToken } from '../services/email/tracking.js';
import { recomputeScore } from '../services/contacts/score.js';

const r = Router();
const page = (title, inner) => `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>body{font-family:system-ui,sans-serif;background:#f6f7f5;color:#1f2a24;display:grid;place-items:center;min-height:100vh;margin:0}main{background:#fff;padding:32px;border-radius:12px;max-width:420px;box-shadow:0 1px 3px #0002}button{background:#1f5f4a;color:#fff;border:0;padding:10px 18px;border-radius:8px;font-size:15px;cursor:pointer}</style></head><body><main>${inner}</main></body></html>`;

export async function unsubscribe(messageId) {
  const m = await Message.findById(messageId); if (!m) return false;
  const c = await Contact.findOne({ _id: m.contact, user: m.user }); if (!c) return false;
  if (c.status !== 'unsubscribed') {
    c.status = 'unsubscribed'; c.consent.email = { status: 'revoked', source: 'unsubscribe link', at: new Date() }; await c.save();
    await ConsentRecord.create({ user: m.user, contact: c._id, channel: 'email', status: 'revoked', source: 'unsubscribe link' });
  }
  await Suppression.updateOne({ user: m.user, email: m.toEmail, channel: 'email' }, { $setOnInsert: { reason: 'unsubscribed' } }, { upsert: true });
  await Message.updateMany({ contact: m.contact, user: m.user, status: { $in: ['queued', 'pending_approval'] } }, { status: 'cancelled' });
  await Message.updateOne({ _id: m._id }, { unsubscribedAt: new Date() });
  return true;
}

r.get('/unsubscribe/:token', wrap(async (req, res) => {
  if (!readUnsubToken(req.params.token)) return res.status(400).send(page('Invalid link', '<h2>This link is not valid</h2><p>It may have been copied incorrectly.</p>'));
  res.send(page('Unsubscribe', `<h2>Unsubscribe from these emails?</h2><p>You will stop receiving marketing emails from this sender.</p><form method="post"><button type="submit">Yes, unsubscribe me</button></form>`));
}));
// POST also serves RFC 8058 one-click unsubscribe from mail clients
r.post('/unsubscribe/:token', wrap(async (req, res) => {
  const id = readUnsubToken(req.params.token);
  if (!id || !(await unsubscribe(id))) return res.status(400).send(page('Invalid link', '<h2>This link is not valid</h2>'));
  res.send(page('Unsubscribed', '<h2>You have been unsubscribed</h2><p>You will not receive further marketing emails from this sender.</p>'));
}));
const GIF = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
const touch = async (id, click) => {
  const m = await Message.findById(id).select('user contact openedAt clickedAt'); if (!m) return;
  const now = new Date(); const set = { openedAt: m.openedAt || now }; const inc = { openCount: click ? 0 : 1 };
  if (click) { set.clickedAt = m.clickedAt || now; inc.clickCount = 1; }
  await Message.updateOne({ _id: id }, { $set: set, $inc: inc }); await recomputeScore(m.user, m.contact);
};
// Open pixel. Note: Apple Mail Privacy Protection and some scanners preload images, so opens are estimates.
r.get('/o/:file', wrap(async (req, res) => {
  const id = readOpenToken(req.params.file.replace(/\.gif$/i, ''));
  if (id) touch(id, false).catch(() => {});
  res.set({ 'Content-Type': 'image/gif', 'Cache-Control': 'no-store, max-age=0', 'Content-Length': GIF.length }).end(GIF);
}));
// Click redirect: only to the exact URL that was signed into the email.
r.get('/c/:token', wrap(async (req, res) => {
  const t = readClickToken(req.params.token); if (!t) return res.status(400).send(page('Invalid link', '<h2>This link is not valid</h2>'));
  touch(t.id, true).catch(() => {}); res.redirect(302, t.url);
}));
export default r;
