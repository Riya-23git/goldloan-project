/**
 * Audit Log Helper Service
 * Matches your existing audit_log table structure
 */

class AuditHelper {
  /**
   * Log any action to audit_log table
   */
  async logAction(conn, params) {
    const {
      tableName,
      recordId,
      action, // 'INSERT', 'UPDATE', 'DELETE', 'SOFT_DELETE', 'RESTORE'
      oldData = null,
      newData = null,
      changedBy = 'SYSTEM',
      ipAddress = null,
      remarks = null
    } = params;

    // Validate required fields
    if (!tableName || !recordId || !action) {
      throw new Error('tableName, recordId, and action are required');
    }

    const query = `
      INSERT INTO audit_log (
        table_name,
        record_id,
        action,
        old_data,
        new_data,
        changed_by,
        ip_address,
        remarks
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `;

    const values = [
      tableName,
      recordId,
      action,
      oldData ? JSON.stringify(oldData) : null,
      newData ? JSON.stringify(newData) : null,
      changedBy || 'SYSTEM',
      ipAddress || null,
      remarks || null
    ];

    try {
      const result = await conn.query(query, values);
      return {
        success: true,
        auditId: result.insertId,
        message: 'Audit log created successfully'
      };
    } catch (error) {
      console.error('Audit log error:', error);
      throw new Error(`Failed to create audit log: ${error.message}`);
    }
  }

  /**
   * Log Payment DELETE
   */
  async logPaymentDelete(conn, paymentId, paymentData, username, ipAddress = null) {
    return await this.logAction(conn, {
      tableName: 'payment',
      recordId: paymentId,
      action: 'DELETE',
      oldData: paymentData,
      changedBy: username || 'SYSTEM',
      ipAddress: ipAddress,
      remarks: `Payment ${paymentId} deleted`
    });
  }

  /**
   * Log Loan UPDATE
   */
  async logLoanUpdate(conn, loanId, oldData, newData, username, ipAddress = null) {
    return await this.logAction(conn, {
      tableName: 'loan',
      recordId: loanId,
      action: 'UPDATE',
      oldData: oldData,
      newData: newData,
      changedBy: username || 'SYSTEM',
      ipAddress: ipAddress,
      remarks: `Loan ${loanId} updated due to payment deletion`
    });
  }

  /**
   * Log Payment INSERT
   */
  async logPaymentInsert(conn, paymentData, username, ipAddress = null) {
    return await this.logAction(conn, {
      tableName: 'payment',
      recordId: paymentData.payment_id || paymentData.id,
      action: 'INSERT',
      newData: paymentData,
      changedBy: username || 'SYSTEM',
      ipAddress: ipAddress,
      remarks: `Payment ${paymentData.payment_id || paymentData.id} created`
    });
  }

  /**
   * Log Payment UPDATE
   */
  async logPaymentUpdate(conn, paymentId, oldData, newData, username, ipAddress = null) {
    return await this.logAction(conn, {
      tableName: 'payment',
      recordId: paymentId,
      action: 'UPDATE',
      oldData: oldData,
      newData: newData,
      changedBy: username || 'SYSTEM',
      ipAddress: ipAddress,
      remarks: `Payment ${paymentId} updated`
    });
  }

  /**
   * Log Loan INSERT
   */
  async logLoanInsert(conn, loanData, username, ipAddress = null) {
    return await this.logAction(conn, {
      tableName: 'loan',
      recordId: loanData.loan_id || loanData.id,
      action: 'INSERT',
      newData: loanData,
      changedBy: username || 'SYSTEM',
      ipAddress: ipAddress,
      remarks: `Loan ${loanData.loan_id || loanData.id} created`
    });
  }

  /**
   * Log Loan Status Change
   */
  async logLoanStatusChange(conn, loanId, oldStatus, newStatus, username, remarks = null) {
    return await this.logAction(conn, {
      tableName: 'loan',
      recordId: loanId,
      action: 'UPDATE',
      oldData: { loan_status: oldStatus },
      newData: { loan_status: newStatus },
      changedBy: username || 'SYSTEM',
      remarks: remarks || `Loan status changed from ${oldStatus} to ${newStatus}`
    });
  }

  /**
   * Log Gold DELETE
   */
  async logGoldDelete(conn, goldId, goldData, username, ipAddress = null) {
    return await this.logAction(conn, {
      tableName: 'gold',
      recordId: goldId,
      action: 'DELETE',
      oldData: goldData,
      changedBy: username || 'SYSTEM',
      ipAddress: ipAddress,
      remarks: `Gold ${goldId} deleted`
    });
  }

  /**
   * Log Customer DELETE
   */
  async logCustomerDelete(conn, customerId, customerData, username, ipAddress = null) {
    return await this.logAction(conn, {
      tableName: 'customer',
      recordId: customerId,
      action: 'DELETE',
      oldData: customerData,
      changedBy: username || 'SYSTEM',
      ipAddress: ipAddress,
      remarks: `Customer ${customerId} deleted`
    });
  }

  /**
   * Get audit history for a specific record
   */
  async getAuditHistory(conn, tableName, recordId, limit = 100) {
    const query = `
      SELECT 
        audit_id,
        table_name,
        record_id,
        action,
        changed_by,
        changed_at,
        old_data,
        new_data,
        ip_address,
        remarks
      FROM audit_log
      WHERE table_name = ? AND record_id = ?
      ORDER BY changed_at DESC
      LIMIT ?
    `;

    const result = await conn.query(query, [tableName, recordId, limit]);
    return result;
  }

  /**
   * Get audit history for a specific user
   */
  async getUserAuditHistory(conn, username, limit = 100) {
    const query = `
      SELECT 
        audit_id,
        table_name,
        record_id,
        action,
        changed_at,
        old_data,
        new_data,
        remarks
      FROM audit_log
      WHERE changed_by = ?
      ORDER BY changed_at DESC
      LIMIT ?
    `;

    const result = await conn.query(query, [username, limit]);
    return result;
  }

  /**
   * Get audit summary for a date range
   */
  async getAuditSummary(conn, startDate, endDate) {
    const query = `
      SELECT 
        DATE(changed_at) AS date,
        table_name,
        action,
        COUNT(*) AS count,
        COUNT(DISTINCT changed_by) AS unique_users
      FROM audit_log
      WHERE DATE(changed_at) BETWEEN ? AND ?
      GROUP BY DATE(changed_at), table_name, action
      ORDER BY date DESC, count DESC
    `;

    const result = await conn.query(query, [startDate, endDate]);
    return result;
  }
}

module.exports = new AuditHelper();