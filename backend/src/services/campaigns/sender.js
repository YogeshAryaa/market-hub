import { Message } from '../../models/Message.js';
import { Campaign } from '../../models/Campaign.js';
import { Contact } from '../../models/Contact.js';
import { Integration } from '../../models/Integration.js';
import { Suppression } from '../../models/SuppressionList.js';
import { User } from '../../models/User.js';
import { sendEmail, classifyError } from '../email/index.js';
import { makeUnsubToken } from '../../utils/tokens.js';
import { enqueue, TempError } from '../../queues/index.js';
import { emitToUser } from '../realtime.js';
import { logger } from '../../config/logger.js';
import { effectiveDailyLimit } from '../email/limits.js';

const startOfDay = () => { const d = new Date(); d.setUTCHours(0, 0, 0, 0); return d; };

// Protect sender reputation: pause automatically when too many addresses bounce.
export async function checkHealth(campaignId) {
  const agg = await Message.aggregate([{ $match: { campaign: campaignId, status: { $in: ['sent', 'delivered', 'bounced', 'failed'] } } }, { $group: { _id: '$status', n: { $sum: 1 } } }]);
  const c = Object.fromEntries(agg.map((a) => [a._id, a.n])); const attempted = (c.sent || 0) + (c.delivered || 0) + (c.bounced || 0) + (c.failed || 0);
  const rate = attempted ? (c.bounced || 0) / attempted : 0;
  if (attempted >= 20 && rate > 0.05) {
    const r = await Campaign.findOneAndUpdate({ _id: campaignId, status: 'processing' }, { status: 'paused', pauseReason: `Paused automatically: ${Math.round(rate * 100)}% of addresses bounced (limit 5%). Clean your list, then resume.` }, { new: true });
    if (r) emitToUser(r.user, 'campaign:update', { id: String(campaignId), status: 'paused' });
  }
}

export async function maybeComplete(campaignId, userId) {
  const open = await Message.exists({ campaign: campaignId, status: { $in: ['queued', 'sending'] } });
  if (!open) {
    const r = await Campaign.updateOne({ _id: campaignId, status: { $in: ['processing', 'queued'] } }, { status: 'completed', completedAt: new Date() });
    if (r.modifiedCount) emitToUser(userId, 'campaign:update', { id: String(campaignId), status: 'completed' });
  }
}

const finish = async (msg, patch) => {
  await Message.updateOne({ _id: msg._id }, patch);
  emitToUser(msg.user, 'campaign:update', { id: String(msg.campaign), messageId: String(msg._id), status: patch.status });
  if (['bounced', 'failed'].includes(patch.status)) await checkHealth(msg.campaign);
  await maybeComplete(msg.campaign, msg.user);
};

// Processes one queued message. Safe to call twice for the same id: the atomic
// queued -> sending claim guarantees a message is only ever sent once.
export async function processMessage(id, attempt = 0, maxAttempts = 4) {
  const msg = await Message.findOneAndUpdate({ _id: id, status: 'queued' }, { status: 'sending', $inc: { attempts: 1 } }, { new: true });
  if (!msg) return 'skipped';
  const release = (extra = {}) => Message.updateOne({ _id: id }, { status: 'queued', $inc: { attempts: -1 }, ...extra });

  const campaign = await Campaign.findById(msg.campaign).lean();
  if (!campaign || campaign.status === 'cancelled') return finish(msg, { status: 'cancelled' });
  if (campaign.status === 'paused') { await release(); return 'paused'; }

  const [contact, suppressed, integration, user] = await Promise.all([
    Contact.findOne({ _id: msg.contact, user: msg.user }).lean(),
    Suppression.exists({ user: msg.user, email: msg.toEmail, channel: 'email' }),
    Integration.findOne({ _id: msg.integration, user: msg.user }),
    User.findById(msg.user).lean(),
  ]);
  if (!contact || contact.status !== 'active' || contact.consent?.email?.status !== 'granted' || suppressed) {
    return finish(msg, { status: 'skipped', error: 'Recipient is no longer eligible (unsubscribed, suppressed or consent withdrawn)' });
  }
  if (!integration || !user) return finish(msg, { status: 'failed', error: 'Sending account no longer exists' });

  const sentToday = await Message.countDocuments({ integration: integration._id, status: { $in: ['sent', 'delivered'] }, sentAt: { $gte: startOfDay() } });
  if (sentToday >= effectiveDailyLimit(integration)) {
    await release();
    await enqueue(id, 60 * 60 * 1000);
    return 'daily-limit';
  }

  try {
    const info = await sendEmail({ integration, user, to: msg.toEmail, subject: msg.subject, body: msg.body, unsubscribeToken: makeUnsubToken(msg._id), messageId: String(msg._id), tracking: (campaign.trackOpens || campaign.trackClicks) ? { opens: campaign.trackOpens, clicks: campaign.trackClicks } : undefined });
    await finish(msg, { status: 'sent', sentAt: new Date(), providerMessageId: info.messageId, $unset: { error: 1 } });
    return 'sent';
  } catch (err) {
    const kind = classifyError(err);
    logger.warn({ id: String(id), kind, err: err.message }, 'send failed');
    if (kind === 'temporary' && attempt + 1 < maxAttempts) {
      await release({ error: `Retrying: ${err.message}` });
      throw new TempError(err.message);
    }
    if (kind === 'bounce') {
      await Suppression.updateOne({ user: msg.user, email: msg.toEmail, channel: 'email' }, { $setOnInsert: { reason: 'bounced' } }, { upsert: true });
      return finish(msg, { status: 'bounced', error: err.message });
    }
    if (kind === 'config') await Integration.updateOne({ _id: integration._id }, { connectionStatus: 'error' });
    return finish(msg, { status: 'failed', error: err.message });
  }
}

// Messages stuck in "sending" after a crash may or may not have been delivered.
// They are never re-sent automatically (to avoid duplicates); they are flagged for review.
export async function recoverOnStartup() {
  const stuck = await Message.updateMany({ status: 'sending', updatedAt: { $lt: new Date(Date.now() - 5 * 60 * 1000) } }, { status: 'failed', error: 'Worker stopped mid-send; outcome unknown, not retried to avoid a duplicate email' });
  const queued = await Message.find({ status: 'queued' }).select('_id campaign').lean();
  const paused = new Set((await Campaign.find({ status: 'paused' }).select('_id').lean()).map((c) => String(c._id)));
  let i = 0;
  for (const m of queued) if (!paused.has(String(m.campaign))) await enqueue(m._id, (i++ % 50) * 2000);
  return { recoveredStuck: stuck.modifiedCount, requeued: i };
}
