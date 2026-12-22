import { useState } from 'react';
import { Link } from 'react-router-dom';
import { LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer } from 'recharts';
import { get } from '../api';
import { PageHeader, Stat, Skeleton, useAsync, fmtDate, Empty } from '../components/ui';

export default function Dashboard() {
  const [range, setRange] = useState({ from: '', to: '', campaign: '' });
  const stats = useAsync(() => get('/analytics/dashboard', Object.fromEntries(Object.entries(range).filter(([, v]) => v))), [range]);
  const camps = useAsync(() => get('/campaigns', { limit: 100 }), []);
  const channels = useAsync(() => get('/analytics/channels'), []);
  const d = stats.data?.data; const t = d?.totals;
  return (
    <>
      <PageHeader title="Dashboard" subtitle="Real numbers from your connected email account. Nothing is simulated." />
      <div className="card mb-5 flex flex-wrap gap-3 p-3 text-sm">
        <label className="flex items-center gap-2">From <input type="date" className="input !w-auto" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} /></label>
        <label className="flex items-center gap-2">To <input type="date" className="input !w-auto" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} /></label>
        <select className="input !w-auto" value={range.campaign} onChange={(e) => setRange({ ...range, campaign: e.target.value })} aria-label="Campaign"><option value="">All campaigns</option>{camps.data?.data.map((c) => <option key={c._id} value={c._id}>{c.name}</option>)}</select>
      </div>
      {stats.loading && !d ? <Skeleton rows={3} /> : t && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label="Contacts" value={t.contacts} /><Stat label="Campaigns" value={t.campaigns} /><Stat label="Active campaigns" value={t.activeCampaigns} /><Stat label="Unsubscribed contacts" value={t.unsubscribed} />
            <Stat label="Emails sent" value={t.sent} hint="accepted by your SMTP server" /><Stat label="Confirmed delivered" value={t.delivered} hint="needs provider webhooks" /><Stat label="Bounced / failed" value={`${t.bounced} / ${t.failed}`} /><Stat label="Replies" value={t.replies} hint="detected via IMAP or marked" /><Stat label="Opens / clicks" value={`${t.opened} / ${t.clicked}`} hint="tracked campaigns only" />
          </div>
          <div className="mt-5 grid gap-5 lg:grid-cols-3">
            <div className="card p-4 lg:col-span-2">
              <h2 className="mb-3 font-display font-semibold">Emails sent per day</h2>
              {d.daily.length ? <div className="h-64"><ResponsiveContainer><LineChart data={d.daily}><CartesianGrid strokeDasharray="3 3" stroke="#8884" /><XAxis dataKey="date" fontSize={12} /><YAxis allowDecimals={false} fontSize={12} /><Tooltip /><Line type="monotone" dataKey="sent" stroke="#1f7150" strokeWidth={2} dot={false} /><Line type="monotone" dataKey="bounced" stroke="#dc2626" strokeWidth={2} dot={false} /></LineChart></ResponsiveContainer></div>
                : <Empty title="No emails sent in this period" hint="Create a campaign to see activity here." action={<Link className="btn-primary" to="/campaigns/new">New campaign</Link>} />}
            </div>
            <div className="card p-4">
              <h2 className="mb-3 font-display font-semibold">Channels</h2>
              <ul className="space-y-2 text-sm">{channels.data?.data.map((c) => <li key={c.channel} className="flex justify-between capitalize"><span>{c.channel}</span><span className="text-ink-500">{c.connected ? `${c.sent} sent` : 'not available yet'}</span></li>)}</ul>
              <h2 className="mb-2 mt-5 font-display font-semibold">Recent activity</h2>
              <ul className="space-y-1.5 text-sm">{d.recentActivity.length ? d.recentActivity.map((a) => <li key={a._id} className="flex justify-between gap-2"><span>{a.action}</span><span className="text-xs text-ink-400">{fmtDate(a.createdAt)}</span></li>) : <li className="text-ink-500">Nothing yet.</li>}</ul>
            </div>
          </div>
          <p className="mt-4 text-xs text-ink-500">{d.note}</p>
        </>
      )}
    </>
  );
}
