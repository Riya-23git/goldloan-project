const setAuditContext = async (
  conn,
  auditContext = {},
  action = "",
  refId = "",
) => {
  const username = auditContext?.username || "SYSTEM";
  const ipAddress = auditContext?.ipAddress || null;
  const userAgent = auditContext?.userAgent || null;
  const sessionId = auditContext?.sessionId || null;

  const remarks =
    auditContext?.remarks || `${action}${refId ? ` - Ref:${refId}` : ""}`;

  await conn.query(
    `SET
      @audit_username = ?,
      @audit_ip = ?,
      @audit_user_agent = ?,
      @audit_session_id = ?,
      @audit_remarks = ?`,
    [username, ipAddress, userAgent, sessionId, remarks],
  );
  console.log('Audit Detected')
};

module.exports = { setAuditContext };
