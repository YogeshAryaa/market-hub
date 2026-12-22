const SPAMMY = ['free money', 'act now', 'click here', '100% free', 'guaranteed', 'winner', 'urgent', 'no risk', 'make money fast', 'limited time', 'buy now', 'risk-free', 'earn $'];
export function analyzeContent(subject = '', bodyHtml = '') {
  const text = String(bodyHtml).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const issues = [];
  const add = (level, message) => issues.push({ level, message });
  if (!subject.trim()) add('error', 'Subject line is empty.');
  if (subject.length > 78) add('warn', 'Subject is longer than ~78 characters and may be cut off.');
  if (subject && subject === subject.toUpperCase() && /[A-Z]{4,}/.test(subject)) add('warn', 'Subject is all capitals.');
  if ((subject.match(/!/g) || []).length > 1) add('warn', 'Multiple exclamation marks in the subject.');
  if (text.length < 40) add('warn', 'Message is very short.');
  if (text.length > 4000) add('warn', 'Message is very long; shorter emails usually perform better.');
  const lower = (subject + ' ' + text).toLowerCase();
  const hits = SPAMMY.filter((w) => lower.includes(w));
  if (hits.length) add('warn', `Contains phrases often flagged as spammy: ${hits.join(', ')}.`);
  const links = (String(bodyHtml).match(/<a\s/gi) || []).length;
  if (links > 3) add('warn', `${links} links found; keep to 1–3.`);
  if (/<img[^>]+src=["']?data:/i.test(bodyHtml)) add('warn', 'Embedded base64 images can hurt deliverability.');
  if (!/\{\{\s*first_name/i.test(subject + bodyHtml)) add('info', 'No {{first_name}} personalization used.');
  if (!/(reply|call|book|visit|schedule|let me know|contact|get in touch|demo)/i.test(text)) add('info', 'No clear call to action detected.');
  add('info', 'An unsubscribe link and your postal address are added automatically at send time.');
  const score = Math.max(0, 100 - issues.filter((i) => i.level === 'warn').length * 12 - issues.filter((i) => i.level === 'error').length * 40);
  return { score, issues, note: 'Heuristic checks only. Nothing guarantees inbox placement.' };
}
