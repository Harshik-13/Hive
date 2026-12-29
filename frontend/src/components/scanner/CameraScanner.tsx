import { useEffect, useRef, useState, useCallback, type FormEvent } from 'react';

interface CameraScannerProps {
  onScan: (barcode: string, clientEventId?: string) => void;
  onError?: (error: string) => void;
  enabled: boolean;
}

const ABSENCE_REARM_MS = 1200;

function generateEventId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export default function CameraScanner({ onScan, onError, enabled }: CameraScannerProps) {
  const scannerRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<'loading' | 'scanning' | 'permission-denied' | 'no-camera' | 'unsupported' | 'paused'>('loading');
  const [reloadKey, setReloadKey] = useState(0);
  const [manualCode, setManualCode] = useState('');
  const scannerInstanceRef = useRef<{ stop: () => Promise<void>; pause: () => void; resume: () => void } | null>(null);
  const lastScanRef = useRef<string>('');
  const scanTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = useRef(true);
  const onScanRef = useRef(onScan);
  const onErrorRef = useRef(onError);
  onScanRef.current = onScan;
  onErrorRef.current = onError;

  const stop = useCallback(async () => {
    if (scannerInstanceRef.current) {
      try {
        await scannerInstanceRef.current.stop();
      } catch { /* ignore */ }
      scannerInstanceRef.current = null;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  useEffect(() => {
    const handleVisibility = () => {
      if (!enabled || !scannerInstanceRef.current) return;
      if (document.hidden) {
        scannerInstanceRef.current.pause();
      } else {
        try { scannerInstanceRef.current.resume(); } catch { /* may already be running */ }
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [enabled]);

  useEffect(() => {
    if (!enabled) {
      stop();
      setStatus('paused');
      return;
    }

    let cancelled = false;

    const startScanner = async () => {
      if (!scannerRef.current || !mountedRef.current) return;

      setStatus('loading');

      const { Html5Qrcode } = await import('html5-qrcode');

      if (!mountedRef.current || cancelled || !enabled) return;

      const scannerId = scannerRef.current.id || 'qr-reader';
      if (!scannerRef.current.id) scannerRef.current.id = scannerId;

      const scanner = new Html5Qrcode(scannerId);

      const qrCodeSuccessCallback = (decodedText: string) => {
        const cleaned = decodedText.trim();
        if (!cleaned) return;

        // Reset absence re-arm timer whenever the same barcode is still visible
        if (cleaned === lastScanRef.current) {
          if (scanTimeoutRef.current) clearTimeout(scanTimeoutRef.current);
          scanTimeoutRef.current = setTimeout(() => {
            lastScanRef.current = '';
          }, ABSENCE_REARM_MS);
          return;
        }

        lastScanRef.current = cleaned;
        onScanRef.current(cleaned, generateEventId());

        if (scanTimeoutRef.current) clearTimeout(scanTimeoutRef.current);
        scanTimeoutRef.current = setTimeout(() => {
          lastScanRef.current = '';
        }, ABSENCE_REARM_MS);
      };

      const config = {
        fps: 30,
        qrbox: { width: 250, height: 150 },
        formatsToSupport: [
          0,  // QR_CODE
          1,  // CODE_128
          2,  // CODE_39
          3,  // EAN_13
          4,  // EAN_8
          5,  // UPC_A
          6,  // UPC_E
        ],
      };

      try {
        await scanner.start({ facingMode: 'environment' }, config, qrCodeSuccessCallback, () => { });
        if (!mountedRef.current || cancelled) {
          await scanner.stop().catch(() => {});
          return;
        }
        scannerInstanceRef.current = scanner;
        setStatus('scanning');

        // Restart absence re-arming if a barcode was retained across a pause
        if (lastScanRef.current) {
          if (scanTimeoutRef.current) clearTimeout(scanTimeoutRef.current);
          scanTimeoutRef.current = setTimeout(() => {
            lastScanRef.current = '';
          }, ABSENCE_REARM_MS);
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.toString() : String(err);
        if (msg.includes('NotAllowedError') || msg.includes('Permission')) {
          if (mountedRef.current) setStatus('permission-denied');
          onErrorRef.current?.('Camera permission denied. Please allow camera access in your browser settings.');
        } else if (msg.includes('NotFoundError')) {
          if (mountedRef.current) setStatus('no-camera');
          onErrorRef.current?.('No camera found on this device.');
        } else {
          if (mountedRef.current) setStatus('unsupported');
          onErrorRef.current?.('Camera is not supported on this browser or device.');
        }
      }
    };

    startScanner();

    return () => {
      cancelled = true;
      stop();
      if (scanTimeoutRef.current) clearTimeout(scanTimeoutRef.current);
    };
  }, [enabled, stop, reloadKey]);

  const resume = useCallback(() => {
    if (scannerInstanceRef.current) {
      scannerInstanceRef.current.resume();
      setStatus('scanning');
    }
  }, []);

  const handleManualSubmit = (e: FormEvent) => {
    e.preventDefault();
    const code = manualCode.trim();
    if (!code) return;
    setManualCode('');
    onScan(code);
  };

  const cameraUnavailable = status === 'permission-denied' || status === 'no-camera' || status === 'unsupported';
  const isActive = status === 'scanning' || status === 'paused';
  const isInitializing = status === 'loading';

  return (
    <div className="hive-camera-scanner">
      {/* Camera viewfinder — always rendered, html5-qrcode attaches here */}
      <div ref={scannerRef} className="hive-camera-viewfinder" />

      {/* Loading overlay */}
      {isInitializing && (
        <div className="hive-camera-overlay" role="status" aria-live="polite">
          <div className="hive-camera-spinner" />
          <span>Initializing camera...</span>
        </div>
      )}

      {/* Permission / no camera / unsupported */}
      {cameraUnavailable && (
        <div className="hive-camera-unavailable" role="alert">
          <p className="hive-camera-error-text">
            {status === 'permission-denied' && 'Camera permission denied. Allow camera access, or use manual entry below.'}
            {status === 'no-camera' && 'No camera detected on this device.'}
            {status === 'unsupported' && 'Camera not supported on this browser.'}
          </p>
          <button onClick={() => setReloadKey(k => k + 1)} className="hive-camera-retry-btn">
            Retry Camera
          </button>
          <form onSubmit={handleManualSubmit} className="hive-camera-manual-form">
            <label htmlFor="manual-barcode" className="sr-only">Student barcode</label>
            <input
              id="manual-barcode"
              type="text"
              placeholder="Enter roll number or student code..."
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              autoCapitalize="characters"
              className="hive-camera-manual-input"
            />
            <button type="submit" disabled={!manualCode.trim()} className="hive-camera-manual-btn">
              Scan
            </button>
          </form>
        </div>
      )}

      {/* Paused overlay */}
      {status === 'paused' && !cameraUnavailable && (
        <div className="hive-camera-overlay" role="status" aria-live="polite">
          <span>Scan paused</span>
          <button onClick={resume} className="hive-camera-resume-btn">Resume</button>
        </div>
      )}
    </div>
  );
}
