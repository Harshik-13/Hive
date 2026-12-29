import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { facultyApi } from '../services/apiService';
import type { FacultyMember } from '../services/apiService';

export default function AdminFacultyDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [faculty, setFaculty] = useState<FacultyMember | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    facultyApi.list()
      .then((res) => {
        const found = res.data.find(f => f.id === Number(id));
        if (found) setFaculty(found);
        else setError('Faculty member not found');
      })
      .catch(() => setError('Failed to load faculty details'))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return <div className="hive-loading" role="status" aria-live="polite">Loading faculty details...</div>;
  }

  if (error || !faculty) {
    return <div className="hive-alert-error" role="alert">{error || 'Faculty member not found'}</div>;
  }

  return (
    <div style={{ paddingBottom: 8 }}>
      <button
        className="hive-icon-btn ghost"
        onClick={() => navigate(-1)}
        aria-label="Go back"
        style={{ marginBottom: 12 }}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 20, height: 20 }} aria-hidden="true"><polyline points="15 6 9 12 15 18" /></svg>
      </button>

      <div style={{ textAlign: 'center', marginBottom: 20 }}>
        <div style={{
          width: 64,
          height: 64,
          borderRadius: '50%',
          background: 'var(--primary-tint)',
          color: 'var(--primary)',
          fontWeight: 700,
          fontSize: 24,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          margin: '0 auto 10px',
        }}>
          {faculty.name.charAt(0).toUpperCase()}
        </div>
        <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 700, margin: '0 0 4px' }}>{faculty.name}</h2>
        <p style={{ fontSize: 13, color: 'var(--ink-soft)', margin: 0 }}>{faculty.email}</p>
        <span className={`hive-badge ${faculty.status === 'active' ? 'hive-badge-active' : 'hive-badge-ended'}`} style={{ marginTop: 8, display: 'inline-block' }}>
          {faculty.status === 'active' ? 'Active' : 'Inactive'}
        </span>
      </div>

      <div className="hive-card" style={{ marginBottom: 16 }}>
        <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 12 }}>Details</div>
        <div className="hive-kv-grid">
          <div className="kv">
            <div className="k">Role</div>
            <div className="v">{faculty.role || 'Faculty'}</div>
          </div>
          <div className="kv">
            <div className="k">Status</div>
            <div className="v" style={{ color: faculty.status === 'active' ? 'var(--green)' : 'var(--ink-faint)' }}>
              {faculty.status === 'active' ? 'Active' : 'Inactive'}
            </div>
          </div>
          <div className="kv">
            <div className="k">Joined</div>
            <div className="v mono">{faculty.createdAt ? new Date(faculty.createdAt).toLocaleDateString() : 'N/A'}</div>
          </div>
          <div className="kv">
            <div className="k">Invited</div>
            <div className="v mono">{faculty.invitedAt ? new Date(faculty.invitedAt).toLocaleDateString() : 'N/A'}</div>
          </div>
        </div>
      </div>

      <div className="hive-card">
        <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 12 }}>Recent Activity</div>
        <div className="hive-empty" role="status">No recent activity</div>
      </div>
    </div>
  );
}
