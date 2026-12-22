import { BarChart, Bar, XAxis, YAxis, Tooltip, Legend, CartesianGrid, ResponsiveContainer } from 'recharts';
import { get } from '../api';
import { PageHeader, Skeleton, Empty, Status, useAsync } from '../components/ui';

export default function Analytics() {
  const { data, loading } = useAsync(() => get('/analytics/campaigns'), []); const ch = useAsync(() => get('/analytics/channels'), []);
  const rows = data?.data || [];
  return (
    <>
      <PageHeader title="Analytics" subtitle="Only what your provider can actually measure: sent, bounced, failed, plus replies, unsubscribes, and opens/clicks for campaigns where tracking was turned on." />
      {loading && !rows.length ? <Skeleton /> : !rows.length ? <Empty title="Nothing to analyse yet" hint="Send a campaign and results will appear here." /> : (
        <>
          <div className="card mb-5 p-4"><h2 className="mb-3 font-display font-semibold">Campaign comparison</h2>
            <div className="h-72"><ResponsiveContainer><BarChart data={rows}><CartesianGrid strokeDasharray="3 3" stroke="#8884" /><XAxis dataKey="name" fontSize={12} /><YAxis allowDecimals={false} fontSize={12} /><Tooltip /><Legend /><Bar dataKey="sent" fill="#1f7150" name="Sent" /><Bar dataKey="bounced" fill="#dc2626" name="Bounced" /><Bar dataKey="replies" fill="#e59a14" name="Replies" /><Bar dataKey="opens" fill="#2a8d62" name="Opens (est.)" /><Bar dataKey="clicks" fill="#3b82f6" name="Clicks" /><Bar dataKey="unsubs" fill="#587062" name="Unsubscribed" /></BarChart></ResponsiveContainer></div></div>
          <div className="card mb-5 overflow-x-auto"><table className="w-full min-w-[640px]"><thead><tr className="border-b border-ink-100 dark:border-ink-800"><th className="th">Campaign</th><th className="th">Status</th><th className="th">Recipients</th><th className="th">Sent</th><th className="th">Bounced</th><th className="th">Failed</th><th className="th">Replies</th><th className="th">Opens</th><th className="th">Clicks</th><th className="th">Unsub.</th></tr></thead>
            <tbody>{rows.map((r) => <tr key={r._id} className="border-b border-ink-100 last:border-0 dark:border-ink-800"><td className="td font-semibold">{r.name}</td><td className="td"><Status value={r.status} /></td><td className="td">{r.total}</td><td className="td">{r.sent}</td><td className="td">{r.bounced}</td><td className="td">{r.failed}</td><td className="td">{r.replies}</td><td className="td">{r.opens}</td><td className="td">{r.clicks}</td><td className="td">{r.unsubs}</td></tr>)}</tbody></table></div>
        </>)}
      <div className="card p-4"><h2 className="mb-2 font-display font-semibold">By channel</h2><ul className="space-y-1 text-sm">{ch.data?.data.map((c) => <li key={c.channel} className="flex justify-between capitalize"><span>{c.channel}</span><span className="text-ink-500">{c.connected ? `${c.sent} sent · ${c.bounced} bounced · ${c.failed} failed` : 'not available in this release'}</span></li>)}</ul></div>
    </>
  );
}
