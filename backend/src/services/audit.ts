import type { PoolClient } from 'pg';
import { getDb } from '../db';

export interface AuditEntry {
  actorType: 'student' | 'faculty' | 'admin' | 'system';
  actorId: number | null;
  action: string;
  entityType: string;
  entityId: number | null;
  details?: Record<string, unknown> | null;
  ipAddress?: string | null;
}

const AUDIT_INSERT_SQL = `INSERT INTO activity_logs (actor_type, actor_id, action, entity_type, entity_id, details, ip_address)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`;

function auditParams(entry: AuditEntry) {
  return [
    entry.actorType,
    entry.actorId ?? null,
    entry.action,
    entry.entityType,
    entry.entityId ?? null,
    entry.details ? JSON.stringify(entry.details) : null,
    entry.ipAddress ?? null,
  ];
}

export async function logAuditTx(client: PoolClient, entry: AuditEntry): Promise<void> {
  await client.query(AUDIT_INSERT_SQL, auditParams(entry));
}

export async function logAudit(entry: AuditEntry): Promise<void> {
  try {
    const db = getDb();
    await db.query(AUDIT_INSERT_SQL, auditParams(entry));
  } catch {
    // Best-effort for non-transactional rejection/failure events only
  }
}
