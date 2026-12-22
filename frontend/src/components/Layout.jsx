import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/Auth';
const nav = [['/', 'Dashboard'], ['/contacts', 'Contacts'], ['/campaigns', 'Campaigns'], ['/inbox', 'Inbox'], ['/templates', 'Templates'], ['/ai', 'AI Assistant'], ['/follow-ups', 'Follow-ups'], ['/analytics', 'Analytics'], ['/integrations', 'Integrations'], ['/channels', 'Other channels'], ['/settings', 'Settings']];
export default function Layout() {
  const { user, logout } = useAuth(); const [open, setOpen] = useState(false); const navigate = useNavigate();
  const [dark, setDark] = useState(document.documentElement.classList.contains('dark'));
  const toggle = () => { const d = !dark; setDark(d); document.documentElement.classList.toggle('dark', d); localStorage.theme = d ? 'dark' : 'light'; };
  const link = ({ isActive }) => `block rounded-lg px-3 py-2 text-sm font-medium ${isActive ? 'bg-leaf-600 text-white' : 'text-ink-700 hover:bg-ink-100 dark:text-ink-200 dark:hover:bg-ink-800'}`;
  return (
    <div className="min-h-screen lg:flex">
      <aside className={`fixed inset-y-0 left-0 z-40 w-64 shrink-0 border-r border-ink-200 bg-white p-4 transition-transform dark:border-ink-800 dark:bg-ink-900 lg:static lg:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="mb-6 px-2 font-display text-xl font-bold text-leaf-700 dark:text-leaf-300">MarketingHub</div>
        <nav className="space-y-1">{nav.map(([to, label]) => <NavLink key={to} to={to} end={to === '/'} className={link} onClick={() => setOpen(false)}>{label}</NavLink>)}</nav>
      </aside>
      {open && <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setOpen(false)} />}
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-ink-200 bg-white/90 px-4 py-2.5 backdrop-blur dark:border-ink-800 dark:bg-ink-900/90">
          <button className="btn-ghost lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">☰ Menu</button>
          <div className="hidden text-sm text-ink-500 lg:block">Signed in as <b className="text-ink-800 dark:text-ink-100">{user?.name}</b></div>
          <div className="flex gap-2"><button className="btn-ghost" onClick={toggle}>{dark ? 'Light mode' : 'Dark mode'}</button><button className="btn-ghost" onClick={async () => { await logout(); navigate('/login'); }}>Sign out</button></div>
        </header>
        <main className="mx-auto max-w-6xl p-4 sm:p-6"><Outlet /></main>
      </div>
    </div>
  );
}
