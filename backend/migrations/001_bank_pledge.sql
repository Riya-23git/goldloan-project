-- ============================================================================
-- 001_bank_pledge.sql — Bank pledge, pocket and gold traceability module
-- ============================================================================
-- Adds 9 tables. Changes NO existing table or column, so current loans,
-- payments, interest and accounts behave exactly as before.
--
-- Chain held by foreign keys:
--   customer → gold → loan (packet) → bank_pocket_item → bank_pocket
--            → bank_pledge_pocket → bank_pledge → bank
--
-- Integrity rules enforced by the DATABASE (not only the code):
--   * a gold item can be in only ONE active pocket        (uk_bpi_active_gold)
--   * a pocket can be under only ONE active bank pledge   (uk_bpp_active_pocket)
--   * customer / gold / loan rows inside a pocket cannot be deleted (RESTRICT)
--   * bank_pledge_txn and custody_movement are insert-only (triggers)
--
-- Run with:  node migrations/run.js
-- ============================================================================

CREATE TABLE IF NOT EXISTS `bank` (
  `bank_id` int(11) NOT NULL AUTO_INCREMENT,
  `tenant_id` int(6) NOT NULL,
  `branch_id` int(6) DEFAULT NULL,
  `bank_name` varchar(100) NOT NULL,
  `bank_branch` varchar(100) NOT NULL DEFAULT '',
  `ifsc` varchar(20) DEFAULT NULL,
  `contact_person` varchar(100) DEFAULT NULL,
  `contact_phone` varchar(20) DEFAULT NULL,
  `allows_pooled_collateral` tinyint(1) NOT NULL DEFAULT 0,
  `approval_ref` varchar(100) DEFAULT NULL,
  `approval_date` date DEFAULT NULL,
  `allows_partial_release` tinyint(1) NOT NULL DEFAULT 0,
  `default_interest_rate` decimal(5,2) DEFAULT NULL,
  `interest_method` enum('D','M') NOT NULL DEFAULT 'D',
  `status` enum('A','I') NOT NULL DEFAULT 'A',
  `created_by` varchar(50) NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_by` varchar(50) DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL ON UPDATE current_timestamp(),
  PRIMARY KEY (`bank_id`),
  UNIQUE KEY `uk_bank_name_branch` (`tenant_id`,`bank_name`,`bank_branch`),
  CONSTRAINT `fk_bank_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenant` (`tenant_id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

CREATE TABLE IF NOT EXISTS `bank_pocket` (
  `pocket_id` int(11) NOT NULL AUTO_INCREMENT,
  `tenant_id` int(6) NOT NULL,
  `branch_id` int(6) NOT NULL,
  `pocket_number` varchar(30) NOT NULL,
  `revision` smallint(6) NOT NULL DEFAULT 0,
  `parent_pocket_id` int(11) DEFAULT NULL,
  `seal_number` varchar(50) DEFAULT NULL,
  `photo` varchar(255) DEFAULT NULL,
  `location` varchar(100) NOT NULL DEFAULT 'BRANCH',
  `custodian` varchar(50) DEFAULT NULL,
  `status` enum('DRAFT','SEALED','IN_VAULT','DISPATCHED','AT_BANK','RELEASED_BY_BANK','RETRIEVED','REPLEDGED','CLOSED','SUPERSEDED') NOT NULL DEFAULT 'DRAFT',
  `total_items` int(11) NOT NULL DEFAULT 0,
  `total_customers` int(11) NOT NULL DEFAULT 0,
  `gross_weight` decimal(12,3) NOT NULL DEFAULT 0.000,
  `stone_weight` decimal(12,3) NOT NULL DEFAULT 0.000,
  `net_weight` decimal(12,3) NOT NULL DEFAULT 0.000,
  `appraised_value` decimal(15,2) NOT NULL DEFAULT 0.00,
  `remarks` varchar(300) DEFAULT NULL,
  `created_by` varchar(50) NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `verified_by` varchar(50) DEFAULT NULL,
  `verified_at` datetime DEFAULT NULL,
  `updated_by` varchar(50) DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL ON UPDATE current_timestamp(),
  PRIMARY KEY (`pocket_id`),
  UNIQUE KEY `uk_pocket_number_rev` (`tenant_id`,`pocket_number`,`revision`),
  KEY `idx_pocket_status` (`tenant_id`,`status`),
  KEY `idx_pocket_seal` (`seal_number`),
  CONSTRAINT `fk_pocket_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenant` (`tenant_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_pocket_branch` FOREIGN KEY (`branch_id`) REFERENCES `branch` (`branch_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_pocket_parent` FOREIGN KEY (`parent_pocket_id`) REFERENCES `bank_pocket` (`pocket_id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

CREATE TABLE IF NOT EXISTS `bank_pocket_item` (
  `pocket_item_id` int(11) NOT NULL AUTO_INCREMENT,
  `tenant_id` int(6) NOT NULL,
  `branch_id` int(6) NOT NULL,
  `pocket_id` int(11) NOT NULL,
  `gold_id` int(11) NOT NULL,
  `loan_id` int(11) NOT NULL,
  `customer_id` int(11) NOT NULL,
  `gross_weight` decimal(10,3) NOT NULL DEFAULT 0.000,
  `stone_weight` decimal(10,3) NOT NULL DEFAULT 0.000,
  `net_weight` decimal(10,3) NOT NULL DEFAULT 0.000,
  `purity` decimal(5,2) DEFAULT NULL,
  `appraised_value` decimal(15,2) NOT NULL DEFAULT 0.00,
  `added_by` varchar(50) NOT NULL,
  `added_at` datetime NOT NULL DEFAULT current_timestamp(),
  `removed_by` varchar(50) DEFAULT NULL,
  `removed_at` datetime DEFAULT NULL,
  `removal_reason` varchar(200) DEFAULT NULL,
  -- NULL once removed, so the unique key only covers ACTIVE rows.
  `active_gold_id` int(11) GENERATED ALWAYS AS (if(`removed_at` is null, `gold_id`, NULL)) STORED,
  PRIMARY KEY (`pocket_item_id`),
  UNIQUE KEY `uk_bpi_active_gold` (`active_gold_id`),
  KEY `idx_bpi_pocket` (`pocket_id`),
  KEY `idx_bpi_gold` (`gold_id`),
  KEY `idx_bpi_loan` (`loan_id`),
  KEY `idx_bpi_customer` (`customer_id`),
  CONSTRAINT `fk_bpi_pocket` FOREIGN KEY (`pocket_id`) REFERENCES `bank_pocket` (`pocket_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_bpi_gold` FOREIGN KEY (`gold_id`) REFERENCES `gold` (`gold_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_bpi_loan` FOREIGN KEY (`loan_id`) REFERENCES `loan` (`loan_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_bpi_customer` FOREIGN KEY (`customer_id`) REFERENCES `customer` (`customer_id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

CREATE TABLE IF NOT EXISTS `bank_pledge` (
  `pledge_id` int(11) NOT NULL AUTO_INCREMENT,
  `tenant_id` int(6) NOT NULL,
  `branch_id` int(6) NOT NULL,
  `bank_id` int(11) NOT NULL,
  `pledge_ref` varchar(30) NOT NULL,
  `borrower_name` varchar(100) NOT NULL,
  `bank_loan_number` varchar(50) NOT NULL,
  `bank_pocket_number` varchar(50) DEFAULT NULL,
  `pledge_date` date NOT NULL,
  `maturity_date` date DEFAULT NULL,
  `principal` decimal(15,2) NOT NULL DEFAULT 0.00,
  `disbursed_amount` decimal(15,2) NOT NULL DEFAULT 0.00,
  `interest_rate` decimal(5,2) NOT NULL DEFAULT 0.00,
  `interest_method` enum('D','M') NOT NULL DEFAULT 'D',
  `processing_charges` decimal(15,2) NOT NULL DEFAULT 0.00,
  `bank_valuation` decimal(15,2) DEFAULT NULL,
  `accepted_weight` decimal(12,3) DEFAULT NULL,
  `accepted_purity` decimal(5,2) DEFAULT NULL,
  `cost_allocation` enum('NET_WEIGHT','LOAN_AMOUNT','EQUAL') NOT NULL DEFAULT 'NET_WEIGHT',
  `status` enum('DRAFT','ACTIVE','PART_RELEASED','CLOSED','RENEWED','CANCELLED') NOT NULL DEFAULT 'DRAFT',
  `previous_pledge_id` int(11) DEFAULT NULL,
  `repledge_type` enum('A','B','C') DEFAULT NULL,
  `responsible_user` varchar(50) DEFAULT NULL,
  `remarks` varchar(300) DEFAULT NULL,
  `created_by` varchar(50) NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `approved_by` varchar(50) DEFAULT NULL,
  `approved_at` datetime DEFAULT NULL,
  `updated_by` varchar(50) DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL ON UPDATE current_timestamp(),
  PRIMARY KEY (`pledge_id`),
  UNIQUE KEY `uk_pledge_ref` (`tenant_id`,`pledge_ref`),
  UNIQUE KEY `uk_pledge_bank_loan` (`tenant_id`,`bank_id`,`bank_loan_number`),
  KEY `idx_pledge_status` (`tenant_id`,`status`),
  KEY `idx_pledge_bank_pocket` (`bank_pocket_number`),
  KEY `idx_pledge_maturity` (`tenant_id`,`maturity_date`),
  CONSTRAINT `fk_pledge_tenant` FOREIGN KEY (`tenant_id`) REFERENCES `tenant` (`tenant_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_pledge_bank` FOREIGN KEY (`bank_id`) REFERENCES `bank` (`bank_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_pledge_previous` FOREIGN KEY (`previous_pledge_id`) REFERENCES `bank_pledge` (`pledge_id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

CREATE TABLE IF NOT EXISTS `bank_pledge_pocket` (
  `link_id` int(11) NOT NULL AUTO_INCREMENT,
  `tenant_id` int(6) NOT NULL,
  `branch_id` int(6) NOT NULL,
  `pledge_id` int(11) NOT NULL,
  `pocket_id` int(11) NOT NULL,
  `linked_by` varchar(50) NOT NULL,
  `linked_at` datetime NOT NULL DEFAULT current_timestamp(),
  `released_by` varchar(50) DEFAULT NULL,
  `released_at` datetime DEFAULT NULL,
  `active_pocket_id` int(11) GENERATED ALWAYS AS (if(`released_at` is null, `pocket_id`, NULL)) STORED,
  PRIMARY KEY (`link_id`),
  UNIQUE KEY `uk_bpp_active_pocket` (`active_pocket_id`),
  KEY `idx_bpp_pledge` (`pledge_id`),
  KEY `idx_bpp_pocket` (`pocket_id`),
  CONSTRAINT `fk_bpp_pledge` FOREIGN KEY (`pledge_id`) REFERENCES `bank_pledge` (`pledge_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_bpp_pocket` FOREIGN KEY (`pocket_id`) REFERENCES `bank_pocket` (`pocket_id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

CREATE TABLE IF NOT EXISTS `bank_pledge_txn` (
  `txn_id` int(11) NOT NULL AUTO_INCREMENT,
  `tenant_id` int(6) NOT NULL,
  `branch_id` int(6) NOT NULL,
  `pledge_id` int(11) NOT NULL,
  `txn_type` enum('DISBURSAL','INTEREST','PENAL','CHARGE','PRINCIPAL_PAID','INTEREST_PAID','CHARGE_PAID','SETTLEMENT','REVERSAL') NOT NULL,
  `amount` decimal(15,2) NOT NULL,
  `txn_date` date NOT NULL,
  `reference` varchar(100) DEFAULT NULL,
  `voucher_number` int(11) DEFAULT NULL,
  `reverses_txn_id` int(11) DEFAULT NULL,
  `remarks` varchar(300) DEFAULT NULL,
  `created_by` varchar(50) NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`txn_id`),
  KEY `idx_txn_pledge` (`pledge_id`,`txn_date`),
  CONSTRAINT `fk_txn_pledge` FOREIGN KEY (`pledge_id`) REFERENCES `bank_pledge` (`pledge_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_txn_reverses` FOREIGN KEY (`reverses_txn_id`) REFERENCES `bank_pledge_txn` (`txn_id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

CREATE TABLE IF NOT EXISTS `custody_movement` (
  `movement_id` int(11) NOT NULL AUTO_INCREMENT,
  `tenant_id` int(6) NOT NULL,
  `branch_id` int(6) NOT NULL,
  `pocket_id` int(11) NOT NULL,
  `pledge_id` int(11) DEFAULT NULL,
  `movement_type` varchar(30) NOT NULL,
  `from_location` varchar(100) DEFAULT NULL,
  `to_location` varchar(100) DEFAULT NULL,
  `from_status` varchar(30) DEFAULT NULL,
  `to_status` varchar(30) NOT NULL,
  `seal_number` varchar(50) DEFAULT NULL,
  `document_ref` varchar(255) DEFAULT NULL,
  `remarks` varchar(300) DEFAULT NULL,
  `moved_by` varchar(50) NOT NULL,
  `moved_at` datetime NOT NULL DEFAULT current_timestamp(),
  `verification_status` enum('PENDING','VERIFIED','REJECTED') NOT NULL DEFAULT 'PENDING',
  `verified_by` varchar(50) DEFAULT NULL,
  `verified_at` datetime DEFAULT NULL,
  PRIMARY KEY (`movement_id`),
  KEY `idx_move_pocket` (`pocket_id`,`moved_at`),
  KEY `idx_move_pledge` (`pledge_id`),
  CONSTRAINT `fk_move_pocket` FOREIGN KEY (`pocket_id`) REFERENCES `bank_pocket` (`pocket_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_move_pledge` FOREIGN KEY (`pledge_id`) REFERENCES `bank_pledge` (`pledge_id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

CREATE TABLE IF NOT EXISTS `gold_redemption` (
  `redemption_id` int(11) NOT NULL AUTO_INCREMENT,
  `tenant_id` int(6) NOT NULL,
  `branch_id` int(6) NOT NULL,
  `customer_id` int(11) NOT NULL,
  `loan_id` int(11) DEFAULT NULL,
  `pocket_id` int(11) DEFAULT NULL,
  `pledge_id` int(11) DEFAULT NULL,
  `gold_ids` text NOT NULL,
  `step` tinyint(4) NOT NULL DEFAULT 1,
  `settlement_amount` decimal(15,2) DEFAULT NULL,
  `bank_payment_txn_id` int(11) DEFAULT NULL,
  `bank_release_ref` varchar(100) DEFAULT NULL,
  `bank_release_at` datetime DEFAULT NULL,
  `seal_checked_by_1` varchar(50) DEFAULT NULL,
  `seal_checked_by_2` varchar(50) DEFAULT NULL,
  `seal_checked_at` datetime DEFAULT NULL,
  `released_by` varchar(50) DEFAULT NULL,
  `released_at` datetime DEFAULT NULL,
  `status` enum('OPEN','RELEASED','CANCELLED') NOT NULL DEFAULT 'OPEN',
  `remarks` varchar(300) DEFAULT NULL,
  `created_by` varchar(50) NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT NULL ON UPDATE current_timestamp(),
  PRIMARY KEY (`redemption_id`),
  KEY `idx_red_customer` (`customer_id`),
  CONSTRAINT `fk_red_customer` FOREIGN KEY (`customer_id`) REFERENCES `customer` (`customer_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_red_pocket` FOREIGN KEY (`pocket_id`) REFERENCES `bank_pocket` (`pocket_id`) ON DELETE RESTRICT,
  CONSTRAINT `fk_red_pledge` FOREIGN KEY (`pledge_id`) REFERENCES `bank_pledge` (`pledge_id`) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

CREATE TABLE IF NOT EXISTS `bank_document` (
  `bank_document_id` int(11) NOT NULL AUTO_INCREMENT,
  `tenant_id` int(6) NOT NULL,
  `branch_id` int(6) NOT NULL,
  `entity_type` enum('BANK','POCKET','PLEDGE','MOVEMENT','REDEMPTION') NOT NULL,
  `entity_id` int(11) NOT NULL,
  `doc_type` varchar(50) NOT NULL,
  `file_path` varchar(255) NOT NULL,
  `uploaded_by` varchar(50) NOT NULL,
  `uploaded_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`bank_document_id`),
  KEY `idx_bdoc_entity` (`entity_type`,`entity_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

-- ── Insert-only money ledger ────────────────────────────────────────────────
DROP TRIGGER IF EXISTS `trg_bank_pledge_txn_no_update`;
CREATE TRIGGER `trg_bank_pledge_txn_no_update` BEFORE UPDATE ON `bank_pledge_txn`
FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'bank_pledge_txn is insert-only: post a REVERSAL instead';

DROP TRIGGER IF EXISTS `trg_bank_pledge_txn_no_delete`;
CREATE TRIGGER `trg_bank_pledge_txn_no_delete` BEFORE DELETE ON `bank_pledge_txn`
FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'bank_pledge_txn is insert-only: post a REVERSAL instead';

-- ── Movements: only the one-time verification may be written later ─────────
DROP TRIGGER IF EXISTS `trg_custody_movement_no_delete`;
CREATE TRIGGER `trg_custody_movement_no_delete` BEFORE DELETE ON `custody_movement`
FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'custody_movement rows cannot be deleted';

DROP TRIGGER IF EXISTS `trg_custody_movement_verify_once`;
CREATE TRIGGER `trg_custody_movement_verify_once` BEFORE UPDATE ON `custody_movement`
FOR EACH ROW
BEGIN
  IF OLD.verification_status <> 'PENDING'
     OR NOT (NEW.pocket_id <=> OLD.pocket_id) OR NOT (NEW.pledge_id <=> OLD.pledge_id)
     OR NOT (NEW.movement_type <=> OLD.movement_type)
     OR NOT (NEW.from_location <=> OLD.from_location) OR NOT (NEW.to_location <=> OLD.to_location)
     OR NOT (NEW.from_status <=> OLD.from_status) OR NOT (NEW.to_status <=> OLD.to_status)
     OR NOT (NEW.seal_number <=> OLD.seal_number) OR NOT (NEW.moved_by <=> OLD.moved_by)
     OR NOT (NEW.moved_at <=> OLD.moved_at) THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'custody_movement is insert-only; only a PENDING row can be verified once';
  END IF;
END;
