const express = require("express");
const router = express.Router();

const statusTypeSubController = require("../Controller/StatusTypeSubController");

router.post(
  "/addStatusTypeSub/:status_type/:tenant_id",
  statusTypeSubController.addStatusTypeSub
);
router.get(
  "/getAllStatusTypeSubByStatusTypeAndTenantId/:status_type/:tenant_id",
  statusTypeSubController.getAllStatusTypeSubByStatusTypeAndTenantId
);
router.get(
  "/getStatusTypeSubByStatusTypeSubIdAndTenantId/:status_type_sub_id/:tenant_id",
  statusTypeSubController.getStatusTypeSubByStatusTypeSubIdAndTenantId
);
router.put(
  "/updateStatusTypeSub/:status_type_sub_id/:tenant_id",
  statusTypeSubController.updateStatusTypeSub
);
router.delete(
  "/deleteStatusTypeSub/:status_type_sub_id/:tenant_id",
  statusTypeSubController.deleteStatusTypeSub
);

module.exports = router;
