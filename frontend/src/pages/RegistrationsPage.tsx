import { useState, useEffect, useCallback, useRef } from 'react';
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
  { key: 'active', label: 'Active' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'suspended', label: 'Suspended' },
];

function statusChipStyle(status: string): { background: string; color: string; label: string } {
  switch (status) {
    case 'active':
      return { background: 'var(--green-tint)', color: 'var(--green)', label: 'Active' };
    case 'rejected':
      return { background: 'var(--red-tint)', color: 'var(--red)', label: 'Rejected' };
    case 'suspended':
      return { background: 'var(--red-tint)', color: 'var(--red)', label: 'Suspended' };
    default:
      return { background: 'var(--amber-tint)', color: 'var(--amber)', label: 'Pending approval' };
  }
}

export default function RegistrationsPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [statusTab, setStatusTab] = useState<StatusTab>('pending_approval');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [items, setItems] = useState<RegistrationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [rejectingId, setRejectingId] = useState<number | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const requestIdRef = useRef(0);

  const load = useCallback(() => {
    const reqId = ++requestIdRef.current;
    setLoading(true);
    setError('');
    api<{ data: RegistrationItem[]; pagination?: { total: number; totalPages: number } }>(
      `/api/registrations?status=${statusTab}&page=${page}&limit=50`
    )
      .then((res) => {
        if (requestIdRef.current !== reqId) return;
        setItems(res.data);
        setTotal(res.pagination?.total ?? res.data.length);
        setTotalPages(Math.max(1, res.pagination?.totalPages ?? 1));
      })
      .catch(() => {
        if (requestIdRef.current === reqId) setError('Failed to load registrations');
      })
      .finally(() => {
        if (requestIdRef.current === reqId) setLoading(false);
      });
  }, [statusTab, page]);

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
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <h1 style={{ fontSize: 22, fontFamily: 'var(--font-display)', fontWeight: 700, margin: 0 }}>Approvals</h1>
        <span style={{ fontSize: 12.5, color: 'var(--ink-soft)', fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums' }}>
          {loading ? '...' : `${total} ${TABS.find((t) => t.key === statusTab)?.label.toLowerCase() ?? ''}`}
        </span>
      </div>

      <div className="hive-chip-row" role="tablist" aria-label="Registration status filter">
        {TABS.map((t) => (
          <button
            key={t.key}
            role="tab"
            aria-selected={statusTab === t.key}
            className={`hive-chip${statusTab === t.key ? ' active' : ''}`}
            onClick={() => { setStatusTab(t.key); setPage(1); setRejectingId(null); setRejectReason(''); }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {error && <div className="hive-alert-error" role="alert" style={{ marginTop: 12 }}>{error}</div>}

      <div className="hive-card" style={{ marginTop: 14, padding: '4px 16px' }}>
        {loading ? (
          <div className="hive-loading">Loading registrations...</div>
        ) : items.length === 0 ? (
          <div style={{ padding: '28px 0', textAlign: 'center', color: 'var(--ink-faint)', fontSize: 14 }}>
            No registrations in this status.
          </div>
        ) : (
          items.map((item) => {
            const chip = statusChipStyle(item.status);
            return (
              <div key={item.userId} style={{ padding: '14px 0', borderBottom: '1px solid var(--line)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                  <div style={{ minWidth: 200, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ fontWeight: 600, fontSize: 14.5 }}>{item.name}</span>
                      <span
                        style={{
                          background: chip.background,
                          color: chip.color,
                          padding: '2px 8px',
                          borderRadius: 6,
                          fontSize: 11.5,
                          fontWeight: 600,
                        }}
                      >
                        {chip.label}
                      </span>
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--ink-soft)', marginTop: 2 }}>
                      <span style={{ fontFamily: 'var(--font-mono)' }}>{item.roll || '-'}</span>
                      {' · '}
                      {item.branch || '-'} · Sec {item.section || '-'} · Year {item.academicYear || '-'}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--ink-faint)', marginTop: 2 }}>{item.email}</div>

                    {item.approvedByName && item.approvedAt && (
                      <div style={{ fontSize: 12, color: 'var(--green)', marginTop: 4 }}>
                        Approved by {item.approvedByName} · {new Date(item.approvedAt).toLocaleDateString()}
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
                          style={{ color: 'var(--red)', borderColor: 'var(--red)' }}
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
                  <div
                    style={{
                      marginTop: 10,
                      padding: 12,
                      background: 'var(--surface-alt)',
                      border: '1px solid var(--line)',
                      borderRadius: 'var(--radius-md)',
                    }}
                  >
                    <label htmlFor={`reject-${item.userId}`} style={{ display: 'block', fontSize: 12, fontWeight: 500, color: 'var(--ink-soft)', marginBottom: 6 }}>
                      Rejection reason (required)
                    </label>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      <input
                        id={`reject-${item.userId}`}
                        type="text"
                        className="hive-select"
                        style={{ flex: 1, minWidth: 200 }}
                        placeholder="Explain why this registration is rejected"
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        maxLength={500}
                      />
                      <button
                        type="button"
                        className="hive-chip"
                        onClick={() => { setRejectingId(null); setRejectReason(''); }}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        className="hive-chip"
                        style={{ background: 'var(--red)', color: '#fff', borderColor: 'var(--red)' }}
                        disabled={busyId === item.userId || !rejectReason.trim()}
                        onClick={() => handleReject(item.userId)}
                      >
                        Confirm reject
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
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
  );
}
