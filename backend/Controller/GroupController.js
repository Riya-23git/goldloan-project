const service = require("../Service/GroupService");

exports.create = async (req, res) => {

  try {
    const result = await service.addGroup(req.body,req.session.tenant_id);
    res.status(201).json(result);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getAll = async (req, res) => {
  try {
    const data = await service.getAllGroups(req.session.tenant_id);
    res.json(data);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.getById = async (req, res) => {
  try {
    const data = await service.getGroup(req.params.id,req.session.tenant_id);
    res.json(data);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.update = async (req, res) => {
  try {
    const result = await service.updateGroup(req.params.id, req.body,req.session.tenant_id);
    res.json(result);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

exports.remove = async (req, res) => {
  try {
    const result = await service.deleteGroup(req.params.id,req.session.tenant_id);
    res.json(result);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
