import { useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';
import { useAuth } from '../store/AuthContext';

interface RegistrationItem {
  userId: number;
  studentId: number | null;
  email: string;
  name: string;
  roll: string | null;
  branch: string | null;
  section: string | null;
  academicYear: number | null;
  status: string;
  studentStatus: string | null;
  createdAt: string;
  approvedByName: string | null;
  approvedAt: string | null;
  rejectedByName: string | null;
  rejectedAt: string | null;
  rejectionReason: string | null;
}

type StatusTab = 'pending_approval' | 'active' | 'rejected' | 'suspended';

const TABS: { key: StatusTab; label: string }[] = [
  { key: 'pending_approval', label: 'Pending' },
  { key: 'active', label: 'Approved' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'suspended', label: 'Suspended' },
];

export default function RegistrationsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [statusTab, setStatusTab] = useState<StatusTab>('pending_approval');
  const [items, setItems] = useState<RegistrationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [rejectingId, setRejectingId] = useState<number | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const load = useCallback(() => {
    setLoading(true);
    setError('');
    api<{ data: RegistrationItem[] }>(`/api/registrations?status=${statusTab}&limit=50`)
      .then((res) => setItems(res.data))
      .catch(() => setError('Failed to load registrations'))
      .finally(() => setLoading(false));
  }, [statusTab]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAction = async (userId: number, action: 'approve' | 'suspend' | 'reinstate') => {
    setBusyId(userId);
    setError('');
    try {
      await api(`/api/registrations/${userId}/${action}`, { method: 'PATCH' });
      load();
    } catch (err: unknown) {
      const apiErr = err as { message?: string };
      setError(apiErr?.message || `Failed to ${action} registration`);
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (userId: number) => {
    if (!rejectReason.trim()) {
      setError('Rejection reason is required');
      return;
    }
    setBusyId(userId);
    setError('');
    try {
      await api(`/api/registrations/${userId}/reject`, {
        method: 'PATCH',
        body: { reason: rejectReason.trim() },
      });
      setRejectingId(null);
      setRejectReason('');
      load();
    } catch (err: unknown) {
      const apiErr = err as { message?: string };
      setError(apiErr?.message || 'Failed to reject registration');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div style={{ paddingBottom: 20 }}>
      <div className="hive-chip-row" role="tablist" aria-label="Registration status filter">
        {TABS.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={statusTab === t.key}
            className={`hive-chip${statusTab === t.key ? ' active' : ''}`}
            onClick={() => { setStatusTab(t.key); setRejectingId(null); setRejectReason(''); }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && <div className="hive-alert-error" role="alert" style={{ marginTop: 12 }}>{error}</div>}

      <div className="hive-card" style={{ marginTop: 14, padding: '8px 14px' }}>
        {loading ? (
          <div className="hive-loading">Loading registrations...</div>
        ) : items.length === 0 ? (
          <div style={{ padding: '24px 0', textAlign: 'center', color: 'var(--ink-faint)', fontSize: 14 }}>
            No registrations in this status.
          </div>
        ) : (
          items.map((item) => (
            <div key={item.userId} style={{ padding: '14px 2px', borderBottom: '1px solid var(--line)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: 15 }}>{item.name}</div>
                  <div style={{ fontSize: 12.5, color: 'var(--ink-soft)', fontFamily: 'var(--font-mono)' }}>{item.roll || '-'}</div>
                  <div style={{ fontSize: 12.5, color: 'var(--ink-soft)', marginTop: 2 }}>
                    {item.branch || '-'} &bull; Sec {item.section || '-'} &bull; Year {item.academicYear || '-'}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--ink-faint)', marginTop: 2 }}>{item.email}</div>

                  {item.approvedByName && item.approvedAt && (
                    <div style={{ fontSize: 12, color: 'var(--green)', marginTop: 4 }}>
                      Approved by {item.approvedByName} ({new Date(item.approvedAt).toLocaleDateString()})
                    </div>
                  )}
                  {item.rejectedByName && item.rejectedAt && (
                    <div style={{ fontSize: 12, color: 'var(--red)', marginTop: 4 }}>
                      Rejected by {item.rejectedByName}: {item.rejectionReason}
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', gap: 6, flexShrink: 0, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                  {item.status === 'pending_approval' && (
                    <>
                      <button
                        type="button"
                        className="hive-chip active"
                        disabled={busyId === item.userId}
                        onClick={() => handleAction(item.userId, 'approve')}
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        className="hive-chip"
                        disabled={busyId === item.userId}
                        onClick={() => { setRejectingId(item.userId); setRejectReason(''); }}
                      >
                        Reject
                      </button>
                    </>
                  )}
                  {isAdmin && item.status === 'active' && (
                    <button
                      type="button"
                      className="hive-chip"
                      disabled={busyId === item.userId}
                      onClick={() => handleAction(item.userId, 'suspend')}
                    >
                      Suspend
                    </button>
                  )}
                  {isAdmin && item.status === 'suspended' && (
                    <button
                      type="button"
                      className="hive-chip active"
                      disabled={busyId === item.userId}
                      onClick={() => handleAction(item.userId, 'reinstate')}
                    >
                      Reinstate
                    </button>
                  )}
                </div>
              </div>

              {rejectingId === item.userId && (
                <div style={{ marginTop: 10, display: 'flex', gap: 8, alignItems: 'center' }}>
                  <input
                    type="text"
                    className="hive-select"
                    style={{ flex: 1 }}
                    placeholder="Reason for rejection"
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    maxLength={500}
                  />
                  <button
                    type="button"
                    className="hive-chip active"
                    disabled={busyId === item.userId || !rejectReason.trim()}
                    onClick={() => handleReject(item.userId)}
                  >
                    Confirm
                  </button>
                  <button type="button" className="hive-chip" onClick={() => { setRejectingId(null); setRejectReason(''); }}>
                    Cancel
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
