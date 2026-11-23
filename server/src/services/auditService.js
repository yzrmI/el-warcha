const { pool } = require('../config/db');

async function logAudit({
  user_id = null,
  action,
  entity_type,
  entity_id = null,
  details = null,
  ip_address = null,
}) {
  await pool.execute(
    `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details, ip_address)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      user_id,
      action,
      entity_type,
      entity_id,
      details ? JSON.stringify(details) : null,
      ip_address,
    ]
  );
}

module.exports = { logAudit };
