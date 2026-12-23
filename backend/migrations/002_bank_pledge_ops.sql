-- ============================================================================
-- 002_bank_pledge_ops.sql — redemption, bank finance, repledge, documents
-- ============================================================================
-- Only ADDS columns to the bank tables created in 001. No existing loan,
-- payment or accounting table is changed.
-- ============================================================================

-- Accounting: one liability ledger per bank (created on first use).
ALTER TABLE `bank` ADD COLUMN IF NOT EXISTS `ledger_code` int(11) DEFAULT NULL AFTER `interest_method`;

-- Repledge: what the new cycle will carry, applied only when it is approved.
--   {"carry":[pocket_id…],"add":[pocket_id…],"release":[pocket_id…]}
ALTER TABLE `bank_pledge` ADD COLUMN IF NOT EXISTS `repledge_plan` text DEFAULT NULL AFTER `repledge_type`;
ALTER TABLE `bank_pledge` ADD COLUMN IF NOT EXISTS `closed_at` datetime DEFAULT NULL AFTER `approved_at`;
ALTER TABLE `bank_pledge` ADD COLUMN IF NOT EXISTS `closed_by` varchar(50) DEFAULT NULL AFTER `closed_at`;
ALTER TABLE `bank_pledge` ADD COLUMN IF NOT EXISTS `release_ref` varchar(100) DEFAULT NULL AFTER `closed_by`;

-- Money ledger: which account the cash went to / came from.
ALTER TABLE `bank_pledge_txn` ADD COLUMN IF NOT EXISTS `pay_ledger_code` int(11) DEFAULT NULL AFTER `voucher_number`;

-- Redemption: how the gold comes back and where the leftover gold went.
--   mode: BRANCH (never pocketed) | POCKET (pocket in our custody, no bank)
--         BANK_PARTIAL (bank releases this gold) | BANK_FULL (whole bank loan must be settled)
ALTER TABLE `gold_redemption` ADD COLUMN IF NOT EXISTS `mode` varchar(20) DEFAULT NULL AFTER `gold_ids`;
ALTER TABLE `gold_redemption` ADD COLUMN IF NOT EXISTS `required_amount` decimal(15,2) DEFAULT NULL AFTER `settlement_amount`;
ALTER TABLE `gold_redemption` ADD COLUMN IF NOT EXISTS `paid_amount` decimal(15,2) DEFAULT NULL AFTER `required_amount`;
ALTER TABLE `gold_redemption` ADD COLUMN IF NOT EXISTS `retrieved_by` varchar(50) DEFAULT NULL AFTER `bank_release_at`;
ALTER TABLE `gold_redemption` ADD COLUMN IF NOT EXISTS `retrieved_at` datetime DEFAULT NULL AFTER `retrieved_by`;
ALTER TABLE `gold_redemption` ADD COLUMN IF NOT EXISTS `new_pocket_id` int(11) DEFAULT NULL AFTER `released_at`;
ALTER TABLE `gold_redemption` ADD COLUMN IF NOT EXISTS `redemption_ref` varchar(30) DEFAULT NULL AFTER `redemption_id`;

-- Documents: original file name, type and size for display.
ALTER TABLE `bank_document` ADD COLUMN IF NOT EXISTS `original_name` varchar(200) DEFAULT NULL AFTER `file_path`;
ALTER TABLE `bank_document` ADD COLUMN IF NOT EXISTS `mime_type` varchar(60) DEFAULT NULL AFTER `original_name`;
ALTER TABLE `bank_document` ADD COLUMN IF NOT EXISTS `size_bytes` int(11) DEFAULT NULL AFTER `mime_type`;

-- Documents are evidence: never deleted.
DROP TRIGGER IF EXISTS `trg_bank_document_no_delete`;
CREATE TRIGGER `trg_bank_document_no_delete` BEFORE DELETE ON `bank_document`
FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'bank_document rows cannot be deleted';
