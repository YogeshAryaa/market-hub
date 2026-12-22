import { PageHeader } from '../components/ui';
const items = [
  ['WhatsApp', 'Needs a Meta Business account, a verified WhatsApp Business phone number, approved message templates and recipients who opted in. Some message categories are charged by Meta.'],
  ['Instagram', 'Needs an Instagram professional account linked to a Facebook Page and Meta app review for messaging permissions. Bulk or cold DMs are not allowed by the platform.'],
  ['LinkedIn', 'LinkedIn does not offer a public API for messaging or connection requests. Scraping or automating the site breaks its terms, so this app will not do that.'],
];
export default function Channels() {
  return (
    <>
      <PageHeader title="Other channels" subtitle="Not part of this release. They need credentials and approvals that only you can obtain, and nothing here is faked." />
      <div className="grid gap-4 md:grid-cols-3">{items.map(([t, d]) => <div key={t} className="card p-4"><h2 className="font-display text-lg font-semibold">{t}</h2><p className="mt-1 text-xs font-semibold text-amber-700 dark:text-amber-400">Not available yet</p><p className="mt-2 text-sm text-ink-600 dark:text-ink-300">{d}</p></div>)}</div>
      <p className="mt-4 text-sm text-ink-500">Meanwhile, the AI Assistant can draft WhatsApp, Instagram and LinkedIn messages for you to copy and send manually. The backend keeps one service folder per channel (backend/src/services/) so these can be added later without touching email.</p>
    </>
  );
}
