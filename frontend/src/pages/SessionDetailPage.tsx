import { useState, useEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { useAuth } from '../store/AuthContext';
import { sessionsApi, categoriesApi } from '../services/apiService';
import type { SessionWithDetails } from '../services/apiService';
import type { Category } from '@workspace/shared';
import { STATUS_LABELS } from '../utils/sessionStatus';

function formatDate(d: string) {
  return new Date(d).toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatTime(d: string) {
  return new Date(d).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
}

function formatDuration(entry: string, exit?: string | null) {
  const start = new Date(entry).getTime();
  const end = exit ? new Date(exit).getTime() : Date.now();
  const diff = Math.max(0, Math.round((end - start) / 1000));
  const h = Math.floor(diff / 3600);
  const m = Math.floor((diff % 3600) / 60);
  return h > 0 ? `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m` : `${String(m).padStart(2, '0')}m`;
}

export default function SessionDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const [session, setSession] = useState<SessionWithDetails | null>(null);
  const [summary, setSummary] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<number | ''>('');
  const [categories, setCategories] = useState<Category[]>([]);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [, setTick] = useState(0);
  const currentIdRef = useRef(id);
  currentIdRef.current = id;

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    setLoading(true);
    Promise.all([
      sessionsApi.get(parseInt(id, 10)),
      categoriesApi.list('active').catch(() => ({ data: [] as Category[] })),
    ])
      .then(([sessionRes, catRes]) => {
        if (cancelled) return;
        setSession(sessionRes.data);
        setSummary(sessionRes.data.summary || '');
        setCategories(catRes.data);
        setSelectedCategory(sessionRes.data.categoryId ?? '');
      })
      .catch(() => {
        if (!cancelled) setError('Session not found');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [id]);

  useEffect(() => {
    if (!session || session.status !== 'active') return;
    const interval = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(interval);
  }, [session]);

  async function handleSaveEnrichment() {
    if (!session) return;
    const savedSessionId = session.id;
    const nextCategory = selectedCategory === '' ? null : (selectedCategory as number);
    const payload: { categoryId?: number | null; summary?: string | null } = {
      summary: summary.trim() === '' ? null : summary.trim(),
    };
    if (nextCategory !== (session.categoryId ?? null)) {
      payload.categoryId = nextCategory;
    }

    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const res = await sessionsApi.updateEnrichment(savedSessionId, payload);
      if (currentIdRef.current !== String(savedSessionId)) return;
      setSession(res.data);
      setSuccess('Work details saved');
    } catch (err: unknown) {
      if (currentIdRef.current !== String(savedSessionId)) return;
      const apiErr = err as { message?: string };
      setError(apiErr?.message || 'Failed to save work details');
    } finally {
      if (currentIdRef.current === String(savedSessionId)) {
        setSaving(false);
      }
    }
  }

  if (loading) {
    return <div className="hive-loading">Loading session...</div>;
  }

  if (!session) {
    return <div className="hive-alert-error">{error || 'Session not found'}</div>;
  }

  const isActive = session.status === 'active';
  const isCompleted = session.status === 'completed';
  const isArchived = session.status === 'archived';
  const isAutoClosedNoExit = (isCompleted || isArchived) && !session.exitTime && Boolean(session.closedAt);
  const isTerminalNoExit = (isCompleted || isArchived) && !session.exitTime;
  const isOwner = user?.role === 'student' && session.studentId === (user?.studentId ?? user?.id);
  const canEnrich = isCompleted && (isOwner || user?.role === 'admin' || user?.role === 'faculty');

  return (
    <div style={{ paddingBottom: 20 }}>
      <div className="hive-card">
        <div className="hive-active-top" style={{ marginBottom: 4 }}>
          <div>
            <div className="hive-active-label">Category</div>
            <div className="hive-active-cat-name">{session.categoryName || 'Uncategorized'}</div>
          </div>
          <span className={`hive-badge ${isActive ? 'hive-badge-active' : 'hive-badge-ended'}`}>
            {STATUS_LABELS[session.status] || session.status}
          </span>
        </div>
        <div className="hive-kv-grid">
          <div className="hive-kv">
            <div className="k">Entry time</div>
            <div className="v">{formatDate(session.entryTime)}, {formatTime(session.entryTime)}</div>
          </div>
          <div className="hive-kv">
            <div className="k">Exit time</div>
            <div className="v">
              {session.exitTime
                ? `${formatDate(session.exitTime)}, ${formatTime(session.exitTime)}`
                : isAutoClosedNoExit
                  ? 'Exit not recorded (auto-closed)'
                  : isTerminalNoExit
                    ? (isArchived ? 'Exit not recorded (archived)' : 'Exit not recorded')
                    : 'In progress'}
            </div>
          </div>
          <div className="hive-kv">
            <div className="k">Duration</div>
            <div className="v mono">
              {isTerminalNoExit ? 'Unverified' : formatDuration(session.entryTime, session.exitTime)}
            </div>
          </div>
          <div className="hive-kv">
            <div className="k">Status</div>
            <div className={`v ${isActive ? 'hive-status-live' : ''}`}>
              {isActive && <span className="blip"></span>}
              {STATUS_LABELS[session.status] || session.status}
            </div>
          </div>
          {isAutoClosedNoExit && session.closedAt && (
            <div className="hive-kv">
              <div className="k">Auto-closed at</div>
              <div className="v">{formatDate(session.closedAt)}, {formatTime(session.closedAt)}</div>
            </div>
          )}
        </div>
      </div>

      {/* Optional post-session enrichment */}
      {canEnrich ? (
        <>
          <div className="hive-section-title">Work details (optional)</div>
          <div className="hive-card">
            <p className="hive-muted-note" style={{ marginTop: 0 }}>
              Optionally add a category and short note about what you worked on. This does not affect your attendance.
            </p>
            <label htmlFor="enrich-category" style={{ display: 'block', fontSize: 12, fontWeight: 500, color: 'var(--ink-soft)', marginTop: 10, marginBottom: 4 }}>
              Category
            </label>
            <select
              id="enrich-category"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value ? parseInt(e.target.value, 10) : '')}
              className="hive-select"
              style={{ width: '100%', boxSizing: 'border-box' }}
            >
              <option value="">None</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>

            <label htmlFor="enrich-summary" style={{ display: 'block', fontSize: 12, fontWeight: 500, color: 'var(--ink-soft)', marginTop: 12, marginBottom: 4 }}>
              Short description
            </label>
            <textarea
              id="enrich-summary"
              className="hive-textarea"
              value={summary}
              onChange={(e) => setSummary(e.target.value.slice(0, 500))}
              placeholder="Optional note (max 500 characters)"
              rows={3}
            />
            <div style={{ textAlign: 'right', fontSize: 11.5, color: 'var(--ink-faint)', marginTop: 4, fontFamily: 'var(--font-mono)' }}>
              {summary.length}/500
            </div>
            <button
              type="button"
              className="hive-primary-btn"
              onClick={handleSaveEnrichment}
              disabled={saving}
              style={{ marginTop: 12 }}
            >
              {saving ? 'Saving...' : 'Save work details'}
            </button>
          </div>
        </>
      ) : session.summary ? (
        <>
          <div className="hive-section-title">Work description</div>
          <div className="hive-card">
            <p style={{ fontSize: 14, lineHeight: 1.6, margin: 0 }}>{session.summary}</p>
          </div>
        </>
      ) : null}

      {error && <div className="hive-alert-error" style={{ marginTop: 12 }}>{error}</div>}
      {success && <div className="hive-alert-success" style={{ marginTop: 12 }}>{success}</div>}
    </div>
  );
}
