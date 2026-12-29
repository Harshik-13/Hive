import { useState, useCallback, useEffect, type FormEvent } from 'react';
import { useScanner, type ScanMode } from '../hooks/useScanner';
import CameraScanner from '../components/scanner/CameraScanner';

function playSound(type: 'entry' | 'exit' | 'error') {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    if (type === 'entry') {
      osc.frequency.setValueAtTime(523, ctx.currentTime);
      osc.frequency.setValueAtTime(659, ctx.currentTime + 0.1);
      gain.gain.setValueAtTime(0.25, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.25);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.25);
    } else if (type === 'exit') {
      osc.frequency.setValueAtTime(659, ctx.currentTime);
      osc.frequency.setValueAtTime(523, ctx.currentTime + 0.1);
      gain.gain.setValueAtTime(0.25, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.25);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.25);
    } else {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, ctx.currentTime);
      gain.gain.setValueAtTime(0.18, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.2);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.2);
    }
  } catch { /* ignore */ }
}

const MODES: { key: ScanMode; label: string }[] = [
  { key: 'auto', label: 'Auto' },
  { key: 'entry', label: 'Entry' },
  { key: 'exit', label: 'Exit' },
];

export default function Scanner() {
  const { lastResult, isProcessing, mode, setMode, handleScan, dismissResult } = useScanner();
  const [cameraActive, setCameraActive] = useState(false);
  const [manualRoll, setManualRoll] = useState('');
  const [isOnline, setIsOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const handleScanWithFeedback = useCallback(async (barcode: string, clientEventId?: string) => {
    await handleScan(barcode, clientEventId);
  }, [handleScan]);

  const handleManualSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = manualRoll.trim();
    if (!cleaned || isProcessing) return;
    const result = await handleScan(cleaned);
    if (result?.success) {
      setManualRoll('');
    }
  };

  useEffect(() => {
    if (!lastResult) return;
    if (lastResult.success) {
      if (lastResult.data.code === 'SUCCESS_ENTRY') playSound('entry');
      else playSound('exit');
      if (navigator.vibrate) navigator.vibrate(100);
    } else {
      playSound('error');
      if (navigator.vibrate) navigator.vibrate([100, 50, 100]);
    }
  }, [lastResult]);

  const isWarning = !lastResult?.success && lastResult?.data.error &&
    ['DUPLICATE_SCAN', 'ALREADY_ACTIVE', 'NO_ACTIVE_SESSION', 'OFFLINE'].includes(lastResult.data.error);

  return (
    <div style={{ maxWidth: 420, margin: '0 auto', paddingBottom: 24, display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Segmented mode toggle — exact Stitch layout */}
      <div
        role="group"
        aria-label="Scan mode"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: 4,
          padding: 4,
          background: 'var(--surface-alt)',
          borderRadius: 'var(--radius-md)',
          border: '1px solid var(--line)',
        }}
      >
        {MODES.map((m) => {
          const active = mode === m.key;
          return (
            <button
              key={m.key}
              type="button"
              aria-pressed={active}
              onClick={() => setMode(m.key)}
              style={{
                height: 32,
                borderRadius: 'var(--radius-sm)',
                border: active ? '1px solid var(--line)' : '1px solid transparent',
                background: active ? 'var(--surface)' : 'transparent',
                color: active ? 'var(--ink)' : 'var(--ink-soft)',
                fontSize: 13,
                fontWeight: 500,
                cursor: 'pointer',
              }}
            >
              {m.label}
            </button>
          );
        })}
      </div>

      {/* Viewfinder — exact Stitch dark charcoal box with white corner brackets */}
      <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {cameraActive ? (
          <div style={{ borderRadius: 'var(--radius-lg)', overflow: 'hidden', border: '1px solid var(--line)', background: '#171717' }}>
            <CameraScanner onScan={handleScanWithFeedback} enabled={!isProcessing} />
            <button
              type="button"
              onClick={() => setCameraActive(false)}
              style={{
                width: '100%',
                padding: '10px 12px',
                background: 'var(--surface)',
                border: 'none',
                borderTop: '1px solid var(--line)',
                color: 'var(--ink-soft)',
                fontSize: 13,
                fontWeight: 500,
                cursor: 'pointer',
              }}
            >
              Stop camera
            </button>
          </div>
        ) : (
          <div
            role="button"
            tabIndex={0}
            aria-label="Activate camera to scan student barcode ID"
            onClick={() => setCameraActive(true)}
            onKeyDown={(e) => {
              if (e.target !== e.currentTarget) return;
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setCameraActive(true);
              }
            }}
            style={{
              position: 'relative',
              height: 240,
              background: '#171717',
              borderRadius: 'var(--radius-lg)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              overflow: 'hidden',
              padding: 24,
            }}
          >
            <div style={{ position: 'relative', width: 192, height: 128 }}>
              <span style={{ position: 'absolute', top: 0, left: 0, width: 20, height: 20, borderTop: '2px solid #fff', borderLeft: '2px solid #fff', borderTopLeftRadius: 4 }} aria-hidden="true" />
              <span style={{ position: 'absolute', top: 0, right: 0, width: 20, height: 20, borderTop: '2px solid #fff', borderRight: '2px solid #fff', borderTopRightRadius: 4 }} aria-hidden="true" />
              <span style={{ position: 'absolute', bottom: 0, left: 0, width: 20, height: 20, borderBottom: '2px solid #fff', borderLeft: '2px solid #fff', borderBottomLeftRadius: 4 }} aria-hidden="true" />
              <span style={{ position: 'absolute', bottom: 0, right: 0, width: 20, height: 20, borderBottom: '2px solid #fff', borderRight: '2px solid #fff', borderBottomRightRadius: 4 }} aria-hidden="true" />
              <span style={{ position: 'absolute', left: 8, right: 8, top: '50%', height: 1, background: '#fff', opacity: 0.4 }} aria-hidden="true" />
            </div>
          </div>
        )}
        <p style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--ink-soft)', textAlign: 'center', margin: 0 }}>
          {cameraActive ? 'Point at student barcode ID' : 'Tap viewfinder to scan student barcode ID'}
        </p>
      </section>

      {/* Manual roll lookup — always visible per Stitch */}
      <form onSubmit={handleManualSubmit} aria-label="Manual roll lookup" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <input
          type="text"
          value={manualRoll}
          onChange={(e) => setManualRoll(e.target.value)}
          placeholder="22071A05__"
          aria-label="Student roll number"
          autoCapitalize="characters"
          style={{
            flex: 1,
            height: 40,
            padding: '0 12px',
            borderRadius: 'var(--radius-md)',
            background: 'var(--surface)',
            color: 'var(--ink)',
            border: '1px solid var(--line-strong)',
            fontFamily: 'var(--font-mono)',
            fontSize: 13,
          }}
        />
        <button
          type="submit"
          disabled={!manualRoll.trim() || isProcessing}
          style={{
            height: 40,
            padding: '0 16px',
            borderRadius: 'var(--radius-md)',
            background: '#171717',
            color: '#fff',
            border: 'none',
            fontSize: 13,
            fontWeight: 500,
            cursor: !manualRoll.trim() || isProcessing ? 'not-allowed' : 'pointer',
            opacity: !manualRoll.trim() || isProcessing ? 0.5 : 1,
            flexShrink: 0,
          }}
        >
          Lookup
        </button>
      </form>

      {/* Reactive offline notice */}
      {!isOnline && (
        <div className="hive-alert-error" role="status" aria-live="assertive" style={{ fontSize: 13 }}>
          Offline — connect to the internet to record attendance.
        </div>
      )}

      {/* Result card — exact Stitch hairline card with mono footer */}
      {(isProcessing || lastResult) && (
        <section
          role="status"
          aria-live="polite"
          style={{
            background: 'var(--surface)',
            border: '1px solid var(--line)',
            borderRadius: 'var(--radius-md)',
            padding: 16,
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          {isProcessing ? (
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: 12.5, color: 'var(--ink-soft)' }}>Recording scan...</div>
          ) : lastResult?.success ? (
            <>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--green)', flexShrink: 0 }} aria-hidden="true" />
                  <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--green)' }}>
                    {lastResult.data.code === 'SUCCESS_ENTRY' ? 'Entry recorded' : 'Exit recorded'}
                    {lastResult.data.idempotentReplay ? ' (replay)' : ''}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={dismissResult}
                  style={{ background: 'none', border: 'none', padding: 0, fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--primary)', cursor: 'pointer' }}
                >
                  Dismiss
                </button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span style={{ fontSize: 18, fontWeight: 500, color: 'var(--ink)' }}>{lastResult.data.studentName}</span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--ink-soft)', fontVariantNumeric: 'tabular-nums' }}>
                  {lastResult.data.studentRoll} · {new Date(lastResult.data.entryTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  {lastResult.data.exitTime ? ` – ${new Date(lastResult.data.exitTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}
                </span>
              </div>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--ink-faint)', paddingTop: 10, borderTop: '1px solid var(--line)' }}>
                Session #{lastResult.data.sessionId} · {lastResult.data.sessionStatus === 'active' ? 'Active (category optional)' : 'Completed'}
              </span>
            </>
          ) : lastResult ? (
            <>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ width: 6, height: 6, borderRadius: '50%', background: isWarning ? 'var(--amber)' : 'var(--red)', flexShrink: 0 }} aria-hidden="true" />
                  <span style={{ fontSize: 13, fontWeight: 500, color: isWarning ? 'var(--amber)' : 'var(--red)' }}>
                    {lastResult.data.error === 'DUPLICATE_SCAN'
                      ? 'Duplicate scan suppressed'
                      : lastResult.data.error === 'ALREADY_ACTIVE'
                        ? 'Already checked in'
                        : lastResult.data.error === 'NO_ACTIVE_SESSION'
                          ? 'No active session'
                          : lastResult.data.error === 'OFFLINE'
                            ? 'Offline'
                            : 'Scan rejected'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={dismissResult}
                  style={{ background: 'none', border: 'none', padding: 0, fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--ink-soft)', cursor: 'pointer' }}
                >
                  Dismiss
                </button>
              </div>
              <p style={{ fontSize: 13.5, color: 'var(--ink-soft)', margin: 0 }}>{lastResult.data.message}</p>
            </>
          ) : null}
        </section>
      )}
    </div>
  );
}
