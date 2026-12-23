const Joi = require("joi");

exports.createSchema = Joi.object({
  tenant_id: Joi.number().required(),

  group_name: Joi.string()
    .trim()
    .required(),

  nature_of_group: Joi.string()
    .trim()
    .allow(null, "")
    .optional(),

  primary_group: Joi.string()
    .trim()
    .allow(null, "")
    .optional(),

  created_by: Joi.string()
    .trim()
    .required()
});

exports.updateSchema = Joi.object({
  group_name: Joi.string().trim(),

  nature_of_group: Joi.string()
    .trim()
    .allow(null, "")
    .optional(),

  primary_group: Joi.string()
    .trim()
    .allow(null, "")
    .optional(),

  updated_by: Joi.string()
    .trim().required()
});
