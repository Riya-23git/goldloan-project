const service = require("../Service/VoucherService");

const create = async (req, res) => {
  // console.log('vct',req.body)
  try {
    const result = await service.addVoucherType(req.body,req.session.tenant_id);
    res.status(201).json(result);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const getAll = async (req, res) => {
  try {
    const data = await service.getAllVoucherTypes(req.session.tenant_id);
    res.json(data);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const getById = async (req, res) => {
  try {
    const data = await service.getVoucherType(req.params.id,req.session.tenant_id);
    res.json(data);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const update = async (req, res) => {
  try {
    const result = await service.updateVoucherType(req.params.id,req.session.tenant_id, req.body);
    res.json(result);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const remove = async (req, res) => {
  try {
    const result = await service.deleteVoucherType(req.params.id,req.session.tenant_id);
    res.json(result);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const getVoucherTypeByTenantAndVoucherType = async (req, res) => {
  const data = req.params.voucher_type;
  try {
    const result = await service.getVoucherTypeByTenantAndVoucherType(req.session.tenant_id,data);
    res.json(result);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

module.exports={
  create,
  getAll,
  getById,
  update,
  remove,
  getVoucherTypeByTenantAndVoucherType
}