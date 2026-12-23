const service = require("../Service/VoucherEntryService");

exports.create = async (req, res) => {
  try {
    const sessionId =
      req.cookies?.session_id ||
      req.session?.id ||
      req.headers["x-session-id"] ||
      null;

    const auditContext = {
      username: req.user.username || req.username || "SYSTEM",
      ipAddress:
        req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
        req.ip ||
        req.connection?.remoteAddress ||
        null,
      userAgent: req.headers["user-agent"] || null,
      sessionId: sessionId, // ✅ From cookies
      remarks: req.body.remarks || `VocuherEntry ${req.params.id} Updated`,
    };
    const id = await service.addVoucher(req.body, req.session.tenant_id,auditContext);

    res.status(201).json({ success: true, voucher_id: id });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// Double-entry: post multiple balanced lines under one voucher_number.
exports.createBatch = async (req, res) => {
  try {
    const sessionId =
      req.cookies?.session_id ||
      req.session?.id ||
      req.headers["x-session-id"] ||
      null;
    const auditContext = {
      username: req.user?.username || req.username || "SYSTEM",
      ipAddress:
        req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
        req.ip ||
        null,
      userAgent: req.headers["user-agent"] || null,
      sessionId,
    };
    const result = await service.addVoucherBatch(
      req.body,
      req.session.tenant_id,
      auditContext,
    );
    res.status(201).json({ success: true, data: result });
  } catch (err) {
    res
      .status(err.statusCode || 400)
      .json({ success: false, message: err.message });
  }
};

exports.getAll = async (req, res) => {
  try {
    const data = await service.getAllVouchers(req.session.tenant_id);
    res.json(data);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getById = async (req, res) => {
  try {
    const data = await service.getVoucher(req.params.id, req.session.tenant_id);
    res.json(data);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.update = async (req, res) => {
  try {
    // ✅ Extract session ID from cookies
    const sessionId =
      req.cookies?.session_id ||
      req.session?.id ||
      req.headers["x-session-id"] ||
      null;

    const auditContext = {
      username: req.user.username || req.username || "SYSTEM",
      ipAddress:
        req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
        req.ip ||
        req.connection?.remoteAddress ||
        null,
      userAgent: req.headers["user-agent"] || null,
      sessionId: sessionId, // ✅ From cookies
      remarks: req.body.remarks || `VocuherEntry ${req.params.id} Updated`,
    };

    const result = await service.updateVoucher(
      req.params.id,
      req.session.tenant_id,
      req.body,
      auditContext,
    );
    res.json(result);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.remove = async (req, res) => {
  try {
    const sessionId =
      req.cookies?.session_id ||
      req.session?.id ||
      req.headers["x-session-id"] ||
      null;

    const auditContext = {
      username: req.user.username || req.username || "SYSTEM",
      ipAddress:
        req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
        req.ip ||
        req.connection?.remoteAddress ||
        null,
      userAgent: req.headers["user-agent"] || null,
      sessionId: sessionId, // ✅ From cookies
      remarks: req.body.remarks || `VoucherEntry ${req.params.id} Updated`,
    };

    const result = await service.deleteVoucher(
      req.params.id,
      req.session.tenant_id,
      auditContext,
    );
    res.json(result);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
