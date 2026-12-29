import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../store/AuthContext';
import { sessionsApi } from '../services/apiService';
import type { SessionWithDetails } from '../services/apiService';
import { STATUS_LABELS } from '../utils/sessionStatus';

const STATUS_FILTERS: { key: string | undefined; label: string }[] = [
  { key: undefined, label: 'All' },
  { key: 'active', label: 'Active' },
  { key: 'completed', label: 'Completed' },
  { key: 'archived', label: 'Archived' },
];

export default function SessionsPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const studentIdParam = searchParams.get('studentId');
  const studentId = studentIdParam && /^\d+$/.test(studentIdParam) ? parseInt(studentIdParam, 10) : undefined;
  const isAdmin = user?.role === 'admin';

  const [sessions, setSessions] = useState<SessionWithDetails[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState<string | undefined>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const requestIdRef = useRef(0);

  const load = useCallback(() => {
    const requestId = ++requestIdRef.current;
    setLoading(true);
    setError('');
    sessionsApi.list({ page, limit: 20, status: statusFilter, studentId })
      .then((res) => {
        if (requestId !== requestIdRef.current) return;
        setSessions(res.data);
        setTotal(res.pagination.total);
        setTotalPages(Math.max(1, res.pagination.totalPages));
      })
      .catch((err) => {
        if (requestId !== requestIdRef.current) return;
        setError(err?.message || 'Failed to load sessions');
      })
      .finally(() => {
        if (requestId !== requestIdRef.current) return;
        setLoading(false);
      });
  }, [page, statusFilter, studentId]);

  useEffect(() => {
    setPage(1);
  }, [studentId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleArchive = async (id: number) => {
    if (!confirm('Archive this session?')) return;
    try {
      await sessionsApi.archive(id);
      load();
    } catch (err: unknown) {
      setError((err as { message?: string })?.message || 'Failed to archive session');
    }
  };

  return (
    <div style={{ paddingBottom: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <h1 style={{ fontSize: 22, fontFamily: 'var(--font-display)', fontWeight: 700, margin: 0 }}>Work Sessions</h1>
        <span style={{ fontSize: 12, color: 'var(--ink-faint)', fontVariantNumeric: 'tabular-nums' }}>
          {loading ? '...' : `${total.toLocaleString()} total`}
        </span>
      </div>

      <div className="hive-chip-row" role="group" aria-label="Filter sessions by status">
        {STATUS_FILTERS.map((f) => (
          <button
            key={f.label}
            type="button"
            className={`hive-chip${statusFilter === f.key ? ' active' : ''}`}
            onClick={() => { setStatusFilter(f.key); setPage(1); }}
            aria-pressed={statusFilter === f.key}
          >
            {f.label}
          </button>
        ))}
      </div>

      {error && <div className="hive-alert-error" role="alert" style={{ marginTop: 12 }}>{error}</div>}

      <div className="hive-card" style={{ marginTop: 14, padding: '4px 14px' }}>
        {loading ? (
          <div className="hive-loading">Loading sessions...</div>
        ) : sessions.length === 0 ? (
          <div style={{ padding: '24px 0', textAlign: 'center', color: 'var(--ink-faint)', fontSize: 14 }}>
            No sessions found.
          </div>
        ) : (
          sessions.map((s) => {
            const isAutoClosed = s.status === 'completed' && !s.exitTime;
            return (
              <div
                key={s.id}
                className="hive-list-row"
                style={{ cursor: 'pointer' }}
                onClick={() => navigate(`/sessions/${s.id}`)}
                onKeyDown={(e) => {
                  if (e.target !== e.currentTarget) return;
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    navigate(`/sessions/${s.id}`);
                  }
                }}
                tabIndex={0}
                role="button"
              >
                <div className="hive-list-info">
                  <div className="name">{s.studentName || `Student #${s.studentId}`}</div>
                  <div className="sub">
                    {s.studentRoll || '-'}
                    {s.categoryName ? ` · ${s.categoryName}` : ''}
                    {` · ${new Date(s.entryTime).toLocaleDateString()}`}
                  </div>
                </div>
                <div className="hive-list-status">
                  <div className="status" style={{ color: s.status === 'active' ? 'var(--green)' : 'var(--ink-soft)' }}>
                    {STATUS_LABELS[s.status] || s.status}
                  </div>
                  <div className="time">
                    {isAutoClosed
                      ? 'Exit not recorded'
                      : s.exitTime
                        ? `Out ${new Date(s.exitTime).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
                        : `In ${new Date(s.entryTime).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`}
                  </div>
                </div>
                {isAdmin && (s.status === 'active' || s.status === 'completed') && (
                  <button
                    type="button"
                    className="hive-chip"
                    style={{ padding: '4px 10px', fontSize: 12 }}
                    onClick={(e) => { e.stopPropagation(); handleArchive(s.id); }}
                  >
                    Archive
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>

      {totalPages > 1 && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 14, gap: 8 }}>
          <button type="button" className="hive-chip" disabled={page <= 1 || loading} onClick={() => setPage((p) => Math.max(1, p - 1))}>
            Previous
          </button>
          <span style={{ fontSize: 13, color: 'var(--ink-soft)', fontVariantNumeric: 'tabular-nums' }}>
            Page {page} of {totalPages}
          </span>
          <button type="button" className="hive-chip" disabled={page >= totalPages || loading} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
            Next
          </button>
        </div>
      )}
    </div>
  );
}
