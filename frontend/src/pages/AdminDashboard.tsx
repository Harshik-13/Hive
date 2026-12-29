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
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20, paddingBottom: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--ink-faint)' }}>
            {greeting}, {user?.name || 'Admin'} &middot; {formatDate(new Date())}
          </div>
          <h1 style={{ fontSize: 28, fontWeight: 500, letterSpacing: '-0.02em', color: 'var(--ink)', margin: '2px 0 0' }}>
            Overview
          </h1>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            className="hive-ghost-btn"
            style={{ width: 'auto', marginTop: 0, padding: '8px 14px' }}
            onClick={() => navigate('/registrations')}
          >
            Approvals
          </button>
          <button
            type="button"
            className="hive-primary-btn"
            style={{ width: 'auto', marginTop: 0, padding: '8px 14px' }}
            onClick={() => navigate('/scanner')}
          >
            Open scanner
          </button>
        </div>
      </div>

      <div className="hive-stat-grid" style={{ marginTop: 0 }}>
        <div style={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 'var(--radius-md)', padding: 16 }}>
          <div style={{ fontSize: 12.5, color: 'var(--ink-soft)' }}>Students inside</div>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 26, fontWeight: 500, color: 'var(--ink)', marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>{liveCount}</div>
        </div>
        <div style={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 'var(--radius-md)', padding: 16 }}>
          <div style={{ fontSize: 12.5, color: 'var(--ink-soft)' }}>Active sessions</div>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 26, fontWeight: 500, color: 'var(--ink)', marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>{stats?.activeSessions ?? 0}</div>
        </div>
        <div style={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 'var(--radius-md)', padding: 16 }}>
          <div style={{ fontSize: 12.5, color: 'var(--ink-soft)' }}>Total users</div>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 26, fontWeight: 500, color: 'var(--ink)', marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>{(stats?.totalStudents ?? 0) + (stats?.activeFaculty ?? 0)}</div>
        </div>
        <div style={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 'var(--radius-md)', padding: 16 }}>
          <div style={{ fontSize: 12.5, color: 'var(--ink-soft)' }}>Today&apos;s entries</div>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 26, fontWeight: 500, color: 'var(--ink)', marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>{todaySessions.length}</div>
        </div>
      </div>

      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <span style={{ fontSize: 13.5, fontWeight: 500, color: 'var(--ink)' }}>Today&apos;s activity</span>
          <button type="button" className="hive-link-btn" onClick={() => navigate('/sessions')}>All sessions</button>
        </div>

        <div style={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 'var(--radius-md)', padding: '4px 16px' }}>
          {todaySessions.length === 0 ? (
            <div style={{ padding: '24px 0', textAlign: 'center', color: 'var(--ink-faint)', fontSize: 14 }} role="status">
              No sessions today
            </div>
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
                <div className={`hive-avatar-initial ${avatarVariant(i)}`} style={{ width: 32, height: 32, fontSize: 13 }}>
                  {s.studentName?.charAt(0)?.toUpperCase() || '?'}
                </div>
                <div className="hive-list-info">
                  <div className="name" style={{ fontWeight: 500 }}>{s.studentName}</div>
                  <div className="sub" style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>{s.studentRoll}</div>
                </div>
                <div className="hive-list-status">
                  <div className="status" style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, color: s.status === 'active' ? 'var(--green)' : 'var(--ink-soft)' }}>
                    {s.status === 'active' ? 'Active' : s.status === 'archived' ? 'Archived' : 'Completed'}
                  </div>
                  <div className="time" style={{ fontFamily: 'var(--font-mono)' }}>
                    {s.entryTime ? new Date(s.entryTime).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : ''}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
