import nodemailer from 'nodemailer';
import sanitizeHtml from 'sanitize-html';
import { decrypt } from '../../utils/crypto.js';
import { env } from '../../config/env.js';
import { applyTracking } from './tracking.js';

export const cleanHtml = (html) => sanitizeHtml(html || '', {
  allowedTags: ['p', 'br', 'b', 'strong', 'i', 'em', 'u', 'a', 'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'blockquote', 'span', 'div', 'hr', 'img'],
  allowedAttributes: { a: ['href', 'target', 'rel'], img: ['src', 'alt', 'width', 'height'], '*': ['style'] },
  allowedSchemes: ['http', 'https', 'mailto'],
  allowedStyles: { '*': { color: [/^#[0-9a-f]{3,6}$/i, /^[a-z]+$/i], 'text-align': [/^(left|right|center)$/] } },
});
export const toText = (html) => String(html || '').replace(/<br\s*\/?>|<\/p>|<\/li>|<\/h\d>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\n{3,}/g, '\n\n').trim();

export function transportFor(integration) {
  return nodemailer.createTransport({
    host: integration.host, port: integration.port, secure: integration.secure,
    auth: { user: integration.username, pass: decrypt(integration.encryptedPassword) },
    connectionTimeout: 15000, greetingTimeout: 15000, socketTimeout: 25000,
  });
}
export const unsubUrl = (token) => `${env.publicUrl}/api/v1/public/unsubscribe/${token}`;

export function footer(user, url) {
  const who = user.businessName || user.senderName || user.name;
  return `<hr style="border:none;border-top:1px solid #ddd;margin:24px 0 12px"><p style="font-size:12px;color:#666;line-height:1.5">You are receiving this email because your address is on a contact list managed by ${who}.${user.physicalAddress ? `<br>${user.physicalAddress}` : ''}<br><a href="${url}">Unsubscribe</a></p>`;
}

export async function sendEmail({ integration, user, to, subject, body, unsubscribeToken, messageId, tracking }) {
  const url = unsubscribeToken ? unsubUrl(unsubscribeToken) : '#';
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.55;color:#222">${tracking ? applyTracking(cleanHtml(body), messageId, tracking) : cleanHtml(body)}${footer(user, url)}</div>`;
  return transportFor(integration).sendMail({
    from: { name: integration.fromName || user.senderName || user.name, address: integration.fromEmail },
    to, subject, html, text: `${toText(body)}\n\n--\nUnsubscribe: ${url}`,
    messageId: messageId ? `<${messageId}@marketinghub.local>` : undefined,
    headers: unsubscribeToken ? { 'List-Unsubscribe': `<${url}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } : {},
  });
}

export const classifyError = (err) => {
  const code = Number(err.responseCode || 0);
  if (err.code === 'EAUTH') return 'config';
  if (code >= 500 && code < 600) return [550, 551, 553, 554].includes(code) ? 'bounce' : 'permanent';
  if (err.code === 'EENVELOPE') return 'bounce';
  return 'temporary';
};
