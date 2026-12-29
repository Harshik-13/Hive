import { useState, useCallback, useRef } from 'react';
import { submitScan, type ScanResult, type ScanActionHint } from '../services/scanService';

export type ScanMode = 'auto' | ScanActionHint;

export interface ScannerState {
  lastResult: ScanResult | null;
  isProcessing: boolean;
  mode: ScanMode;
}

function makeEventId(): string {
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

export function useScanner() {
  const [state, setState] = useState<ScannerState>({
    lastResult: null,
    isProcessing: false,
    mode: 'auto',
  });
  const processingRef = useRef(false);

  const setMode = useCallback((mode: ScanMode) => {
    setState((s) => ({ ...s, mode }));
  }, []);

  const handleScan = useCallback(async (barcode: string, explicitEventId?: string): Promise<ScanResult | null> => {
    if (processingRef.current) return null;

    if (!navigator.onLine) {
      const offlineResult: ScanResult = {
        success: false,
        data: {
          error: 'OFFLINE',
          message: 'Offline — connect to the internet to record attendance.',
        },
      };
      setState((s) => ({
        ...s,
        lastResult: offlineResult,
        isProcessing: false,
      }));
      return offlineResult;
    }

    processingRef.current = true;
    setState((s) => ({ ...s, isProcessing: true }));

    const clientEventId = explicitEventId || makeEventId();
    const actionHint = state.mode === 'auto' ? undefined : state.mode;

    try {
      const result = await submitScan(barcode, { clientEventId, action: actionHint });
      setState((s) => ({ ...s, lastResult: result, isProcessing: false }));
      return result;
    } finally {
      processingRef.current = false;
    }
  }, [state.mode]);

  const dismissResult = useCallback(() => {
    setState((s) => ({ ...s, lastResult: null }));
  }, []);

  return { ...state, setMode, handleScan, dismissResult };
}
