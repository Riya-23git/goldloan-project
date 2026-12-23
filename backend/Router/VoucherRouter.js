const express = require("express");
const router = express.Router();
const controller = require("../Controller/VoucherController");
const {
  createSchema,
  updateSchema,
} = require("../Validation/VoucherValidation");
const Validate = require("../Middleware/Validate");
const { validateToken } = require("../Middleware/ValidateToken");

router.post("/", Validate(createSchema), controller.create);
router.get("/", controller.getAll);
router.get("/:id", controller.getById);
router.put("/:id", Validate(updateSchema), controller.update);
router.delete("/:id", controller.remove);
router.get(
  "/getVoucherTypeByTenantAndVoucherType/:voucher_type",
  validateToken,
  controller.getVoucherTypeByTenantAndVoucherType
);

module.exports = router;
