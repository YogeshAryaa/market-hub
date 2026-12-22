// Pure helpers (unit-tested) for deciding what an incoming email is.
const hdr = (p, k) => { const v = p.headers?.get?.(k); return v == null ? '' : String(typeof v === 'object' && v.text ? v.text : v).toLowerCase(); };
export const fromAddress = (p) => String(p.from?.value?.[0]?.address || '').toLowerCase();
export function classifyInbound(p) {
  const from = fromAddress(p); const subj = String(p.subject || '');
  if (/^(mailer-daemon|postmaster)@/.test(from) || /delivery status notification|undeliverable|mail delivery failed|returned mail|delivery failure/i.test(subj) || /multipart\/report/.test(hdr(p, 'content-type')) && /delivery-status/.test(hdr(p, 'content-type'))) return 'bounce';
  const auto = hdr(p, 'auto-submitted');
  if ((auto && auto !== 'no') || hdr(p, 'x-autoreply') || hdr(p, 'x-autorespond') || /bulk|auto_reply|junk/.test(hdr(p, 'precedence')) || /out of office|automatic reply|auto-?reply|autoresponse|vacation/i.test(subj)) return 'auto_reply';
  return 'reply';
}
export function extractBouncedRecipients(text, exclude = []) {
  const skip = new Set(exclude.map((e) => String(e).toLowerCase()));
  const found = [...String(text || '').matchAll(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi)].map((m) => m[0].toLowerCase());
  return [...new Set(found.filter((e) => !skip.has(e) && !/^(mailer-daemon|postmaster)@/.test(e)))].slice(0, 5);
}
export function isUnsubscribeRequest(text) {
  const first = String(text || '').split(/\r?\n/).map((l) => l.trim()).find((l) => l && !l.startsWith('>'));
  return !!first && /^(please\s+)?(unsubscribe|stop|remove me|remove|opt out|opt-out)[\s.!]*$/i.test(first);
}
export function referencedMessageId(p) {
  const refs = [p.inReplyTo, ...(Array.isArray(p.references) ? p.references : [p.references])].filter(Boolean).join(' ');
  return refs.match(/<([a-f0-9]{24})@marketinghub\.local>/i)?.[1] || null;
}
