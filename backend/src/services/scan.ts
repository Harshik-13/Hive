import crypto from 'crypto';
import { withTransaction } from '../db';
import { logAudit, logAuditTx } from './audit';
import { createNotification } from './notification';

export type ScanActionHint = 'entry' | 'exit';

export interface ScanSuccessResponse {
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

export interface ScanRejectResponse {
  code:
    | 'INVALID_BARCODE'
    | 'STUDENT_NOT_FOUND'
    | 'ACCOUNT_INACTIVE'
    | 'DUPLICATE_SCAN'
    | 'ALREADY_ACTIVE'
    | 'NO_ACTIVE_SESSION'
    | 'IDEMPOTENCY_CONFLICT'
    | 'INVALID_SESSION_STATE';
  message: string;
  details?: Record<string, unknown>;
}

export type ScanResponse = ScanSuccessResponse | ScanRejectResponse;

const BARCODE_REGEX = /^[A-Za-z0-9-]+$/;
const AUTO_GLITCH_WINDOW_MS = 2000;

function isValidBarcode(barcode: unknown): barcode is string {
  if (typeof barcode !== 'string') return false;
  const trimmed = barcode.trim();
  if (trimmed.length < 1 || trimmed.length > 64) return false;
  return BARCODE_REGEX.test(trimmed);
}

function fingerprintRequest(canonicalRoll: string, action?: ScanActionHint): string {
  return crypto
    .createHash('sha256')
    .update(`${canonicalRoll}|${action ?? 'auto'}`)
    .digest('hex');
}

function statusCodeForResult(res: ScanResponse): number {
  switch (res.code) {
    case 'SUCCESS_ENTRY':
    case 'SUCCESS_EXIT':
      return 200;
    case 'INVALID_BARCODE':
      return 400;
    case 'STUDENT_NOT_FOUND':
    case 'ACCOUNT_INACTIVE':
      return 422;
    default:
      return 409;
  }
}

export async function processScan(
  barcode: unknown,
  recorderId: number,
  actorRole: string,
  ip?: string,
  options?: { clientEventId?: string; action?: ScanActionHint }
): Promise<ScanResponse> {
  if (!isValidBarcode(barcode)) {
    await logAudit({
      actorType: actorRole as 'admin' | 'faculty',
      actorId: recorderId,
      action: 'SCAN_REJECTED',
      entityType: 'SCAN',
      entityId: null,
      details: { reason: 'invalid_barcode' },
      ipAddress: ip,
    });
    return { code: 'INVALID_BARCODE', message: 'The scanned barcode is not valid' };
  }

  const canonicalRoll = barcode.trim().toUpperCase();
  const actionHint = options?.action;
  const clientEventId = typeof options?.clientEventId === 'string' && options.clientEventId.trim().length > 0
    ? options.clientEventId.trim().slice(0, 128)
    : undefined;
  const fingerprint = fingerprintRequest(canonicalRoll, actionHint);

  const { response: outcome, notification: postCommitNotification } = await withTransaction(
    async (client): Promise<{
      response: ScanResponse;
      notification: { studentId: number; sessionId: number; type: 'entry' | 'exit'; message: string } | null;
    }> => {
    let notification: { studentId: number; sessionId: number; type: 'entry' | 'exit'; message: string } | null = null;
    // 1. Serialize & check actor-scoped idempotency replay
    if (clientEventId) {
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`scan_idem:${recorderId}:${clientEventId}`]);
      const idemRes = await client.query(
        'SELECT request_fingerprint, status_code, response_json FROM scan_idempotency_keys WHERE actor_id = $1 AND client_event_id = $2',
        [recorderId, clientEventId]
      );
      if (idemRes.rows.length > 0) {
        const row = idemRes.rows[0] as { request_fingerprint: string; status_code: number; response_json: string };
        if (row.request_fingerprint !== fingerprint) {
          return {
            response: {
              code: 'IDEMPOTENCY_CONFLICT',
              message: 'This clientEventId was already used with different scan parameters',
            },
            notification: null,
          };
        }
        const cached = JSON.parse(row.response_json) as ScanResponse;
        if (cached.code === 'SUCCESS_ENTRY' || cached.code === 'SUCCESS_EXIT') {
          return { response: { ...cached, idempotentReplay: true }, notification: null };
        }
        return { response: cached, notification: null };
      }
    }

    // 2. Canonical roll lookup ONLY (never fallback to internal students.id)
    const stuRes = await client.query(
      'SELECT id, roll, name, status FROM students WHERE UPPER(TRIM(roll)) = $1',
      [canonicalRoll]
    );
    if (stuRes.rows.length === 0) {
      await logAuditTx(client, {
        actorType: actorRole as 'admin' | 'faculty',
        actorId: recorderId,
        action: 'SCAN_REJECTED',
        entityType: 'SCAN',
        entityId: null,
        details: { reason: 'student_not_found', roll: canonicalRoll },
        ipAddress: ip,
      });
      const response: ScanResponse = { code: 'STUDENT_NOT_FOUND', message: 'No student found for the scanned roll number' };
      await saveIdempotency(client, clientEventId, recorderId, fingerprint, response);
      return { response, notification: null };
    }

    const student = stuRes.rows[0] as { id: number; roll: string; name: string; status: string };
    if (student.status !== 'enrolled') {
      await logAuditTx(client, {
        actorType: actorRole as 'admin' | 'faculty',
        actorId: recorderId,
        action: 'SCAN_REJECTED',
        entityType: 'STUDENT',
        entityId: student.id,
        details: { reason: 'account_inactive', status: student.status },
        ipAddress: ip,
      });
      const response: ScanResponse = { code: 'ACCOUNT_INACTIVE', message: `Student account is ${student.status}` };
      await saveIdempotency(client, clientEventId, recorderId, fingerprint, response);
      return { response, notification: null };
    }

    // 3. Serialize concurrent scans per student inside transaction
    await client.query('SELECT pg_advisory_xact_lock($1)', [student.id]);

    const activeRes = await client.query(
      "SELECT id, entry_time, exit_time, status FROM workspace_sessions WHERE student_id = $1 AND status = 'active' FOR UPDATE",
      [student.id]
    );
    const active = activeRes.rows[0] as { id: number; entry_time: string; exit_time: string | null; status: string } | undefined;

    let response: ScanResponse;

    if (!active) {
      // Explicit exit when no active session exists
      if (actionHint === 'exit') {
        response = {
          code: 'NO_ACTIVE_SESSION',
          message: 'Student has no active session to exit',
        };
      } else {
        // In AUTO mode only, suppress immediate technical bounce (< 2s after last exit)
        if (!actionHint) {
          const recentExitRes = await client.query(
            `SELECT id, exit_time FROM workspace_sessions
             WHERE student_id = $1 AND exit_time IS NOT NULL
             ORDER BY exit_time DESC LIMIT 1`,
            [student.id]
          );
          if (recentExitRes.rows.length > 0) {
            const lastExitMs = new Date((recentExitRes.rows[0] as { exit_time: string }).exit_time).getTime();
            if (Date.now() - lastExitMs < AUTO_GLITCH_WINDOW_MS) {
              response = {
                code: 'DUPLICATE_SCAN',
                message: 'Just exited moments ago. Use Entry mode or wait briefly.',
                details: { sessionId: (recentExitRes.rows[0] as { id: number }).id },
              };
              await saveIdempotency(client, clientEventId, recorderId, fingerprint, response);
              return { response, notification: null };
            }
          }
        }

        const insertRes = await client.query(
          "INSERT INTO workspace_sessions (student_id, entry_time, entry_recorder_id, status) VALUES ($1, clock_timestamp(), $2, 'active') RETURNING id, entry_time",
          [student.id, recorderId]
        );
        const sessionId = insertRes.rows[0].id as number;
        const entryTime = String(insertRes.rows[0].entry_time);

        await logAuditTx(client, {
          actorType: actorRole as 'admin' | 'faculty',
          actorId: recorderId,
          action: 'SCAN_ENTRY',
          entityType: 'SESSION',
          entityId: sessionId,
          details: { studentId: student.id, roll: student.roll, mode: actionHint ?? 'auto' },
          ipAddress: ip,
        });

        notification = {
          studentId: student.id,
          sessionId,
          type: 'entry',
          message: 'Entry recorded for your work session',
        };

        response = {
          code: 'SUCCESS_ENTRY',
          message: 'Entry recorded successfully',
          sessionId,
          studentId: student.id,
          studentName: student.name,
          studentRoll: student.roll,
          entryTime,
          exitTime: null,
          sessionStatus: 'active',
        };
      }
    } else {
      // Explicit entry when active session already exists
      if (actionHint === 'entry') {
        response = {
          code: 'ALREADY_ACTIVE',
          message: 'Student already has an active session',
          details: { sessionId: active.id },
        };
      } else {
        // In AUTO mode only, suppress immediate technical bounce (< 2s after entry)
        if (!actionHint) {
          const entryMs = new Date(active.entry_time).getTime();
          if (Date.now() - entryMs < AUTO_GLITCH_WINDOW_MS) {
            response = {
              code: 'DUPLICATE_SCAN',
              message: 'Just checked in moments ago. Use Exit mode or wait briefly.',
              details: { sessionId: active.id },
            };
            await saveIdempotency(client, clientEventId, recorderId, fingerprint, response);
            return { response, notification: null };
          }
        }

        const updateRes = await client.query(
          "UPDATE workspace_sessions SET exit_time = clock_timestamp(), exit_recorder_id = $1, status = 'completed', completion_reason = 'normal' WHERE id = $2 RETURNING exit_time",
          [recorderId, active.id]
        );
        const exitTime = String(updateRes.rows[0].exit_time);

        await logAuditTx(client, {
          actorType: actorRole as 'admin' | 'faculty',
          actorId: recorderId,
          action: 'SCAN_EXIT',
          entityType: 'SESSION',
          entityId: active.id,
          details: { studentId: student.id, roll: student.roll, mode: actionHint ?? 'auto' },
          ipAddress: ip,
        });

        notification = {
          studentId: student.id,
          sessionId: active.id,
          type: 'exit',
          message: 'Exit recorded — session completed',
        };

        response = {
          code: 'SUCCESS_EXIT',
          message: 'Exit recorded — session completed',
          sessionId: active.id,
          studentId: student.id,
          studentName: student.name,
          studentRoll: student.roll,
          entryTime: active.entry_time,
          exitTime,
          sessionStatus: 'completed',
        };
      }
    }

    await saveIdempotency(client, clientEventId, recorderId, fingerprint, response);
    return { response, notification };
  });

  // Best-effort passive notification strictly OUTSIDE transaction
  if (postCommitNotification) {
    const n = postCommitNotification;
    Promise.resolve(createNotification(n.studentId, n.sessionId, n.type, n.message)).catch(() => {});
  }

  return outcome;
}

async function saveIdempotency(
  client: import('pg').PoolClient,
  clientEventId: string | undefined,
  actorId: number,
  fingerprint: string,
  response: ScanResponse
): Promise<void> {
  if (!clientEventId) return;
  await client.query(
    `INSERT INTO scan_idempotency_keys (client_event_id, actor_id, request_fingerprint, status_code, response_json)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (actor_id, client_event_id) DO NOTHING`,
    [clientEventId, actorId, fingerprint, statusCodeForResult(response), JSON.stringify(response)]
  );
}
