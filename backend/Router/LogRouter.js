const express = require("express");
const fs = require("fs");
const path = require("path");
const pool = require("../Config/DbConfig");

const router = express.Router();

/* ================= SERVER LOG DOWNLOAD ================= */

router.get("/download-server-log", (req, res) => {
  try {
    const filePath = path.join(__dirname, "../logs/server.log");

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ message: "server.log file not found" });
    }

    res.download(filePath, "server.log", (err) => {
      if (err) {
        console.error("Download error:", err);
        res.status(500).json({ message: "Failed to download log file" });
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Server error" });
  }
});

/* ================= DATE FORMATTER ================= */
/* Treat DB time as LOCAL time (no UTC conversion) */

const formatToLocal24H = (dbDateTime) => {
  if (!dbDateTime) return "—";

  const d = new Date(dbDateTime); // UTC date

  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata", // 👈 force timezone
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(d);

  const get = (type) => parts.find((p) => p.type === type)?.value;

  return (
    `${get("year")}-${get("month")}-${get("day")} ` +
    `${get("hour")}:${get("minute")}:${get("second")}`
  );
};

/* ================= USER ACTIVITY DOWNLOAD ================= */

const ExcelJS = require('exceljs');

router.get("/download-user-activity", async (req, res) => {
  const userId = Number(req.query.userId);
  const tenantId = Number(req.query.tenantId);

  if (!userId || !tenantId) {
    return res.status(400).json({
      message: "Valid userId and tenantId are required",
    });
  }

  const conn = await pool.getConnection();

  try {
    // 1️⃣ Get Tenant Timezone
    const tenantRows = await conn.query(
      `SELECT timezone FROM tenant WHERE tenant_id = ?`,
      [tenantId]
    );
    const tenantTimezone = tenantRows?.[0]?.timezone?.trim() || "UTC";

    // 2️⃣ Timezone Formatter
    const formatToTenantTZ = (value) => {
      try {
        if (!value) return "-";
        const date = value instanceof Date
          ? value
          : new Date(
              value.includes("T")
                ? value.endsWith("Z") ? value : value + "Z"
                : value.replace(" ", "T") + "Z"
            );
        if (isNaN(date)) return "-";
        return new Intl.DateTimeFormat("en-GB", {
          timeZone: tenantTimezone,
          year: "numeric", month: "2-digit", day: "2-digit",
          hour: "2-digit", minute: "2-digit", second: "2-digit",
          hour12: false,
        }).format(date);
      } catch {
        return "-";
      }
    };

    // 3️⃣ Fetch User Activity
    const rows = await conn.query(
      `
      SELECT 
          ua.user_activity_id, ua.session_id, ua.user_id,
          CONCAT(u.first_name, ' ', u.last_name) AS full_name,
          u.role, ua.device, ua.browser, ua.ip_address,
          ua.country, ua.state, ua.city, ua.login_status,
          ua.session_source, ua.two_factor_used,
          ua.password_changed_recently, ua.suspicious_flag,
          ua.failed_attempt_count, ua.api_calls_count,
          ua.login_time, ua.logout_time, ua.last_activity_time,
          ua.logout_reason, ua.duration
       FROM user_activity ua
       JOIN user u ON u.user_id = ua.user_id
       WHERE ua.user_id = ?
       ORDER BY ua.login_time DESC
       LIMIT 50
      `,
      [userId]
    );

    if (!rows || rows.length === 0) {
      return res.status(404).json({ message: "No data found" });
    }

    // 4️⃣ Create Excel Workbook
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('User Activity');

    // Define columns with styling
    worksheet.columns = [
      { header: 'ID', key: 'id', width: 8 },
      { header: 'Name', key: 'name', width: 20 },
      { header: 'Role', key: 'role', width: 12 },
      { header: 'Device', key: 'device', width: 15 },
      { header: 'Browser', key: 'browser', width: 18 },
      { header: 'IP Address', key: 'ip', width: 18 },
      { header: 'City', key: 'city', width: 15 },
      { header: 'State', key: 'state', width: 15 },
      { header: 'Country', key: 'country', width: 15 },
      { header: 'Login Time', key: 'login', width: 25 },
      { header: 'Logout Time', key: 'logout', width: 25 },
      { header: 'Duration', key: 'duration', width: 12 },
      { header: '2FA Used', key: 'twofa', width: 12 },
      { header: 'Suspicious', key: 'suspicious', width: 12 },
      { header: 'Failed Attempts', key: 'failed', width: 18 },
    ];

    // Header styling
    worksheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    worksheet.getRow(1).fill = {
      type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4F81BD' }
    };
    worksheet.getRow(1).alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };

    // Add metadata rows at top
    worksheet.mergeCells('A1:P1');
    worksheet.getCell('A1').value = `USER ACTIVITY REPORT - User ID: ${userId}`;
    worksheet.getCell('A1').font = { bold: true, size: 14 };
    worksheet.getCell('A1').alignment = { horizontal: 'center' };
    
    worksheet.mergeCells('A2:P2');
    worksheet.getCell('A2').value = `Timezone: ${tenantTimezone} | Generated: ${formatToTenantTZ(new Date())}`;
    worksheet.getCell('A2').alignment = { horizontal: 'center' };
    
    // Add column headers at row 4
    worksheet.getRow(4).values = worksheet.columns.map(col => col.header);
    worksheet.getRow(4).font = { bold: true };
    worksheet.getRow(4).fill = {
      type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE0E0E0' }
    };

    // Add data rows (starting at row 5)
    rows.forEach((r, index) => {
      worksheet.addRow({
        id: r.user_activity_id,
        name: r.full_name,
        role: r.role,
        device: r.device,
        browser: r.browser,
        ip: r.ip_address,
        city: r.city,
        state: r.state,
        country: r.country,
        login: formatToTenantTZ(r.login_time),
        logout: formatToTenantTZ(r.logout_time),
        duration: `${r.duration || 0}s`,
        twofa: r.two_factor_used ? 'Yes' : 'No',
        suspicious: r.suspicious_flag ? 'Yes' : 'No',
        failed: r.failed_attempt_count || 0,
      });
      
      // Alternate row coloring for readability
      if ((index + 1) % 2 === 0) {
        worksheet.getRow(index + 5).fill = {
          type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF5F5F5' }
        };
      }
    });

    // Auto-filter on header row
    worksheet.autoFilter = {
      from: { row: 4, column: 1 },
      to: { row: 4, column: worksheet.columnCount }
    };

    // 5️⃣ Send Excel File
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename=user_activity_${userId}_${Date.now()}.xlsx`
    );

    await workbook.xlsx.write(res);
    res.end();

  } catch (err) {
    console.error("Download User Activity Error:", err);
    return res.status(500).json({ message: "Server error" });
  } finally {
    conn.release();
  }
});
module.exports = router;
