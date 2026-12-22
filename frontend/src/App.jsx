import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/Auth';
import Layout from './components/Layout';
import { Spinner } from './components/ui';
import { Login, Register, ForgotPassword, ResetPassword } from './pages/AuthPages';
import Dashboard from './pages/Dashboard';
import Contacts from './pages/Contacts';
import Campaigns from './pages/Campaigns';
import CampaignEditor from './pages/CampaignEditor';
import CampaignDetail from './pages/CampaignDetail';
import AIAssistant from './pages/AIAssistant';
import FollowUps from './pages/FollowUps';
import Analytics from './pages/Analytics';
import Integrations from './pages/Integrations';
import Channels from './pages/Channels';
import Settings from './pages/Settings';
import Inbox from './pages/Inbox';
import Templates from './pages/Templates';

function Protected({ children }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="grid min-h-screen place-items-center"><Spinner className="h-8 w-8" /></div>;
  return user ? children : <Navigate to="/login" replace />;
}
export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} /><Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} /><Route path="/reset-password" element={<ResetPassword />} />
      <Route element={<Protected><Layout /></Protected>}>
        <Route index element={<Dashboard />} /><Route path="contacts" element={<Contacts />} />
        <Route path="campaigns" element={<Campaigns />} /><Route path="campaigns/new" element={<CampaignEditor />} />
        <Route path="campaigns/:id" element={<CampaignDetail />} /><Route path="campaigns/:id/edit" element={<CampaignEditor />} />
        <Route path="inbox" element={<Inbox />} /><Route path="templates" element={<Templates />} /><Route path="ai" element={<AIAssistant />} /><Route path="follow-ups" element={<FollowUps />} />
        <Route path="analytics" element={<Analytics />} /><Route path="integrations" element={<Integrations />} />
        <Route path="channels" element={<Channels />} /><Route path="settings" element={<Settings />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
