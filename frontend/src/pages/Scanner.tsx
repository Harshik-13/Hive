import { useState, useCallback, useEffect } from 'react';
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
    <div style={{ maxWidth: 520, margin: '0 auto', paddingBottom: 20 }}>
      {/* Optional scan mode selector */}
      <div className="hive-chip-row" role="group" aria-label="Scan mode" style={{ marginTop: 4, marginBottom: 12 }}>
        {MODES.map((m) => (
          <button
            key={m.key}
            type="button"
            className={`hive-chip${mode === m.key ? ' active' : ''}`}
            aria-pressed={mode === m.key}
            onClick={() => setMode(m.key)}
            style={{ flex: 1, textAlign: 'center' }}
          >
            {m.label}
          </button>
        ))}
      </div>

      {/* Scan Viewport */}
      <div
        className="hive-scanner-viewport"
        style={{
          border: '1.5px dashed var(--line)',
          cursor: cameraActive ? 'default' : 'pointer',
          padding: cameraActive ? 0 : undefined,
          overflow: 'hidden',
        }}
        onClick={(e) => {
          if (!cameraActive || e.target === e.currentTarget) {
            setCameraActive((v) => !v);
          }
        }}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setCameraActive((v) => !v);
          }
        }}
        tabIndex={cameraActive ? -1 : 0}
        role={cameraActive ? undefined : 'button'}
        aria-label={cameraActive ? 'Camera scanner active' : 'Activate camera to scan student ID'}
      >
        {cameraActive ? (
          <div style={{ width: '100%' }}>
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
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Stop camera
            </button>
          </div>
        ) : (
          <>
            <div className="hive-scan-icon-wrap">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8" />
                <path d="M20 8V5.5A1.5 1.5 0 0 0 18.5 4H16" />
                <path d="M4 16v2.5A1.5 1.5 0 0 0 5.5 20H8" />
                <path d="M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16" />
              </svg>
            </div>
            <h3>Tap to Scan</h3>
            <p>
              {mode === 'entry'
                ? 'Entry mode — checks students in'
                : mode === 'exit'
                  ? 'Exit mode — checks students out'
                  : 'Auto mode — marks entry or exit'}
            </p>
          </>
        )}
      </div>

      {/* Offline warning */}
      {!isOnline && (
        <div className="hive-alert-error" role="status" aria-live="assertive" style={{ marginTop: 12 }}>
          Offline — connect to the internet to record attendance.
        </div>
      )}

      {/* Result card */}
      <div className="hive-section-title">Scan result</div>
      <div className="hive-card" style={{ padding: 18 }}>
        {isProcessing ? (
          <div className="hive-loading" role="status">Recording scan...</div>
        ) : lastResult ? (
          <div role="status" aria-live="polite">
            {lastResult.success ? (
              <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                <div
                  className="hive-result-icon"
                  style={{
                    background: 'var(--green-tint)',
                    color: 'var(--green)',
                    flexShrink: 0,
                  }}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M20 6L9 17l-5-5" />
                  </svg>
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600, fontSize: 16, color: 'var(--green)' }}>
                    {lastResult.data.code === 'SUCCESS_ENTRY' ? 'Entry Recorded' : 'Exit Recorded (Completed)'}
                    {lastResult.data.idempotentReplay ? ' · Duplicate replay ignored' : ''}
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 500, marginTop: 2 }}>
                    {lastResult.data.studentName}
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--ink-soft)', fontFamily: 'var(--font-mono)' }}>
                    {lastResult.data.studentRoll}
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--ink-soft)', marginTop: 6, fontVariantNumeric: 'tabular-nums' }}>
                    In: {new Date(lastResult.data.entryTime).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                    {lastResult.data.exitTime
                      ? ` · Out: ${new Date(lastResult.data.exitTime).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
                      : ''}
                  </div>
                </div>
                <button type="button" className="hive-icon-btn ghost" onClick={dismissResult} aria-label="Dismiss result">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 16, height: 16 }}><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                <div
                  className="hive-result-icon"
                  style={{
                    background: isWarning ? 'var(--amber-tint)' : 'var(--red-tint)',
                    color: isWarning ? 'var(--amber)' : 'var(--red)',
                    flexShrink: 0,
                  }}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="12" cy="12" r="9" />
                    <line x1="12" y1="8" x2="12" y2="12" />
                    <circle cx="12" cy="16" r="0.5" fill="currentColor" />
                  </svg>
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600, fontSize: 15, color: isWarning ? 'var(--amber)' : 'var(--red)' }}>
                    {lastResult.data.error === 'DUPLICATE_SCAN'
                      ? 'Duplicate scan suppressed'
                      : lastResult.data.error === 'ALREADY_ACTIVE'
                        ? 'Already checked in'
                        : lastResult.data.error === 'NO_ACTIVE_SESSION'
                          ? 'No active session'
                          : lastResult.data.error === 'OFFLINE'
                            ? 'Offline'
                            : 'Scan rejected'}
                  </div>
                  <div style={{ fontSize: 13.5, color: 'var(--ink-soft)', marginTop: 2 }}>
                    {lastResult.data.message}
                  </div>
                </div>
                <button type="button" className="hive-icon-btn ghost" onClick={dismissResult} aria-label="Dismiss result">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ width: 16, height: 16 }}><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>
                </button>
              </div>
            )}
          </div>
        ) : (
          <div style={{ textAlign: 'center', color: 'var(--ink-faint)', fontSize: 13.5, padding: '8px 0' }}>
            Scan a student roll-number barcode to record entry or exit.
          </div>
        )}
      </div>
    </div>
  );
}
