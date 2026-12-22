import * as XLSX from 'xlsx';
import { z } from 'zod';
import { Contact } from '../../models/Contact.js';
import { ConsentRecord } from '../../models/ConsentRecord.js';
import { AppError } from '../../utils/http.js';

export const FIELDS = ['firstName', 'lastName', 'email', 'phone', 'company', 'industry', 'location', 'tags'];
const GUESS = {
  firstName: /^(first[\s_-]*name|firstname|given[\s_-]*name|name)$/i, lastName: /^(last[\s_-]*name|lastname|surname|family[\s_-]*name)$/i,
  email: /e[\s_-]*mail/i, phone: /(phone|mobile|whatsapp|tel)/i, company: /(company|organi[sz]ation|business)/i,
  industry: /(industry|sector)/i, location: /(location|city|country|address|region)/i, tags: /^tags?$/i,
};
export function parseSheet(buffer) {
  let wb;
  try { wb = XLSX.read(buffer, { type: 'buffer', cellDates: false }); } catch { throw new AppError(400, 'Could not read this file. Upload a valid CSV or Excel file.'); }
  const sheet = wb.Sheets[wb.SheetNames[0]];
  if (!sheet) throw new AppError(400, 'The file has no data');
  const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: '', blankrows: false });
  if (rows.length < 2) throw new AppError(400, 'The file needs a header row and at least one data row');
  if (rows.length > 5001) throw new AppError(400, 'Too many rows. Import at most 5,000 contacts at a time.');
  const headers = rows[0].map((h) => String(h).trim());
  return { headers, rows: rows.slice(1) };
}
export function suggestMapping(headers) {
  const map = {}; const used = new Set();
  for (const f of FIELDS) { const h = headers.find((x) => !used.has(x) && GUESS[f].test(x)); if (h) { map[f] = h; used.add(h); } }
  return map;
}
const emailSchema = z.string().email();
export async function importContacts({ userId, buffer, mapping, consentGranted, listId, source }) {
  const { headers, rows } = parseSheet(buffer);
  if (!mapping.email) throw new AppError(400, 'Map a column to Email');
  const idx = Object.fromEntries(Object.entries(mapping).filter(([, h]) => h && headers.includes(h)).map(([f, h]) => [f, headers.indexOf(h)]));
  const invalid = []; const seen = new Set(); const candidates = [];
  rows.forEach((row, i) => {
    const get = (f) => (idx[f] !== undefined ? String(row[idx[f]] ?? '').trim() : '');
    const email = get('email').toLowerCase();
    if (!email || !emailSchema.safeParse(email).success) return invalid.push({ row: i + 2, reason: email ? `Invalid email "${email}"` : 'Missing email' });
    if (seen.has(email)) return invalid.push({ row: i + 2, reason: `Duplicate in file: ${email}` });
    seen.add(email);
    candidates.push({ email, firstName: get('firstName'), lastName: get('lastName'), phone: get('phone'), company: get('company'), industry: get('industry'), location: get('location'), tags: get('tags').split(/[;,|]/).map((t) => t.trim()).filter(Boolean) });
  });
  const existing = new Set((await Contact.find({ user: userId, email: { $in: [...seen] } }).select('email').lean()).map((c) => c.email));
  const fresh = candidates.filter((c) => !existing.has(c.email));
  const duplicates = candidates.length - fresh.length;
  const now = new Date();
  const docs = fresh.map((c) => ({ ...c, user: userId, source: source || 'import', lists: listId ? [listId] : [], consent: { email: consentGranted ? { status: 'granted', source: 'import (confirmed by account owner)', at: now } : { status: 'unknown' } } }));
  const created = docs.length ? await Contact.insertMany(docs, { ordered: false }) : [];
  if (consentGranted && created.length) await ConsentRecord.insertMany(created.map((c) => ({ user: userId, contact: c._id, channel: 'email', status: 'granted', source: 'import' })));
  return { total: rows.length, imported: created.length, duplicatesSkipped: duplicates, invalid };
}
export function toSheetBuffer(contacts, format) {
  const safe = (v) => (typeof v === 'string' && /^[=+\-@]/.test(v) ? `'${v}` : v ?? '');
  const data = contacts.map((c) => ({ first_name: safe(c.firstName), last_name: safe(c.lastName), email: safe(c.email), phone: safe(c.phone), company: safe(c.company), industry: safe(c.industry), location: safe(c.location), tags: (c.tags || []).join(';'), source: safe(c.source), status: c.status, email_consent: c.consent?.email?.status || 'unknown' }));
  const ws = XLSX.utils.json_to_sheet(data); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Contacts');
  return XLSX.write(wb, { type: 'buffer', bookType: format === 'xlsx' ? 'xlsx' : 'csv' });
}
