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
    <div style={{ minHeight: '100dvh', background: 'var(--bg)', display: 'flex', justifyContent: 'center' }}>
      <div style={{ width: '100%', maxWidth: 420, minHeight: '100dvh', background: 'var(--surface)', borderLeft: '1px solid var(--line)', borderRight: '1px solid var(--line)', display: 'flex', flexDirection: 'column' }}>
        <header style={{ padding: '20px 20px 14px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--line)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <svg width="20" height="20" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
              <polygon points="14,2 24.39,8 24.39,20 14,26 3.61,20 3.61,8" stroke="#171717" strokeWidth="1.75" strokeLinejoin="round" />
              <polygon points="14,8.5 18.76,11.25 18.76,16.75 14,19.5 9.24,16.75 9.24,11.25" stroke="#171717" strokeWidth="1.75" strokeLinejoin="round" />
            </svg>
            <span style={{ fontSize: 16, fontWeight: 500, color: 'var(--ink)' }}>Hive</span>
          </div>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--ink-faint)' }}>Step 1 of 1</span>
        </header>

        <main style={{ flex: 1, padding: 20, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 20 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div>
              <h1 style={{ fontSize: 26, fontWeight: 500, letterSpacing: '-0.02em', lineHeight: 1.2, color: 'var(--ink)', margin: '0 0 4px' }}>
                Complete your profile
              </h1>
              <p style={{ color: 'var(--ink-soft)', margin: 0, fontSize: 14 }}>
                A faculty member or admin will review and approve your pilot access.
              </p>
            </div>

            {error && (
              <div className="hive-alert-error" role="alert">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} id="onboarding-form" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label htmlFor="onb-roll" style={{ display: 'block', fontSize: 12, fontWeight: 500, color: 'var(--ink-soft)', marginBottom: 4 }}>Roll number</label>
                  <input id="onb-roll" value={roll} readOnly className="hive-select" style={{ width: '100%', background: 'var(--surface-alt)', color: 'var(--ink-soft)', fontFamily: 'var(--font-mono)' }} />
                </div>
                <div>
                  <label htmlFor="onb-year" style={{ display: 'block', fontSize: 12, fontWeight: 500, color: 'var(--ink-soft)', marginBottom: 4 }}>Academic year</label>
                  <select id="onb-year" value={academicYear} onChange={(e) => setAcademicYear(e.target.value)} className="hive-select" style={{ width: '100%' }}>
                    <option value="">Select year</option>
                    <option value="1">1st year</option>
                    <option value="2">2nd year</option>
                    <option value="3">3rd year</option>
                    <option value="4">4th year</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="onb-email" style={{ display: 'block', fontSize: 12, fontWeight: 500, color: 'var(--ink-soft)', marginBottom: 4 }}>Email</label>
                <input id="onb-email" value={email} readOnly className="hive-select" style={{ width: '100%', background: 'var(--surface-alt)', color: 'var(--ink-soft)', fontFamily: 'var(--font-mono)', fontSize: 12.5 }} />
              </div>

              <div>
                <label htmlFor="onb-name" style={{ display: 'block', fontSize: 12, fontWeight: 500, color: 'var(--ink-soft)', marginBottom: 4 }}>Full name</label>
                <input id="onb-name" type="text" value={name} onChange={(e) => setName(e.target.value)} className="hive-select" style={{ width: '100%' }} maxLength={120} />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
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
            </form>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <button type="submit" form="onboarding-form" className="hive-primary-btn" disabled={loading}>
              {loading ? 'Submitting...' : 'Submit for approval'}
            </button>
            <button type="button" className="hive-ghost-btn" onClick={() => { logout(); navigate('/login', { replace: true }); }}>
              Sign out
            </button>
          </div>
        </main>
      </div>
    </div>
  );
}
