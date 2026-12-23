const Joi = require("joi");

exports.createSchema = Joi.object({
  tenant_id: Joi.number().required(),

  voucher_type: Joi.string()
    .trim()
    .lowercase()
    // .valid("receipt", "payment", "journal", "contra", "sales", "purchase","loan")
    .required(),

  voucher_number: Joi.number().optional(),

  created_by: Joi.string().trim().required(),
});

exports.updateSchema = Joi.object({
  voucher_type: Joi.string()
    .trim()
    .lowercase()
    // .valid("receipt", "payment", "journal", "contra", "sales", "purchase")
    .required(),

  voucher_number: Joi.number().optional(),

  updated_by: Joi.string().trim().required(),
});
