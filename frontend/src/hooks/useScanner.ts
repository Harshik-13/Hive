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
  return `evt_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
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

  const handleScan = useCallback(async (barcode: string, explicitEventId?: string) => {
    if (processingRef.current) return;

    if (!navigator.onLine) {
      setState((s) => ({
        ...s,
        lastResult: {
          success: false,
          data: {
            error: 'OFFLINE',
            message: 'Offline — connect to the internet to record attendance.',
          },
        },
        isProcessing: false,
      }));
      return;
    }

    processingRef.current = true;
    setState((s) => ({ ...s, isProcessing: true }));

    const clientEventId = explicitEventId || makeEventId();
    const actionHint = state.mode === 'auto' ? undefined : state.mode;

    try {
      const result = await submitScan(barcode, { clientEventId, action: actionHint });
      setState((s) => ({ ...s, lastResult: result, isProcessing: false }));
    } finally {
      processingRef.current = false;
    }
  }, [state.mode]);

  const dismissResult = useCallback(() => {
    setState((s) => ({ ...s, lastResult: null }));
  }, []);

  return { ...state, setMode, handleScan, dismissResult };
}
