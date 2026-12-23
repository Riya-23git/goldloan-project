const Joi = require("joi");

exports.createSchema = Joi.object({
  tenant_id: Joi.number().required(),

  ledger_name: Joi.string().trim().required(),

  groupcode: Joi.number(),

  created_by: Joi.string().trim().required(),
});

exports.updateSchema = Joi.object({
  ledger_name: Joi.string().trim().required(),

  groupcode: Joi.number(),

  updated_by: Joi.string().trim().required(),
});
