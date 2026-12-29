import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { studentsApi, sessionsStatsApi } from '../services/apiService';
import type { Student } from '@workspace/shared';

interface LiveEntry {
  id: number;
  studentId: number;
  studentName: string;
  studentRoll: string;
  entryTime: string;
}

function rowKeyHandler(e: React.KeyboardEvent, action: () => void) {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    action();
  }
}

const AVATAR_VARIANTS = ['primary', 'amber', 'teal'];
const PAGE_SIZE = 50;

function avatarVariant(i: number): string {
  return AVATAR_VARIANTS[i % AVATAR_VARIANTS.length];
}

export default function FacultyStudentsPage() {
  const navigate = useNavigate();
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'present'>('all');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [students, setStudents] = useState<Student[]>([]);
  const [liveStudents, setLiveStudents] = useState<LiveEntry[]>([]);
  const [liveError, setLiveError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === searchQuery) return;
    const timer = setTimeout(() => {
      setSearchQuery(trimmed);
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput, searchQuery]);

  useEffect(() => {
    let cancelled = false;
    const fetchLive = () => {
      sessionsStatsApi.live()
        .then((res) => {
          if (!cancelled) {
            setLiveStudents(res.data.students);
            setLiveError(false);
          }
        })
        .catch(() => {
          if (!cancelled) setLiveError(true);
        });
    };
    fetchLive();
    const interval = setInterval(fetchLive, 60000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (statusFilter === 'present') {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    studentsApi.list(page, PAGE_SIZE, undefined, searchQuery || undefined)
      .then((res) => {
        if (cancelled) return;
        setStudents(res.data);
        setTotal(res.pagination?.total ?? res.data.length);
        setTotalPages(Math.max(1, res.pagination?.totalPages ?? 1));
      })
      .catch(() => {
        if (!cancelled) setError('Failed to load students');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [page, searchQuery, statusFilter]);

  const liveMap = useMemo(() => {
    const map = new Map<number, LiveEntry>();
    for (const entry of liveStudents) map.set(entry.studentId, entry);
    return map;
  }, [liveStudents]);

  const filteredLive = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return liveStudents.filter(
      (s) => !q || s.studentName.toLowerCase().includes(q) || s.studentRoll.toLowerCase().includes(q),
    );
  }, [liveStudents, searchQuery]);

  return (
    <div style={{ paddingBottom: 16 }}>
      <div className="hive-back-row">
        <button className="hive-icon-btn" onClick={() => navigate('/')} aria-label="Back">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 20, height: 20 }} aria-hidden="true"><polyline points="15 18 9 12 15 6" /></svg>
        </button>
        <span style={{ fontWeight: 700, fontSize: 15, fontFamily: 'var(--font-display)' }}>Students</span>
        <div style={{ flex: 1 }} />
        <span style={{ fontSize: 12, color: 'var(--ink-faint)', fontWeight: 500, fontVariantNumeric: 'tabular-nums' }}>
          {statusFilter === 'present'
            ? (liveError ? 'Live unavailable' : `${filteredLive.length} inside`)
            : (loading ? '...' : `${total.toLocaleString()} total`)}
        </span>
      </div>

      <div className="hive-search-box">
        <input
          type="text"
          className="hive-search-input"
          placeholder={statusFilter === 'present' ? 'Search by name or roll' : 'Search by name, roll, or email'}
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          aria-label="Search students"
        />
      </div>

      <div className="hive-chip-row">
        <button
          className={`hive-chip${statusFilter === 'all' ? ' active' : ''}`}
          onClick={() => { setStatusFilter('all'); setPage(1); }}
          aria-pressed={statusFilter === 'all'}
        >
          All
        </button>
        <button
          className={`hive-chip${statusFilter === 'present' ? ' active' : ''}`}
          onClick={() => { setStatusFilter('present'); setPage(1); }}
          aria-pressed={statusFilter === 'present'}
        >
          Inside ({liveError ? '?' : liveStudents.length})
        </button>
      </div>

      {error && (
        <div className="hive-alert-error" style={{ marginTop: 12 }}>{error}</div>
      )}

      {liveError && statusFilter === 'present' && (
        <div className="hive-alert-error" style={{ marginTop: 12 }}>Could not load live occupancy.</div>
      )}

      <div className="hive-card" style={{ marginTop: 14, padding: '4px 14px' }}>
        {loading ? (
          <div className="hive-loading" role="status" aria-live="polite">Loading students...</div>
        ) : statusFilter === 'present' ? (
          filteredLive.length === 0 ? (
            <div style={{ padding: '20px 0', textAlign: 'center', color: 'var(--ink-faint)', fontSize: 14 }} role="status">
              {searchQuery ? 'No inside students match this search.' : 'No students currently inside'}
            </div>
          ) : (
            filteredLive.map((s, i) => (
              <div
                key={s.id}
                className="hive-list-row"
                onClick={() => navigate(`/faculty-student/${s.studentId}`)}
                onKeyDown={(e) => rowKeyHandler(e, () => navigate(`/faculty-student/${s.studentId}`))}
                tabIndex={0}
                role="button"
                aria-label={`${s.studentName}, ${s.studentRoll}, Inside`}
              >
                <div className={`hive-avatar-initial ${avatarVariant(i)}`}>
                  {s.studentName.charAt(0).toUpperCase()}
                </div>
                <div className="hive-list-info">
                  <div className="name">{s.studentName}</div>
                  <div className="sub">{s.studentRoll}</div>
                </div>
                <div className="hive-list-status">
                  <div className="status" style={{ color: 'var(--green)' }}>Inside</div>
                  <div className="time">
                    Since {new Date(s.entryTime).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                  </div>
                </div>
                <svg className="hive-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="9 6 15 12 9 18" /></svg>
              </div>
            ))
          )
        ) : students.length === 0 ? (
          <div style={{ padding: '20px 0', textAlign: 'center', color: 'var(--ink-faint)', fontSize: 14 }} role="status">
            {searchQuery ? 'No students match this search.' : 'No students found'}
          </div>
        ) : (
          students.map((s, i) => {
            const live = liveMap.get(s.id);
            const isPresent = !!live;
            return (
              <div
                key={s.id}
                className="hive-list-row"
                onClick={() => navigate(`/faculty-student/${s.id}`)}
                onKeyDown={(e) => rowKeyHandler(e, () => navigate(`/faculty-student/${s.id}`))}
                tabIndex={0}
                role="button"
                aria-label={`${s.name}, ${s.roll}, ${isPresent ? 'Inside' : 'Not inside'}`}
              >
                <div className={`hive-avatar-initial ${avatarVariant(i)}`}>
                  {s.name.charAt(0).toUpperCase()}
                </div>
                <div className="hive-list-info">
                  <div className="name">{s.name}</div>
                  <div className="sub">{s.roll}{s.branch ? ` • ${s.branch}` : ''}</div>
                </div>
                <div className="hive-list-status">
                  <div className="status" style={{ color: isPresent ? 'var(--green)' : 'var(--ink-faint)' }}>
                    {isPresent ? 'Inside' : 'Not inside'}
                  </div>
                  <div className="time">
                    {live ? `Since ${new Date(live.entryTime).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : s.onboarded ? 'Signed in' : 'Not signed in'}
                  </div>
                </div>
                <svg className="hive-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="9 6 15 12 9 18" /></svg>
              </div>
            );
          })
        )}
      </div>

      {statusFilter !== 'present' && totalPages > 1 && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 14, gap: 8 }}>
          <button
            type="button"
            className="hive-chip"
            disabled={page <= 1 || loading}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Previous
          </button>
          <span style={{ fontSize: 13, color: 'var(--ink-soft)', fontVariantNumeric: 'tabular-nums' }}>
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            className="hive-chip"
            disabled={page >= totalPages || loading}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
