import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../store/AuthContext';
import { api } from '../services/api';

interface OnboardingStatus {
  status: string;
  approved: boolean;
  rejectionReason: string | null;
  profile: {
    name: string;
    email: string;
    roll: string | null;
    branch: string | null;
    section: string | null;
    academicYear: number | null;
  };
}

export default function PendingApprovalPage() {
  const { isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState<OnboardingStatus | null>(null);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState('');

  const checkStatus = () => {
    setChecking(true);
    setError('');
    api<OnboardingStatus>('/api/auth/onboarding/status')
      .then((res) => {
        setData(res);
        if (res.status === 'profile_incomplete') {
          navigate('/onboarding', { replace: true });
        }
      })
      .catch(() => setError('Could not check approval status'))
      .finally(() => setChecking(false));
  };

  useEffect(() => {
    if (!isAuthenticated) {
      navigate('/login', { replace: true });
      return;
    }
    checkStatus();
  }, [isAuthenticated]);

  const isApproved = data?.approved;
  const isRejected = data?.status === 'rejected';

  const chipStyle = isApproved
    ? { background: 'var(--green-tint)', color: 'var(--green)' }
    : isRejected
      ? { background: 'var(--red-tint)', color: 'var(--red)' }
      : { background: 'var(--amber-tint)', color: 'var(--amber)' };

  const chipLabel = isApproved ? 'Approved' : isRejected ? 'Rejected' : 'Pending approval';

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
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--ink-faint)' }}>Onboarding</span>
        </header>

        <main style={{ flex: 1, padding: 20, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 24 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 10 }}>
              <span
                style={{
                  ...chipStyle,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '3px 8px',
                  borderRadius: 'var(--radius-sm)',
                  fontFamily: 'var(--font-mono)',
                  fontSize: 12,
                }}
              >
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'currentColor' }} />
                {chipLabel}
              </span>
              <h1 style={{ fontSize: 26, fontWeight: 500, letterSpacing: '-0.02em', lineHeight: 1.2, color: 'var(--ink)', margin: 0 }}>
                {isApproved ? 'Account approved' : isRejected ? 'Registration rejected' : 'Your registration is under review'}
              </h1>
              <p style={{ fontSize: 14, lineHeight: 1.5, color: 'var(--ink-soft)', margin: 0 }}>
                {isApproved
                  ? 'Your pilot access has been approved. Sign in again to enter Hive.'
                  : isRejected
                    ? data?.rejectionReason || 'Your registration was not approved. Contact your coordinator.'
                    : 'An Admin or Faculty member will review your profile shortly. You will get full workspace access once approved.'}
              </p>
            </div>

            {error && <div className="hive-alert-error" role="alert">{error}</div>}

            {data?.profile && (
              <div style={{ background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 'var(--radius-md)', padding: 14 }}>
                <div className="hive-kv-grid" style={{ marginTop: 0 }}>
                  <div className="hive-kv"><div className="k">Name</div><div className="v">{data.profile.name}</div></div>
                  <div className="hive-kv"><div className="k">Roll number</div><div className="v mono">{data.profile.roll || '-'}</div></div>
                  <div className="hive-kv" style={{ gridColumn: '1 / -1' }}><div className="k">College email</div><div className="v" style={{ wordBreak: 'break-all', fontFamily: 'var(--font-mono)', fontSize: 12.5 }}>{data.profile.email}</div></div>
                  <div className="hive-kv"><div className="k">Branch</div><div className="v">{data.profile.branch || '-'}</div></div>
                  <div className="hive-kv"><div className="k">Section / Year</div><div className="v">{data.profile.section || '-'} · {data.profile.academicYear ? `Year ${data.profile.academicYear}` : '-'}</div></div>
                </div>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {isApproved ? (
              <button type="button" className="hive-primary-btn" onClick={() => { logout(); navigate('/login', { replace: true }); }}>
                Sign in to continue
              </button>
            ) : (
              <button type="button" className="hive-primary-btn" onClick={checkStatus} disabled={checking}>
                {checking ? 'Checking...' : 'Check status'}
              </button>
            )}
            <button type="button" className="hive-ghost-btn" onClick={() => { logout(); navigate('/login', { replace: true }); }}>
              Sign out
            </button>
          </div>
        </main>
      </div>
    </div>
  );
}
