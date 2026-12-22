import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import { Integration } from '../../models/Integration.js';
import { Message } from '../../models/Message.js';
import { Contact } from '../../models/Contact.js';
import { InboxMessage } from '../../models/InboxMessage.js';
import { Suppression } from '../../models/SuppressionList.js';
import { decrypt } from '../../utils/crypto.js';
import { classifyInbound, fromAddress, extractBouncedRecipients, isUnsubscribeRequest, referencedMessageId } from './classify.js';
import { recomputeScore } from '../contacts/score.js';
import { checkHealth } from '../campaigns/sender.js';
import { unsubscribe } from '../../routes/public.js';
import { emitToUser } from '../realtime.js';
import { logger } from '../../config/logger.js';

export const imapClient = (i) => {
  const c = new ImapFlow({ host: i.imapHost, port: i.imapPort || 993, secure: i.imapSecure !== false, auth: { user: i.username, pass: decrypt(i.encryptedPassword) }, logger: false, socketTimeout: 60000 });
  c.on('error', () => {}); return c;
};
export async function verifyImap(i) { const c = imapClient(i); await c.connect(); await c.logout(); }

export async function processInbound(integration, parsed) {
  const userId = integration.user; const from = fromAddress(parsed);
  const mid = parsed.messageId || undefined;
  if (!from || from === integration.fromEmail.toLowerCase() || from === integration.username.toLowerCase()) return null;
  if (mid && await InboxMessage.exists({ user: userId, messageIdHeader: mid })) return null;
  let kind = classifyInbound(parsed); const text = String(parsed.text || '').slice(0, 30000);
  const doc = { user: userId, integration: integration._id, direction: 'in', kind, fromEmail: from, fromName: parsed.from?.value?.[0]?.name, toEmail: integration.fromEmail, subject: parsed.subject || '(no subject)', text, messageIdHeader: mid, inReplyTo: parsed.inReplyTo, date: parsed.date || new Date() };

  if (kind === 'bounce') {
    for (const email of extractBouncedRecipients(text, [integration.fromEmail, integration.username])) {
      const m = await Message.findOneAndUpdate({ user: userId, toEmail: email, status: { $in: ['sent', 'delivered'] }, sentAt: { $gte: new Date(Date.now() - 30 * 864e5) } }, { status: 'bounced', error: 'Bounce notice received' }, { sort: { sentAt: -1 }, new: true });
      if (m) { await Suppression.updateOne({ user: userId, email, channel: 'email' }, { $setOnInsert: { reason: 'bounced' } }, { upsert: true }); await checkHealth(m.campaign); await recomputeScore(userId, m.contact); doc.message = m._id; doc.campaign = m.campaign; doc.contact = m.contact; }
    }
  } else {
    const refId = referencedMessageId(parsed);
    const sent = (refId && await Message.findOne({ _id: refId, user: userId })) || await Message.findOne({ user: userId, toEmail: from, status: { $in: ['sent', 'delivered'] } }).sort({ sentAt: -1 });
    const contact = await Contact.findOne({ user: userId, email: from });
    if (sent) { doc.message = sent._id; doc.campaign = sent.campaign; }
    if (contact) doc.contact = contact._id;
    if (kind === 'reply' && sent) {
      await Message.updateOne({ _id: sent._id, repliedAt: null }, { repliedAt: new Date() });
      await Message.updateMany({ campaign: sent.campaign, contact: sent.contact, step: { $gt: 0 }, status: { $in: ['queued', 'pending_approval'] } }, { status: 'cancelled' });
      await Contact.updateOne({ _id: sent.contact }, { lastRepliedAt: new Date() }); await recomputeScore(userId, sent.contact);
      if (isUnsubscribeRequest(text)) { await unsubscribe(sent._id); doc.subject = `[Unsubscribe request] ${doc.subject}`; }
    }
  }
  const saved = await InboxMessage.create(doc); emitToUser(userId, 'inbox:new', { id: String(saved._id), kind });
  return saved;
}

export async function pollIntegration(integration) {
  const client = imapClient(integration); let max = integration.imapLastUid || 0; let processed = 0;
  await client.connect(); const lock = await client.getMailboxLock('INBOX');
  try {
    let uids = integration.imapLastUid
      ? (await client.search({ uid: `${integration.imapLastUid + 1}:*` }, { uid: true })).filter((u) => u > integration.imapLastUid)
      : await client.search({ since: new Date(Date.now() - 14 * 864e5) }, { uid: true });
    uids = (uids || []).sort((a, b) => a - b).slice(-200);
    if (!uids.length && !integration.imapLastUid) max = Math.max(0, (client.mailbox?.uidNext || 1) - 1);
    if (uids.length) {
      const sources = []; for await (const m of client.fetch(uids, { uid: true, source: true }, { uid: true })) sources.push({ uid: m.uid, source: m.source });
      for (const m of sources) { try { if (await processInbound(integration, await simpleParser(m.source))) processed++; } catch (e) { logger.warn({ err: e.message }, 'inbound message failed'); } max = Math.max(max, m.uid); }
    }
  } finally { lock.release(); await client.logout().catch(() => {}); }
  await Integration.updateOne({ _id: integration._id }, { imapLastUid: max, imapLastCheckedAt: new Date(), imapError: '' });
  return processed;
}
export async function pollAll(userId) {
  const q = { imapEnabled: true, imapHost: { $exists: true } }; if (userId) q.user = userId;
  let total = 0;
  for (const i of await Integration.find(q)) {
    try { total += await pollIntegration(i); } catch (e) { await Integration.updateOne({ _id: i._id }, { imapError: String(e.message).slice(0, 200), imapLastCheckedAt: new Date() }); logger.warn({ err: e.message }, 'IMAP poll failed'); }
  }
  return total;
}
