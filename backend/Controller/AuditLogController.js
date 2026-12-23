const { AppError } = require('../Logics/AppError');
const auditService = require('../Service/AuditLogService');

class AuditController {
  /**
   * Get audit logs with filters and pagination
   * GET /api/audit/logs
   */
  async getAuditLogs(req, res, next) {
    try {
      const {
        table_name,
        record_id,
        action,
        changed_by,
        ip_address,
        session_id,
        start_date,
        end_date,
        tenant_id,
        branch_id,
        search,
        page = 1,
        limit = 50
      } = req.query;

      // Validate limit
      const maxLimit = 100;
      const validLimit = Math.min(parseInt(limit) || 50, maxLimit);
      const validPage = Math.max(parseInt(page) || 1, 1);

      const filters = {
        table_name,
        record_id: record_id ? parseInt(record_id) : undefined,
        action: action ? action.toUpperCase() : undefined,
        changed_by,
        ip_address,
        session_id,
        start_date,
        end_date,
        tenant_id: tenant_id ? parseInt(tenant_id) : undefined,
        branch_id: branch_id ? parseInt(branch_id) : undefined,
        search
      };

      // Remove undefined filters
      Object.keys(filters).forEach(key => {
        if (filters[key] === undefined || filters[key] === '') {
          delete filters[key];
        }
      });

      const result = await auditService.getAuditLogs(
        filters,
        validPage,
        validLimit
      );

      res.status(200).json(result);

    } catch (error) {
      next(error);
    }
  }

  /**
   * Get audit log by ID
   * GET /api/audit/logs/:id
   */
  async getAuditLogById(req, res, next) {
    try {
      const { id } = req.params;

      if (!id || isNaN(id)) {
        throw new AppError('Valid audit_id is required', 400);
      }

      const result = await auditService.getAuditLogById(parseInt(id));
      res.status(200).json(result);

    } catch (error) {
      next(error);
    }
  }

  /**
   * Get audit summary/statistics
   * GET /api/audit/summary
   */
  async getAuditSummary(req, res, next) {
    try {
      const { start_date, end_date, tenant_id } = req.query;

      const filters = {
        start_date,
        end_date,
        tenant_id: tenant_id ? parseInt(tenant_id) : undefined
      };

      Object.keys(filters).forEach(key => {
        if (filters[key] === undefined || filters[key] === '') {
          delete filters[key];
        }
      });

      const result = await auditService.getAuditSummary(filters);
      res.status(200).json(result);

    } catch (error) {
      next(error);
    }
  }

  /**
   * Get history for a specific record
   * GET /api/audit/record/:tableName/:recordId
   */
  async getRecordHistory(req, res, next) {
    try {
      const { tableName, recordId } = req.params;
      const { limit = 50 } = req.query;

      if (!tableName || !recordId || isNaN(recordId)) {
        throw new AppError('Valid table_name and record_id are required', 400);
      }

      const validLimit = Math.min(parseInt(limit) || 50, 200);

      const result = await auditService.getRecordHistory(
        tableName,
        parseInt(recordId),
        validLimit
      );

      res.status(200).json(result);

    } catch (error) {
      next(error);
    }
  }

  /**
   * Export audit logs to CSV
   * GET /api/audit/export
   */
  async exportAuditLogs(req, res, next) {
    try {
      const {
        start_date,
        end_date,
        table_name
      } = req.query;

      const filters = {
        start_date,
        end_date,
        table_name
      };

      Object.keys(filters).forEach(key => {
        if (filters[key] === undefined || filters[key] === '') {
          delete filters[key];
        }
      });

      const result = await auditService.exportAuditLogs(filters);

      // Set CSV headers
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename=audit_logs_${new Date().toISOString().split('T')[0]}.csv`);

      // If no data, send empty CSV
      if (!result.data || result.data.length === 0) {
        return res.send('No data found');
      }

      // Convert to CSV
      const headers = Object.keys(result.data[0]).join(',');
      const rows = result.data.map(row => Object.values(row).join(','));
      const csv = [headers, ...rows].join('\n');

      res.send(csv);

    } catch (error) {
      next(error);
    }
  }
}

module.exports = new AuditController();