import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../store/AuthContext';
import { useNavigate } from 'react-router-dom';
import { sessionsApi } from '../services/apiService';
import type { SessionWithDetails } from '../services/apiService';

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function formatTime(d: string) {
  return new Date(d).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
}

function SessionRing({ seconds }: { seconds: number }) {
  const circumference = 2 * Math.PI * 27;
  const maxSeconds = 4 * 3600;
  const progress = Math.min(seconds / maxSeconds, 1);
  const offset = circumference * (1 - progress);
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const timeStr = h > 0
    ? `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
    : `${String(m).padStart(2, '0')}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
  return (
    <div className="hive-ring-wrap">
      <svg viewBox="0 0 64 64" width="64" height="64">
        <circle cx="32" cy="32" r="27" fill="none" stroke="rgba(23,23,23,0.08)" strokeWidth="4" />
        <circle cx="32" cy="32" r="27" fill="none" stroke="#107937" strokeWidth="4" strokeLinecap="round" strokeDasharray={circumference} strokeDashoffset={offset} />
      </svg>
      <div className="hive-ring-time">
        <span className="t" style={{ fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums' }}>{timeStr}</span>
        <span className="l">Elapsed</span>
      </div>
    </div>
  );
}

export default function StudentDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [activeSession, setActiveSession] = useState<SessionWithDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeDuration, setActiveDuration] = useState(0);

  const fetchData = useCallback(() => {
    if (!user) return;
    const sid = user.studentId ?? user.id;
    setError('');

    sessionsApi.getActive(sid)
      .then((res) => setActiveSession(res.data))
      .catch(() => setError('Failed to load dashboard'))
      .finally(() => setLoading(false));
  }, [user]);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    fetchData();
  }, [fetchData, user]);

  useEffect(() => {
    if (!user) return;
    const interval = setInterval(fetchData, 30000);
    return () => clearInterval(interval);
  }, [fetchData, user]);

  useEffect(() => {
    if (!activeSession || activeSession.status !== 'active') return;
    const tick = () => setActiveDuration(Math.round((Date.now() - new Date(activeSession.entryTime).getTime()) / 1000));
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, [activeSession]);

  if (loading) {
    return <div className="hive-loading">Loading your dashboard...</div>;
  }

  if (error) {
    return <div className="hive-alert-error">{error}</div>;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="hive-greeting">
        <div className="hello" style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--ink-faint)' }}>{getGreeting()}</div>
        <h2 style={{ fontSize: 28, fontWeight: 500, letterSpacing: '-0.02em', color: 'var(--ink)', margin: '2px 0 0' }}>
          {user?.name?.split(' ')[0] || 'Student'}
        </h2>
      </div>

      <div>
        <div className="hive-section-title" style={{ marginTop: 0 }}>Today's session</div>
        {activeSession ? (
          <div style={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 'var(--radius-lg)', padding: 20 }}>
            <div className="hive-active-top">
              <div>
                <div className="hive-active-label">Status</div>
                <div style={{ fontSize: 18, fontWeight: 500, color: 'var(--ink)', marginTop: 2 }}>Checked in</div>
              </div>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'var(--green-tint)', color: 'var(--green)', padding: '3px 8px', borderRadius: 6, fontFamily: 'var(--font-mono)', fontSize: 12 }}>
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'currentColor' }} />
                Active
              </span>
            </div>
            <div className="hive-active-bottom" style={{ marginTop: 14 }}>
              <div>
                <div className="hive-active-label">Entry time</div>
                <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 500, fontSize: 15, fontVariantNumeric: 'tabular-nums', color: 'var(--ink)' }}>
                  {formatTime(activeSession.entryTime)}
                </div>
              </div>
              <SessionRing seconds={activeDuration} />
            </div>
            <button
              type="button"
              className="hive-ghost-btn"
              style={{ marginTop: 16, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
              onClick={() => navigate(`/sessions/${activeSession.id}`)}
            >
              View session details
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 15, height: 15 }}><polyline points="9 6 15 12 9 18" /></svg>
            </button>
          </div>
        ) : (
          <div style={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 'var(--radius-lg)', padding: '28px 20px', textAlign: 'center' }}>
            <div style={{ fontWeight: 500, fontSize: 15, color: 'var(--ink)' }}>No active session</div>
            <p style={{ fontSize: 13.5, color: 'var(--ink-soft)', margin: '6px 0 0' }}>
              Faculty will scan your ID card at entry and exit.
            </p>
            <button
              type="button"
              className="hive-ghost-btn"
              style={{ marginTop: 16, display: 'inline-flex', width: 'auto', padding: '8px 14px', alignItems: 'center', gap: 6 }}
              onClick={() => navigate('/stats/history')}
            >
              View attendance history
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 14, height: 14 }}><polyline points="9 6 15 12 9 18" /></svg>
            </button>
          </div>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <button
          type="button"
          onClick={() => navigate('/stats')}
          style={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 'var(--radius-md)', padding: 14, textAlign: 'left', cursor: 'pointer' }}
        >
          <div style={{ fontSize: 12, color: 'var(--ink-faint)', fontFamily: 'var(--font-mono)' }}>Overview</div>
          <div style={{ fontSize: 14, fontWeight: 500, color: 'var(--ink)', marginTop: 2 }}>My stats</div>
        </button>
        <button
          type="button"
          onClick={() => navigate('/stats/history')}
          style={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 'var(--radius-md)', padding: 14, textAlign: 'left', cursor: 'pointer' }}
        >
          <div style={{ fontSize: 12, color: 'var(--ink-faint)', fontFamily: 'var(--font-mono)' }}>Logbook</div>
          <div style={{ fontSize: 14, fontWeight: 500, color: 'var(--ink)', marginTop: 2 }}>History</div>
        </button>
      </div>
    </div>
  );
}
