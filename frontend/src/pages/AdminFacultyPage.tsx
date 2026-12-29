import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { facultyApi } from '../services/apiService';
import type { FacultyMember } from '../services/apiService';

type StatusFilter = 'all' | 'active' | 'inactive';

const AVATAR_VARIANTS = ['primary', 'amber', 'teal'];

function avatarVariant(i: number): string {
  return AVATAR_VARIANTS[i % AVATAR_VARIANTS.length];
}

export default function AdminFacultyPage() {
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [faculty, setFaculty] = useState<FacultyMember[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    facultyApi.list()
      .then((res) => setFaculty(res.data))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const counts = useMemo(() => ({
    all: faculty.length,
    active: faculty.filter(f => f.status === 'active').length,
    inactive: faculty.filter(f => f.status !== 'active').length,
  }), [faculty]);

  const filtered = useMemo(() => {
    return faculty.filter(f => {
      const matchesSearch = !searchQuery ||
        f.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        f.email.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesStatus = statusFilter === 'all' ||
        (statusFilter === 'active' && f.status === 'active') ||
        (statusFilter === 'inactive' && f.status !== 'active');
      return matchesSearch && matchesStatus;
    });
  }, [faculty, searchQuery, statusFilter]);

  if (loading) {
    return <div className="hive-loading" role="status" aria-live="polite">Loading faculty...</div>;
  }

  return (
    <div style={{ paddingBottom: 8 }}>
      <div className="hive-search-box">
        <input
          className="hive-search-input"
          type="search"
          placeholder="Search faculty..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          aria-label="Search faculty"
        />
      </div>

      <div className="hive-chip-row" role="group" aria-label="Filter by status">
        {(['all', 'active', 'inactive'] as StatusFilter[]).map((f) => (
          <button
            key={f}
            className={`hive-chip-stat${statusFilter === f ? ' active' : ''}`}
            onClick={() => setStatusFilter(f)}
            aria-pressed={statusFilter === f}
          >
            <div className="n">{counts[f]}</div>
            <div className="l">{f.charAt(0).toUpperCase() + f.slice(1)}</div>
          </button>
        ))}
      </div>

      <div style={{ marginTop: 16 }}>
        <div className="hive-section-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          Faculty List
          <button
            onClick={() => navigate('/faculty-management/add')}
            style={{ background: 'none', border: 'none', color: 'var(--primary)', fontWeight: 600, fontSize: 13, cursor: 'pointer', padding: 0 }}
          >
            + Add Faculty
          </button>
        </div>
        {filtered.length === 0 ? (
          <div className="hive-empty" role="status">No faculty found</div>
        ) : (
          filtered.map((f, i) => (
            <div
              key={f.id}
              className="hive-list-row"
              tabIndex={0}
              role="button"
              aria-label={`${f.name} - ${f.email}`}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); navigate(`/faculty-management/${f.id}`); } }}
              onClick={() => navigate(`/faculty-management/${f.id}`)}
            >
              <div
                className={`hive-avatar-initial ${avatarVariant(i)}`}
                style={{ background: 'transparent', border: '1.5px solid var(--line)', fontWeight: 600 }}
              >
                {f.name.charAt(0).toUpperCase()}
              </div>
              <div className="hive-list-info">
                <div className="name">{f.name}</div>
                <div className="sub">{f.email}</div>
              </div>
              <div className="hive-list-status">
                <div className="status" style={{
                  color: f.status === 'active' ? 'var(--green)' : 'var(--ink-faint)',
                }}>
                  {f.status === 'active' ? 'Active' : 'Inactive'}
                </div>
              </div>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 16, height: 16, color: 'var(--ink-faint)', flexShrink: 0 }} aria-hidden="true"><polyline points="9 6 15 12 9 18" /></svg>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
