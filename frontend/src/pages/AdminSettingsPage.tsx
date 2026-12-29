import { useNavigate } from 'react-router-dom';
import { useAuth } from '../store/AuthContext';

interface SettingItem {
  id: string;
  title: string;
  subtitle: string;
  icon: JSX.Element;
  path?: string;
  action?: () => void;
}

const GENERAL_ITEMS: SettingItem[] = [
  {
    id: 'categories',
    title: 'Categories',
    subtitle: 'Manage work categories',
    icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /></svg>,
    path: '/categories',
  },
  {
    id: 'sessions',
    title: 'Sessions',
    subtitle: 'Browse and manage workspace sessions',
    icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></svg>,
    path: '/sessions',
  },
  {
    id: 'activity-logs',
    title: 'Activity Logs',
    subtitle: 'View audit trail and system events',
    icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" /></svg>,
    path: '/activity-logs',
  },
];

const ACCOUNT_ITEMS: SettingItem[] = [
  {
    id: 'profile',
    title: 'Admin Profile',
    subtitle: 'View and edit profile',
    icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>,
    path: '/profile',
  },
];

const SYSTEM_ITEMS: SettingItem[] = [
  {
    id: 'privacy',
    title: 'Privacy Policy',
    subtitle: 'Read data and privacy terms',
    icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" /><polyline points="9 12 11.2 14.2 15.5 9.8" /></svg>,
    path: '/privacy',
  },
  {
    id: 'app-info',
    title: 'App Info',
    subtitle: 'Version 1.4.0',
    icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg>,
  },
];

function SettingRow({ item }: { item: SettingItem }) {
  const navigate = useNavigate();
  return (
    <div
      className="hive-settings-row"
      tabIndex={0}
      role="button"
      aria-label={item.title}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (item.path) navigate(item.path); else item.action?.(); } }}
      onClick={() => { if (item.path) navigate(item.path); else item.action?.(); }}
      style={{ cursor: 'pointer' }}
    >
      <div className="hive-settings-left">
        <div style={{ width: 32, height: 32, borderRadius: 8, background: 'var(--surface-alt)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, color: 'var(--ink-soft)' }}>
          <div style={{ width: 16, height: 16 }}>{item.icon}</div>
        </div>
        <div>
          <div style={{ fontWeight: 700, fontSize: 13.5 }}>{item.title}</div>
          <div style={{ fontSize: 11, color: 'var(--ink-soft)', marginTop: 2 }}>{item.subtitle}</div>
        </div>
      </div>
      <svg className="hive-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 16, height: 16 }} aria-hidden="true"><polyline points="9 6 15 12 9 18" /></svg>
    </div>
  );
}

export default function AdminSettingsPage() {
  const { logout } = useAuth();

  return (
    <div style={{ paddingBottom: 8 }}>
      <div style={{ marginBottom: 20 }}>
        <div className="hive-section-title" style={{ marginTop: 0 }}>General</div>
        <div className="hive-card">
          {GENERAL_ITEMS.map((item) => <SettingRow key={item.id} item={item} />)}
        </div>
      </div>

      <div style={{ marginBottom: 20 }}>
        <div className="hive-section-title">Account</div>
        <div className="hive-card">
          {ACCOUNT_ITEMS.map((item) => <SettingRow key={item.id} item={item} />)}
        </div>
      </div>

      <div style={{ marginBottom: 20 }}>
        <div className="hive-section-title">System</div>
        <div className="hive-card">
          {SYSTEM_ITEMS.map((item) => <SettingRow key={item.id} item={item} />)}
        </div>
      </div>

      <div
        onClick={logout}
        tabIndex={0}
        role="button"
        aria-label="Log out"
        onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); logout(); } }}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          padding: 14,
          border: '1px solid var(--red-tint)',
          borderRadius: 'var(--radius-lg)',
          background: 'var(--surface)',
          cursor: 'pointer',
          marginTop: 18,
        }}
      >
        <div style={{ color: 'var(--red)' }}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 20, height: 20 }} aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" /></svg>
        </div>
        <div>
          <div style={{ fontWeight: 700, fontSize: 13.5, color: 'var(--red)' }}>Logout</div>
          <div style={{ fontSize: 11, color: 'var(--ink-soft)' }}>Sign out from the admin panel</div>
        </div>
      </div>
    </div>
  );
}
