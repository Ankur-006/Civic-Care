import { v4 as uuidv4 } from 'uuid';
import { execute } from '../config/db.js';

export async function recordAuditLog({
  actorId = null,
  actorRole = null,
  action,
  resourceType,
  resourceId = null,
  ipAddress = null,
  details = null,
}) {
  try {
    await execute(
      `INSERT INTO audit_logs (id, actor_id, actor_role, action, resource_type, resource_id, ip_address, details)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        uuidv4(),
        actorId,
        actorRole,
        action,
        resourceType,
        resourceId,
        ipAddress,
        details ? JSON.stringify(details) : null,
      ]
    );
  } catch {
    // Audit failure shouldn't crash read/non-critical paths, though logged
  }
}

