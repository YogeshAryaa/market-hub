// Provider abstraction. AI is optional: every route that uses it returns a clear 503
// when no provider is reachable, and the rest of the app keeps working.
import { env } from '../../config/env.js';
import { AppError } from '../../utils/http.js';
import { logger } from '../../config/logger.js';

const withTimeout = async (url, init, ms = 90000) => {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
  try { return await fetch(url, { ...init, signal: ctl.signal }); } finally { clearTimeout(t); }
};

const providers = {
  async ollama(system, user) {
    const r = await withTimeout(`${env.ai.ollamaUrl}/api/chat`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: env.ai.ollamaModel, stream: false, format: 'json', messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }) });
    if (!r.ok) throw new Error(`Ollama HTTP ${r.status}`);
    return (await r.json()).message?.content;
  },
  async openai(system, user) {
    if (!env.ai.baseUrl || !env.ai.apiKey || !env.ai.model) throw new Error('AI_BASE_URL / AI_API_KEY / AI_MODEL not configured');
    const r = await withTimeout(`${env.ai.baseUrl}/chat/completions`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.ai.apiKey}` },
      body: JSON.stringify({ model: env.ai.model, messages: [{ role: 'system', content: system }, { role: 'user', content: user }], temperature: 0.8 }) });
    if (!r.ok) throw new Error(`AI API HTTP ${r.status}`);
    return (await r.json()).choices?.[0]?.message?.content;
  },
};

export async function aiStatus() {
  const out = [];
  for (const name of env.ai.providers) {
    if (name === 'ollama') {
      try { const r = await withTimeout(`${env.ai.ollamaUrl}/api/tags`, {}, 3000); out.push({ provider: 'ollama', model: env.ai.ollamaModel, available: r.ok }); } catch { out.push({ provider: 'ollama', model: env.ai.ollamaModel, available: false }); }
    } else if (name === 'openai') out.push({ provider: 'openai', model: env.ai.model || null, available: !!(env.ai.baseUrl && env.ai.apiKey && env.ai.model) });
  }
  return out;
}

function parseJson(text) {
  const t = String(text || '').replace(/```json|```/g, '').trim();
  const s = t.search(/[[{]/); if (s < 0) throw new Error('no JSON');
  const open = t[s]; const e = t.lastIndexOf(open === '[' ? ']' : '}');
  return JSON.parse(t.slice(s, e + 1));
}

async function run(system, user) {
  const errors = [];
  for (const name of env.ai.providers) {
    if (!providers[name]) continue;
    try { return parseJson(await providers[name](system, user)); } catch (e) { errors.push(`${name}: ${e.message}`); logger.warn({ provider: name, err: e.message }, 'AI provider failed'); }
  }
  throw new AppError(503, 'No AI provider is available right now. You can still write your message manually. Check AI settings in .env (Ollama running, or AI_BASE_URL / AI_API_KEY / AI_MODEL).', errors);
}

const RULES = `Rules: keep the original marketing objective and every factual claim; never invent facts, statistics, awards, prices or details about the recipient; keep merge tags such as {{first_name}} and {{company_name}} exactly as written; no deceptive subject lines, fake urgency, or tricks to avoid spam filters; clear single call to action; plain, honest language. Respond with JSON only.`;

export async function generateVariations(i) {
  const n = Math.min(Math.max(i.count || 3, 1), 12);
  const ch = i.channel || 'email';
  const sys = `You are a marketing copywriter. ${RULES}`;
  const usr = `Write ${n} different versions of the same ${ch} message.\nObjective: ${i.objective || '-'}\nAudience: ${i.audience || '-'}\nIndustry: ${i.industry || '-'}\nProduct/service: ${i.product || '-'}\nTone: ${i.tone || 'professional'}\nOriginal message: ${i.message || '(write from the objective)'}\n${ch === 'email' ? 'Body should be simple HTML using <p> tags.' : 'Body is short plain text.'}\nReturn: {"variations":[{"subject":"...","body":"..."}]} (subject may be empty for non-email channels).`;
  const r = await run(sys, usr);
  return (r.variations || r).slice(0, n).map((v) => ({ subject: String(v.subject || ''), body: String(v.body || '') }));
}
export async function generateSubjects(i) {
  const r = await run(`You write email subject lines. ${RULES}`, `Write ${i.count || 6} honest subject lines under 60 characters.\nObjective: ${i.objective || '-'}\nAudience: ${i.audience || '-'}\nTone: ${i.tone || 'professional'}\nMessage: ${i.message || '-'}\nReturn: {"subjects":["..."]}`);
  return (r.subjects || r).map(String);
}
export async function improveMessage({ message, mode }) {
  const goal = { grammar: 'Fix grammar and spelling only.', professional: 'Rewrite in a professional tone.', friendly: 'Rewrite in a warm, friendly tone.', persuasive: 'Rewrite to be more persuasive without exaggeration.', shorter: 'Make it shorter.' }[mode] || 'Improve clarity.';
  const r = await run(`You edit marketing copy. ${RULES}`, `${goal}\nMessage:\n${message}\nReturn: {"message":"..."} keeping any HTML tags.`);
  return String(r.message || '');
}
export async function generateFollowUp(i) {
  const r = await run(`You write follow-up emails. ${RULES}`, `Write a brief polite follow-up to the earlier email below. Tone: ${i.tone || 'friendly'}.\nEarlier email:\n${i.message}\nReturn: {"subject":"...","body":"<p>...</p>"}`);
  return { subject: String(r.subject || ''), body: String(r.body || '') };
}
export async function suggestCta(i) {
  const r = await run(`You are a marketing strategist. ${RULES}`, `Suggest 4 calls to action for: ${i.objective || ''} (audience: ${i.audience || ''}). Return: {"ctas":["..."]}`);
  return (r.ctas || r).map(String);
}
