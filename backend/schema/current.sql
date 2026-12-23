-- Structure only. Generated from migrations/FRESH_INSTALL.sql, which is
-- the authoritative definition of a NEW database.
--
-- Refresh from a live database after running any migration:
--   mysqldump -u root -p --no-data goldloan > GLBackend-1807/schema/current.sql
--
-- utils/SqlColumns.test.js and the seed validators read this file.

CREATE TABLE `tenant` (

  `tenant_id` int(6) NOT NULL AUTO_INCREMENT,
  `tenant_code` varchar(50) DEFAULT NULL,
  `tenant_name` varchar(50) NOT NULL,
  `tenant_domain` varchar(255) NOT NULL,
  `tenant_app_name` varchar(100) DEFAULT NULL,
  `tenant_app_logo` varchar(255) DEFAULT NULL,
  `tenant_app_font` varchar(50) DEFAULT NULL,
  `tenant_app_themes` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`tenant_app_themes`)),
  `otp` tinyint(1) DEFAULT 0,
  `otp_type` enum('sms','whatsapp','gmail') DEFAULT 'sms',
  `interest_schemes` text DEFAULT NULL,
  `payment_type` set('EMI','BP','BPM') DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `created_by` varchar(20) DEFAULT 'ADMIN',
  `updated_at` datetime DEFAULT NULL ON UPDATE current_timestamp(),
  `updated_by` varchar(20) DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `timezone` varchar(50) DEFAULT NULL,
  `last_interest_run` date DEFAULT NULL,
  `head_branch` int(11) DEFAULT NULL,
  PRIMARY KEY (`tenant_id`),
  UNIQUE KEY `tenant_code` (`tenant_code`),
  KEY `idx_tenant_code` (`tenant_code`)
)ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

CREATE TABLE `branch` (

  `branch_id` int(6) NOT NULL AUTO_INCREMENT,
  `tenant_id` int(6) NOT NULL,
  `branch_name` varchar(100) NOT NULL,
  `branch_code` varchar(50) NOT NULL,
  `address` varchar(300) NOT NULL,
  `city` varchar(100) NOT NULL,
  `state` varchar(100) NOT NULL,
  `pincode` varchar(10) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `created_by` varchar(20) NOT NULL DEFAULT 'ADMIN',
  `email` varchar(255) DEFAULT NULL,
  `phone` varchar(15) DEFAULT NULL,
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `updated_by` varchar(20) DEFAULT NULL,
  PRIMARY KEY (`branch_id`),
  UNIQUE KEY `branch_code` (`branch_code`),
  KEY `tenant_id` (`tenant_id`),
  CONSTRAINT `branch_ibfk_1` FOREIGN KEY (`tenant_id`) REFERENCES `tenant` (`tenant_id`) ON DELETE CASCADE
)ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

CREATE TABLE `user` (

  `user_id` int(7) NOT NULL AUTO_INCREMENT,
  `tenant_id` int(6) DEFAULT 0,
  `first_name` varchar(50) DEFAULT NULL,
  `last_name` varchar(50) DEFAULT NULL,
  `auth_subject_id` varchar(50) NOT NULL,
  `username` varchar(50) NOT NULL,
  `email` varchar(255) DEFAULT NULL,
  `phone_number` varchar(15) DEFAULT NULL,
  `password_hash` varchar(100) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `created_by` varchar(20) NOT NULL,
  `updated_by` varchar(20) DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL ON UPDATE current_timestamp(),
  `user_photo` varchar(255) DEFAULT NULL,
  `id_card_photo` varchar(255) DEFAULT NULL,
  `aadhaar_number` varchar(255) DEFAULT NULL,
  `address` varchar(300) DEFAULT NULL,
  `district` varchar(75) DEFAULT NULL,
  `state` varchar(25) DEFAULT NULL,
  `country` varchar(25) DEFAULT NULL,
  `pincode` varchar(10) DEFAULT NULL,
  `last_login` datetime DEFAULT NULL,
  `role` enum('ADMIN','MANAGER','OPERATOR','DEV','APPRAISER','STAFF') NOT NULL,
  `status` enum('A','IA') NOT NULL DEFAULT 'A',
  `city` varchar(30) DEFAULT NULL,
  `failed_attempt_count` int(11) DEFAULT 0,
  `account_locked` tinyint(1) DEFAULT 0,
  `branch_id` int(6) DEFAULT NULL,
  PRIMARY KEY (`user_id`),
  UNIQUE KEY `username` (`username`),
  UNIQUE KEY `auth_subject_id` (`auth_subject_id`),
  KEY `user_ibfk_2` (`branch_id`)
)ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

CREATE TABLE `user_branch` (

  `tenant_id` int(6) NOT NULL,
  `branch_id` int(11) NOT NULL,
  `user_id` int(11) NOT NULL,
  `created_by` varchar(30) NOT NULL DEFAULT 'admin',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `update_by` varchar(30) DEFAULT 'admin',
  `updated_at` timestamp NULL DEFAULT NULL ON UPDATE current_timestamp(),
  KEY `fk_user_branch_user` (`user_id`),
  KEY `fk_user_branch_branch` (`branch_id`),
  CONSTRAINT `fk_user_branch_branch` FOREIGN KEY (`branch_id`) REFERENCES `branch` (`branch_id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `fk_user_branch_user` FOREIGN KEY (`user_id`) REFERENCES `user` (`user_id`) ON DELETE CASCADE ON UPDATE CASCADE,
  /* Added on the fresh install. Without it the same user/branch pair can be
     inserted twice, and every query joining through this table returns
     duplicated rows — a silent double-count, not an error. */
  PRIMARY KEY (`user_id`,`branch_id`)
)ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

CREATE TABLE `customer` (

  `customer_id` int(11) NOT NULL AUTO_INCREMENT,
  `user_id` int(7) NOT NULL,
  `tenant_id` int(6) NOT NULL,
  `branch_id` int(6) NOT NULL,
  `first_name` varchar(50) NOT NULL,
  `last_name` varchar(50) NOT NULL,
  `customer_code` varchar(50) DEFAULT NULL,
  `pincode` varchar(6) NOT NULL,
  `phone_number` varchar(15) NOT NULL,
  `aadhar_card_number` varchar(255) NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `created_by` varchar(20) NOT NULL,
  `country` varchar(25) DEFAULT NULL,
  `email` varchar(255) DEFAULT NULL,
  `state` varchar(25) DEFAULT NULL,
  `district` varchar(75) DEFAULT NULL,
  `customer_photo` varchar(255) DEFAULT NULL,
  `id_card_photo` varchar(255) DEFAULT NULL,
  `address` varchar(300) DEFAULT NULL,
  `date_of_birth` date DEFAULT NULL,
  `alter_phone_number` varchar(15) DEFAULT NULL,
  `id_card_type` varchar(75) DEFAULT NULL,
  `id_card_number` varchar(20) DEFAULT NULL,
  `loan_status` enum('O','C','FP','PC','FC','B') DEFAULT NULL,
  `updated_by` varchar(20) DEFAULT NULL,
  `updated_at` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `kyc_status` enum('PENDING','VERIFIED','REJECTED') DEFAULT 'PENDING',
  `gender` enum('M','F','O') DEFAULT NULL,
  `city` varchar(30) DEFAULT NULL,
  `business_customer_id` int(11) DEFAULT NULL,
  PRIMARY KEY (`customer_id`),
  UNIQUE KEY `uk_customer_tenant_email` (`tenant_id`,`email`),
  UNIQUE KEY `uk_customer_tenant_altphone` (`tenant_id`,`alter_phone_number`),
  UNIQUE KEY `tenant_id_2` (`tenant_id`,`branch_id`,`business_customer_id`),
  KEY `user_id` (`user_id`),
  KEY `tenant_id` (`tenant_id`),
  KEY `branch_id` (`branch_id`),
  CONSTRAINT `customer_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `user` (`user_id`) ON DELETE CASCADE,
  CONSTRAINT `customer_ibfk_2` FOREIGN KEY (`tenant_id`) REFERENCES `tenant` (`tenant_id`) ON DELETE CASCADE,
  CONSTRAINT `customer_ibfk_3` FOREIGN KEY (`branch_id`) REFERENCES `branch` (`branch_id`) ON DELETE CASCADE
)ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

CREATE TABLE `customer_kyc` (

  `kyc_id` bigint(20) NOT NULL AUTO_INCREMENT,
  `customer_id` int(11) NOT NULL,
  `doc_type` enum('AADHAR','PAN','VOTER','DL') NOT NULL DEFAULT 'AADHAR',
  `doc_number` varchar(50) NOT NULL,
  `verified` tinyint(1) DEFAULT 0,
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`kyc_id`),
  KEY `fk_customer_kyc_customer` (`customer_id`),
  CONSTRAINT `fk_customer_kyc_customer` FOREIGN KEY (`customer_id`) REFERENCES `customer` (`customer_id`) ON DELETE CASCADE
)ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

CREATE TABLE `gold` (

  `gold_id` int(11) NOT NULL AUTO_INCREMENT,
  `gold_name` varchar(100) DEFAULT NULL,
  `tenant_id` int(6) NOT NULL,
  `branch_id` int(6) NOT NULL,
  `user_id` int(11) NOT NULL,
  `weight` decimal(10,3) NOT NULL DEFAULT 0.000,
  `gross_weight` decimal(10,3) NOT NULL DEFAULT 0.000,
  `stone_weight` decimal(10,3) NOT NULL DEFAULT 0.000,
  `slack` decimal(10,3) DEFAULT 0.000,
  `percentage_deduction` decimal(5,2) DEFAULT NULL,
  `quantity` smallint(2) NOT NULL DEFAULT 0,
  `purity` decimal(5,2) NOT NULL,
  `referred_by` varchar(50) NOT NULL,
  `gold_image` text DEFAULT NULL,
  `gold_rate` decimal(10,2) NOT NULL,
  `bank_gold_rate` decimal(10,2) NOT NULL,
  `appraised_value` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `created_by` varchar(20) NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `gold_type` varchar(100) DEFAULT NULL,
  `hallmark` varchar(10) DEFAULT NULL,
  `comments` varchar(300) DEFAULT NULL,
  `updated_by` varchar(20) DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL ON UPDATE current_timestamp(),
  `customer_id` int(11) DEFAULT NULL,
  PRIMARY KEY (`gold_id`),
  KEY `tenant_id` (`tenant_id`),
  KEY `branch_id` (`branch_id`),
  KEY `user_id` (`user_id`),
  KEY `idx_gold_customer` (`customer_id`),
  CONSTRAINT `fk_gold_customer` FOREIGN KEY (`customer_id`) REFERENCES `customer` (`customer_id`) ON DELETE CASCADE,
  CONSTRAINT `gold_ibfk_1` FOREIGN KEY (`tenant_id`) REFERENCES `tenant` (`tenant_id`) ON DELETE CASCADE,
  CONSTRAINT `gold_ibfk_2` FOREIGN KEY (`branch_id`) REFERENCES `branch` (`branch_id`) ON DELETE CASCADE,
  CONSTRAINT `gold_ibfk_3` FOREIGN KEY (`user_id`) REFERENCES `user` (`user_id`) ON DELETE CASCADE
)ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

CREATE TABLE `loan` (

  `loan_id` int(11) NOT NULL AUTO_INCREMENT,
  `tenant_id` int(6) NOT NULL,
  `branch_id` int(6) NOT NULL,
  `user_id` int(11) NOT NULL,
  `customer_id` int(11) NOT NULL,
  `payment_type` enum('E','BP','BPM') NOT NULL DEFAULT 'E',
  `nominee_name` varchar(50) DEFAULT NULL,
  `nominee_relation` varchar(50) DEFAULT NULL,
  `nominee_aadhar` varchar(255) DEFAULT NULL,
  `referral_by` varchar(50) DEFAULT NULL,
  `referral_from` varchar(100) DEFAULT NULL,
  `appraised_value` DECIMAL(15,2) DEFAULT 0.00,
  `gold_rate` decimal(10,2) DEFAULT NULL,
  `loan_amount` decimal(15,2) DEFAULT NULL,
  `principle_payamount` decimal(15,2) DEFAULT 0.00,
  `actual_loan_amount` decimal(15,2) DEFAULT 0.00,
  `loan_tenure` smallint(6) DEFAULT NULL,
  `interest_calculation_period` enum('D','M','Y') DEFAULT 'M',
  `appraiser_fee` DECIMAL(15,2) DEFAULT 0.00,
  `interest_rate` decimal(5,2) DEFAULT NULL,
  `scheme_details` text DEFAULT NULL,
  `document_charges` DECIMAL(15,2) DEFAULT 0.00,
  `monthly_due` DECIMAL(15,2) DEFAULT 0.00,
  `customize_fine` DECIMAL(15,2) DEFAULT 0.00,
  `loan_date` date DEFAULT NULL,
  `last_paid_date` date DEFAULT NULL,
  `next_due_date` date DEFAULT NULL,
  `current_month_number` int(3) DEFAULT 1,
  `no_of_due` int(3) unsigned DEFAULT NULL,
  `packet_number_code` varchar(30) DEFAULT NULL,
  `created_by` varchar(20) NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_by` varchar(20) DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL ON UPDATE current_timestamp(),
   `deleted_at` datetime DEFAULT NULL,
   `deleted_by` varchar(64) DEFAULT NULL,
  `loan_status` enum('P','A','RN','C','O','R','DEL') NOT NULL DEFAULT 'P',
  `approved_at` datetime DEFAULT NULL,
  `approved_by` varchar(50) DEFAULT NULL,
  `business_loan_id` int(11) DEFAULT NULL,
  PRIMARY KEY (`loan_id`),
  UNIQUE KEY `uk_loan_business_id` (`tenant_id`,`branch_id`,`business_loan_id`),
  UNIQUE KEY `uk_loan_packet_code` (`tenant_id`,`packet_number_code`),
  KEY `tenant_id` (`tenant_id`),
  KEY `branch_id` (`branch_id`),
  KEY `user_id` (`user_id`),
  KEY `customer_id` (`customer_id`),
  KEY `idx_loan_approved` (`approved_at`),
  KEY `idx_loan_status` (`loan_status`),
  CONSTRAINT `loan_ibfk_1` FOREIGN KEY (`tenant_id`) REFERENCES `tenant` (`tenant_id`) ON DELETE CASCADE,
  CONSTRAINT `loan_ibfk_2` FOREIGN KEY (`branch_id`) REFERENCES `branch` (`branch_id`) ON DELETE CASCADE,
  KEY `idx_loan_next_due` (`tenant_id`,`branch_id`,`next_due_date`),
  KEY `idx_loan_date` (`tenant_id`,`branch_id`,`loan_date`),
  CONSTRAINT `loan_ibfk_3` FOREIGN KEY (`user_id`) REFERENCES `user` (`user_id`) ON DELETE RESTRICT,
  CONSTRAINT `loan_ibfk_4` FOREIGN KEY (`customer_id`) REFERENCES `customer` (`customer_id`) ON DELETE CASCADE
)ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

CREATE TABLE `loan_gold` (

  `loan_id` int(11) NOT NULL,
  `gold_id` int(11) NOT NULL,
  PRIMARY KEY (`loan_id`,`gold_id`),
  KEY `gold_id` (`gold_id`),
  CONSTRAINT `loan_gold_ibfk_1` FOREIGN KEY (`loan_id`) REFERENCES `loan` (`loan_id`) ON DELETE CASCADE,
  CONSTRAINT `loan_gold_ibfk_2` FOREIGN KEY (`gold_id`) REFERENCES `gold` (`gold_id`) ON DELETE CASCADE
)ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

CREATE TABLE `loan_status_history` (

  `history_id` bigint(20) NOT NULL AUTO_INCREMENT,
  `loan_id` int(11) NOT NULL,
  `old_status` varchar(20) DEFAULT NULL,
  `new_status` varchar(20) DEFAULT NULL,
  `changed_by` varchar(50) DEFAULT NULL,
  `changed_at` datetime DEFAULT current_timestamp(),
  `remarks` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`history_id`),
  KEY `fk_loan_status_history` (`loan_id`),
  CONSTRAINT `fk_loan_status_history` FOREIGN KEY (`loan_id`) REFERENCES `loan` (`loan_id`) ON DELETE CASCADE
)ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

CREATE TABLE `payment` (

  `payment_id` int(11) NOT NULL AUTO_INCREMENT,
  `tenant_id` int(6) NOT NULL,
  `branch_id` int(6) NOT NULL,
  `user_id` int(11) NOT NULL,
  `loan_id` int(11) NOT NULL,
  `dues` tinyint(4) NOT NULL,
  `monthly_due` decimal(15,2) DEFAULT NULL,
  `due_amount` decimal(15,2) DEFAULT NULL,
  `od_amount` decimal(15,2) DEFAULT NULL,
  `other_amount` decimal(15,2) DEFAULT NULL,
  `total` decimal(15,2) DEFAULT NULL,
  `principle_payamount` decimal(15,2) DEFAULT NULL,
  `receipt_date` date NOT NULL,
  `collection_date` date NOT NULL,
  `payment_mode` varchar(20) DEFAULT NULL,
  `payment_status` enum('P','C') NOT NULL DEFAULT 'P',
  `payment_type` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`payment_type`)),
  `created_by` varchar(20) NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_by` varchar(20) DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL ON UPDATE current_timestamp(),
  `receipt_number` varchar(30) DEFAULT NULL,
  PRIMARY KEY (`payment_id`),
  UNIQUE KEY `uk_tenant_branch_receipt` (`tenant_id`,`branch_id`,`receipt_number`),
  KEY `tenant_id` (`tenant_id`),
  KEY `branch_id` (`branch_id`),
  KEY `user_id` (`user_id`),
  KEY `loan_id` (`loan_id`),
  KEY `idx_payment_receipt` (`receipt_number`),
  CONSTRAINT `payment_ibfk_1` FOREIGN KEY (`tenant_id`) REFERENCES `tenant` (`tenant_id`) ON DELETE CASCADE,
  CONSTRAINT `payment_ibfk_2` FOREIGN KEY (`branch_id`) REFERENCES `branch` (`branch_id`) ON DELETE CASCADE,
  CONSTRAINT `payment_ibfk_3` FOREIGN KEY (`user_id`) REFERENCES `user` (`user_id`) ON DELETE CASCADE,
  CONSTRAINT `payment_ibfk_4` FOREIGN KEY (`loan_id`) REFERENCES `loan` (`loan_id`) ON DELETE CASCADE,
  KEY `idx_payment_collection` (`tenant_id`,`branch_id`,`collection_date`)
)ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

CREATE TABLE `renewal` (

  `renewal_id` int(11) NOT NULL AUTO_INCREMENT,
  `tenant_id` int(6) NOT NULL,
  `branch_id` int(6) NOT NULL,
  `user_id` int(11) NOT NULL,
  `old_loan_id` int(11) DEFAULT NULL,
  `new_loan_id` int(11) DEFAULT NULL,
  `renewal_date` date DEFAULT NULL,
  `previous_date` date DEFAULT NULL,
  `renewed_amount` DECIMAL(15,2) DEFAULT 0.00,
  `renewal_tenure` int(11) DEFAULT NULL COMMENT 'Renewal tenure. Renamed from renewal_tenture in migration 003.',
  `renewal_fee` DECIMAL(15,2) DEFAULT 0.00,
  `renewal_interest_rate` decimal(5,2) DEFAULT NULL,
  `approved_by` varchar(50) DEFAULT NULL,
  `status` enum('P','A','OD') DEFAULT NULL,
  `created_by` varchar(30) NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_by` varchar(30) DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL ON UPDATE current_timestamp(),
  PRIMARY KEY (`renewal_id`),
  KEY `tenant_id` (`tenant_id`),
  KEY `branch_id` (`branch_id`),
  KEY `user_id` (`user_id`),
  KEY `loan_id` (`old_loan_id`) USING BTREE,
  KEY `new_loan_id` (`new_loan_id`),
  CONSTRAINT `renewal_ibfk_1` FOREIGN KEY (`tenant_id`) REFERENCES `tenant` (`tenant_id`) ON DELETE CASCADE,
  CONSTRAINT `renewal_ibfk_2` FOREIGN KEY (`branch_id`) REFERENCES `branch` (`branch_id`) ON DELETE CASCADE,
  CONSTRAINT `renewal_ibfk_3` FOREIGN KEY (`user_id`) REFERENCES `user` (`user_id`) ON DELETE CASCADE,
  CONSTRAINT `renewal_ibfk_4` FOREIGN KEY (`old_loan_id`) REFERENCES `loan` (`loan_id`) ON DELETE CASCADE,
  CONSTRAINT `renewal_ibfk_5` FOREIGN KEY (`new_loan_id`) REFERENCES `loan` (`loan_id`) ON DELETE CASCADE
)ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

CREATE TABLE `document` (

  `document_id` int(11) NOT NULL AUTO_INCREMENT,
  `tenant_id` int(6) NOT NULL,
  `branch_id` int(6) NOT NULL,
  `user_id` int(11) NOT NULL,
  `loan_id` int(11) NOT NULL,
  `document_file` varchar(255) NOT NULL DEFAULT '',
  `created_by` varchar(20) NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_by` varchar(20) DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL ON UPDATE current_timestamp(),
  PRIMARY KEY (`document_id`),
  KEY `tenant_id` (`tenant_id`),
  KEY `branch_id` (`branch_id`),
  KEY `user_id` (`user_id`),
  KEY `loan_id` (`loan_id`),
  CONSTRAINT `document_ibfk_1` FOREIGN KEY (`tenant_id`) REFERENCES `tenant` (`tenant_id`) ON DELETE CASCADE,
  CONSTRAINT `document_ibfk_2` FOREIGN KEY (`branch_id`) REFERENCES `branch` (`branch_id`) ON DELETE CASCADE,
  CONSTRAINT `document_ibfk_3` FOREIGN KEY (`user_id`) REFERENCES `user` (`user_id`) ON DELETE CASCADE,
  CONSTRAINT `document_ibfk_4` FOREIGN KEY (`loan_id`) REFERENCES `loan` (`loan_id`) ON DELETE CASCADE
)ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

CREATE TABLE `group_details` (

  `groupcode` int(11) NOT NULL AUTO_INCREMENT,
  `tenant_id` int(11) NOT NULL DEFAULT 0,
  `group_name` varchar(50) DEFAULT NULL,
  `nature_of_group` varchar(50) DEFAULT NULL,
  `primary_group` varchar(50) DEFAULT NULL,
  `created_by` varchar(30) NOT NULL,
  `updated_by` varchar(30) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT NULL ON UPDATE current_timestamp(),
  PRIMARY KEY (`groupcode`)
)ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

CREATE TABLE `ledger_details` (

  `ledgercode` int(11) NOT NULL AUTO_INCREMENT,
  `tenant_id` int(11) NOT NULL DEFAULT 0,
  `ledger_name` varchar(50) DEFAULT NULL,
  `groupcode` int(11) DEFAULT NULL,
  `created_by` varchar(30) NOT NULL,
  `updated_by` varchar(30) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT NULL ON UPDATE current_timestamp(),
  PRIMARY KEY (`ledgercode`),
  KEY `idx_groupcode` (`groupcode`),
  CONSTRAINT `fk_ledger_group` FOREIGN KEY (`groupcode`) REFERENCES `group_details` (`groupcode`) ON DELETE CASCADE
)ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

CREATE TABLE `voucher_types` (

  `voucher_type_code` int(11) NOT NULL AUTO_INCREMENT,
  `tenant_id` int(11) NOT NULL DEFAULT 0,
  `voucher_type` varchar(50) DEFAULT NULL,
  `voucher_number` int(11) DEFAULT NULL,
  `created_by` varchar(30) NOT NULL,
  `updated_by` varchar(30) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT NULL ON UPDATE current_timestamp(),
  PRIMARY KEY (`voucher_type_code`) USING BTREE
)ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

CREATE TABLE `voucher_entry` (

  `sno` int(11) NOT NULL AUTO_INCREMENT,
  `tenant_id` int(11) NOT NULL DEFAULT 0,
  `branch_id` int(11) NOT NULL DEFAULT 0,
  `voucher_number` int(11) NOT NULL,
  `voucher_type_code` int(11) NOT NULL,
  `voucher_type` varchar(50) DEFAULT NULL,
  `voucher_date` date DEFAULT NULL,
  `particular` varchar(200) DEFAULT NULL,
  `amount` decimal(15,2) NOT NULL,
  `cr_dr` varchar(2) DEFAULT NULL,
  `transaction_type` varchar(50) DEFAULT NULL,
  `transaction_date` date DEFAULT NULL,
  `reference_details` varchar(200) DEFAULT NULL,
  `bank_name` varchar(100) DEFAULT NULL,
  `narration` varchar(300) DEFAULT NULL,
  `ledger_code` int(11) NOT NULL,
  `bill_no` int(11) DEFAULT NULL,
  `created_by` varchar(30) NOT NULL,
  `updated_by` varchar(30) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT NULL ON UPDATE current_timestamp(),
  `source_type` varchar(20) DEFAULT NULL,
  `source_id` int(11) DEFAULT NULL,
  PRIMARY KEY (`sno`),
  KEY `idx_ledgercode` (`ledger_code`),
  KEY `idx_voucher_no` (`voucher_number`) USING BTREE,
  KEY `fk_voucher_tenant_id` (`tenant_id`),
  KEY `fk_voucher_branch_id` (`branch_id`)
)ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

CREATE TABLE `statustype` (

  `status_type_id` int(11) NOT NULL AUTO_INCREMENT,
  `tenant_id` int(6) NOT NULL DEFAULT 1,
  `status_type` varchar(50) NOT NULL,
  `created_by` varchar(20) NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_by` varchar(20) DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL ON UPDATE current_timestamp(),
  PRIMARY KEY (`status_type_id`),
  UNIQUE KEY `status_type` (`status_type`),
  UNIQUE KEY `uk_statustype_tenant` (`tenant_id`,`status_type`)
)ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

CREATE TABLE `statustypesub` (

  `status_type_sub_id` int(11) NOT NULL AUTO_INCREMENT,
  `tenant_id` int(6) NOT NULL,
  `status_type_id` int(11) NOT NULL,
  `status_type_sub` varchar(50) NOT NULL,
  `status_type_sub_ref` varchar(50) NOT NULL,
  `created_by` varchar(20) NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_by` varchar(20) DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL ON UPDATE current_timestamp(),
  PRIMARY KEY (`status_type_sub_id`),
  KEY `status_type_id` (`status_type_id`),
  CONSTRAINT `statustypesub_ibfk_1` FOREIGN KEY (`status_type_id`) REFERENCES `statustype` (`status_type_id`) ON DELETE CASCADE
)ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

CREATE TABLE `audit_log` (

  `audit_id` bigint(20) NOT NULL AUTO_INCREMENT,
  `table_name` varchar(50) NOT NULL,
  `record_id` int(11) NOT NULL,
  `action` varchar(20) NOT NULL,
  `old_data` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`old_data`)),
  `new_data` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`new_data`)),
  `changed_by` varchar(20) DEFAULT NULL,
  `changed_at` datetime NOT NULL DEFAULT current_timestamp(),
  `ip_address` varchar(45) DEFAULT NULL,
  `remarks` varchar(500) DEFAULT NULL,
  `user_agent` text DEFAULT NULL,
  `session_id` char(36) DEFAULT NULL,
  PRIMARY KEY (`audit_id`),
  KEY `idx_record` (`table_name`,`record_id`),
  KEY `idx_changed_at` (`changed_at`)
)ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

CREATE TABLE `login_history` (

  `log_id` int(11) NOT NULL AUTO_INCREMENT,
  `tenant_id` int(11) NOT NULL,
  `branch_id` int(11) DEFAULT NULL,
  `user_id` int(11) NOT NULL,
  `session_id` char(36) NOT NULL,
  `login_time` datetime NOT NULL,
  `logout_time` datetime DEFAULT NULL,
  `ip_address` varchar(45) DEFAULT NULL,
  `device_info` text DEFAULT NULL,
  `browser_info` text DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`log_id`),
  UNIQUE KEY `session_id` (`session_id`)
)ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

CREATE TABLE `user_activity` (

  `user_activity_id` int(11) NOT NULL AUTO_INCREMENT,
  `user_id` int(11) NOT NULL DEFAULT 0,
  `ip_address` varchar(45) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci NOT NULL,
  `browser` text CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci NOT NULL,
  `device` text CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci NOT NULL,
  `login_time` datetime NOT NULL DEFAULT current_timestamp(),
  `logout_time` datetime DEFAULT NULL,
  `duration` int(11) DEFAULT NULL,
  `created_at` datetime DEFAULT current_timestamp(),
  `session_id` char(36) DEFAULT NULL,
  `login_status` varchar(20) DEFAULT 'success',
  `session_source` varchar(20) DEFAULT 'web',
  `country` varchar(100) DEFAULT NULL,
  `state` varchar(100) DEFAULT NULL,
  `city` varchar(100) DEFAULT NULL,
  `isp_provider` varchar(255) DEFAULT NULL,
  `network_type` varchar(50) DEFAULT NULL,
  `failed_attempt_count` int(11) DEFAULT 0,
  `two_factor_used` enum('Yes','No') DEFAULT 'No',
  `password_changed_recently` tinyint(1) DEFAULT 0,
  `suspicious_flag` enum('Yes','No') DEFAULT 'No',
  `api_calls_count` int(11) DEFAULT 0,
  `logout_reason` varchar(20) DEFAULT NULL,
  `last_activity_time` datetime DEFAULT NULL,
  `last_api_path` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`user_activity_id`) USING BTREE,
  KEY `idx_user_id` (`user_id`),
  CONSTRAINT `fk_user_activity_user` FOREIGN KEY (`user_id`) REFERENCES `user` (`user_id`) ON DELETE CASCADE
)ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

CREATE TABLE `sequence_counter` (

  `scope` varchar(32) NOT NULL COMMENT 'loan | receipt | ...',
  `tenant_id` int(11) NOT NULL DEFAULT 0,
  `branch_id` int(11) NOT NULL DEFAULT 0,
  `next_value` bigint(20) NOT NULL DEFAULT 1,
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`scope`,`tenant_id`,`branch_id`)
)ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci COMMENT='Atomic counters. Incremented via LAST_INSERT_ID() — see utils/Sequence.js';

-- --------------------------------------------------------
-- Table structure for `interest_rate_period`  (#57 — per-period interest rates)
-- --------------------------------------------------------
CREATE TABLE IF NOT EXISTS `interest_rate_period` (
  `id` bigint(20) NOT NULL AUTO_INCREMENT,
  `loan_id` int(11) NOT NULL,
  `tenant_id` int(11) NOT NULL,
  `branch_id` int(11) NOT NULL,
  `interest_rate` decimal(5,2) NOT NULL,
  `effective_from` date NOT NULL,
  `effective_to` date DEFAULT NULL,
  `reason` varchar(64) DEFAULT NULL,
  `created_by` varchar(64) DEFAULT 'SYSTEM',
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `ix_irp_loan` (`loan_id`,`effective_from`),
  KEY `ix_irp_tenant` (`tenant_id`,`branch_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci COMMENT='Per-period interest rates (#57)';
