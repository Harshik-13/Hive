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
    <div>
      <div className="hive-greeting">
        <div className="hello">{getGreeting()}</div>
        <h2>{user?.name?.split(' ')[0] || 'Faculty'}</h2>
      </div>

      <div className="hive-card" style={{ marginTop: 16 }}>
        <div className="hive-card-title">Today's Attendance</div>
        <div className="hive-attendance-grid">
          <div className="hive-attendance-block">
            <div className="lbl">
              Students Inside
              <span className="hive-badge hive-badge-active" style={{ marginLeft: 8, fontSize: 10.5, padding: '2px 8px' }}>Live</span>
            </div>
            <div className="val">{liveCount}</div>
          </div>
          <div className="hive-attendance-block">
            <div className="lbl">Date</div>
            <div className="val" style={{ fontSize: 18, display: 'flex', alignItems: 'center', gap: 7 }}>
              <svg width="16" height="16" style={{ color: 'var(--ink-faint)' }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" ry="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></svg>
              {formatShortDate(new Date().toISOString())}
            </div>
          </div>
        </div>
      </div>

      <div className="hive-section-title">
        List of present students
        <button className="hive-link-btn" onClick={() => navigate('/faculty-students')}>View All</button>
      </div>
      <div className="hive-card" style={{ padding: '6px 14px 2px' }}>
        <div className="hive-list-head">
          <span className="c-name">Name</span>
          <span className="c-section">Section</span>
          <span className="c-status">Status</span>
          <span className="c-arrow"></span>
        </div>

        {liveStudents.length === 0 ? (
          <div style={{ padding: '20px 0', textAlign: 'center', color: 'var(--ink-faint)', fontSize: 14 }} role="status">No students currently inside</div>
        ) : (
          liveStudents.slice(0, 5).map((s, i) => {
            const variant = avatarVariant(i);
            return (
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
                  <div className={`hive-avatar-initial ${variant}`} style={{ width: 38, height: 38, fontSize: 14 }}>
                    {s.studentName.charAt(0).toUpperCase()}
                  </div>
                  <span className="nm">{s.studentName}</span>
                </div>
                <span className="c-section">{s.studentRoll}</span>
                <span className="c-status">
                  <span className="bd"></span>Active
                </span>
                <span className="c-arrow">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="9 6 15 12 9 18" /></svg>
                </span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
