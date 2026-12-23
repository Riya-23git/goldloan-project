/**
 * /v1/bank — bank pledge, pocket and gold tracking.
 * Role gates live in Middleware/RequireRole.js (ROUTE_POLICY, "/bank/…").
 * Default for anything not listed there is OPERATOR.
 */
const express = require("express");
const router = express.Router();
const multer = require("multer");
const c = require("../Controller/BankController");
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } });

router.get("/summary", c.summary);
router.get("/trace", c.trace);

router.get("/banks", c.listBanks);
router.post("/banks", c.createBank);
router.put("/banks/:id", c.updateBank);

router.get("/eligible-gold", c.eligibleGold);
router.get("/pockets", c.listPockets);
router.post("/pockets", c.createPocket);
router.get("/pockets/:id", c.getPocket);
router.post("/pockets/:id/items", c.addPocketItems);
router.post("/pockets/:id/items/:itemId/remove", c.removePocketItem);
router.post("/pockets/:id/seal", c.sealPocket);
router.post("/pockets/:id/verify", c.verifyPocket);
router.post("/pockets/:id/move", c.movePocket);
router.post("/pockets/:id/physical-check", c.physicalCheck);

router.get("/movements", c.listMovements);
router.post("/movements/:id/verify", c.verifyMovement);

router.get("/pledges", c.listPledges);
router.post("/pledges", c.createPledge);
router.get("/pledges/:id", c.getPledge);
router.post("/pledges/:id/approve", c.approvePledge);
router.post("/pledges/:id/cancel", c.cancelPledge);
router.post("/pledges/:id/repledge", c.repledge);
router.post("/pledges/:id/interest", c.postInterest);
router.post("/pledges/:id/charge", c.addCharge);
router.post("/pledges/:id/payment", c.payBank);
router.post("/pledges/:id/txns/:txnId/reverse", c.reverseTxn);
router.post("/pledges/:id/close", c.closePledge);
router.get("/pledges/:id/allocation", c.allocation);
router.get("/pay-ledgers", c.payLedgers);

router.get("/customers", c.findCustomers);
router.get("/customers/:id/gold", c.customerGold);
router.get("/redemptions", c.listRedemptions);
router.post("/redemptions", c.startRedemption);
router.get("/redemptions/:id", c.getRedemption);
router.post("/redemptions/:id/pay-bank", c.redemptionPayBank);
router.post("/redemptions/:id/bank-release", c.redemptionBankRelease);
router.post("/redemptions/:id/retrieve", c.redemptionRetrieve);
router.post("/redemptions/:id/seal-check", c.redemptionSealCheck);
router.post("/redemptions/:id/release", c.redemptionRelease);
router.post("/redemptions/:id/cancel", c.cancelRedemption);

router.get("/documents", c.listDocuments);
router.post("/documents", upload.single("file"), c.uploadDocument);

router.get("/reports", c.reportList);
router.get("/reports/:type", c.report);

module.exports = router;
