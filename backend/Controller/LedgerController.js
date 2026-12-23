const service = require("../Service/LedgerService");

exports.create = async (req, res) => {
  try {
    const result = await service.addLedger(req.body, req.session.tenant_id);
    res.status(201).json(result);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getAll = async (req, res) => {
  try {
    const data = await service.getAllLedgers(req.session.tenant_id);
    res.json(data);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
exports.getAllFully = async (req, res) => {
  const {tenant_id}=req.params
  console.log(tenant_id)
  try {
    const data = await service.getAllLedgersFully(req.session.tenant_id);
    res.json(data);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getById = async (req, res) => {
  try {
    const data = await service.getLedger(req.params.id, req.session.tenant_id);
    res.json(data);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.update = async (req, res) => {
  try {
    const result = await service.updateLedger(
      req.params.id,
      req.session.tenant_id,
      req.body
    );
    res.json(result);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.remove = async (req, res) => {
  try {
    const result = await service.deleteLedger(
      req.params.id,
      req.session.tenant_id
    );
    res.json(result);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
exports.getLedgerByTenantAndLedgerName = async (req, res) => {
  // tenant_id and ledger_name come from the URL path. TenantGuard has already
  // checked that tenant_id matches the logged-in user's tenant.
  const { tenant_id, ledger_name } = req.params;

  try {
    const result = await service.getLedgerByTenantAndLedgerName(
      tenant_id,
      ledger_name
    );
    res.json(result);
  } catch (err) {
    res.status(err.statusCode || 500).json({ message: err.message });
  }
};
