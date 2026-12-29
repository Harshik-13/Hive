import { useNavigate } from 'react-router-dom';
import { useAuth } from '../store/AuthContext';

export default function FacultySettingsPage() {
  const navigate = useNavigate();
  const { logout } = useAuth();

  const settingsItems = [
    {
      label: 'Profile Settings',
      icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 17, height: 17 }} aria-hidden="true"><circle cx="12" cy="8" r="3.6" /><path d="M4.5 20c1.3-3.8 4.3-6 7.5-6s6.2 2.2 7.5 6" /></svg>,
      onClick: () => navigate('/profile'),
    },
    {
      label: 'Notification Settings',
      icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" style={{ width: 17, height: 17 }} aria-hidden="true"><path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.7 21a2 2 0 0 1-3.4 0" /></svg>,
      onClick: () => navigate('/notifications'),
    },
    {
      label: 'Privacy Policy',
      icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" style={{ width: 17, height: 17 }} aria-hidden="true"><path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" /><polyline points="9 12 11.2 14.2 15.5 9.8" /></svg>,
      onClick: () => navigate('/privacy'),
    },
  ];

  const logoutItem = {
    label: 'Logout',
    icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" style={{ width: 17, height: 17 }} aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" /></svg>,
    onClick: () => { logout(); navigate('/login'); },
  };

  return (
    <div>
      <div className="hive-card" style={{ padding: '2px 14px', marginTop: 8 }}>
        {settingsItems.map((item, i) => (
          <div
            key={i}
            className="hive-menu-item"
            onClick={item.onClick}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                item.onClick();
              }
            }}
            tabIndex={0}
            role="button"
          >
            <div className="hive-faculty-info-row" style={{ border: 'none', padding: 0, margin: 0 }}>
              <div className="hive-faculty-info-ic">{item.icon}</div>
              <div style={{ fontWeight: 600, fontSize: 14.5 }}>{item.label}</div>
            </div>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ color: 'var(--ink-faint)', flexShrink: 0 }} aria-hidden="true"><polyline points="9 6 15 12 9 18" /></svg>
          </div>
        ))}
      </div>

      <div className="hive-card hive-settings-danger-card" style={{ padding: '2px 14px' }}>
        <div
          className="hive-menu-item danger"
          onClick={logoutItem.onClick}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              logoutItem.onClick();
            }
          }}
          tabIndex={0}
          role="button"
        >
          <div className="hive-faculty-info-row" style={{ border: 'none', padding: 0, margin: 0 }}>
            <div className="hive-faculty-info-ic" style={{ background: 'var(--red-tint)', color: 'var(--red)' }}>{logoutItem.icon}</div>
            <div style={{ fontWeight: 600, fontSize: 14.5, color: 'var(--red)' }}>{logoutItem.label}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
