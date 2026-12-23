const express = require("express");
const router = express.Router();

const statusTypeController = require("../Controller/StatusTypeController");

router.post("/AddStatusType", statusTypeController.addStatusType);
router.get(
  "/getAllStatusTypeByTenantId/:tenant_id",
  
  statusTypeController.getAllStatusTypesByTenantId
);
router.get(
  "/getStatusTypeByTenantId/:status_type_id/:tenant_id",
  
  statusTypeController.getStatusTypeByTenantId
);
router.get(
  "/getStatusTypeIdByStatustype/:status_type",
  
  statusTypeController.getStatusTypeIdByStatustype
);
router.put(
  "/updateStatusTypeByTenantId/:status_type_id",
  
  statusTypeController.updateStatusTypeByTenantId
);
router.delete("/deleteStatusTypeByTenantId/:status_type_id/:tenant_id", statusTypeController.deleteStatusTypeByTenantId);

module.exports = router;
