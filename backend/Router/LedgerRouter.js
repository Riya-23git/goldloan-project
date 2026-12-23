const express = require("express");
const router = express.Router();
const controller = require("../Controller/LedgerController");
const {
  createSchema,
  updateSchema,
} = require("../Validation/LedgerValidation");
const Validate = require("../Middleware/Validate");
// const { validateToken } = require("../Middleware/ValidateToken");

router.post("/", Validate(createSchema), controller.create);
router.get("/", controller.getAll);
router.get("/getAllFully/:tenant_id", controller.getAllFully);
router.get("/:id", controller.getById);
router.put("/:id", Validate(updateSchema), controller.update);
router.delete("/:id", controller.remove);
router.get(
  "/getLedgerByTenantAndLedgerName/:tenant_id/:ledger_name",
  controller.getLedgerByTenantAndLedgerName
);

module.exports = router;
