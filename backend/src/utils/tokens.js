import { hmac, safeEqual } from './crypto.js';
export function makeUnsubToken(messageId) {
  const id = String(messageId);
  return `${Buffer.from(id).toString('base64url')}.${hmac('unsub:' + id)}`;
}
export function readUnsubToken(token) {
  const [b, sig] = String(token || '').split('.');
  if (!b || !sig) return null;
  const id = Buffer.from(b, 'base64url').toString();
  return safeEqual(sig, hmac('unsub:' + id)) ? id : null;
}
