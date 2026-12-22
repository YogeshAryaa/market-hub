import { Campaign } from '../models/Campaign.js';
import { FollowUp } from '../models/FollowUp.js';
import { Message } from '../models/Message.js';
import { Contact } from '../models/Contact.js';
import { Suppression } from '../models/SuppressionList.js';
import { User } from '../models/User.js';
import { startCampaign } from '../services/campaigns/engine.js';
import { personalize, variablesFor } from '../utils/personalize.js';
import { cleanHtml } from '../services/email/index.js';
import { enqueue } from '../queues/index.js';
import { logger } from '../config/logger.js';
import { pollAll } from '../services/inbox/imap.js';

async function runScheduledCampaigns() {
  const due = await Campaign.find({ status: 'scheduled', sendAt: { $lte: new Date() } }).limit(20);
  for (const c of due) {
    try { await startCampaign(c); logger.info({ id: String(c._id) }, 'scheduled campaign started'); }
    catch (e) { await Campaign.updateOne({ _id: c._id }, { status: 'failed' }); logger.error({ id: String(c._id), err: e.message }, 'scheduled campaign failed to start'); }
  }
}

async function runFollowUps() {
  const fus = await FollowUp.find({ status: 'active' }).lean();
  for (const fu of fus) {
    const camp = await Campaign.findOne({ _id: fu.campaign, user: fu.user, status: { $in: ['processing', 'completed'] } }).lean(); if (!camp) continue;
    const cutoff = new Date(Date.now() - fu.delayDays * 864e5);
    const prev = await Message.find({ campaign: fu.campaign, step: fu.step - 1, status: { $in: ['sent', 'delivered'] }, sentAt: { $lte: cutoff }, repliedAt: null, unsubscribedAt: null }).limit(500).lean();
    if (!prev.length) continue;
    const done = new Set((await Message.find({ campaign: fu.campaign, step: fu.step, contact: { $in: prev.map((m) => m.contact) } }).select('contact').lean()).map((m) => String(m.contact)));
    const todo = prev.filter((m) => !done.has(String(m.contact)));
    if (!todo.length) continue;
    const user = await User.findById(fu.user).lean();
    const contacts = new Map((await Contact.find({ _id: { $in: todo.map((m) => m.contact) }, user: fu.user }).lean()).map((c) => [String(c._id), c]));
    const sup = new Set((await Suppression.find({ user: fu.user, channel: 'email' }).select('email').lean()).map((s) => s.email));
    const docs = [];
    for (const m of todo) {
      const c = contacts.get(String(m.contact));
      if (!c || c.status !== 'active' || c.consent?.email?.status !== 'granted' || sup.has(c.email)) continue;
      const vars = variablesFor(c, user);
      docs.push({ user: fu.user, campaign: fu.campaign, contact: c._id, integration: camp.integration, step: fu.step, toEmail: c.email, subject: personalize(fu.subject, vars), body: cleanHtml(personalize(fu.body, vars, { html: true })), status: fu.mode === 'auto' ? 'queued' : 'pending_approval' });
    }
    if (!docs.length) continue;
    try { await Message.insertMany(docs, { ordered: false }); } catch (e) { if (e.code !== 11000 && !e.writeErrors) throw e; }
    if (fu.mode === 'auto') {
      await Campaign.updateOne({ _id: fu.campaign, status: 'completed' }, { status: 'processing' });
      const q = await Message.find({ campaign: fu.campaign, step: fu.step, status: 'queued' }).select('_id').lean();
      for (let i = 0; i < q.length; i++) await enqueue(q[i]._id, Math.round(i * (60000 / Math.max(1, camp.ratePerMinute || 20))));
    }
  }
}

export function startScheduler() {
  const tick = async () => { try { await runScheduledCampaigns(); await runFollowUps(); } catch (e) { logger.error({ err: e.message }, 'scheduler tick failed'); } };
  const t = setInterval(tick, 30000); t.unref?.(); setTimeout(tick, 5000).unref?.();
  const poll = async () => { try { await pollAll(); } catch (e) { logger.error({ err: e.message }, 'inbox poll failed'); } };
  const t2 = setInterval(poll, 120000); t2.unref?.(); setTimeout(poll, 15000).unref?.();
  return () => { clearInterval(t); clearInterval(t2); };
}
