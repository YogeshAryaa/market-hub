import dns from 'node:dns/promises';
const txt = async (name) => { try { return (await dns.resolveTxt(name)).map((r) => r.join('')); } catch { return []; } };
const SELECTORS = ['google', 'default', 'selector1', 'selector2', 'k1', 'k2', 'mail', 'dkim', 'brevo', 's1', 's2', 'mandrill'];
export async function checkDomain(domain) {
  const [root, dmarc] = await Promise.all([txt(domain), txt(`_dmarc.${domain}`)]);
  const spf = root.find((r) => /^v=spf1/i.test(r)); const dm = dmarc.find((r) => /^v=DMARC1/i.test(r));
  const dkimHits = (await Promise.all(SELECTORS.map(async (s) => ((await txt(`${s}._domainkey.${domain}`)).some((r) => /p=/.test(r)) ? s : null)))).filter(Boolean);
  const mx = await dns.resolveMx(domain).then((r) => r.length).catch(() => 0);
  const policy = dm?.match(/p=(\w+)/i)?.[1]?.toLowerCase();
  return { domain, checks: [
    { name: 'SPF', ok: !!spf, detail: spf || 'No SPF record found. Add one that includes your mail provider.' },
    { name: 'DKIM', ok: dkimHits.length > 0, detail: dkimHits.length ? `Found for selector: ${dkimHits.join(', ')}` : 'No DKIM key found for common selectors. Your provider may use a custom selector; enable DKIM signing in your mail provider.' },
    { name: 'DMARC', ok: !!dm, detail: dm ? `${dm}${policy === 'none' ? ' (monitoring only; consider quarantine once stable)' : ''}` : 'No DMARC record. Start with: v=DMARC1; p=none; rua=mailto:you@yourdomain.com' },
    { name: 'MX', ok: mx > 0, detail: mx ? `${mx} mail server(s)` : 'No MX records; replies and bounces to this domain will fail.' },
  ], note: 'DNS lookup only. Passing these checks improves your chances but does not guarantee inbox placement.' };
}
