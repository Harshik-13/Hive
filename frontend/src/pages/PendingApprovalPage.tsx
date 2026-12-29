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
    <div className="hive-login-screen">
      <div className="hive-login-card" style={{ maxWidth: 420, textAlign: 'left', alignItems: 'stretch' }}>
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 14 }}>
          <svg width="36" height="36" viewBox="0 0 100 100" aria-hidden="true">
            <rect width="100" height="100" rx="20" fill="#2563EB" />
            <polygon points="50,14 82,32 82,68 50,86 18,68 18,32" fill="none" stroke="#fff" strokeWidth="6" strokeLinejoin="round" />
            <text x="50" y="66" fontFamily="Arial,sans-serif" fontSize="42" fontWeight="bold" fill="#fff" textAnchor="middle">H</text>
          </svg>
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 10 }}>
          <span
            style={{
              ...chipStyle,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '3px 10px',
              borderRadius: 6,
              fontSize: 12,
              fontWeight: 600,
            }}
          >
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'currentColor' }} />
            {chipLabel}
          </span>
        </div>

        <h2 style={{ textAlign: 'center', marginBottom: 6 }}>
          {isApproved ? 'Account approved' : isRejected ? 'Registration rejected' : 'Your registration is under review'}
        </h2>
        <p className="hive-login-tag" style={{ textAlign: 'center', marginBottom: 18 }}>
          {isApproved
            ? 'Your pilot access has been approved. Sign in again to enter Hive.'
            : isRejected
              ? data?.rejectionReason || 'Your registration was not approved. Contact your coordinator.'
              : 'An Admin or Faculty member will review your profile shortly. You will get full workspace access once approved.'}
        </p>

        {error && <div className="hive-alert-error" role="alert" style={{ marginBottom: 12 }}>{error}</div>}

        {data?.profile && (
          <div className="hive-card" style={{ marginBottom: 16, padding: 14 }}>
            <div className="hive-kv-grid" style={{ marginTop: 0 }}>
              <div className="hive-kv"><div className="k">Name</div><div className="v">{data.profile.name}</div></div>
              <div className="hive-kv"><div className="k">Roll number</div><div className="v mono">{data.profile.roll || '-'}</div></div>
              <div className="hive-kv" style={{ gridColumn: '1 / -1' }}><div className="k">College email</div><div className="v" style={{ wordBreak: 'break-all' }}>{data.profile.email}</div></div>
              <div className="hive-kv"><div className="k">Branch</div><div className="v">{data.profile.branch || '-'}</div></div>
              <div className="hive-kv"><div className="k">Section / Year</div><div className="v">{data.profile.section || '-'} &middot; {data.profile.academicYear ? `Year ${data.profile.academicYear}` : '-'}</div></div>
            </div>
          </div>
        )}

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
    </div>
  );
}
