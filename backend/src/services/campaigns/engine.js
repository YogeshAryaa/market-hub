import { Contact } from '../../models/Contact.js';
import { Message } from '../../models/Message.js';
import { Campaign } from '../../models/Campaign.js';
import { Integration } from '../../models/Integration.js';
import { Suppression } from '../../models/SuppressionList.js';
import { User } from '../../models/User.js';
import { personalize, variablesFor } from '../../utils/personalize.js';
import { enqueue } from '../../queues/index.js';
import { AppError } from '../../utils/http.js';
import { cleanHtml } from '../email/index.js';
import { emitToUser } from '../realtime.js';
import { effectiveDailyLimit } from '../email/limits.js';

export async function audienceFor(userId, listId) {
  const q = { user: userId };
  if (listId) q.lists = listId;
  const contacts = await Contact.find(q).lean();
  const suppressed = new Set((await Suppression.find({ user: userId, channel: 'email' }).select('email').lean()).map((s) => s.email));
  const excluded = { noEmail: 0, noConsent: 0, unsubscribed: 0, blocked: 0, suppressed: 0 };
  const eligible = [];
  for (const c of contacts) {
    if (!c.email) excluded.noEmail++;
    else if (c.status === 'unsubscribed') excluded.unsubscribed++;
    else if (c.status === 'blocked') excluded.blocked++;
    else if (suppressed.has(c.email)) excluded.suppressed++;
    else if (c.consent?.email?.status !== 'granted') excluded.noConsent++;
    else eligible.push(c);
  }
  let recentlyContacted = 0;
  if (eligible.length) {
    const since = new Date(Date.now() - 7 * 864e5);
    recentlyContacted = (await Message.distinct('contact', { user: userId, contact: { $in: eligible.map((c) => c._id) }, step: 0, sentAt: { $gte: since } })).length;
  }
  return { total: contacts.length, eligible, excluded, recentlyContacted };
}

const spacing = (campaign) => 60000 / Math.max(1, campaign.ratePerMinute || 20);

export async function startCampaign(campaign) {
  const user = await User.findById(campaign.user).lean();
  if (!campaign.subject?.trim() || !campaign.body?.trim()) throw new AppError(400, 'Add a subject and a message before starting');
  if (!user.physicalAddress) throw new AppError(400, 'Add your business postal address in Settings first. It is required in the footer of marketing emails.');
  const integration = campaign.integration
    ? await Integration.findOne({ _id: campaign.integration, user: campaign.user })
    : (await Integration.findOne({ user: campaign.user, isDefault: true })) || (await Integration.findOne({ user: campaign.user }));
  if (!integration) throw new AppError(400, 'Connect an SMTP sending account in Integrations first');

  const { eligible } = await audienceFor(campaign.user, campaign.list);
  if (!eligible.length) throw new AppError(400, 'No eligible recipients. Contacts need an email address and email consent, and must not be unsubscribed.');
  const day = new Date(); day.setUTCHours(0, 0, 0, 0);
  const sentToday = await Message.countDocuments({ integration: integration._id, status: { $in: ['sent', 'delivered'] }, sentAt: { $gte: day } });
  const limit = effectiveDailyLimit(integration);
  if (sentToday + eligible.length > limit) {
    throw new AppError(400, `This would exceed today's limit of ${limit}${integration.warmupEnabled ? ' (warm-up ramp)' : ''} for "${integration.name}" (${sentToday} already sent today). Use a smaller list or raise the limit if your provider allows it.`);
  }

  const good = (campaign.variations || []).filter((v) => v.subject && v.body);
  const variants = good.length ? good : [{ subject: campaign.subject, body: campaign.body }];
  const docs = eligible.map((c, i) => {
    const vi = i % variants.length; const vars = variablesFor(c, user);
    return {
      user: campaign.user, campaign: campaign._id, contact: c._id, integration: integration._id, step: 0, toEmail: c.email, variationIndex: vi, status: 'queued',
      subject: personalize(variants[vi].subject, vars), body: cleanHtml(personalize(variants[vi].body, vars, { html: true })),
    };
  });
  try { await Message.insertMany(docs, { ordered: false }); } catch (e) { if (e.code !== 11000 && !e.writeErrors) throw e; }

  if (integration.warmupEnabled && !integration.warmupStartedAt) await Integration.updateOne({ _id: integration._id }, { warmupStartedAt: new Date() });
  await Campaign.updateOne({ _id: campaign._id }, { status: 'processing', startedAt: new Date(), integration: integration._id, $unset: { pauseReason: 1 } });
  const queued = await Message.find({ campaign: campaign._id, step: 0, status: 'queued' }).select('_id').lean();
  for (let i = 0; i < queued.length; i++) await enqueue(queued[i]._id, Math.round(i * spacing(campaign)));
  emitToUser(campaign.user, 'campaign:update', { id: String(campaign._id), status: 'processing' });
  return { recipients: queued.length };
}

export async function requeueCampaign(campaign) {
  const queued = await Message.find({ campaign: campaign._id, status: 'queued' }).select('_id').lean();
  for (let i = 0; i < queued.length; i++) await enqueue(queued[i]._id, Math.round(i * spacing(campaign)));
  return queued.length;
}
