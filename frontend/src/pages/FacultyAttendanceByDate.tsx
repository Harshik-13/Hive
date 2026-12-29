import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { sessionsApi, studentsApi } from '../services/apiService';
import type { SessionWithDetails } from '../services/apiService';
import type { Student } from '@workspace/shared';
import { Loading } from '../components/common/Loading';

function toDateString(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatShortDate(d: string) {
  return new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function rowKeyHandler(e: React.KeyboardEvent, action: () => void) {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    action();
  }
}

const ROSTER_PAGE_SIZE = 50;

export default function FacultyAttendanceByDate() {
  const navigate = useNavigate();
  const [date, setDate] = useState(() => toDateString(new Date()));
  const [sessions, setSessions] = useState<SessionWithDetails[]>([]);
  const [rosterPage, setRosterPage] = useState<Student[]>([]);
  const [page, setPage] = useState(1);
  const [rosterTotalPages, setRosterTotalPages] = useState(1);
  const [totalStudents, setTotalStudents] = useState(0);
  const [activeFilter, setActiveFilter] = useState<'inside' | 'present' | 'total'>('inside');
  const [loading, setLoading] = useState(true);
  const [rosterLoading, setRosterLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    setSessions([]);
    const loadSessions = async () => {
      try {
        const collected: SessionWithDetails[] = [];
        let p = 1;
        let totalPages = 1;
        while (p <= totalPages && !cancelled) {
          const res = await sessionsApi.list({ dateFrom: date, dateTo: date, page: p, limit: 100 });
          if (cancelled) return;
          collected.push(...res.data);
          totalPages = res.pagination?.totalPages || 1;
          p += 1;
        }
        if (!cancelled) setSessions(collected);
      } catch {
        if (!cancelled) setError('Failed to load attendance');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    loadSessions();
    return () => { cancelled = true; };
  }, [date]);

  useEffect(() => {
    let cancelled = false;
    studentsApi.list(1, 1)
      .then((res) => {
        if (!cancelled) setTotalStudents(res.pagination?.total || 0);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (activeFilter !== 'total') return;
    let cancelled = false;
    setRosterLoading(true);
    setError('');
    studentsApi.list(page, ROSTER_PAGE_SIZE)
      .then((res) => {
        if (cancelled) return;
        setRosterPage(res.data);
        setTotalStudents(res.pagination?.total ?? totalStudents);
        setRosterTotalPages(Math.max(1, res.pagination?.totalPages || 1));
      })
      .catch(() => {
        if (!cancelled) setError('Failed to load student roster');
      })
      .finally(() => {
        if (!cancelled) setRosterLoading(false);
      });
    return () => { cancelled = true; };
  }, [activeFilter, page]);

  const shiftDay = (dir: 1 | -1) => {
    const d = new Date(`${date}T12:00:00`);
    d.setDate(d.getDate() + dir);
    setDate(toDateString(d));
  };

  const sessionByStudent = useMemo(() => {
    const map = new Map<number, SessionWithDetails>();
    for (const s of sessions) {
      if (!map.has(s.studentId) || s.status === 'active' || s.status === 'created') {
        map.set(s.studentId, s);
      }
    }
    return map;
  }, [sessions]);

  const presentCount = sessionByStudent.size;
  const insideCount = sessions.filter(s => s.status === 'active' || s.status === 'created').length;

  const stats = [
    { key: 'inside' as const, label: 'Inside', value: loading ? '–' : insideCount },
    { key: 'present' as const, label: 'Present', value: loading ? '–' : presentCount },
    { key: 'total' as const, label: 'All students', value: totalStudents.toLocaleString() },
  ];

  const filteredSessions = sessions.filter(s => {
    if (activeFilter === 'inside') return s.status === 'active' || s.status === 'created';
    return activeFilter === 'present';
  });

  return (
    <div style={{ paddingBottom: 16 }}>
      <div className="hive-date-nav-card">
        <button onClick={() => shiftDay(-1)} aria-label="Previous day">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="15 6 9 12 15 18" /></svg>
        </button>
        <div className="date-label">
          <svg width="16" height="16" style={{ color: 'var(--ink-faint)' }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="16" rx="3" /><path d="M8 3v4M16 3v4M3.5 10h17" /></svg>
          {formatShortDate(`${date}T12:00:00`)}
        </div>
        <button onClick={() => shiftDay(1)} aria-label="Next day">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="9 6 15 12 9 18" /></svg>
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginTop: 12 }}>
        {stats.map((stat) => (
          <button
            key={stat.key}
            className={`hive-chip-stat${activeFilter === stat.key ? ' active' : ''}`}
            onClick={() => { setActiveFilter(stat.key); setPage(1); }}
            aria-pressed={activeFilter === stat.key}
          >
            <div className="n">{stat.value}</div>
            <div className="l">{stat.label}</div>
          </button>
        ))}
      </div>

      {error && <div className="hive-alert-error" style={{ marginTop: 14 }}>{error}</div>}

      <div className="hive-card" style={{ marginTop: 14, padding: '4px 14px' }}>
        {activeFilter === 'total' ? (
          rosterLoading ? (
            <Loading />
          ) : rosterPage.length === 0 ? (
            <div style={{ padding: '26px 4px', textAlign: 'center', color: 'var(--ink-faint)', fontSize: 13.5 }} role="status">
              No students found.
            </div>
          ) : (
            rosterPage.map((st) => {
              const session = sessionByStudent.get(st.id);
              const isInside = !!session && (session.status === 'active' || session.status === 'created');
              const isPresent = !!session;
              return (
                <div
                  key={st.id}
                  className="hive-list-row"
                  onClick={() => navigate(`/faculty-student/${st.id}`)}
                  onKeyDown={(e) => rowKeyHandler(e, () => navigate(`/faculty-student/${st.id}`))}
                  tabIndex={0}
                  role="button"
                  aria-label={`${st.name}, ${isInside ? 'Inside' : isPresent ? 'Present' : 'Not marked in'}`}
                >
                  <div className="hive-list-info">
                    <div className="name">{st.name}</div>
                    <div className="sub">{st.roll}</div>
                  </div>
                  <div className="hive-list-status">
                    <div className="status" style={{ color: isPresent ? 'var(--green)' : 'var(--ink-faint)' }}>
                      {isInside ? 'Inside' : isPresent ? 'Present' : 'Not marked in'}
                    </div>
                    <div className="time">
                      {session ? `In ${new Date(session.entryTime).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : st.onboarded ? 'Signed in' : 'Not signed in'}
                    </div>
                  </div>
                </div>
              );
            })
          )
        ) : loading ? (
          <Loading />
        ) : filteredSessions.length === 0 ? (
          <div style={{ padding: '26px 4px', textAlign: 'center', color: 'var(--ink-faint)', fontSize: 13.5 }} role="status">
            No {activeFilter === 'inside' ? 'inside' : 'present'} students recorded for this date.
          </div>
        ) : (
          filteredSessions.map((s) => {
            const isInside = s.status === 'active' || s.status === 'created';
            return (
              <div
                key={s.id}
                className="hive-list-row"
                onClick={() => navigate(`/sessions/${s.id}`)}
                onKeyDown={(e) => rowKeyHandler(e, () => navigate(`/sessions/${s.id}`))}
                tabIndex={0}
                role="button"
                aria-label={`${s.studentName || `Student #${s.studentId}`}, ${isInside ? 'Inside' : 'Exited'}`}
              >
                <div className="hive-list-info">
                  <div className="name">{s.studentName || `Student #${s.studentId}`}</div>
                  <div className="sub">{s.studentRoll || '-'}</div>
                </div>
                <div className="hive-list-status">
                  <div className="status" style={{ color: isInside ? 'var(--green)' : 'var(--ink-faint)' }}>
                    {isInside ? 'Inside' : 'Exited'}
                  </div>
                  <div className="time">
                    {s.exitTime
                      ? `Out ${new Date(s.exitTime).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
                      : `Since ${new Date(s.entryTime).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {activeFilter === 'total' && rosterTotalPages > 1 && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 14, gap: 8 }}>
          <button
            type="button"
            className="hive-chip"
            disabled={page <= 1 || rosterLoading}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Previous
          </button>
          <span style={{ fontSize: 13, color: 'var(--ink-soft)', fontVariantNumeric: 'tabular-nums' }}>
            Page {page} of {rosterTotalPages}
          </span>
          <button
            type="button"
            className="hive-chip"
            disabled={page >= rosterTotalPages || rosterLoading}
            onClick={() => setPage((p) => Math.min(rosterTotalPages, p + 1))}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
