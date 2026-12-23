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
  console.log("🚀 CONTROLLER HIT!");
  const { tenant_id } = req.query;
  console.log("Hellocontroller", tenant_id, req.session?.tenant_id);

  try {
    const result = await service.getAllDetailedLedgerByTenant(tenant_id);
    res.json(result);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: err.message });
  }
};
