const pool = require("../Config/DbConfig");
const { AppError } = require("../Logics/AppError");

class AuditService {
  /**
   * Get audit logs with filters and pagination
   */
  async getAuditLogs(filters = {}, page = 1, limit = 50) {
    const conn = await pool.getConnection();

    try {
      const offset = (page - 1) * limit;
      let whereConditions = [];
      let queryParams = [];

      // Filter by table name
      if (filters.table_name) {
        whereConditions.push("table_name = ?");
        queryParams.push(filters.table_name);
      }

      // Filter by record ID
      if (filters.record_id) {
        whereConditions.push("record_id = ?");
        queryParams.push(filters.record_id);
      }

      // Filter by action
      if (filters.action) {
        whereConditions.push("action = ?");
        queryParams.push(filters.action);
      }

      // Filter by user
      if (filters.changed_by) {
        whereConditions.push("changed_by LIKE ?");
        queryParams.push(`%${filters.changed_by}%`);
      }

      // Filter by IP
      if (filters.ip_address) {
        whereConditions.push("ip_address = ?");
        queryParams.push(filters.ip_address);
      }

      // Filter by session
      if (filters.session_id) {
        whereConditions.push("session_id = ?");
        queryParams.push(filters.session_id);
      }

      // Date filters
      if (filters.start_date) {
        whereConditions.push("DATE(changed_at) >= ?");
        queryParams.push(filters.start_date);
      }

      if (filters.end_date) {
        whereConditions.push("DATE(changed_at) <= ?");
        queryParams.push(filters.end_date);
      }

      // Tenant filter
      if (filters.tenant_id) {
        whereConditions.push("tenant_id = ?");
        queryParams.push(filters.tenant_id);
      }

      // Branch filter
      if (filters.branch_id) {
        whereConditions.push("branch_id = ?");
        queryParams.push(filters.branch_id);
      }

      // Search
      if (filters.search) {
        whereConditions.push(`(
        remarks LIKE ? OR 
        JSON_EXTRACT(old_data, '$.total') LIKE ? OR 
        JSON_EXTRACT(new_data, '$.total') LIKE ? OR
        JSON_EXTRACT(old_data, '$.loan_amount') LIKE ? OR
        JSON_EXTRACT(new_data, '$.loan_amount') LIKE ?
      )`);

        const searchParam = `%${filters.search}%`;

        queryParams.push(
          searchParam,
          searchParam,
          searchParam,
          searchParam,
          searchParam,
        );
      }

      const whereClause =
        whereConditions.length > 0
          ? `WHERE ${whereConditions.join(" AND ")}`
          : "";

      // Total count
      const countQuery = `
      SELECT COUNT(*) as total 
      FROM audit_log
      ${whereClause}
    `;

      const countResult = await conn.query(countQuery, queryParams);
      const total = countResult[0]?.total || 0;

      // Main query
      const dataQuery=` SELECT 
  a.audit_id,
  a.table_name,
  a.record_id,
  a.action,
  a.changed_by,
  a.changed_at,
  a.ip_address,
  a.user_agent,
  a.session_id,
  a.remarks,
  a.old_data,
  a.new_data,

  l.business_loan_id,

  JSON_EXTRACT(a.old_data, '$.loan_id') as payment_loan_id,

  JSON_EXTRACT(a.old_data, '$.total') as old_total,
  JSON_EXTRACT(a.new_data, '$.total') as new_total,
  JSON_EXTRACT(a.old_data, '$.loan_amount') as old_loan_amount,
  JSON_EXTRACT(a.new_data, '$.loan_amount') as new_loan_amount,
  JSON_EXTRACT(a.old_data, '$.payment_status') as old_status,
  JSON_EXTRACT(a.new_data, '$.payment_status') as new_status,
  JSON_EXTRACT(a.old_data, '$.receipt_date') as old_receipt_date,
  JSON_EXTRACT(a.new_data, '$.receipt_date') as new_receipt_date,
  JSON_EXTRACT(a.old_data, '$.collection_date') as old_collection_date,
  JSON_EXTRACT(a.new_data, '$.collection_date') as new_collection_date

FROM audit_log a

LEFT JOIN loan l 
ON (
  (a.table_name = 'loan' AND l.loan_id = a.record_id)
  OR
  (a.table_name = 'payment' AND l.loan_id = JSON_UNQUOTE(JSON_EXTRACT(a.old_data, '$.loan_id')))
)

${whereClause}
ORDER BY a.changed_at DESC
LIMIT ? OFFSET ?
    `;

      const dataParams = [...queryParams, limit, offset];
      const results = await conn.query(dataQuery, dataParams);

      // Format results
      const formattedResults = results.map((row) => {
        let oldData = row.old_data;
        let newData = row.new_data;

        try {
          if (typeof oldData === "string") oldData = JSON.parse(oldData);
        } catch {
          oldData = {};
        }

        try {
          if (typeof newData === "string") newData = JSON.parse(newData);
        } catch {
          newData = {};
        }

        return {
          audit_id: row.audit_id,
          table_name: row.table_name,

          // Show business loan ID if table is loan
          record_id:
            row.table_name === "loan" || row.table_name === "payment"
              ? row.business_loan_id || row.record_id
              : row.record_id,

          action: row.action,
          changed_by: row.changed_by,

          // UTC -> Local system/server time
          changed_at: row.changed_at
            ? new Date(
                String(row.changed_at).replace(" ", "T") + "Z",
              ).toLocaleString()
            : null,

          ip_address: row.ip_address,
          user_agent: row.user_agent,
          session_id: row.session_id,
          remarks: row.remarks,

          changes: {
            old: oldData,
            new: newData,
            diff: this.getDiff(oldData, newData),
          },

          summary: {
            old_total: row.old_total,
            new_total: row.new_total,
            old_loan_amount: row.old_loan_amount,
            new_loan_amount: row.new_loan_amount,
            old_status: row.old_status,
            new_status: row.new_status,
            old_receipt_date: row.old_receipt_date,
            new_receipt_date: row.new_receipt_date,
            old_collection_date: row.old_collection_date,
            new_collection_date: row.new_collection_date,
          },
        };
      });

      return {
        success: true,
        data: formattedResults,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          total_pages: Math.ceil(total / limit),
          has_next: page * limit < total,
          has_previous: page > 1,
        },
        filters,
      };
    } catch (error) {
      console.error("AuditService.getAuditLogs error:", error);
      throw new AppError("Failed to fetch audit logs", 500);
    } finally {
      conn.release();
    }
  }

  /**
   * Get audit log by ID
   */
  async getAuditLogById(auditId) {
    const conn = await pool.getConnection();

    try {
      const query = `
        SELECT 
          audit_id,
          table_name,
          record_id,
          action,
          changed_by,
          changed_at,
          ip_address,
          user_agent,
          session_id,
          remarks,
          old_data,
          new_data
        FROM audit_log 
        WHERE audit_id = ?
      `;

      const results = await conn.query(query, [auditId]);

      if (results.length === 0) {
        throw new AppError("Audit log not found", 404);
      }

      const row = results[0];

      return {
        success: true,
        data: {
          audit_id: row.audit_id,
          table_name: row.table_name,
          record_id: row.record_id,
          action: row.action,
          changed_by: row.changed_by,
          changed_at: row.changed_at,
          ip_address: row.ip_address,
          user_agent: row.user_agent,
          session_id: row.session_id,
          remarks: row.remarks,
          changes: {
            old: row.old_data,
            new: row.new_data,
            diff: this.getDiff(row.old_data, row.new_data),
          },
        },
      };
    } catch (error) {
      console.error("AuditService.getAuditLogById error:", error);
      throw new AppError("Failed to fetch audit log", 500);
    } finally {
      conn.release();
    }
  }

  /**
   * Get audit summary / statistics
   */
  async getAuditSummary(filters = {}) {
    const conn = await pool.getConnection();

    try {
      let whereConditions = [];
      let queryParams = [];

      if (filters.start_date) {
        whereConditions.push("DATE(changed_at) >= ?");
        queryParams.push(filters.start_date);
      }

      if (filters.end_date) {
        whereConditions.push("DATE(changed_at) <= ?");
        queryParams.push(filters.end_date);
      }

      if (filters.tenant_id) {
        whereConditions.push("tenant_id = ?");
        queryParams.push(filters.tenant_id);
      }

      const whereClause =
        whereConditions.length > 0
          ? `WHERE ${whereConditions.join(" AND ")}`
          : "";

      // ──────────────────────────────────────────────────────────────
      // 📊 SUMMARY STATISTICS
      // ──────────────────────────────────────────────────────────────

      // Total operations by table
      const tableStatsQuery = `
        SELECT 
          table_name,
          COUNT(*) as total,
          SUM(CASE WHEN action = 'INSERT' THEN 1 ELSE 0 END) as inserts,
          SUM(CASE WHEN action = 'UPDATE' THEN 1 ELSE 0 END) as updates,
          SUM(CASE WHEN action = 'DELETE' THEN 1 ELSE 0 END) as deletes
        FROM audit_log 
        ${whereClause}
        GROUP BY table_name
        ORDER BY total DESC
      `;

      const tableStats = await conn.query(tableStatsQuery, queryParams);

      // User activity
      const userStatsQuery = `
        SELECT 
          changed_by,
          COUNT(*) as total_actions,
          MIN(changed_at) as first_action,
          MAX(changed_at) as last_action,
          COUNT(DISTINCT ip_address) as unique_ips,
          COUNT(DISTINCT session_id) as unique_sessions
        FROM audit_log 
        ${whereClause}
        GROUP BY changed_by
        ORDER BY total_actions DESC
        LIMIT 10
      `;

      const userStats = await conn.query(userStatsQuery, queryParams);

      // Daily activity
      const dailyStatsQuery = `
        SELECT 
          DATE(changed_at) as date,
          COUNT(*) as total,
          SUM(CASE WHEN action = 'INSERT' THEN 1 ELSE 0 END) as inserts,
          SUM(CASE WHEN action = 'UPDATE' THEN 1 ELSE 0 END) as updates,
          SUM(CASE WHEN action = 'DELETE' THEN 1 ELSE 0 END) as deletes
        FROM audit_log 
        ${whereClause}
        GROUP BY DATE(changed_at)
        ORDER BY date DESC
        LIMIT 30
      `;

      const dailyStats = await conn.query(dailyStatsQuery, queryParams);

      // Total counts
      const totalQuery = `
        SELECT 
          COUNT(*) as total,
          COUNT(DISTINCT changed_by) as unique_users,
          COUNT(DISTINCT ip_address) as unique_ips,
          COUNT(DISTINCT session_id) as unique_sessions,
          MIN(changed_at) as oldest_log,
          MAX(changed_at) as newest_log
        FROM audit_log 
        ${whereClause}
      `;

      const totalStats = await conn.query(totalQuery, queryParams);

      return {
        success: true,
        data: {
          summary: totalStats[0] || { total: 0 },
          by_table: tableStats,
          by_user: userStats,
          daily_activity: dailyStats,
        },
      };
    } catch (error) {
      console.error("AuditService.getAuditSummary error:", error);
      throw new AppError("Failed to fetch audit summary", 500);
    } finally {
      conn.release();
    }
  }

  /**
   * Get history for a specific record
   */
  async getRecordHistory(tableName, recordId, limit = 50) {
    const conn = await pool.getConnection();

    try {
      const query = `
        SELECT 
          audit_id,
          action,
          changed_by,
          changed_at,
          ip_address,
          remarks,
          old_data,
          new_data,
          JSON_EXTRACT(old_data, '$.total') as old_total,
          JSON_EXTRACT(new_data, '$.total') as new_total,
          JSON_EXTRACT(old_data, '$.loan_amount') as old_loan_amount,
          JSON_EXTRACT(new_data, '$.loan_amount') as new_loan_amount,
          JSON_EXTRACT(old_data, '$.payment_status') as old_status,
          JSON_EXTRACT(new_data, '$.payment_status') as new_status
        FROM audit_log 
        WHERE table_name = ? AND record_id = ?
        ORDER BY changed_at DESC
        LIMIT ?
      `;

      const results = await conn.query(query, [tableName, recordId, limit]);

      return {
        success: true,
        data: results,
        record: {
          table: tableName,
          id: recordId,
          total_changes: results.length,
        },
      };
    } catch (error) {
      console.error("AuditService.getRecordHistory error:", error);
      throw new AppError("Failed to fetch record history", 500);
    } finally {
      conn.release();
    }
  }

  /**
   * Get diff between old and new data
   */
  getDiff(oldData, newData) {
    if (!oldData || !newData) return null;

    try {
      const oldObj =
        typeof oldData === "string" ? JSON.parse(oldData) : oldData;
      const newObj =
        typeof newData === "string" ? JSON.parse(newData) : newData;

      const diff = {};
      const allKeys = new Set([
        ...Object.keys(oldObj || {}),
        ...Object.keys(newObj || {}),
      ]);

      for (const key of allKeys) {
        if (oldObj?.[key] !== newObj?.[key]) {
          diff[key] = {
            old: oldObj?.[key] ?? null,
            new: newObj?.[key] ?? null,
          };
        }
      }

      return diff;
    } catch (error) {
      return null;
    }
  }

  /**
   * Export audit logs to CSV
   */
  async exportAuditLogs(filters = {}) {
    const conn = await pool.getConnection();

    try {
      let whereConditions = [];
      let queryParams = [];

      if (filters.start_date) {
        whereConditions.push("DATE(changed_at) >= ?");
        queryParams.push(filters.start_date);
      }

      if (filters.end_date) {
        whereConditions.push("DATE(changed_at) <= ?");
        queryParams.push(filters.end_date);
      }

      if (filters.table_name) {
        whereConditions.push("table_name = ?");
        queryParams.push(filters.table_name);
      }

      const whereClause =
        whereConditions.length > 0
          ? `WHERE ${whereConditions.join(" AND ")}`
          : "";

      const query = `
        SELECT 
          audit_id,
          table_name,
          record_id,
          action,
          changed_by,
          changed_at,
          ip_address,
          session_id,
          remarks,
          JSON_EXTRACT(old_data, '$.total') as old_total,
          JSON_EXTRACT(new_data, '$.total') as new_total,
          JSON_EXTRACT(old_data, '$.loan_amount') as old_loan_amount,
          JSON_EXTRACT(new_data, '$.loan_amount') as new_loan_amount,
          JSON_EXTRACT(old_data, '$.payment_status') as old_status,
          JSON_EXTRACT(new_data, '$.payment_status') as new_status
        FROM audit_log 
        ${whereClause}
        ORDER BY changed_at DESC
        LIMIT 10000
      `;

      const results = await conn.query(query, queryParams);

      return {
        success: true,
        data: results,
        count: results.length,
      };
    } catch (error) {
      console.error("AuditService.exportAuditLogs error:", error);
      throw new AppError("Failed to export audit logs", 500);
    } finally {
      conn.release();
    }
  }
}

module.exports = new AuditService();
