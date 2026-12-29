import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { studentsApi } from '../services/apiService';
import type { Student } from '@workspace/shared';

type StatusFilter = 'all' | 'enrolled' | 'invited' | 'suspended';

const AVATAR_VARIANTS = ['primary', 'amber', 'teal'];
const PAGE_SIZE = 50;

function avatarVariant(i: number): string {
  return AVATAR_VARIANTS[i % AVATAR_VARIANTS.length];
}

export default function AdminStudentsPage() {
  const navigate = useNavigate();
  const [searchInput, setSearchInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [students, setStudents] = useState<Student[]>([]);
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
    setLoading(true);
    setError('');
    const statusParam = statusFilter === 'all' ? undefined : statusFilter;
    studentsApi.list(page, PAGE_SIZE, statusParam, searchQuery || undefined)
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
  }, [page, statusFilter, searchQuery]);

  const handleStatusChange = (f: StatusFilter) => {
    setStatusFilter(f);
    setPage(1);
  };

  return (
    <div style={{ paddingBottom: 16 }}>
      <div className="hive-search-box">
        <input
          className="hive-search-input"
          type="search"
          placeholder="Search by name, roll, or email"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          aria-label="Search students"
        />
      </div>

      <div className="hive-chip-row" role="group" aria-label="Filter by status">
        {(['all', 'enrolled', 'invited', 'suspended'] as StatusFilter[]).map((f) => (
          <button
            key={f}
            className={`hive-chip${statusFilter === f ? ' active' : ''}`}
            onClick={() => handleStatusChange(f)}
            aria-pressed={statusFilter === f}
          >
            {f.charAt(0).toUpperCase() + f.slice(1)}
          </button>
        ))}
      </div>

      {error && (
        <div className="hive-alert-error" role="alert" style={{ marginTop: 12 }}>{error}</div>
      )}

      <div style={{ marginTop: 16 }}>
        <div className="hive-section-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 0 }}>
          <span>Students</span>
          <span style={{ fontSize: 12, color: 'var(--ink-faint)', fontWeight: 500, fontVariantNumeric: 'tabular-nums' }}>
            {loading ? '...' : `${total.toLocaleString()} total`}
          </span>
        </div>

        <div className="hive-card" style={{ padding: '4px 14px' }}>
          {loading ? (
            <div className="hive-loading" role="status" aria-live="polite">Loading students...</div>
          ) : students.length === 0 ? (
            <div className="hive-empty" role="status" style={{ padding: '24px 0', textAlign: 'center', color: 'var(--ink-faint)' }}>
              {searchQuery ? 'No students match this search.' : 'No students found'}
            </div>
          ) : (
            students.map((s, i) => (
              <div
                key={s.id}
                className="hive-list-row"
                tabIndex={0}
                role="button"
                aria-label={`${s.name} - ${s.roll}`}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate(`/faculty-student/${s.id}`); } }}
                onClick={() => navigate(`/faculty-student/${s.id}`)}
              >
                <div className={`hive-avatar-initial ${avatarVariant(i)}`}>
                  {s.name.charAt(0).toUpperCase()}
                </div>
                <div className="hive-list-info">
                  <div className="name">{s.name}</div>
                  <div className="sub">{s.roll}{s.branch ? ` • ${s.branch}` : ''}</div>
                </div>
                <div className="hive-list-status">
                  <div className="status" style={{
                    color: s.status === 'enrolled' ? 'var(--green)' : s.status === 'invited' ? 'var(--primary)' : 'var(--amber)',
                  }}>
                    {s.status.charAt(0).toUpperCase() + s.status.slice(1)}
                  </div>
                  <div className="time">{s.onboarded ? 'Signed in' : 'Not signed in'}</div>
                </div>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 16, height: 16, color: 'var(--ink-faint)', flexShrink: 0 }} aria-hidden="true"><polyline points="9 6 15 12 9 18" /></svg>
              </div>
            ))
          )}
        </div>

        {totalPages > 1 && (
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
    </div>
  );
}
