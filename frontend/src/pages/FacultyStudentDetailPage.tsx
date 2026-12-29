import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { studentsApi, sessionsStatsApi } from '../services/apiService';
import { Loading } from '../components/common/Loading';
import type { Student } from '@workspace/shared';

export default function FacultyStudentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [student, setStudent] = useState<Student | null>(null);
  const [liveInfo, setLiveInfo] = useState<{ entryTime?: string; duration?: string; categoryName?: string; status?: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    setLoading(true);
    setError('');
    setStudent(null);
    setLiveInfo(null);

    const studentId = /^\d+$/.test(id) ? parseInt(id, 10) : NaN;
    if (!Number.isInteger(studentId) || studentId <= 0) {
      setError('Invalid student ID');
      setLoading(false);
      return;
    }

    const loadStudent = async () => {
      try {
        const [studentRes, liveRes] = await Promise.all([
          studentsApi.get(studentId),
          sessionsStatsApi.live().catch(() => ({ data: { count: 0, students: [] } })),
        ]);
        if (cancelled) return;
        setStudent(studentRes.data);
        const live = liveRes.data.students.find((s: { studentId: number }) => s.studentId === studentId);
        if (live) {
          setLiveInfo({
            entryTime: live.entryTime,
            status: 'active',
          });
        } else {
          setLiveInfo(null);
        }
      } catch {
        if (!cancelled) setError('Student not found');
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadStudent();
    return () => { cancelled = true; };
  }, [id]);

  if (loading) return <Loading />;
  if (error || !student) {
    return (
      <div>
        <div className="hive-back-row">
          <button className="hive-icon-btn ghost" onClick={() => navigate(-1)} aria-label="Back">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 20, height: 20 }} aria-hidden="true"><polyline points="15 6 9 12 15 18" /></svg>
          </button>
          <h1>Student Details</h1>
        </div>
        <div className="hive-alert-error" style={{ marginTop: 16 }}>{error || 'Student not found'}</div>
      </div>
    );
  }

  const initial = student.name.charAt(0).toUpperCase();
  const isActive = liveInfo?.status === 'active';

  return (
    <div>
      <div className="hive-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 6 }}>
          <div className="hive-avatar-initial primary" style={{ width: 46, height: 46, fontSize: 16 }}>
            {initial}
          </div>
          <div>
            <h2 style={{ fontWeight: 700, fontSize: 16.5, margin: 0 }}>{student.name}</h2>
            <div style={{ fontSize: 12.5, color: 'var(--ink-faint)', fontFamily: 'var(--font-mono)' }}>{student.roll}</div>
          </div>
        </div>
        {isActive ? (
          <span className="hive-badge hive-badge-active" style={{ display: 'inline-block', margin: '8px 0 2px' }} aria-label="Status: Inside">Inside</span>
        ) : (
          <span className="hive-badge" style={{ display: 'inline-block', margin: '8px 0 2px', background: 'var(--red-tint)', color: 'var(--red)' }} aria-label="Status: Absent">Absent</span>
        )}

        <dl className="hive-kv-grid">
          <div className="kv">
            <dt className="k">Section</dt>
            <dd className="v">{student.section || '-'}</dd>
          </div>
          <div className="kv">
            <dt className="k">Branch</dt>
            <dd className="v">{student.branch || '-'}</dd>
          </div>
          <div className="kv">
            <dt className="k">Entry time</dt>
            <dd className="v mono">{liveInfo?.entryTime ? new Date(liveInfo.entryTime).toLocaleTimeString() : '-'}</dd>
          </div>
          <div className="kv">
            <dt className="k">Duration</dt>
            <dd className="v mono">{liveInfo?.duration || '-'}</dd>
          </div>
          <div className="kv">
            <dt className="k">Today's work</dt>
            <dd className="v">{liveInfo?.categoryName || '-'}</dd>
          </div>
        </dl>
      </div>

      <button className="hive-primary-btn" onClick={() => navigate(`/sessions?studentId=${student.id}`)} aria-label={`View full log for ${student.name}`}>
        View full log
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ width: 16, height: 16 }} aria-hidden="true"><polyline points="9 6 15 12 9 18" /></svg>
      </button>
    </div>
  );
}
