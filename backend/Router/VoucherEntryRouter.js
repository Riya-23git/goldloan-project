const express = require("express");
const router = express.Router();
const controller = require("../Controller/VoucherEntryController");
const {
  createSchema,
  updateSchema,
} = require("../Validation/VoucherEntryValidation");
const Validate = require("../Middleware/Validate");
// const { validateToken } = require("../Middleware/ValidateToken");

router.post("/", Validate(createSchema), controller.create);
router.post("/batch", controller.createBatch);
router.get("/", controller.getAll);
router.get("/:id", controller.getById);
router.put("/:id", Validate(updateSchema), controller.update);
router.delete("/:id", controller.remove);

module.exports = router;
