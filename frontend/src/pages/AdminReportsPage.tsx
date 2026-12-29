import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { dashboardApi, sessionsStatsApi, sessionsApi } from '../services/apiService';
import type { DashboardStats } from '../services/apiService';

function todayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDate(d: Date): string {
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

const REPORT_ITEMS = [
  {
    id: 'sessions',
    title: 'Sessions Log',
    subtitle: 'View and filter workspace sessions',
    icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="16" y1="13" x2="8" y2="13" /><line x1="16" y1="17" x2="8" y2="17" /></svg>,
    path: '/sessions',
  },
  {
    id: 'faculty',
    title: 'Faculty Report',
    subtitle: 'Manage faculty members',
    icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>,
    path: '/faculty-management',
  },
  {
    id: 'activity',
    title: 'Activity Logs',
    subtitle: 'Audit trail and system events',
    icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20V10M11 20V4M18 20v-7" /></svg>,
    path: '/activity-logs',
  },
  {
    id: 'categories',
    title: 'Work Categories',
    subtitle: 'Manage active categories',
    icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" /><rect x="14" y="14" width="7" height="7" /><rect x="3" y="14" width="7" height="7" /></svg>,
    path: '/categories',
  },
];

export default function AdminReportsPage() {
  const navigate = useNavigate();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [liveCount, setLiveCount] = useState(0);
  const [todayCount, setTodayCount] = useState(0);
  const [todayExits, setTodayExits] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const today = todayISO();
    const loadToday = async () => {
      let total = 0;
      let exits = 0;
      let page = 1;
      let totalPages = 1;
      try {
        while (page <= totalPages && !cancelled) {
          const res = await sessionsApi.list({ dateFrom: today, dateTo: today, page, limit: 100 });
          if (cancelled) return { total, exits };
          total = res.pagination?.total ?? total + res.data.length;
          exits += res.data.filter(s => !!s.exitTime).length;
          totalPages = res.pagination?.totalPages || 1;
          page += 1;
        }
      } catch {
        // leave counts at 0
      }
      return { total, exits };
    };
    Promise.all([
      dashboardApi.stats().then(r => r.data).catch(() => null),
      sessionsStatsApi.live().then(r => r.data.count).catch(() => 0),
      loadToday(),
    ])
      .then(([s, live, todayData]) => {
        if (cancelled) return;
        setStats(s);
        setLiveCount(live);
        setTodayCount(todayData.total);
        setTodayExits(todayData.exits);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  if (loading) {
    return <div className="hive-loading" role="status" aria-live="polite">Loading reports...</div>;
  }

  return (
    <div style={{ paddingBottom: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 14 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            background: 'var(--surface)',
            border: '1px solid var(--line)',
            borderRadius: 'var(--radius-sm)',
            padding: '7px 12px',
            fontWeight: 600,
            fontSize: 13,
            color: 'var(--ink)',
          }}
        >
          {formatDate(new Date())}
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 15, height: 15, color: 'var(--ink-faint)' }} aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></svg>
        </div>
      </div>

      <div className="hive-section-title" style={{ marginTop: 0 }}>Analytics</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6, marginBottom: 16 }}>
        {[
          { label: 'Total', value: (stats?.totalStudents ?? 0) + (stats?.activeFaculty ?? 0), color: 'var(--primary)', icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 16, height: 16 }} aria-hidden="true"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg> },
          { label: 'Inside', value: liveCount, color: 'var(--green)', icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 16, height: 16 }} aria-hidden="true"><path d="M4 11.5 12 4l8 7.5" /><path d="M6 10v9.5a1 1 0 0 0 1 1h3.5V15h3v5.5H17a1 1 0 0 0 1-1V10" /></svg> },
          { label: 'Entries', value: todayCount, color: 'var(--green)', icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 16, height: 16 }} aria-hidden="true"><polyline points="20 6 9 17 4 12" /></svg> },
          { label: 'Exits', value: todayExits, color: 'var(--red)', icon: <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 16, height: 16 }} aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" /></svg> },
        ].map((item) => (
          <div key={item.label} className="hive-card" style={{ padding: '10px 4px', textAlign: 'center' }}>
            <div style={{ color: item.color, marginBottom: 2 }}>{item.icon}</div>
            <div style={{ fontSize: 10, color: 'var(--ink-soft)', margin: '2px 0' }}>{item.label}</div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 16, fontWeight: 700 }}>{item.value}</div>
          </div>
        ))}
      </div>

      <div className="hive-card" style={{ padding: '4px 14px' }}>
        {REPORT_ITEMS.map((item) => (
          <div
            key={item.id}
            className="hive-list-row"
            tabIndex={0}
            role="button"
            aria-label={item.title}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate(item.path); } }}
            onClick={() => navigate(item.path)}
          >
            <div className={`hive-avatar-initial`} style={{ background: 'var(--primary-tint)', color: 'var(--primary)' }}>
              {item.icon}
            </div>
            <div className="hive-list-info">
              <div className="name">{item.title}</div>
              <div className="sub">{item.subtitle}</div>
            </div>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 16, height: 16, color: 'var(--ink-faint)', flexShrink: 0 }} aria-hidden="true"><polyline points="9 6 15 12 9 18" /></svg>
          </div>
        ))}
      </div>
    </div>
  );
}
