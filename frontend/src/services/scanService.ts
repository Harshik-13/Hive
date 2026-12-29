import { api } from './api';

export type ScanActionHint = 'entry' | 'exit';

export type ScanErrorCode =
  | 'INVALID_BARCODE'
  | 'STUDENT_NOT_FOUND'
  | 'ACCOUNT_INACTIVE'
  | 'DUPLICATE_SCAN'
  | 'ALREADY_ACTIVE'
  | 'NO_ACTIVE_SESSION'
  | 'IDEMPOTENCY_CONFLICT'
  | 'INVALID_SESSION_STATE'
  | 'OFFLINE'
  | 'NETWORK_ERROR'
  | 'UNAUTHORIZED'
  | 'SERVER_ERROR';

export interface ScanSuccessData {
  code: 'SUCCESS_ENTRY' | 'SUCCESS_EXIT';
  message: string;
  sessionId: number;
  studentId: number;
  studentName: string;
  studentRoll: string;
  entryTime: string;
  exitTime: string | null;
  sessionStatus: 'active' | 'completed';
  idempotentReplay?: boolean;
}

export interface ScanErrorData {
  error: ScanErrorCode;
  message: string;
  details?: Record<string, unknown>;
}

export type ScanResult =
  | { success: true; data: ScanSuccessData }
  | { success: false; data: ScanErrorData };

export async function submitScan(
  barcode: string,
  options?: { clientEventId?: string; action?: ScanActionHint }
): Promise<ScanResult> {
  try {
    const body: Record<string, unknown> = { barcode };
    if (options?.clientEventId) body.clientEventId = options.clientEventId;
    if (options?.action) body.action = options.action;

    const json = await api<{ data: ScanSuccessData }>('/api/scan', {
      method: 'POST',
      body,
    });
    return { success: true, data: json.data };
  } catch (err: unknown) {
    const apiErr = err as { error?: string; message?: string; details?: Record<string, unknown> };
    if (apiErr && apiErr.error) {
      return {
        success: false,
        data: {
          error: apiErr.error as ScanErrorCode,
          message: apiErr.message || 'Scan failed',
          details: apiErr.details,
        },
      };
    }
    return {
      success: false,
      data: {
        error: 'NETWORK_ERROR',
        message: 'Could not reach the server. Check your connection and try again.',
      },
    };
  }
}
