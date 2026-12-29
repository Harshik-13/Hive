import { useState, useEffect, useRef } from 'react';
import { useAuth } from '../store/AuthContext';
import { useNavigate } from 'react-router-dom';
import { sessionsApi } from '../services/apiService';
import type { SessionStats } from '../services/apiService';
import { formatDuration } from '../utils/sessionStatus';

function hexPoints(cx: number, cy: number, r: number): string {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 180) * (60 * i);
    pts.push(`${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`);
  }
  return pts.join(' ');
}

export default function StudentStats() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState<SessionStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [animated, setAnimated] = useState(false);
  const ringRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (!user) return;
    const sid = user.studentId ?? user.id;
    sessionsApi.stats(sid).then(r => setStats(r.data)).catch(() => {}).finally(() => setLoading(false));
  }, [user]);

  useEffect(() => {
    if (loading || animated) return;
    const timer = setTimeout(() => setAnimated(true), 50);
    return () => clearTimeout(timer);
  }, [loading, animated]);

  if (loading) {
    return <div className="hive-loading">Loading stats...</div>;
  }

  const totalSessions = stats?.totalSessions || 0;
  const streakPercent = totalSessions > 0 ? Math.min(Math.round((Math.min(stats?.currentStreak || 0, 30) / 30) * 100), 100) : 0;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 'var(--radius-lg)', padding: '24px 16px', textAlign: 'center' }}>
        <svg ref={ringRef} viewBox="0 0 200 200" width="184" height="184" aria-label={`Current streak ${stats?.currentStreak || 0} days`}>
          {Array.from({ length: 22 }).map((_, i) => {
            const a = (Math.PI * 2 * i) / 22 - Math.PI / 2;
            const x = 100 + 76 * Math.cos(a);
            const y = 100 + 76 * Math.sin(a);
            const isFilled = i < Math.round(22 * (streakPercent / 100));
            return (
              <polygon
                key={i}
                points={hexPoints(x, y, 11)}
                fill={isFilled ? '#171717' : 'transparent'}
                stroke={isFilled ? '#171717' : 'rgba(23,23,23,0.14)'}
                strokeWidth="1.4"
                style={{
                  opacity: animated ? 1 : 0,
                  transition: `opacity .3s ease ${i * 15}ms`,
                }}
              />
            );
          })}
          <foreignObject x="38" y="68" width="124" height="64">
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 32, fontWeight: 500, color: 'var(--ink)', fontVariantNumeric: 'tabular-nums' }}>{stats?.currentStreak || 0}</div>
              <div style={{ fontSize: 11.5, color: 'var(--ink-faint)' }}>Day streak</div>
            </div>
          </foreignObject>
        </svg>
        <div style={{ fontSize: 12.5, color: 'var(--ink-faint)', marginTop: 6, fontFamily: 'var(--font-mono)' }}>
          {totalSessions} tracked sessions
        </div>
      </div>

      {stats && (
        <div className="hive-stat-grid">
          <div className="hive-stat-tile">
            <div className="hive-stat-label">Avg session</div>
            <div className="hive-stat-value" style={{ fontFamily: 'var(--font-mono)' }}>{formatDuration(stats.averageDurationSeconds)}</div>
          </div>
          <div className="hive-stat-tile">
            <div className="hive-stat-label">Current streak</div>
            <div className="hive-stat-value" style={{ fontFamily: 'var(--font-mono)' }}>{stats.currentStreak}d</div>
          </div>
          <div className="hive-stat-tile">
            <div className="hive-stat-label">Total sessions</div>
            <div className="hive-stat-value" style={{ fontFamily: 'var(--font-mono)' }}>{stats.totalSessions}</div>
          </div>
          <div className="hive-stat-tile">
            <div className="hive-stat-label">This week</div>
            <div className="hive-stat-value" style={{ fontFamily: 'var(--font-mono)' }}>{stats.thisWeek}</div>
          </div>
        </div>
      )}

      <button className="hive-primary-btn" onClick={() => navigate('/stats/history')}>
        View attendance history
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 15, height: 15 }}><polyline points="9 6 15 12 9 18" /></svg>
      </button>
    </div>
  );
}
