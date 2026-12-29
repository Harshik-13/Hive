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

  return (
    <div className="hive-login-screen">
      <div className="hive-login-card" style={{ maxWidth: 420 }}>
        <h2>{isApproved ? 'Account approved' : isRejected ? 'Registration rejected' : 'Pending approval'}</h2>
        <p className="hive-login-tag" style={{ marginBottom: 20 }}>
          {isApproved
            ? 'Your pilot access has been approved. Sign in again to enter Hive.'
            : isRejected
              ? data?.rejectionReason || 'Your registration was not approved. Contact your coordinator.'
              : 'Your profile has been submitted. A faculty member or admin will review it shortly.'}
        </p>

        {error && <div className="hive-alert-error" style={{ width: '100%', marginBottom: 12 }}>{error}</div>}

        {data?.profile && (
          <div className="hive-card" style={{ width: '100%', textAlign: 'left', marginBottom: 16 }}>
            <div className="hive-kv-grid" style={{ marginTop: 0 }}>
              <div className="hive-kv"><div className="k">Name</div><div className="v">{data.profile.name}</div></div>
              <div className="hive-kv"><div className="k">Roll</div><div className="v mono">{data.profile.roll || '-'}</div></div>
              <div className="hive-kv"><div className="k">Branch</div><div className="v">{data.profile.branch || '-'}</div></div>
              <div className="hive-kv"><div className="k">Section / Year</div><div className="v">{data.profile.section || '-'} / {data.profile.academicYear ? `Year ${data.profile.academicYear}` : '-'}</div></div>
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
          Log out
        </button>
      </div>
    </div>
  );
}
