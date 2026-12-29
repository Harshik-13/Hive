import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../store/AuthContext';
import { useState, useEffect } from 'react';
import { notificationsApi } from '../../services/apiService';
import { usePushNotifications } from '../../hooks/usePushNotifications';

const STUDENT_NAV = [
  { label: 'Home', path: '/', icon: 'home' },
  { label: 'Stats', path: '/stats', icon: 'chart' },
  { label: 'Alerts', path: '/notifications', icon: 'bell' },
  { label: 'Profile', path: '/profile', icon: 'user' },
];

const FACULTY_NAV = [
  { label: 'Home', path: '/', icon: 'home' },
  { label: 'Students', path: '/faculty-students', icon: 'users' },
  { label: 'Approvals', path: '/registrations', icon: 'reports' },
  { label: 'Scanner', path: '/scanner', icon: 'scan' },
  { label: 'Reports', path: '/faculty-reports', icon: 'chart' },
  { label: 'Profile', path: '/profile', icon: 'user' },
];

const ADMIN_NAV = [
  { label: 'Home', path: '/', icon: 'home' },
  { label: 'Students', path: '/students', icon: 'users' },
  { label: 'Approvals', path: '/registrations', icon: 'reports' },
  { label: 'Faculty', path: '/faculty-management', icon: 'users' },
  { label: 'Scanner', path: '/scanner', icon: 'scan' },
  { label: 'Reports', path: '/reports', icon: 'chart' },
  { label: 'Settings', path: '/settings', icon: 'settings' },
];



function HiveLogo() {
  return (
    <svg width="20" height="20" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <polygon points="14,2 24.39,8 24.39,20 14,26 3.61,20 3.61,8" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" />
      <polygon points="14,8.5 18.76,11.25 18.76,16.75 14,19.5 9.24,16.75 9.24,11.25" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" />
    </svg>
  );
}

function NavIcon({ name }: { name: string }) {
  const icons: Record<string, JSX.Element> = {
    home: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 11.5 12 4l8 7.5" /><path d="M6 10v9.5a1 1 0 0 0 1 1h3.5V15h3v5.5H17a1 1 0 0 0 1-1V10" /></svg>,
    bell: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.7 21a2 2 0 0 1-3.4 0" /></svg>,
    user: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="3.6" /><path d="M4.5 20c1.3-3.8 4.3-6 7.5-6s6.2 2.2 7.5 6" /></svg>,
    users: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>,
    scan: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 7V5a2 2 0 0 1 2-2h2" /><path d="M17 3h2a2 2 0 0 1 2 2v2" /><path d="M21 17v2a2 2 0 0 1-2 2h-2" /><path d="M7 21H5a2 2 0 0 1-2-2v-2" /><line x1="7" y1="12" x2="17" y2="12" /></svg>,
    chart: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20V10M11 20V4M18 20v-7" /></svg>,
    reports: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="16" y1="13" x2="8" y2="13" /><line x1="16" y1="17" x2="8" y2="17" /><polyline points="10 9 9 9 8 9" /></svg>,
    settings: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" /></svg>,
  };
  return icons[name] || null;
}

export function Layout() {
  const { isAuthenticated, user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const isStudent = user?.role === 'student';
  const isFaculty = user?.role === 'faculty';
  const [unreadCount, setUnreadCount] = useState(0);

  const { isSupported, permission, subscription, subscribe } = usePushNotifications();

  useEffect(() => {
    if (!user || user.role !== 'student') return;
    if (!isSupported || permission === 'denied' || subscription) return;
    subscribe();
  }, [user, isSupported, permission, subscription, subscribe]);

  useEffect(() => {
    if (!user || (user.role !== 'student' && user.role !== 'faculty')) return;
    const fetchCount = () => {
      if (user.role === 'faculty') {
        notificationsApi.facultyList(1, 1)
          .then((res) => setUnreadCount(res.pagination?.total || 0))
          .catch(() => {});
      } else {
        notificationsApi.unreadCount()
          .then((res) => setUnreadCount(res.data.count))
          .catch(() => {});
      }
    };
    fetchCount();
    const interval = setInterval(fetchCount, 60000);
    return () => clearInterval(interval);
  }, [user]);

  if (!isAuthenticated) {
    return (
      <div style={{ minHeight: '100vh' }}>
        <Outlet />
      </div>
    );
  }

  if (isStudent) {
    const path = location.pathname;
    const isHome = path === '/';
    const isStats = path === '/stats';
    const isStatsHistory = path === '/stats/history';
    const isNotifications = path === '/notifications';
    const isProfile = path === '/profile' || path.startsWith('/profile/');
    const isSessionDetail = path.startsWith('/sessions/');

    function renderStudentHeader() {
      if (isStatsHistory) return null;
      if (isStats) {
        return (
          <header className="hive-header">
            <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 19, fontWeight: 700, margin: 0, letterSpacing: '-.01em' }}>My Stats</h1>
            <div style={{ width: 40 }} />
          </header>
        );
      }
      if (isNotifications) {
        return (
          <header className="hive-header">
            <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 19, fontWeight: 700, margin: 0, letterSpacing: '-.01em' }}>Notifications</h1>
            <div style={{ width: 40 }} />
          </header>
        );
      }
      if (isProfile) {
        return (
          <header className="hive-header">
            <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 19, fontWeight: 700, margin: 0, letterSpacing: '-.01em' }}>Profile</h1>
            <button className="hive-icon-btn ghost" onClick={() => navigate('/settings')} aria-label="Settings">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ width: 20, height: 20 }} aria-hidden="true">
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 13.5a7.6 7.6 0 0 0 0-3l1.8-1.4-2-3.4-2.1.6a7.7 7.7 0 0 0-2.6-1.5L14 2.5h-4l-.5 2.3a7.7 7.7 0 0 0-2.6 1.5l-2.1-.6-2 3.4L4.6 10.5a7.6 7.6 0 0 0 0 3L2.8 15l2 3.4 2.1-.6a7.7 7.7 0 0 0 2.6 1.5l.5 2.3h4l.5-2.3a7.7 7.7 0 0 0 2.6-1.5l2.1.6 2-3.4z" />
              </svg>
            </button>
          </header>
        );
      }
      if (isSessionDetail) {
        return (
          <header className="hive-header">
            <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 19, fontWeight: 700, margin: 0, letterSpacing: '-.01em' }}>Session Details</h1>
            <div style={{ width: 40 }} />
          </header>
        );
      }
      return (
        <header className="hive-header">
          <div className="hive-brand">
            <div className="hive-hex"><HiveLogo /></div>
            <span className="hive-wordmark">Hive</span>
          </div>
          <div className="hive-header-actions">
            <button
              className="hive-icon-btn"
              onClick={() => navigate('/notifications')}
              aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" style={{ width: 18, height: 18 }} aria-hidden="true">
                <path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.7 21a2 2 0 0 1-3.4 0" />
              </svg>
              {unreadCount > 0 && <span className="dot" />}
            </button>
            <button
              className="hive-avatar"
              onClick={() => navigate('/profile')}
              aria-label="Profile"
            >
              {user?.name ? (
                <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '14px', color: '#fff' }}>
                  {user.name.charAt(0).toUpperCase()}
                </div>
              ) : null}
            </button>
          </div>
        </header>
      );
    }

    return (
      <div className="hive-app">
        {renderStudentHeader()}

        <main className="hive-scroll" id="main-content">
          <Outlet />
        </main>

        <nav className="hive-bottom-nav" aria-label="Main navigation">
          {STUDENT_NAV.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === '/'}
              className={({ isActive }) => `hive-nav-btn${isActive ? ' active' : ''}`}
            >
              <NavIcon name={item.icon} />
              {item.label}
            </NavLink>
          ))}
        </nav>
      </div>
    );
  }

  if (isFaculty) {
    const path = location.pathname;
    const isHome = path === '/';
    const isStudents = path === '/faculty-students';
    const isScanner = path === '/scanner';
    const isReports = path === '/faculty-reports';
    const isRegistrations = path === '/registrations';
    const isProfile = path === '/profile' || path.startsWith('/profile/');
    const isNotifications = path === '/notifications';
    const isSubScreen = path.startsWith('/faculty-student/') || path === '/faculty-attendance-date' || path === '/faculty-settings' || path.startsWith('/sessions');
    const isMainTab = isHome || isStudents || isRegistrations || isScanner || isReports || isProfile;

    function renderFacultyHeader() {
      if (isSubScreen) return null;

      if (isNotifications) {
        return (
          <header className="hive-header">
            <button className="hive-icon-btn ghost" onClick={() => navigate('/')} aria-label="Back to home">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 20, height: 20 }} aria-hidden="true"><polyline points="15 6 9 12 15 18" /></svg>
            </button>
            <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 19, fontWeight: 700, margin: 0, letterSpacing: '-.01em', flex: 1, textAlign: 'center' }}>Notifications</h1>
            <div style={{ width: 40 }} />
          </header>
        );
      }

      if (isHome) {
        return (
          <header className="hive-header">
            <div className="hive-brand">
              <div className="hive-hex"><HiveLogo /></div>
              <span className="hive-wordmark">Hive</span>
            </div>
            <div className="hive-header-actions">
              <button
                className="hive-icon-btn ghost"
                onClick={() => navigate('/notifications')}
                aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" style={{ width: 18, height: 18 }}>
                  <path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
                  <path d="M13.7 21a2 2 0 0 1-3.4 0" />
                </svg>
                {unreadCount > 0 && <span className="dot" />}
              </button>
              <button
                className="hive-avatar"
                onClick={() => navigate('/profile')}
                aria-label="Profile"
              >
                {user?.name ? (
                  <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '14px', color: '#fff' }}>
                    {user.name.charAt(0).toUpperCase()}
                  </div>
                ) : null}
              </button>
            </div>
          </header>
        );
      }

      if (isStudents) {
        return (
          <header className="hive-header">
            <button className="hive-icon-btn ghost" onClick={() => navigate('/')} aria-label="Back">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 20, height: 20 }} aria-hidden="true"><polyline points="15 6 9 12 15 18" /></svg>
            </button>
            <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 19, fontWeight: 700, margin: 0, letterSpacing: '-.01em', flex: 1, textAlign: 'center' }}>Students</h1>
            <span style={{ fontSize: 12, color: 'var(--ink-faint)', fontWeight: 600 }}>enrolled</span>
          </header>
        );
      }

      if (isScanner) {
        return (
          <header className="hive-header">
            <div style={{ width: 40 }} />
            <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 19, fontWeight: 700, margin: 0, letterSpacing: '-.01em', flex: 1, textAlign: 'center' }}>Scanner</h1>
            <div style={{ width: 40 }} />
          </header>
        );
      }

      if (isReports) {
        return (
          <header className="hive-header">
            <div style={{ width: 40 }} />
            <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 19, fontWeight: 700, margin: 0, letterSpacing: '-.01em', flex: 1, textAlign: 'center' }}>Reports</h1>
            <div style={{ width: 40 }} />
          </header>
        );
      }

      if (isRegistrations) {
        return (
          <header className="hive-header">
            <button className="hive-icon-btn ghost" onClick={() => navigate('/')} aria-label="Back to home">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 20, height: 20 }} aria-hidden="true"><polyline points="15 6 9 12 15 18" /></svg>
            </button>
            <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 19, fontWeight: 700, margin: 0, letterSpacing: '-.01em', flex: 1, textAlign: 'center' }}>Approvals</h1>
            <div style={{ width: 40 }} />
          </header>
        );
      }

      if (isProfile) {
        return (
          <header className="hive-header">
            <div style={{ width: 40 }} />
            <h1 className="sr-only">Profile</h1>
            <button className="hive-icon-btn ghost" onClick={() => navigate('/faculty-settings')} aria-label="Settings">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 20, height: 20 }} aria-hidden="true">
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
              </svg>
            </button>
          </header>
        );
      }

      return null;
    }

    return (
      <div className="hive-app">
        {renderFacultyHeader()}

        <main className="hive-scroll" id="main-content">
          <Outlet />
        </main>

        {isMainTab && (
          <nav className="hive-bottom-nav" aria-label="Main navigation">
            {FACULTY_NAV.map((item) => (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === '/'}
                className={({ isActive }) => `hive-nav-btn${isActive ? ' active' : ''}`}
              >
                <NavIcon name={item.icon} />
                {item.label}
              </NavLink>
            ))}
          </nav>
        )}
      </div>
    );
  }

  const path = location.pathname;
  const isAdminHome = path === '/';
  const isAdminStudents = path === '/students';
  const isAdminFaculty = path === '/faculty-management';
  const isAdminScanner = path === '/scanner';
  const isAdminReports = path === '/reports';
  const isAdminRegistrations = path === '/registrations';
  const isAdminSettings = path === '/settings';
  const isSubScreen = path.startsWith('/students/') || path.startsWith('/faculty-management/') || path.startsWith('/categories') || path.startsWith('/sessions') || path.startsWith('/activity-logs') || path.startsWith('/admin/');
  const isMainTab = isAdminHome || isAdminStudents || isAdminRegistrations || isAdminFaculty || isAdminScanner || isAdminReports || isAdminSettings;

  function renderAdminHeader() {
    if (isSubScreen) return null;

    if (isAdminHome) {
      return (
        <header className="hive-header">
          <div className="hive-brand">
            <div className="hive-hex"><HiveLogo /></div>
            <span className="hive-wordmark">Hive</span>
          </div>
          <div className="hive-header-actions">
            <button
              className="hive-avatar"
              onClick={() => navigate('/settings')}
              aria-label="Settings"
            >
              {user?.name ? (
                <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '14px', color: '#fff' }}>
                  {user.name.charAt(0).toUpperCase()}
                </div>
              ) : null}
            </button>
          </div>
        </header>
      );
    }

    const titles: Record<string, string> = {
      '/students': 'Students',
      '/registrations': 'Approvals',
      '/faculty-management': 'Faculty',
      '/scanner': 'Scanner',
      '/reports': 'Reports',
      '/settings': 'Settings',
    };

    return (
      <header className="hive-header">
        <button className="hive-icon-btn ghost" onClick={() => navigate('/')} aria-label="Back to home">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 20, height: 20 }} aria-hidden="true"><polyline points="15 6 9 12 15 18" /></svg>
        </button>
        <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 19, fontWeight: 700, margin: 0, letterSpacing: '-.01em', flex: 1, textAlign: 'center' }}>{titles[path] || 'Hive'}</h1>
        <div style={{ width: 40 }} />
      </header>
    );
  }

  return (
    <div className="hive-app">
      {renderAdminHeader()}

      <main className="hive-scroll" id="main-content">
        <Outlet />
      </main>

      {isMainTab && (
        <nav className="hive-bottom-nav" aria-label="Admin navigation">
          {ADMIN_NAV.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === '/'}
              className={({ isActive }) => `hive-nav-btn${isActive ? ' active' : ''}`}
            >
              <NavIcon name={item.icon} />
              {item.label}
            </NavLink>
          ))}
        </nav>
      )}
    </div>
  );
}
