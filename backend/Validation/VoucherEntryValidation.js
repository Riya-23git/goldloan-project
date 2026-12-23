const Joi = require("joi");

exports.createSchema = Joi.object({
  tenant_id: Joi.number().required(),
  branch_id: Joi.number().required(),

  voucher_type: Joi.string().trim().required(),
  voucher_type_code: Joi.number().required(),

  source_type: Joi.string().trim().allow(null, ""),
  source_id: Joi.number().allow(null),

  voucher_number: Joi.number().required(),

  voucher_date: Joi.date().required(),

  particular: Joi.string().trim().max(200).required(),

  amount: Joi.number().precision(2).required(),

  cr_dr: Joi.string().valid("dr", "cr", "DR", "CR").required(),

  transaction_type: Joi.string().trim().allow(null, "").optional(),

  transaction_date: Joi.date().allow(null).optional(),

  reference_details: Joi.string().trim().max(200).allow(null, "").optional(),

  bank_name: Joi.string().trim().max(100).allow(null, "").optional(),

  narration: Joi.string().trim().max(300).allow(null, "").optional(),

  ledger_code: Joi.number().required(),
  voucher_type_code: Joi.number().required(),

  bill_no: Joi.number().allow(null).optional(),

  created_by: Joi.string().trim().required(),
});

exports.updateSchema = Joi.object({
  voucher_type_code: Joi.number().required(),
  tenant_id: Joi.number().required(),
  branch_id: Joi.number().required(),

  source_type: Joi.string().trim().allow(null, ""),
  source_id: Joi.number().allow(null),
  voucher_type: Joi.string().trim(),


  voucher_number: Joi.number(),

  voucher_date: Joi.date(),

  voucher_type_code: Joi.number().required(),

  particular: Joi.string().trim().max(200),

  amount: Joi.number().precision(2),

  cr_dr: Joi.string().valid("dr", "cr", "DR", "CR"),

  transaction_type: Joi.string().trim().allow(null, ""),

  transaction_date: Joi.date().allow(null),

  reference_details: Joi.string().trim().max(200).allow(null, ""),

  bank_name: Joi.string().trim().max(100).allow(null, ""),

  narration: Joi.string().trim().max(300).allow(null, ""),

  ledger_code: Joi.number(),

  bill_no: Joi.number().allow(null),

  updated_by: Joi.string().trim().required(),
});
