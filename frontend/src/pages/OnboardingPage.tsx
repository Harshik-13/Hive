import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../store/AuthContext';
import { api } from '../services/api';
import { BRANCHES, SECTIONS } from '@workspace/shared';

interface OnboardingStatusResponse {
  status: string;
  needsOnboarding: boolean;
  approved: boolean;
  profile: {
    name: string;
    email: string;
    roll: string | null;
    branch: string | null;
    section: string | null;
    academicYear: number | null;
  };
}

export default function OnboardingPage() {
  const { isAuthenticated, user, markPendingApproval, logout } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [roll, setRoll] = useState('');
  const [email, setEmail] = useState('');
  const [branch, setBranch] = useState('');
  const [section, setSection] = useState('');
  const [academicYear, setAcademicYear] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    if (!isAuthenticated) {
      navigate('/login', { replace: true });
      return;
    }
    if (user && user.role !== 'student') {
      navigate('/', { replace: true });
      return;
    }
    api<OnboardingStatusResponse>('/api/auth/onboarding/status')
      .then((res) => {
        if (res.approved) {
          navigate('/', { replace: true });
          return;
        }
        if (res.status === 'pending_approval') {
          navigate('/pending-approval', { replace: true });
          return;
        }
        setName(res.profile.name || user?.name || '');
        setRoll(res.profile.roll || '');
        setEmail(res.profile.email || user?.email || '');
        if (res.profile.branch) setBranch(res.profile.branch);
        if (res.profile.section) setSection(res.profile.section);
        if (res.profile.academicYear) setAcademicYear(String(res.profile.academicYear));
      })
      .catch(() => {})
      .finally(() => setChecking(false));
  }, [isAuthenticated, user, navigate]);

  if (checking) {
    return (
      <div className="hive-login-screen">
        <div className="hive-loading">Loading profile...</div>
      </div>
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!name.trim()) { setError('Name is required'); return; }
    if (!branch.trim()) { setError('Branch is required'); return; }
    if (!section.trim()) { setError('Section is required'); return; }
    if (!academicYear) { setError('Academic year is required'); return; }

    setLoading(true);
    try {
      await api('/api/auth/onboarding', {
        method: 'POST',
        body: {
          name: name.trim(),
          branch: branch.trim(),
          section: section.trim(),
          academicYear: parseInt(academicYear, 10),
        },
      });
      markPendingApproval();
      navigate('/pending-approval', { replace: true });
    } catch (err: unknown) {
      const apiErr = err as { message?: string };
      setError(apiErr.message ?? 'Failed to submit registration');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="hive-login-screen">
      <div className="hive-login-card" style={{ textAlign: 'left', alignItems: 'stretch', maxWidth: 440 }}>
        <h2 style={{ marginBottom: 4, textAlign: 'center' }}>Complete your profile</h2>
        <p style={{ color: 'var(--ink-soft)', marginBottom: 20, fontSize: 13.5, textAlign: 'center' }}>
          A faculty member or admin will review and approve your pilot access.
        </p>

        {error && (
          <div className="hive-alert-error" role="alert" style={{ marginBottom: 14 }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 14 }}>
            <div>
              <label htmlFor="onb-roll" style={{ display: 'block', fontSize: 12, fontWeight: 500, color: 'var(--ink-soft)', marginBottom: 4 }}>Roll number</label>
              <input id="onb-roll" value={roll} readOnly className="hive-select" style={{ width: '100%', background: 'var(--surface-alt)', color: 'var(--ink-soft)', fontFamily: 'var(--font-mono)' }} />
            </div>
            <div>
              <label htmlFor="onb-year" style={{ display: 'block', fontSize: 12, fontWeight: 500, color: 'var(--ink-soft)', marginBottom: 4 }}>Academic year</label>
              <select
                id="onb-year"
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                className="hive-select"
                style={{ width: '100%' }}
              >
                <option value="">Select year</option>
                <option value="1">1st year</option>
                <option value="2">2nd year</option>
                <option value="3">3rd year</option>
                <option value="4">4th year</option>
              </select>
            </div>
          </div>

          <div style={{ marginBottom: 14 }}>
            <label htmlFor="onb-email" style={{ display: 'block', fontSize: 12, fontWeight: 500, color: 'var(--ink-soft)', marginBottom: 4 }}>Email</label>
            <input id="onb-email" value={email} readOnly className="hive-select" style={{ width: '100%', background: 'var(--surface-alt)', color: 'var(--ink-soft)' }} />
          </div>

          <div style={{ marginBottom: 14 }}>
            <label htmlFor="onb-name" style={{ display: 'block', fontSize: 12, fontWeight: 500, color: 'var(--ink-soft)', marginBottom: 4 }}>Full name</label>
            <input
              id="onb-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="hive-select"
              style={{ width: '100%' }}
              maxLength={120}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 18 }}>
            <div>
              <label htmlFor="onb-branch" style={{ display: 'block', fontSize: 12, fontWeight: 500, color: 'var(--ink-soft)', marginBottom: 4 }}>Branch</label>
              <select id="onb-branch" value={branch} onChange={(e) => setBranch(e.target.value)} className="hive-select" style={{ width: '100%' }}>
                <option value="">Select branch</option>
                {BRANCHES.map((b) => <option key={b} value={b}>{b}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="onb-section" style={{ display: 'block', fontSize: 12, fontWeight: 500, color: 'var(--ink-soft)', marginBottom: 4 }}>Section</label>
              <select id="onb-section" value={section} onChange={(e) => setSection(e.target.value)} className="hive-select" style={{ width: '100%' }}>
                <option value="">Select section</option>
                {SECTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          </div>

          <button type="submit" className="hive-primary-btn" disabled={loading} style={{ marginTop: 4 }}>
            {loading ? 'Submitting...' : 'Submit for approval'}
          </button>
        </form>

        <button type="button" className="hive-ghost-btn" onClick={() => { logout(); navigate('/login', { replace: true }); }}>
          Log out
        </button>
      </div>
    </div>
  );
}
