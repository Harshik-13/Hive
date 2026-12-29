import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../store/AuthContext';
import { dashboardApi, sessionsStatsApi, sessionsApi } from '../services/apiService';
import type { DashboardStats, SessionWithDetails } from '../services/apiService';

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function formatDate(d: Date): string {
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

function avatarVariant(i: number): string {
  return ['primary', 'amber', 'teal'][i % 3];
}

export default function AdminDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [liveCount, setLiveCount] = useState(0);
  const [todaySessions, setTodaySessions] = useState<SessionWithDetails[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const today = todayISO();
    Promise.all([
      dashboardApi.stats().then(r => r.data).catch(() => null),
      sessionsStatsApi.live().then(r => r.data.count).catch(() => 0),
      sessionsApi.list({ dateFrom: today, dateTo: today, limit: 20 }).then(r => r.data).catch(() => []),
    ])
      .then(([s, live, sessions]) => {
        setStats(s);
        setLiveCount(live);
        setTodaySessions(sessions);
      })
      .finally(() => setLoading(false));
  }, []);

  const greeting = useMemo(() => getGreeting(), []);

  if (loading) {
    return <div className="hive-loading" role="status" aria-live="polite">Loading dashboard...</div>;
  }

  return (
    <div style={{ paddingBottom: 8 }}>
      <div className="hive-greeting">
        <span className="hello">{greeting}</span>
        <h2>
          {user?.name || 'Admin'}
          <span className="hive-badge" style={{ marginLeft: 8, verticalAlign: 'middle', background: 'var(--primary-tint)', color: 'var(--primary)' }}>Admin</span>
        </h2>
      </div>

      <div className="hive-date-nav-card" style={{ marginTop: 14, justifyContent: 'center' }}>
        <div className="date-label">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 16, height: 16, color: 'var(--ink-faint)' }} aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></svg>
          Today &mdash; {formatDate(new Date())}
        </div>
      </div>

      <div className="hive-stat-grid">
        <div className="hive-stat-tile">
          <div className="hive-stat-icon hive-ic-primary">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>
          </div>
          <div className="hive-stat-label">Students Inside</div>
          <div className="hive-stat-value">{liveCount}</div>
        </div>
        <div className="hive-stat-tile">
          <div className="hive-stat-icon hive-ic-amber">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /></svg>
          </div>
          <div className="hive-stat-label">Active Sessions</div>
          <div className="hive-stat-value">{stats?.activeSessions ?? 0}</div>
        </div>
        <div className="hive-stat-tile">
          <div className="hive-stat-icon hive-ic-teal">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>
          </div>
          <div className="hive-stat-label">Total Users</div>
          <div className="hive-stat-value">{(stats?.totalStudents ?? 0) + (stats?.activeFaculty ?? 0)}</div>
        </div>
        <div className="hive-stat-tile">
          <div className="hive-stat-icon hive-ic-green">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12" /></svg>
          </div>
          <div className="hive-stat-label">Today&apos;s Entries</div>
          <div className="hive-stat-value">{todaySessions.length}</div>
        </div>
      </div>

      <div style={{ marginTop: 20 }}>
        <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 4 }}>Today&apos;s Activity</div>
        <div style={{ fontSize: 12, color: 'var(--ink-faint)', marginBottom: 10 }}>Recent sessions across workspace</div>

        {todaySessions.length === 0 ? (
          <div className="hive-empty" role="status">No sessions today</div>
        ) : (
          todaySessions.map((s, i) => (
            <div
              key={s.id}
              className="hive-list-row"
              tabIndex={0}
              role="button"
              aria-label={`${s.studentName} - ${s.categoryName || 'Session'}`}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate(`/sessions/${s.id}`); } }}
              onClick={() => navigate(`/sessions/${s.id}`)}
            >
              <div className={`hive-avatar-initial ${avatarVariant(i)}`}>
                {s.studentName?.charAt(0)?.toUpperCase() || '?'}
              </div>
              <div className="hive-list-info">
                <div className="name">{s.studentName}</div>
                <div className="sub">{s.studentRoll}</div>
              </div>
              <div className="hive-list-status">
                <div className="status" style={{ color: s.status === 'active' ? 'var(--green)' : s.status === 'completed' ? 'var(--ink-soft)' : 'var(--amber)' }}>
                  {s.categoryName || 'Session'}
                </div>
                <div className="time">
                  {s.entryTime ? new Date(s.entryTime).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : ''}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
