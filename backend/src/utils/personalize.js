const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const VARIABLES = ['first_name', 'last_name', 'company_name', 'industry', 'location', 'sender_name', 'email'];
export function variablesFor(contact = {}, sender = {}) {
  return {
    first_name: contact.firstName || '', last_name: contact.lastName || '', company_name: contact.company || '',
    industry: contact.industry || '', location: contact.location || '', email: contact.email || '',
    sender_name: sender.senderName || sender.name || '',
  };
}
// {{first_name}} or {{first_name|there}} (fallback used when the value is empty)
export function personalize(template, vars, { html = false } = {}) {
  return String(template || '').replace(/\{\{\s*([a-z_]+)\s*(?:\|([^}]*))?\}\}/gi, (_, name, fb) => {
    const v = vars[name.toLowerCase()];
    const out = v ? v : (fb ?? '').trim();
    return html ? esc(out) : out;
  });
}
export function findUnknownVariables(template) {
  const found = [...String(template || '').matchAll(/\{\{\s*([a-z_]+)/gi)].map((m) => m[1].toLowerCase());
  return [...new Set(found.filter((f) => !VARIABLES.includes(f)))];
}
