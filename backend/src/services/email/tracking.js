// Optional, per-campaign open/click tracking. Off by default.
// Tokens are signed, so the click redirect can only go to URLs that were actually in the email (no open redirect).
import { hmac, safeEqual } from '../../utils/crypto.js';
import { env } from '../../config/env.js';
const b64 = (s) => Buffer.from(s).toString('base64url');
const unb64 = (s) => Buffer.from(s, 'base64url').toString();
export const openToken = (id) => `${b64(String(id))}.${hmac('o:' + id)}`;
export function readOpenToken(t) {
  const [p, sig] = String(t || '').split('.'); if (!p || !sig) return null;
  const id = unb64(p); return safeEqual(sig, hmac('o:' + id)) ? id : null;
}
export const clickToken = (id, url) => { const p = b64(JSON.stringify([String(id), url])); return `${p}.${hmac('c:' + p)}`; };
export function readClickToken(t) {
  const [p, sig] = String(t || '').split('.'); if (!p || !sig || !safeEqual(sig, hmac('c:' + p))) return null;
  try { const [id, url] = JSON.parse(unb64(p)); return /^https?:\/\//i.test(url) ? { id, url } : null; } catch { return null; }
}
export function applyTracking(html, messageId, { opens, clicks } = {}) {
  let out = html;
  if (clicks) out = out.replace(/<a\b([^>]*?)href=(["'])(https?:\/\/[^"']+)\2/gi, (m, pre, q, url) => `<a${pre}href=${q}${env.publicUrl}/api/v1/public/c/${clickToken(messageId, url.replace(/&amp;/g, '&'))}${q}`);
  if (opens) out += `<img src="${env.publicUrl}/api/v1/public/o/${openToken(messageId)}.gif" width="1" height="1" alt="" border="0">`;
  return out;
}
