import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../store/AuthContext';
import { sessionsStatsApi } from '../services/apiService';

function rowKeyHandler(e: React.KeyboardEvent, action: () => void) {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    action();
  }
}

function formatShortDate(d: string) {
  return new Date(d).toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: '2-digit' });
}

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good Morning,';
  if (h < 17) return 'Good Afternoon,';
  return 'Good Evening,';
}

const AVATAR_VARIANTS = ['primary', 'amber', 'teal'];

function avatarVariant(i: number): string {
  return AVATAR_VARIANTS[i % AVATAR_VARIANTS.length];
}

export default function FacultyDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [liveCount, setLiveCount] = useState(0);
  const [liveStudents, setLiveStudents] = useState<Array<{ id: number; studentId: number; studentName: string; studentRoll: string; entryTime: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchData = useCallback(() => {
    setLoading(true);
    setError('');

    sessionsStatsApi.live()
      .then((res) => {
        setLiveCount(res.data.count);
        setLiveStudents(res.data.students);
      })
      .catch(() => setError('Failed to load dashboard data'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  useEffect(() => {
    if (!user) return;
    const interval = setInterval(fetchData, 60000);
    return () => clearInterval(interval);
  }, [fetchData, user]);

  if (loading && liveStudents.length === 0) {
    return <div className="hive-loading" role="status" aria-live="polite">Loading dashboard...</div>;
  }

  if (error && liveStudents.length === 0) {
    return <div className="hive-alert-error" role="alert">{error}</div>;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--ink-faint)' }}>
            {getGreeting()} {user?.name?.split(' ')[0] || 'Faculty'} &middot; {formatShortDate(new Date().toISOString())}
          </div>
          <h1 style={{ fontSize: 28, fontWeight: 500, letterSpacing: '-0.02em', color: 'var(--ink)', margin: '2px 0 0' }}>
            Live Floor
          </h1>
        </div>
        <button
          type="button"
          className="hive-primary-btn"
          style={{ width: 'auto', marginTop: 0, padding: '8px 14px' }}
          onClick={() => navigate('/scanner')}
        >
          Open scanner
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12 }}>
        <div style={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 'var(--radius-md)', padding: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: 'var(--ink-soft)' }}>
            Students inside
            <span style={{ background: 'var(--green-tint)', color: 'var(--green)', padding: '1px 7px', borderRadius: 6, fontFamily: 'var(--font-mono)', fontSize: 11 }}>Live</span>
          </div>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 28, fontWeight: 500, color: 'var(--ink)', marginTop: 6, fontVariantNumeric: 'tabular-nums' }}>
            {liveCount}
          </div>
        </div>
        <div style={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 'var(--radius-md)', padding: 16 }}>
          <div style={{ fontSize: 12.5, color: 'var(--ink-soft)' }}>Date</div>
          <div style={{ fontFamily: 'var(--font-mono)', fontSize: 20, fontWeight: 500, color: 'var(--ink)', marginTop: 10 }}>
            {formatShortDate(new Date().toISOString())}
          </div>
        </div>
      </div>

      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <span style={{ fontSize: 13.5, fontWeight: 500, color: 'var(--ink)' }}>Currently inside</span>
          <button type="button" className="hive-link-btn" onClick={() => navigate('/faculty-students')}>View all</button>
        </div>
        <div style={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 'var(--radius-md)', padding: '4px 16px' }}>
          {liveStudents.length === 0 ? (
            <div style={{ padding: '24px 0', textAlign: 'center', color: 'var(--ink-faint)', fontSize: 14 }} role="status">
              No students currently inside
            </div>
          ) : (
            liveStudents.slice(0, 8).map((s, i) => (
              <div
                key={s.id}
                className="hive-stu-row"
                onClick={() => navigate(`/faculty-student/${s.studentId}`)}
                onKeyDown={(e) => rowKeyHandler(e, () => navigate(`/faculty-student/${s.studentId}`))}
                tabIndex={0}
                role="button"
                aria-label={`${s.studentName}, ${s.studentRoll}, Active`}
              >
                <div className="c-name">
                  <div className={`hive-avatar-initial ${avatarVariant(i)}`} style={{ width: 32, height: 32, fontSize: 13 }}>
                    {s.studentName.charAt(0).toUpperCase()}
                  </div>
                  <span className="nm" style={{ fontWeight: 500 }}>{s.studentName}</span>
                </div>
                <span className="c-section" style={{ fontFamily: 'var(--font-mono)', fontSize: 12.5 }}>{s.studentRoll}</span>
                <span className="c-status" style={{ background: 'var(--green-tint)', color: 'var(--green)', padding: '2px 8px', borderRadius: 6, fontFamily: 'var(--font-mono)', fontSize: 11.5 }}>
                  Active
                </span>
                <span className="c-arrow">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="9 6 15 12 9 18" /></svg>
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
