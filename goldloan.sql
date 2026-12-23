-- --------------------------------------------------------
-- Host:                         127.0.0.1
-- Server version:               11.7.2-MariaDB - mariadb.org binary distribution
-- Server OS:                    Win64
-- HeidiSQL Version:             12.10.0.7000
-- --------------------------------------------------------

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET NAMES utf8 */;
/*!50503 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;


-- Dumping database structure for goldloan
CREATE DATABASE IF NOT EXISTS `goldloan` /*!40100 DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_uca1400_ai_ci */;
USE `goldloan`;

-- Dumping structure for table goldloan.audit_log
CREATE TABLE IF NOT EXISTS `audit_log` (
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
) ENGINE=InnoDB AUTO_INCREMENT=167 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

-- Dumping data for table goldloan.audit_log: ~50 rows (approximately)
INSERT IGNORE INTO `audit_log` (`audit_id`, `table_name`, `record_id`, `action`, `old_data`, `new_data`, `changed_by`, `changed_at`, `ip_address`, `remarks`, `user_agent`, `session_id`) VALUES
	(109, 'payment', 229, 'DELETE', '{"total": 70.00, "principle_payamount": 1000.00, "due_amount": 70.00, "od_amount": 0.00, "other_amount": 0.00, "monthly_due": 16.00, "payment_status": "P", "payment_mode": "CASH", "receipt_number": "1502", "receipt_date": "2026-07-02", "collection_date": "2026-07-02", "dues": 2, "loan_id": 184}', NULL, 'Admin@1', '2026-07-02 08:11:22', '::1', 'Payment 229 deleted', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36', '58f938f2-f7cb-4c0f-97a6-5f50fae9c0f6'),
	(110, 'voucher_entry', 404, 'DELETE', '{"voucher_type": "RECEIPT", "voucher_number": 2, "voucher_date": "2026-07-02", "particular": "PAYMENT", "amount": 70.00, "cr_dr": "cr", "source_type": "payment_id", "source_id": 229, "ledger_code": 2, "bill_no": null}', NULL, 'SYSTEM', '2026-07-02 08:11:22', '127.0.0.1', 'Deleted - Ref:229', 'SYSTEM', '9dd1b8d9-75ed-11f1-a6d8-a0ad9fcc2cf1'),
	(111, 'voucher_entry', 405, 'DELETE', '{"voucher_type": "RECEIPT", "voucher_number": 2, "voucher_date": "2026-07-02", "particular": "PAYMENT", "amount": 1000.00, "cr_dr": "cr", "source_type": "payment_id", "source_id": 229, "ledger_code": 6, "bill_no": null}', NULL, 'SYSTEM', '2026-07-02 08:11:22', '127.0.0.1', 'Deleted - Ref:229', 'SYSTEM', '9dd1bace-75ed-11f1-a6d8-a0ad9fcc2cf1'),
	(112, 'payment', 231, 'INSERT', NULL, '{"total": 7.00, "principle_payamount": 1000.00, "due_amount": 7.00, "od_amount": 0.00, "other_amount": 0.00, "monthly_due": 16.00, "payment_status": "P", "payment_mode": "CASH", "receipt_number": "1502", "receipt_date": "2026-07-02", "collection_date": "2026-07-02", "dues": 2, "loan_id": 184}', 'Admin@1', '2026-07-02 08:15:44', '::1', 'Payment 184 added', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36', '58f938f2-f7cb-4c0f-97a6-5f50fae9c0f6'),
	(113, 'voucher_entry', 406, 'INSERT', NULL, '{"voucher_type": "PAYMENT", "voucher_number": 2, "voucher_date": "2026-07-02", "particular": "INTEREST", "amount": 7.00, "cr_dr": "cr", "source_type": "payment_id", "source_id": 231, "ledger_code": 2, "bill_no": null}', 'SYSTEM', '2026-07-02 08:15:44', '127.0.0.1', 'Created - Ref:2', 'SYSTEM', '3a15add1-75ee-11f1-a6d8-a0ad9fcc2cf1'),
	(114, 'voucher_entry', 407, 'INSERT', NULL, '{"voucher_type": "PAYMENT", "voucher_number": 2, "voucher_date": "2026-07-02", "particular": "PRINCIPLE", "amount": 1000.00, "cr_dr": "cr", "source_type": "payment_id", "source_id": 231, "ledger_code": 6, "bill_no": null}', 'SYSTEM', '2026-07-02 08:15:44', '127.0.0.1', 'Created - Ref:2', 'SYSTEM', '3a15fe79-75ee-11f1-a6d8-a0ad9fcc2cf1'),
	(115, 'payment', 232, 'INSERT', NULL, '{"total": 4.00, "principle_payamount": 500.00, "due_amount": 4.00, "od_amount": 0.00, "other_amount": 0.00, "monthly_due": 16.00, "payment_status": "P", "payment_mode": "CASH", "receipt_number": "1503", "receipt_date": "2026-07-02", "collection_date": "2026-07-02", "dues": 3, "loan_id": 184}', 'Admin@1', '2026-07-02 08:17:36', '::1', 'Payment 184 added', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36', '58f938f2-f7cb-4c0f-97a6-5f50fae9c0f6'),
	(116, 'voucher_entry', 408, 'INSERT', NULL, '{"voucher_type": "PAYMENT", "voucher_number": 2, "voucher_date": "2026-07-02", "particular": "INTEREST", "amount": 4.00, "cr_dr": "cr", "source_type": "payment_id", "source_id": 232, "ledger_code": 2, "bill_no": null}', 'Admin@1', '2026-07-02 08:17:36', '::1', 'Payment 184 added', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36', '58f938f2-f7cb-4c0f-97a6-5f50fae9c0f6'),
	(117, 'voucher_entry', 409, 'INSERT', NULL, '{"voucher_type": "PAYMENT", "voucher_number": 2, "voucher_date": "2026-07-02", "particular": "PRINCIPLE", "amount": 500.00, "cr_dr": "cr", "source_type": "payment_id", "source_id": 232, "ledger_code": 6, "bill_no": null}', 'Admin@1', '2026-07-02 08:17:36', '::1', 'Payment 184 added', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36', '58f938f2-f7cb-4c0f-97a6-5f50fae9c0f6'),
	(118, 'payment', 232, 'DELETE', '{"total": 4.00, "principle_payamount": 500.00, "due_amount": 4.00, "od_amount": 0.00, "other_amount": 0.00, "monthly_due": 16.00, "payment_status": "P", "payment_mode": "CASH", "receipt_number": "1503", "receipt_date": "2026-07-02", "collection_date": "2026-07-02", "dues": 3, "loan_id": 184}', NULL, 'Admin@1', '2026-07-02 08:17:56', '::1', 'Payment 232 deleted', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36', '58f938f2-f7cb-4c0f-97a6-5f50fae9c0f6'),
	(119, 'voucher_entry', 408, 'DELETE', '{"voucher_type": "PAYMENT", "voucher_number": 2, "voucher_date": "2026-07-02", "particular": "INTEREST", "amount": 4.00, "cr_dr": "cr", "source_type": "payment_id", "source_id": 232, "ledger_code": 2, "bill_no": null}', NULL, 'Admin@1', '2026-07-02 08:17:56', '::1', 'Payment 232 deleted', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36', '58f938f2-f7cb-4c0f-97a6-5f50fae9c0f6'),
	(120, 'voucher_entry', 409, 'DELETE', '{"voucher_type": "PAYMENT", "voucher_number": 2, "voucher_date": "2026-07-02", "particular": "PRINCIPLE", "amount": 500.00, "cr_dr": "cr", "source_type": "payment_id", "source_id": 232, "ledger_code": 6, "bill_no": null}', NULL, 'Admin@1', '2026-07-02 08:17:56', '::1', 'Payment 232 deleted', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36', '58f938f2-f7cb-4c0f-97a6-5f50fae9c0f6'),
	(121, 'payment', 231, 'UPDATE', '{"total": 7.00, "principle_payamount": 1000.00, "due_amount": 7.00, "od_amount": 0.00, "other_amount": 0.00, "monthly_due": 16.00, "payment_status": "P", "payment_mode": "CASH", "receipt_number": "1502", "receipt_date": "2026-07-02", "collection_date": "2026-07-02", "dues": 2}', '{"total": 70.00, "principle_payamount": 1000.00, "due_amount": 70.00, "od_amount": 0.00, "other_amount": 0.00, "monthly_due": 16.00, "payment_status": "P", "payment_mode": "CASH", "receipt_number": "1502", "receipt_date": "2026-07-02", "collection_date": "2026-07-02", "dues": 2}', 'Admin@1', '2026-07-02 08:19:03', '::1', 'Payment 231 updated', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36', '58f938f2-f7cb-4c0f-97a6-5f50fae9c0f6'),
	(122, 'voucher_entry', 406, 'DELETE', '{"voucher_type": "PAYMENT", "voucher_number": 2, "voucher_date": "2026-07-02", "particular": "INTEREST", "amount": 7.00, "cr_dr": "cr", "source_type": "payment_id", "source_id": 231, "ledger_code": 2, "bill_no": null}', NULL, 'Admin@1', '2026-07-02 08:19:03', '::1', 'Payment 231 updated', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36', '58f938f2-f7cb-4c0f-97a6-5f50fae9c0f6'),
	(123, 'voucher_entry', 407, 'DELETE', '{"voucher_type": "PAYMENT", "voucher_number": 2, "voucher_date": "2026-07-02", "particular": "PRINCIPLE", "amount": 1000.00, "cr_dr": "cr", "source_type": "payment_id", "source_id": 231, "ledger_code": 6, "bill_no": null}', NULL, 'Admin@1', '2026-07-02 08:19:03', '::1', 'Payment 231 updated', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36', '58f938f2-f7cb-4c0f-97a6-5f50fae9c0f6'),
	(124, 'voucher_entry', 410, 'INSERT', NULL, '{"voucher_type": "RECEIPT", "voucher_number": 2, "voucher_date": "2026-07-02", "particular": "PAYMENT", "amount": 70.00, "cr_dr": "cr", "source_type": "payment_id", "source_id": 231, "ledger_code": 2, "bill_no": null}', 'Admin@1', '2026-07-02 08:19:03', '::1', 'Payment 231 updated', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36', '58f938f2-f7cb-4c0f-97a6-5f50fae9c0f6'),
	(125, 'voucher_entry', 411, 'INSERT', NULL, '{"voucher_type": "RECEIPT", "voucher_number": 2, "voucher_date": "2026-07-02", "particular": "PAYMENT", "amount": 1000.00, "cr_dr": "cr", "source_type": "payment_id", "source_id": 231, "ledger_code": 6, "bill_no": null}', 'Admin@1', '2026-07-02 08:19:03', '::1', 'Payment 231 updated', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36', '58f938f2-f7cb-4c0f-97a6-5f50fae9c0f6'),
	(126, 'customer', 63, 'UPDATE', '{"user_id": 27, "tenant_id": 1, "branch_id": 1, "first_name": "TEST", "last_name": "JNI", "customer_code": "TEN001-BR0001-CUS0004", "phone_number": "8867656756", "alter_phone_number": "8867656756", "email": "customermaa@gmail.com", "aadhar_card_number": "354645634645", "id_card_type": null, "id_card_number": null, "address": "144,Guru street", "city": "Kombai", "district": "Madurai", "state": "Tamil Nadu / India", "country": "India", "pincode": "625522", "date_of_birth": "2006-07-15", "gender": "M", "loan_status": null, "kyc_status": "PENDING", "customer_photo": "Uploads/tenant_1/Customer/Photos/customerPhoto_1782890874255.jpg", "id_card_photo": "Uploads/tenant_1/Customer/Files/idProof_1782890874257.png", "business_customer_id": 4}', '{"user_id": 27, "tenant_id": 1, "branch_id": 1, "first_name": "TEST", "last_name": "JENI", "customer_code": "TEN001-BR0001-CUS0004", "phone_number": "8867656756", "alter_phone_number": "8867656756", "email": "customermaa@gmail.com", "aadhar_card_number": "354645634645", "id_card_type": null, "id_card_number": null, "address": "144,Guru street", "city": "Kombai", "district": "Madurai", "state": "Tamil Nadu / India", "country": "India", "pincode": "625522", "date_of_birth": "2006-07-15", "gender": "M", "loan_status": null, "kyc_status": "PENDING", "customer_photo": "Uploads/tenant_1/Customer/Photos/customerPhoto_1782890874255.jpg", "id_card_photo": "Uploads/tenant_1/Customer/Files/idProof_1782890874257.png", "business_customer_id": 4}', 'Admin@1', '2026-07-03 11:07:02', '::1', 'Customer 63 Updated', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36', '1478d2ee-6439-4497-8793-d4296d34488c'),
	(127, 'customer', 63, 'UPDATE', '{"user_id": 27, "tenant_id": 1, "branch_id": 1, "first_name": "TEST", "last_name": "JENI", "customer_code": "TEN001-BR0001-CUS0004", "phone_number": "8867656756", "alter_phone_number": "8867656756", "email": "customermaa@gmail.com", "aadhar_card_number": "354645634645", "id_card_type": null, "id_card_number": null, "address": "144,Guru street", "city": "Kombai", "district": "Madurai", "state": "Tamil Nadu / India", "country": "India", "pincode": "625522", "date_of_birth": "2006-07-15", "gender": "M", "loan_status": null, "kyc_status": "PENDING", "customer_photo": "Uploads/tenant_1/Customer/Photos/customerPhoto_1782890874255.jpg", "id_card_photo": "Uploads/tenant_1/Customer/Files/idProof_1782890874257.png", "business_customer_id": 4}', '{"user_id": 27, "tenant_id": 1, "branch_id": 1, "first_name": "TEST", "last_name": "JENI", "customer_code": "TEN001-BR0001-CUS0004", "phone_number": "8867656756", "alter_phone_number": "8867656756", "email": "customermaa@gmail.com", "aadhar_card_number": "354645634648", "id_card_type": null, "id_card_number": null, "address": "144,Guru street", "city": "Kombai", "district": "Madurai", "state": "Tamil Nadu / India", "country": "India", "pincode": "625522", "date_of_birth": "2006-07-15", "gender": "M", "loan_status": null, "kyc_status": "PENDING", "customer_photo": "Uploads/tenant_1/Customer/Photos/customerPhoto_1782890874255.jpg", "id_card_photo": "Uploads/tenant_1/Customer/Files/idProof_1782890874257.png", "business_customer_id": 4}', 'Admin@1', '2026-07-03 11:10:32', '::1', 'Customer 63 Updated', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36', '1478d2ee-6439-4497-8793-d4296d34488c'),
	(129, 'loan', 184, 'UPDATE', '{"tenant_id": 1, "branch_id": 1, "user_id": 27, "customer_id": 63, "payment_type": "BPM", "loan_amount": 5000.00, "actual_loan_amount": 1000.00, "principle_payamount": 4000.00, "appraised_value": 8900.000, "gold_rate": 12215.38, "loan_tenure": 10, "interest_rate": 12.00, "interest_calculation_period": "D", "monthly_due": 16, "appraiser_fee": 0, "document_charges": 0, "customize_fine": 0, "loan_date": "2026-07-02", "loan_status": "A", "nominee_name": null, "nominee_relation": "Brother", "nominee_aadhar": null, "referral_by": "Newspaper", "referral_from": "Newspaper", "scheme_details": "\\"{\\\\\\"name\\\\\\":\\\\\\"SCHEMA A\\\\\\",\\\\\\"scheme_type\\\\\\":\\\\\\"day\\\\\\",\\\\\\"tiers\\\\\\":[{\\\\\\"duration_min\\\\\\":1,\\\\\\"duration_max\\\\\\":30,\\\\\\"interest_rate\\\\\\":12},{\\\\\\"duration_min\\\\\\":31,\\\\\\"duration_max\\\\\\":60,\\\\\\"interest_rate\\\\\\":15},{\\\\\\"duration_min\\\\\\":61,\\\\\\"duration_max\\\\\\":90,\\\\\\"interest_rate\\\\\\":20}]}\\"", "packet_number_code": "BR0001/GL/2026/000015", "last_paid_date": "2026-07-02", "next_due_date": "2026-07-12", "current_month_number": 1, "no_of_due": 1, "approved_at": null, "approved_by": null, "business_loan_id": 15}', '{"tenant_id": 1, "branch_id": 1, "user_id": 27, "customer_id": 63, "payment_type": "BPM", "loan_amount": 5000.00, "actual_loan_amount": 2000.00, "principle_payamount": 3000.00, "appraised_value": 8900.000, "gold_rate": 12215.38, "loan_tenure": 10, "interest_rate": 12.00, "interest_calculation_period": "D", "monthly_due": 16, "appraiser_fee": 0, "document_charges": 0, "customize_fine": 0, "loan_date": "2026-07-02", "loan_status": "A", "nominee_name": null, "nominee_relation": "Brother", "nominee_aadhar": null, "referral_by": "Newspaper", "referral_from": "Newspaper", "scheme_details": "\\"{\\\\\\"name\\\\\\":\\\\\\"SCHEMA A\\\\\\",\\\\\\"scheme_type\\\\\\":\\\\\\"day\\\\\\",\\\\\\"tiers\\\\\\":[{\\\\\\"duration_min\\\\\\":1,\\\\\\"duration_max\\\\\\":30,\\\\\\"interest_rate\\\\\\":12},{\\\\\\"duration_min\\\\\\":31,\\\\\\"duration_max\\\\\\":60,\\\\\\"interest_rate\\\\\\":15},{\\\\\\"duration_min\\\\\\":61,\\\\\\"duration_max\\\\\\":90,\\\\\\"interest_rate\\\\\\":20}]}\\"", "packet_number_code": "BR0001/GL/2026/000015", "last_paid_date": null, "next_due_date": "2026-07-12", "current_month_number": 1, "no_of_due": 1, "approved_at": null, "approved_by": null, "business_loan_id": 15}', 'Admin@1', '2026-07-03 11:11:18', '::1', 'Payment 231 deleted', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36', '1478d2ee-6439-4497-8793-d4296d34488c'),
	(130, 'payment', 231, 'DELETE', '{"total": 70.00, "principle_payamount": 1000.00, "due_amount": 70.00, "od_amount": 0.00, "other_amount": 0.00, "monthly_due": 16.00, "payment_status": "P", "payment_mode": "CASH", "receipt_number": "1502", "receipt_date": "2026-07-02", "collection_date": "2026-07-02", "dues": 2, "loan_id": 184}', NULL, 'Admin@1', '2026-07-03 11:11:18', '::1', 'Payment 231 deleted', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36', '1478d2ee-6439-4497-8793-d4296d34488c'),
	(131, 'voucher_entry', 410, 'DELETE', '{"voucher_type": "RECEIPT", "voucher_number": 2, "voucher_date": "2026-07-02", "particular": "PAYMENT", "amount": 70.00, "cr_dr": "cr", "source_type": "payment_id", "source_id": 231, "ledger_code": 2, "bill_no": null}', NULL, 'Admin@1', '2026-07-03 11:11:18', '::1', 'Payment 231 deleted', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36', '1478d2ee-6439-4497-8793-d4296d34488c'),
	(132, 'voucher_entry', 411, 'DELETE', '{"voucher_type": "RECEIPT", "voucher_number": 2, "voucher_date": "2026-07-02", "particular": "PAYMENT", "amount": 1000.00, "cr_dr": "cr", "source_type": "payment_id", "source_id": 231, "ledger_code": 6, "bill_no": null}', NULL, 'Admin@1', '2026-07-03 11:11:18', '::1', 'Payment 231 deleted', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36', '1478d2ee-6439-4497-8793-d4296d34488c'),
	(133, 'payment', 228, 'UPDATE', '{"total": 17.00, "principle_payamount": 3000.00, "due_amount": 17.00, "od_amount": 0.00, "other_amount": 0.00, "monthly_due": 16.00, "payment_status": "P", "payment_mode": "CASH", "receipt_number": "1501", "receipt_date": "2026-07-02", "collection_date": "2026-07-02", "dues": 1}', '{"total": 170.00, "principle_payamount": 3000.00, "due_amount": 170.00, "od_amount": 0.00, "other_amount": 0.00, "monthly_due": 16.00, "payment_status": "P", "payment_mode": "CASH", "receipt_number": "1501", "receipt_date": "2026-07-02", "collection_date": "2026-07-02", "dues": 1}', 'Admin@1', '2026-07-03 11:11:39', '::1', 'Payment 228 updated', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36', '1478d2ee-6439-4497-8793-d4296d34488c'),
	(134, 'loan', 184, 'UPDATE', '{"tenant_id": 1, "branch_id": 1, "user_id": 27, "customer_id": 63, "payment_type": "BPM", "loan_amount": 5000.00, "actual_loan_amount": 2000.00, "principle_payamount": 3000.00, "appraised_value": 8900.000, "gold_rate": 12215.38, "loan_tenure": 10, "interest_rate": 12.00, "interest_calculation_period": "D", "monthly_due": 16, "appraiser_fee": 0, "document_charges": 0, "customize_fine": 0, "loan_date": "2026-07-02", "loan_status": "A", "nominee_name": null, "nominee_relation": "Brother", "nominee_aadhar": null, "referral_by": "Newspaper", "referral_from": "Newspaper", "scheme_details": "\\"{\\\\\\"name\\\\\\":\\\\\\"SCHEMA A\\\\\\",\\\\\\"scheme_type\\\\\\":\\\\\\"day\\\\\\",\\\\\\"tiers\\\\\\":[{\\\\\\"duration_min\\\\\\":1,\\\\\\"duration_max\\\\\\":30,\\\\\\"interest_rate\\\\\\":12},{\\\\\\"duration_min\\\\\\":31,\\\\\\"duration_max\\\\\\":60,\\\\\\"interest_rate\\\\\\":15},{\\\\\\"duration_min\\\\\\":61,\\\\\\"duration_max\\\\\\":90,\\\\\\"interest_rate\\\\\\":20}]}\\"", "packet_number_code": "BR0001/GL/2026/000015", "last_paid_date": null, "next_due_date": "2026-07-12", "current_month_number": 1, "no_of_due": 1, "approved_at": null, "approved_by": null, "business_loan_id": 15}', '{"tenant_id": 1, "branch_id": 1, "user_id": 27, "customer_id": 63, "payment_type": "BPM", "loan_amount": 5000.00, "actual_loan_amount": 2000.00, "principle_payamount": 3000.00, "appraised_value": 8900.000, "gold_rate": 12215.38, "loan_tenure": 10, "interest_rate": 12.00, "interest_calculation_period": "D", "monthly_due": 16, "appraiser_fee": 0, "document_charges": 0, "customize_fine": 0, "loan_date": "2026-07-02", "loan_status": "A", "nominee_name": null, "nominee_relation": "Brother", "nominee_aadhar": null, "referral_by": "Newspaper", "referral_from": "Newspaper", "scheme_details": "\\"{\\\\\\"name\\\\\\":\\\\\\"SCHEMA A\\\\\\",\\\\\\"scheme_type\\\\\\":\\\\\\"day\\\\\\",\\\\\\"tiers\\\\\\":[{\\\\\\"duration_min\\\\\\":1,\\\\\\"duration_max\\\\\\":30,\\\\\\"interest_rate\\\\\\":12},{\\\\\\"duration_min\\\\\\":31,\\\\\\"duration_max\\\\\\":60,\\\\\\"interest_rate\\\\\\":15},{\\\\\\"duration_min\\\\\\":61,\\\\\\"duration_max\\\\\\":90,\\\\\\"interest_rate\\\\\\":20}]}\\"", "packet_number_code": "BR0001/GL/2026/000015", "last_paid_date": "2026-07-02", "next_due_date": "2026-07-12", "current_month_number": 1, "no_of_due": 1, "approved_at": null, "approved_by": null, "business_loan_id": 15}', 'Admin@1', '2026-07-03 11:11:39', '::1', 'Payment 228 updated', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36', '1478d2ee-6439-4497-8793-d4296d34488c'),
	(135, 'voucher_entry', 394, 'DELETE', '{"voucher_type": "PAYMENT", "voucher_number": 2, "voucher_date": "2026-07-02", "particular": "INTEREST", "amount": 17.00, "cr_dr": "cr", "source_type": "payment_id", "source_id": 228, "ledger_code": 2, "bill_no": null}', NULL, 'Admin@1', '2026-07-03 11:11:39', '::1', 'Payment 228 updated', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36', '1478d2ee-6439-4497-8793-d4296d34488c'),
	(136, 'voucher_entry', 395, 'DELETE', '{"voucher_type": "PAYMENT", "voucher_number": 2, "voucher_date": "2026-07-02", "particular": "PRINCIPLE", "amount": 3000.00, "cr_dr": "cr", "source_type": "payment_id", "source_id": 228, "ledger_code": 6, "bill_no": null}', NULL, 'Admin@1', '2026-07-03 11:11:39', '::1', 'Payment 228 updated', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36', '1478d2ee-6439-4497-8793-d4296d34488c'),
	(137, 'voucher_entry', 412, 'INSERT', NULL, '{"voucher_type": "RECEIPT", "voucher_number": 2, "voucher_date": "2026-07-02", "particular": "PAYMENT", "amount": 170.00, "cr_dr": "cr", "source_type": "payment_id", "source_id": 228, "ledger_code": 2, "bill_no": null}', 'Admin@1', '2026-07-03 11:11:39', '::1', 'Payment 228 updated', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36', '1478d2ee-6439-4497-8793-d4296d34488c'),
	(138, 'voucher_entry', 413, 'INSERT', NULL, '{"voucher_type": "RECEIPT", "voucher_number": 2, "voucher_date": "2026-07-02", "particular": "PAYMENT", "amount": 3000.00, "cr_dr": "cr", "source_type": "payment_id", "source_id": 228, "ledger_code": 6, "bill_no": null}', 'Admin@1', '2026-07-03 11:11:39', '::1', 'Payment 228 updated', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36', '1478d2ee-6439-4497-8793-d4296d34488c'),
	(139, 'payment', 233, 'INSERT', NULL, '{"total": 7.00, "principle_payamount": 1000.00, "due_amount": 7.00, "od_amount": 0.00, "other_amount": 0.00, "monthly_due": 16.00, "payment_status": "P", "payment_mode": "CASH", "receipt_number": "1502", "receipt_date": "2026-07-03", "collection_date": "2026-07-03", "dues": 2, "loan_id": 184}', 'Admin@1', '2026-07-03 11:12:35', '::1', 'Payment 184 added', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36', '1478d2ee-6439-4497-8793-d4296d34488c'),
	(140, 'loan', 184, 'UPDATE', '{"tenant_id": 1, "branch_id": 1, "user_id": 27, "customer_id": 63, "payment_type": "BPM", "loan_amount": 5000.00, "actual_loan_amount": 2000.00, "principle_payamount": 3000.00, "appraised_value": 8900.000, "gold_rate": 12215.38, "loan_tenure": 10, "interest_rate": 12.00, "interest_calculation_period": "D", "monthly_due": 16, "appraiser_fee": 0, "document_charges": 0, "customize_fine": 0, "loan_date": "2026-07-02", "loan_status": "A", "nominee_name": null, "nominee_relation": "Brother", "nominee_aadhar": null, "referral_by": "Newspaper", "referral_from": "Newspaper", "scheme_details": "\\"{\\\\\\"name\\\\\\":\\\\\\"SCHEMA A\\\\\\",\\\\\\"scheme_type\\\\\\":\\\\\\"day\\\\\\",\\\\\\"tiers\\\\\\":[{\\\\\\"duration_min\\\\\\":1,\\\\\\"duration_max\\\\\\":30,\\\\\\"interest_rate\\\\\\":12},{\\\\\\"duration_min\\\\\\":31,\\\\\\"duration_max\\\\\\":60,\\\\\\"interest_rate\\\\\\":15},{\\\\\\"duration_min\\\\\\":61,\\\\\\"duration_max\\\\\\":90,\\\\\\"interest_rate\\\\\\":20}]}\\"", "packet_number_code": "BR0001/GL/2026/000015", "last_paid_date": "2026-07-02", "next_due_date": "2026-07-12", "current_month_number": 1, "no_of_due": 1, "approved_at": null, "approved_by": null, "business_loan_id": 15}', '{"tenant_id": 1, "branch_id": 1, "user_id": 27, "customer_id": 63, "payment_type": "BPM", "loan_amount": 5000.00, "actual_loan_amount": 1000.00, "principle_payamount": 4000.00, "appraised_value": 8900.000, "gold_rate": 12215.38, "loan_tenure": 10, "interest_rate": 12.00, "interest_calculation_period": "D", "monthly_due": 16, "appraiser_fee": 0, "document_charges": 0, "customize_fine": 0, "loan_date": "2026-07-02", "loan_status": "A", "nominee_name": null, "nominee_relation": "Brother", "nominee_aadhar": null, "referral_by": "Newspaper", "referral_from": "Newspaper", "scheme_details": "\\"{\\\\\\"name\\\\\\":\\\\\\"SCHEMA A\\\\\\",\\\\\\"scheme_type\\\\\\":\\\\\\"day\\\\\\",\\\\\\"tiers\\\\\\":[{\\\\\\"duration_min\\\\\\":1,\\\\\\"duration_max\\\\\\":30,\\\\\\"interest_rate\\\\\\":12},{\\\\\\"duration_min\\\\\\":31,\\\\\\"duration_max\\\\\\":60,\\\\\\"interest_rate\\\\\\":15},{\\\\\\"duration_min\\\\\\":61,\\\\\\"duration_max\\\\\\":90,\\\\\\"interest_rate\\\\\\":20}]}\\"", "packet_number_code": "BR0001/GL/2026/000015", "last_paid_date": "2026-07-03", "next_due_date": "2026-07-12", "current_month_number": 1, "no_of_due": 1, "approved_at": null, "approved_by": null, "business_loan_id": 15}', 'Admin@1', '2026-07-03 11:12:35', '::1', 'Payment 184 added', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36', '1478d2ee-6439-4497-8793-d4296d34488c'),
	(141, 'voucher_entry', 414, 'INSERT', NULL, '{"voucher_type": "PAYMENT", "voucher_number": 2, "voucher_date": "2026-07-03", "particular": "INTEREST", "amount": 7.00, "cr_dr": "cr", "source_type": "payment_id", "source_id": 233, "ledger_code": 2, "bill_no": null}', 'Admin@1', '2026-07-03 11:12:35', '::1', 'Payment 184 added', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36', '1478d2ee-6439-4497-8793-d4296d34488c'),
	(142, 'voucher_entry', 415, 'INSERT', NULL, '{"voucher_type": "PAYMENT", "voucher_number": 2, "voucher_date": "2026-07-03", "particular": "PRINCIPLE", "amount": 1000.00, "cr_dr": "cr", "source_type": "payment_id", "source_id": 233, "ledger_code": 6, "bill_no": null}', 'Admin@1', '2026-07-03 11:12:35', '::1', 'Payment 184 added', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36', '1478d2ee-6439-4497-8793-d4296d34488c'),
	(143, 'loan', 184, 'UPDATE', '{"tenant_id": 1, "branch_id": 1, "user_id": 27, "customer_id": 63, "payment_type": "BPM", "loan_amount": 5000.00, "actual_loan_amount": 1000.00, "principle_payamount": 4000.00, "appraised_value": 8900.000, "gold_rate": 12215.38, "loan_tenure": 10, "interest_rate": 12.00, "interest_calculation_period": "D", "monthly_due": 16, "appraiser_fee": 0, "document_charges": 0, "customize_fine": 0, "loan_date": "2026-07-02", "loan_status": "A", "nominee_name": null, "nominee_relation": "Brother", "nominee_aadhar": null, "referral_by": "Newspaper", "referral_from": "Newspaper", "scheme_details": "\\"{\\\\\\"name\\\\\\":\\\\\\"SCHEMA A\\\\\\",\\\\\\"scheme_type\\\\\\":\\\\\\"day\\\\\\",\\\\\\"tiers\\\\\\":[{\\\\\\"duration_min\\\\\\":1,\\\\\\"duration_max\\\\\\":30,\\\\\\"interest_rate\\\\\\":12},{\\\\\\"duration_min\\\\\\":31,\\\\\\"duration_max\\\\\\":60,\\\\\\"interest_rate\\\\\\":15},{\\\\\\"duration_min\\\\\\":61,\\\\\\"duration_max\\\\\\":90,\\\\\\"interest_rate\\\\\\":20}]}\\"", "packet_number_code": "BR0001/GL/2026/000015", "last_paid_date": "2026-07-03", "next_due_date": "2026-07-12", "current_month_number": 1, "no_of_due": 1, "approved_at": null, "approved_by": null, "business_loan_id": 15}', '{"tenant_id": 1, "branch_id": 1, "user_id": 27, "customer_id": 63, "payment_type": "BPM", "loan_amount": 5000.00, "actual_loan_amount": 2000.00, "principle_payamount": 3000.00, "appraised_value": 8900.000, "gold_rate": 12215.38, "loan_tenure": 10, "interest_rate": 12.00, "interest_calculation_period": "D", "monthly_due": 16, "appraiser_fee": 0, "document_charges": 0, "customize_fine": 0, "loan_date": "2026-07-02", "loan_status": "A", "nominee_name": null, "nominee_relation": "Brother", "nominee_aadhar": null, "referral_by": "Newspaper", "referral_from": "Newspaper", "scheme_details": "\\"{\\\\\\"name\\\\\\":\\\\\\"SCHEMA A\\\\\\",\\\\\\"scheme_type\\\\\\":\\\\\\"day\\\\\\",\\\\\\"tiers\\\\\\":[{\\\\\\"duration_min\\\\\\":1,\\\\\\"duration_max\\\\\\":30,\\\\\\"interest_rate\\\\\\":12},{\\\\\\"duration_min\\\\\\":31,\\\\\\"duration_max\\\\\\":60,\\\\\\"interest_rate\\\\\\":15},{\\\\\\"duration_min\\\\\\":61,\\\\\\"duration_max\\\\\\":90,\\\\\\"interest_rate\\\\\\":20}]}\\"", "packet_number_code": "BR0001/GL/2026/000015", "last_paid_date": "2026-07-02", "next_due_date": "2026-07-12", "current_month_number": 1, "no_of_due": 1, "approved_at": null, "approved_by": null, "business_loan_id": 15}', 'Admin@1', '2026-07-03 11:13:01', '::1', 'Payment 233 deleted', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36', '1478d2ee-6439-4497-8793-d4296d34488c'),
	(144, 'payment', 233, 'DELETE', '{"total": 7.00, "principle_payamount": 1000.00, "due_amount": 7.00, "od_amount": 0.00, "other_amount": 0.00, "monthly_due": 16.00, "payment_status": "P", "payment_mode": "CASH", "receipt_number": "1502", "receipt_date": "2026-07-03", "collection_date": "2026-07-03", "dues": 2, "loan_id": 184}', NULL, 'Admin@1', '2026-07-03 11:13:01', '::1', 'Payment 233 deleted', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36', '1478d2ee-6439-4497-8793-d4296d34488c'),
	(145, 'voucher_entry', 414, 'DELETE', '{"voucher_type": "PAYMENT", "voucher_number": 2, "voucher_date": "2026-07-03", "particular": "INTEREST", "amount": 7.00, "cr_dr": "cr", "source_type": "payment_id", "source_id": 233, "ledger_code": 2, "bill_no": null}', NULL, 'Admin@1', '2026-07-03 11:13:01', '::1', 'Payment 233 deleted', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36', '1478d2ee-6439-4497-8793-d4296d34488c'),
	(146, 'voucher_entry', 415, 'DELETE', '{"voucher_type": "PAYMENT", "voucher_number": 2, "voucher_date": "2026-07-03", "particular": "PRINCIPLE", "amount": 1000.00, "cr_dr": "cr", "source_type": "payment_id", "source_id": 233, "ledger_code": 6, "bill_no": null}', NULL, 'Admin@1', '2026-07-03 11:13:01', '::1', 'Payment 233 deleted', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36', '1478d2ee-6439-4497-8793-d4296d34488c'),
	(147, 'loan', 184, 'UPDATE', '{"tenant_id": 1, "branch_id": 1, "user_id": 27, "customer_id": 63, "payment_type": "BPM", "loan_amount": 5000.00, "actual_loan_amount": 2000.00, "principle_payamount": 3000.00, "appraised_value": 8900.000, "gold_rate": 12215.38, "loan_tenure": 10, "interest_rate": 12.00, "interest_calculation_period": "D", "monthly_due": 16, "appraiser_fee": 0, "document_charges": 0, "customize_fine": 0, "loan_date": "2026-07-02", "loan_status": "A", "nominee_name": null, "nominee_relation": "Brother", "nominee_aadhar": null, "referral_by": "Newspaper", "referral_from": "Newspaper", "scheme_details": "\\"{\\\\\\"name\\\\\\":\\\\\\"SCHEMA A\\\\\\",\\\\\\"scheme_type\\\\\\":\\\\\\"day\\\\\\",\\\\\\"tiers\\\\\\":[{\\\\\\"duration_min\\\\\\":1,\\\\\\"duration_max\\\\\\":30,\\\\\\"interest_rate\\\\\\":12},{\\\\\\"duration_min\\\\\\":31,\\\\\\"duration_max\\\\\\":60,\\\\\\"interest_rate\\\\\\":15},{\\\\\\"duration_min\\\\\\":61,\\\\\\"duration_max\\\\\\":90,\\\\\\"interest_rate\\\\\\":20}]}\\"", "packet_number_code": "BR0001/GL/2026/000015", "last_paid_date": "2026-07-02", "next_due_date": "2026-07-12", "current_month_number": 1, "no_of_due": 1, "approved_at": null, "approved_by": null, "business_loan_id": 15}', '{"tenant_id": 1, "branch_id": 1, "user_id": 27, "customer_id": 63, "payment_type": "BPM", "loan_amount": 5000.00, "actual_loan_amount": 5000.00, "principle_payamount": 0.00, "appraised_value": 8900.000, "gold_rate": 12215.38, "loan_tenure": 10, "interest_rate": 12.00, "interest_calculation_period": "D", "monthly_due": 16, "appraiser_fee": 0, "document_charges": 0, "customize_fine": 0, "loan_date": "2026-07-02", "loan_status": "A", "nominee_name": null, "nominee_relation": "Brother", "nominee_aadhar": null, "referral_by": "Newspaper", "referral_from": "Newspaper", "scheme_details": "\\"{\\\\\\"name\\\\\\":\\\\\\"SCHEMA A\\\\\\",\\\\\\"scheme_type\\\\\\":\\\\\\"day\\\\\\",\\\\\\"tiers\\\\\\":[{\\\\\\"duration_min\\\\\\":1,\\\\\\"duration_max\\\\\\":30,\\\\\\"interest_rate\\\\\\":12},{\\\\\\"duration_min\\\\\\":31,\\\\\\"duration_max\\\\\\":60,\\\\\\"interest_rate\\\\\\":15},{\\\\\\"duration_min\\\\\\":61,\\\\\\"duration_max\\\\\\":90,\\\\\\"interest_rate\\\\\\":20}]}\\"", "packet_number_code": "BR0001/GL/2026/000015", "last_paid_date": null, "next_due_date": "2026-07-12", "current_month_number": 1, "no_of_due": 1, "approved_at": null, "approved_by": null, "business_loan_id": 15}', 'Admin@1', '2026-07-03 11:13:04', '::1', 'Payment 228 deleted', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36', '1478d2ee-6439-4497-8793-d4296d34488c'),
	(148, 'payment', 228, 'DELETE', '{"total": 170.00, "principle_payamount": 3000.00, "due_amount": 170.00, "od_amount": 0.00, "other_amount": 0.00, "monthly_due": 16.00, "payment_status": "P", "payment_mode": "CASH", "receipt_number": "1501", "receipt_date": "2026-07-02", "collection_date": "2026-07-02", "dues": 1, "loan_id": 184}', NULL, 'Admin@1', '2026-07-03 11:13:04', '::1', 'Payment 228 deleted', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36', '1478d2ee-6439-4497-8793-d4296d34488c'),
	(149, 'voucher_entry', 412, 'DELETE', '{"voucher_type": "RECEIPT", "voucher_number": 2, "voucher_date": "2026-07-02", "particular": "PAYMENT", "amount": 170.00, "cr_dr": "cr", "source_type": "payment_id", "source_id": 228, "ledger_code": 2, "bill_no": null}', NULL, 'Admin@1', '2026-07-03 11:13:04', '::1', 'Payment 228 deleted', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36', '1478d2ee-6439-4497-8793-d4296d34488c'),
	(150, 'voucher_entry', 413, 'DELETE', '{"voucher_type": "RECEIPT", "voucher_number": 2, "voucher_date": "2026-07-02", "particular": "PAYMENT", "amount": 3000.00, "cr_dr": "cr", "source_type": "payment_id", "source_id": 228, "ledger_code": 6, "bill_no": null}', NULL, 'Admin@1', '2026-07-03 11:13:04', '::1', 'Payment 228 deleted', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36', '1478d2ee-6439-4497-8793-d4296d34488c'),
	(155, 'loan', 184, 'UPDATE', '{"tenant_id": 1, "branch_id": 1, "user_id": 27, "customer_id": 63, "payment_type": "BPM", "loan_amount": 5000.00, "actual_loan_amount": 5000.00, "principle_payamount": 0.00, "appraised_value": 8900.000, "gold_rate": 12215.38, "loan_tenure": 10, "interest_rate": 12.00, "interest_calculation_period": "D", "monthly_due": 16, "appraiser_fee": 0, "document_charges": 0, "customize_fine": 0, "loan_date": "2026-07-02", "loan_status": "A", "nominee_name": null, "nominee_relation": "Brother", "nominee_aadhar": null, "referral_by": "Newspaper", "referral_from": "Newspaper", "scheme_details": "\\"{\\\\\\"name\\\\\\":\\\\\\"SCHEMA A\\\\\\",\\\\\\"scheme_type\\\\\\":\\\\\\"day\\\\\\",\\\\\\"tiers\\\\\\":[{\\\\\\"duration_min\\\\\\":1,\\\\\\"duration_max\\\\\\":30,\\\\\\"interest_rate\\\\\\":12},{\\\\\\"duration_min\\\\\\":31,\\\\\\"duration_max\\\\\\":60,\\\\\\"interest_rate\\\\\\":15},{\\\\\\"duration_min\\\\\\":61,\\\\\\"duration_max\\\\\\":90,\\\\\\"interest_rate\\\\\\":20}]}\\"", "packet_number_code": "BR0001/GL/2026/000015", "last_paid_date": null, "next_due_date": "2026-07-12", "current_month_number": 1, "no_of_due": 1, "approved_at": null, "approved_by": null, "business_loan_id": 15}', '{"tenant_id": 1, "branch_id": 1, "user_id": 27, "customer_id": 63, "payment_type": "BPM", "loan_amount": 5000.00, "actual_loan_amount": 5000.00, "principle_payamount": 0.00, "appraised_value": 8900.000, "gold_rate": 12215.38, "loan_tenure": 10, "interest_rate": 12.00, "interest_calculation_period": "D", "monthly_due": 16, "appraiser_fee": 0, "document_charges": 0, "customize_fine": 0, "loan_date": "2026-07-02", "loan_status": "P", "nominee_name": null, "nominee_relation": "Brother", "nominee_aadhar": null, "referral_by": "Newspaper", "referral_from": "Newspaper", "scheme_details": "\\"{\\\\\\"name\\\\\\":\\\\\\"SCHEMA A\\\\\\",\\\\\\"scheme_type\\\\\\":\\\\\\"day\\\\\\",\\\\\\"tiers\\\\\\":[{\\\\\\"duration_min\\\\\\":1,\\\\\\"duration_max\\\\\\":30,\\\\\\"interest_rate\\\\\\":12},{\\\\\\"duration_min\\\\\\":31,\\\\\\"duration_max\\\\\\":60,\\\\\\"interest_rate\\\\\\":15},{\\\\\\"duration_min\\\\\\":61,\\\\\\"duration_max\\\\\\":90,\\\\\\"interest_rate\\\\\\":20}]}\\"", "packet_number_code": "BR0001/GL/2026/000015", "last_paid_date": null, "next_due_date": "2026-07-12", "current_month_number": 1, "no_of_due": 1, "approved_at": null, "approved_by": null, "business_loan_id": 15}', 'Admin@1', '2026-07-03 11:22:30', '::1', 'Payment 184 updated', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36', '1478d2ee-6439-4497-8793-d4296d34488c'),
	(156, 'voucher_entry', 389, 'DELETE', '{"voucher_type": "LOAN", "voucher_number": 2, "voucher_date": "2026-07-02", "particular": "LOANAMOUNT", "amount": 5000.00, "cr_dr": "dr", "source_type": "loan_id", "source_id": 184, "ledger_code": 1, "bill_no": null}', NULL, 'Admin@1', '2026-07-03 11:22:30', '::1', 'Payment 184 updated', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36', '1478d2ee-6439-4497-8793-d4296d34488c'),
	(157, 'loan', 184, 'UPDATE', '{"tenant_id": 1, "branch_id": 1, "user_id": 27, "customer_id": 63, "payment_type": "BPM", "loan_amount": 5000.00, "actual_loan_amount": 5000.00, "principle_payamount": 0.00, "appraised_value": 8900.000, "gold_rate": 12215.38, "loan_tenure": 10, "interest_rate": 12.00, "interest_calculation_period": "D", "monthly_due": 16, "appraiser_fee": 0, "document_charges": 0, "customize_fine": 0, "loan_date": "2026-07-02", "loan_status": "P", "nominee_name": null, "nominee_relation": "Brother", "nominee_aadhar": null, "referral_by": "Newspaper", "referral_from": "Newspaper", "scheme_details": "\\"{\\\\\\"name\\\\\\":\\\\\\"SCHEMA A\\\\\\",\\\\\\"scheme_type\\\\\\":\\\\\\"day\\\\\\",\\\\\\"tiers\\\\\\":[{\\\\\\"duration_min\\\\\\":1,\\\\\\"duration_max\\\\\\":30,\\\\\\"interest_rate\\\\\\":12},{\\\\\\"duration_min\\\\\\":31,\\\\\\"duration_max\\\\\\":60,\\\\\\"interest_rate\\\\\\":15},{\\\\\\"duration_min\\\\\\":61,\\\\\\"duration_max\\\\\\":90,\\\\\\"interest_rate\\\\\\":20}]}\\"", "packet_number_code": "BR0001/GL/2026/000015", "last_paid_date": null, "next_due_date": "2026-07-12", "current_month_number": 1, "no_of_due": 1, "approved_at": null, "approved_by": null, "business_loan_id": 15}', '{"tenant_id": 1, "branch_id": 1, "user_id": 27, "customer_id": 63, "payment_type": "BPM", "loan_amount": 5000.00, "actual_loan_amount": 5000.00, "principle_payamount": 0.00, "appraised_value": 8900.000, "gold_rate": 12382.82, "loan_tenure": 10, "interest_rate": 12.00, "interest_calculation_period": "D", "monthly_due": 17, "appraiser_fee": 0, "document_charges": 0, "customize_fine": 0, "loan_date": "2026-07-03", "loan_status": "P", "nominee_name": "", "nominee_relation": "Brother", "nominee_aadhar": "", "referral_by": "Newspaper", "referral_from": "Newspaper", "scheme_details": "{\\"name\\":\\"SCHEMA A\\",\\"scheme_type\\":\\"day\\",\\"tiers\\":[{\\"duration_min\\":1,\\"duration_max\\":30,\\"interest_rate\\":12},{\\"duration_min\\":31,\\"duration_max\\":60,\\"interest_rate\\":15},{\\"duration_min\\":61,\\"duration_max\\":90,\\"interest_rate\\":20}]}", "packet_number_code": "BR0001/GL/2026/000015", "last_paid_date": null, "next_due_date": "2026-07-12", "current_month_number": 1, "no_of_due": 1, "approved_at": null, "approved_by": null, "business_loan_id": 15}', 'Admin@1', '2026-07-03 11:23:04', '::1', 'GoldLoan 184 Updated', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36', '1478d2ee-6439-4497-8793-d4296d34488c'),
	(158, 'gold', 201, 'UPDATE', '{"gold_name": "Filigree Items", "gold_type": "NECKLACE", "weight": 1.000, "gross_weight": 3.000, "stone_weight": 1.000, "purity": 22.00, "quantity": 1, "gold_rate": 12215.38, "appraised_value": 8900.000, "hallmark": "BIS", "gold_image": "[\\"Uploads/tenant_1/Gold/Photos/gold_1782971803558_je8w5f.jpg\\"]", "customer_id": null, "comments": null, "slack": 0.000, "percentage_deduction": 1.00, "bank_gold_rate": 8900.00, "referred_by": "Admin@1"}', '{"gold_name": "Filigree Items", "gold_type": "NECKLACE", "weight": 1.000, "gross_weight": 3.000, "stone_weight": 1.000, "purity": 22.00, "quantity": 1, "gold_rate": 2500.00, "appraised_value": 8900.000, "hallmark": "BIS", "gold_image": "[\\"Uploads/tenant_1/Gold/Photos/gold_1782971803558_je8w5f.jpg\\",\\"Uploads/tenant_1/Gold/Photos/gold_1783077784422_tzxk3o.jpeg\\"]", "customer_id": null, "comments": "", "slack": 0.000, "percentage_deduction": 1.00, "bank_gold_rate": 8900.00, "referred_by": "Admin@1"}', 'Admin@1', '2026-07-03 11:23:04', '::1', 'GoldLoan 184 Updated', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36', '1478d2ee-6439-4497-8793-d4296d34488c'),
	(159, 'loan', 185, 'INSERT', NULL, '{"loan_id": 185, "tenant_id": 1, "branch_id": 1, "user_id": 27, "customer_id": 64, "payment_type": "BPM", "loan_amount": 100000.00, "actual_loan_amount": 100000.00, "principle_payamount": 0.00, "appraised_value": 144000.000, "gold_rate": 12382.82, "loan_tenure": 10, "interest_rate": 12.00, "interest_calculation_period": "D", "monthly_due": 329, "appraiser_fee": 0, "document_charges": 0, "customize_fine": 0, "loan_date": null, "loan_status": "P", "nominee_name": null, "nominee_relation": "Brother", "nominee_aadhar": null, "referral_by": "Newspaper", "referral_from": "Newspaper", "scheme_details": "\\"{\\\\\\"name\\\\\\":\\\\\\"SCHEMA A\\\\\\",\\\\\\"scheme_type\\\\\\":\\\\\\"day\\\\\\",\\\\\\"tiers\\\\\\":[{\\\\\\"duration_min\\\\\\":1,\\\\\\"duration_max\\\\\\":30,\\\\\\"interest_rate\\\\\\":12},{\\\\\\"duration_min\\\\\\":31,\\\\\\"duration_max\\\\\\":60,\\\\\\"interest_rate\\\\\\":15},{\\\\\\"duration_min\\\\\\":61,\\\\\\"duration_max\\\\\\":90,\\\\\\"interest_rate\\\\\\":20}]}\\"", "packet_number_code": null, "last_paid_date": null, "next_due_date": null, "current_month_number": 1, "no_of_due": 1, "approved_at": null, "approved_by": null, "business_loan_id": 16}', 'Admin@1', '2026-07-03 11:25:17', '::1', 'Loan created for customer 64', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36', '1478d2ee-6439-4497-8793-d4296d34488c'),
	(160, 'loan', 185, 'UPDATE', '{"tenant_id": 1, "branch_id": 1, "user_id": 27, "customer_id": 64, "payment_type": "BPM", "loan_amount": 100000.00, "actual_loan_amount": 100000.00, "principle_payamount": 0.00, "appraised_value": 144000.000, "gold_rate": 12382.82, "loan_tenure": 10, "interest_rate": 12.00, "interest_calculation_period": "D", "monthly_due": 329, "appraiser_fee": 0, "document_charges": 0, "customize_fine": 0, "loan_date": null, "loan_status": "P", "nominee_name": null, "nominee_relation": "Brother", "nominee_aadhar": null, "referral_by": "Newspaper", "referral_from": "Newspaper", "scheme_details": "\\"{\\\\\\"name\\\\\\":\\\\\\"SCHEMA A\\\\\\",\\\\\\"scheme_type\\\\\\":\\\\\\"day\\\\\\",\\\\\\"tiers\\\\\\":[{\\\\\\"duration_min\\\\\\":1,\\\\\\"duration_max\\\\\\":30,\\\\\\"interest_rate\\\\\\":12},{\\\\\\"duration_min\\\\\\":31,\\\\\\"duration_max\\\\\\":60,\\\\\\"interest_rate\\\\\\":15},{\\\\\\"duration_min\\\\\\":61,\\\\\\"duration_max\\\\\\":90,\\\\\\"interest_rate\\\\\\":20}]}\\"", "packet_number_code": null, "last_paid_date": null, "next_due_date": null, "current_month_number": 1, "no_of_due": 1, "approved_at": null, "approved_by": null, "business_loan_id": 16}', '{"tenant_id": 1, "branch_id": 1, "user_id": 27, "customer_id": 64, "payment_type": "BPM", "loan_amount": 100000.00, "actual_loan_amount": 100000.00, "principle_payamount": 0.00, "appraised_value": 144000.000, "gold_rate": 12382.82, "loan_tenure": 10, "interest_rate": 12.00, "interest_calculation_period": "D", "monthly_due": 329, "appraiser_fee": 0, "document_charges": 0, "customize_fine": 0, "loan_date": null, "loan_status": "P", "nominee_name": null, "nominee_relation": "Brother", "nominee_aadhar": null, "referral_by": "Newspaper", "referral_from": "Newspaper", "scheme_details": "\\"{\\\\\\"name\\\\\\":\\\\\\"SCHEMA A\\\\\\",\\\\\\"scheme_type\\\\\\":\\\\\\"day\\\\\\",\\\\\\"tiers\\\\\\":[{\\\\\\"duration_min\\\\\\":1,\\\\\\"duration_max\\\\\\":30,\\\\\\"interest_rate\\\\\\":12},{\\\\\\"duration_min\\\\\\":31,\\\\\\"duration_max\\\\\\":60,\\\\\\"interest_rate\\\\\\":15},{\\\\\\"duration_min\\\\\\":61,\\\\\\"duration_max\\\\\\":90,\\\\\\"interest_rate\\\\\\":20}]}\\"", "packet_number_code": "BR0001/GL/2026/000016", "last_paid_date": null, "next_due_date": null, "current_month_number": 1, "no_of_due": 1, "approved_at": null, "approved_by": null, "business_loan_id": 16}', 'Admin@1', '2026-07-03 11:25:17', '::1', 'Loan created for customer 64', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36', '1478d2ee-6439-4497-8793-d4296d34488c'),
	(161, 'gold', 202, 'INSERT', NULL, '{"gold_name": "Casting Items", "gold_type": "NECKLACE", "weight": 16.000, "gross_weight": 21.000, "stone_weight": 2.000, "purity": 22.00, "quantity": 1, "gold_rate": 12382.82, "appraised_value": 144000.000, "hallmark": "BIS", "customer_id": null, "comments": null, "slack": 0.000, "percentage_deduction": 3.00, "bank_gold_rate": 9000.00, "referred_by": "Admin@1"}', 'Admin@1', '2026-07-03 11:25:17', '::1', 'Loan created for customer 64', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36', '1478d2ee-6439-4497-8793-d4296d34488c'),
	(162, 'loan', 185, 'UPDATE', '{"tenant_id": 1, "branch_id": 1, "user_id": 27, "customer_id": 64, "payment_type": "BPM", "loan_amount": 100000.00, "actual_loan_amount": 100000.00, "principle_payamount": 0.00, "appraised_value": 144000.000, "gold_rate": 12382.82, "loan_tenure": 10, "interest_rate": 12.00, "interest_calculation_period": "D", "monthly_due": 329, "appraiser_fee": 0, "document_charges": 0, "customize_fine": 0, "loan_date": null, "loan_status": "P", "nominee_name": null, "nominee_relation": "Brother", "nominee_aadhar": null, "referral_by": "Newspaper", "referral_from": "Newspaper", "scheme_details": "\\"{\\\\\\"name\\\\\\":\\\\\\"SCHEMA A\\\\\\",\\\\\\"scheme_type\\\\\\":\\\\\\"day\\\\\\",\\\\\\"tiers\\\\\\":[{\\\\\\"duration_min\\\\\\":1,\\\\\\"duration_max\\\\\\":30,\\\\\\"interest_rate\\\\\\":12},{\\\\\\"duration_min\\\\\\":31,\\\\\\"duration_max\\\\\\":60,\\\\\\"interest_rate\\\\\\":15},{\\\\\\"duration_min\\\\\\":61,\\\\\\"duration_max\\\\\\":90,\\\\\\"interest_rate\\\\\\":20}]}\\"", "packet_number_code": "BR0001/GL/2026/000016", "last_paid_date": null, "next_due_date": null, "current_month_number": 1, "no_of_due": 1, "approved_at": null, "approved_by": null, "business_loan_id": 16}', '{"tenant_id": 1, "branch_id": 1, "user_id": 27, "customer_id": 64, "payment_type": "BPM", "loan_amount": 100000.00, "actual_loan_amount": 100000.00, "principle_payamount": 0.00, "appraised_value": 144000.000, "gold_rate": 12382.82, "loan_tenure": 10, "interest_rate": 12.00, "interest_calculation_period": "D", "monthly_due": 329, "appraiser_fee": 0, "document_charges": 0, "customize_fine": 0, "loan_date": "2026-07-19", "loan_status": "A", "nominee_name": null, "nominee_relation": "Brother", "nominee_aadhar": null, "referral_by": "Newspaper", "referral_from": "Newspaper", "scheme_details": "\\"{\\\\\\"name\\\\\\":\\\\\\"SCHEMA A\\\\\\",\\\\\\"scheme_type\\\\\\":\\\\\\"day\\\\\\",\\\\\\"tiers\\\\\\":[{\\\\\\"duration_min\\\\\\":1,\\\\\\"duration_max\\\\\\":30,\\\\\\"interest_rate\\\\\\":12},{\\\\\\"duration_min\\\\\\":31,\\\\\\"duration_max\\\\\\":60,\\\\\\"interest_rate\\\\\\":15},{\\\\\\"duration_min\\\\\\":61,\\\\\\"duration_max\\\\\\":90,\\\\\\"interest_rate\\\\\\":20}]}\\"", "packet_number_code": "BR0001/GL/2026/000016", "last_paid_date": null, "next_due_date": "2026-07-29", "current_month_number": 1, "no_of_due": 1, "approved_at": null, "approved_by": null, "business_loan_id": 16}', 'Admin@1', '2026-07-18 06:21:11', '::1', 'Payment 185 updated', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36', 'eae324e5-dc32-4de9-b138-3e541e60fcc3'),
	(163, 'voucher_entry', 416, 'INSERT', NULL, '{"voucher_type": "LOAN", "voucher_number": 2, "voucher_date": "2026-07-19", "particular": "LOANAMOUNT", "amount": 100000.00, "cr_dr": "dr", "source_type": "loan_id", "source_id": 185, "ledger_code": 1, "bill_no": null}', 'SYSTEM', '2026-07-18 06:21:11', '127.0.0.1', 'Created - Ref:2', 'SYSTEM', 'e0ec650a-8270-11f1-a4ce-a0ad9fcc2cf1'),
	(164, 'loan', 179, 'UPDATE', '{"tenant_id": 1, "branch_id": 1, "user_id": 27, "customer_id": 56, "payment_type": "BPM", "loan_amount": 10000.00, "actual_loan_amount": 4500.00, "principle_payamount": 5500.00, "appraised_value": 24000.000, "gold_rate": 13954.23, "loan_tenure": 10, "interest_rate": 12.00, "interest_calculation_period": "D", "monthly_due": 33, "appraiser_fee": 0, "document_charges": 0, "customize_fine": 0, "loan_date": "2026-06-26", "loan_status": "A", "nominee_name": null, "nominee_relation": "Brother", "nominee_aadhar": null, "referral_by": "Newspaper", "referral_from": "Newspaper", "scheme_details": "\\"{\\\\\\"name\\\\\\":\\\\\\"SCHEMA A\\\\\\",\\\\\\"scheme_type\\\\\\":\\\\\\"day\\\\\\",\\\\\\"tiers\\\\\\":[{\\\\\\"duration_min\\\\\\":1,\\\\\\"duration_max\\\\\\":30,\\\\\\"interest_rate\\\\\\":12},{\\\\\\"duration_min\\\\\\":31,\\\\\\"duration_max\\\\\\":60,\\\\\\"interest_rate\\\\\\":15},{\\\\\\"duration_min\\\\\\":61,\\\\\\"duration_max\\\\\\":90,\\\\\\"interest_rate\\\\\\":20}]}\\"", "packet_number_code": "BR0001/GL/2026/000012", "last_paid_date": "2026-06-30", "next_due_date": "2026-07-06", "current_month_number": 1, "no_of_due": 1, "approved_at": null, "approved_by": null, "business_loan_id": 12}', '{"tenant_id": 1, "branch_id": 1, "user_id": 27, "customer_id": 56, "payment_type": "BPM", "loan_amount": 10000.00, "actual_loan_amount": 4500.00, "principle_payamount": 5500.00, "appraised_value": 24000.000, "gold_rate": 13954.23, "loan_tenure": 10, "interest_rate": 12.00, "interest_calculation_period": "D", "monthly_due": 33, "appraiser_fee": 0, "document_charges": 0, "customize_fine": 0, "loan_date": "2026-06-26", "loan_status": "O", "nominee_name": null, "nominee_relation": "Brother", "nominee_aadhar": null, "referral_by": "Newspaper", "referral_from": "Newspaper", "scheme_details": "\\"{\\\\\\"name\\\\\\":\\\\\\"SCHEMA A\\\\\\",\\\\\\"scheme_type\\\\\\":\\\\\\"day\\\\\\",\\\\\\"tiers\\\\\\":[{\\\\\\"duration_min\\\\\\":1,\\\\\\"duration_max\\\\\\":30,\\\\\\"interest_rate\\\\\\":12},{\\\\\\"duration_min\\\\\\":31,\\\\\\"duration_max\\\\\\":60,\\\\\\"interest_rate\\\\\\":15},{\\\\\\"duration_min\\\\\\":61,\\\\\\"duration_max\\\\\\":90,\\\\\\"interest_rate\\\\\\":20}]}\\"", "packet_number_code": "BR0001/GL/2026/000012", "last_paid_date": "2026-06-30", "next_due_date": "2026-07-06", "current_month_number": 1, "no_of_due": 1, "approved_at": null, "approved_by": null, "business_loan_id": 12}', 'Admin@1', '2026-07-19 18:40:00', '127.0.0.1', 'Loan 179 updated', 'SYSTEM', '3f58ae80-83a1-11f1-98e6-c018033dfa7f'),
	(165, 'loan', 180, 'UPDATE', '{"tenant_id": 1, "branch_id": 1, "user_id": 27, "customer_id": 56, "payment_type": "BPM", "loan_amount": 12000.00, "actual_loan_amount": 12000.00, "principle_payamount": 0.00, "appraised_value": 80000.000, "gold_rate": 13954.23, "loan_tenure": 10, "interest_rate": 12.00, "interest_calculation_period": "D", "monthly_due": 39, "appraiser_fee": 0, "document_charges": 0, "customize_fine": 0, "loan_date": "2026-05-18", "loan_status": "A", "nominee_name": null, "nominee_relation": "Brother", "nominee_aadhar": null, "referral_by": "Newspaper", "referral_from": "Newspaper", "scheme_details": "\\"{\\\\\\"name\\\\\\":\\\\\\"SCHEMA A\\\\\\",\\\\\\"scheme_type\\\\\\":\\\\\\"day\\\\\\",\\\\\\"tiers\\\\\\":[{\\\\\\"duration_min\\\\\\":1,\\\\\\"duration_max\\\\\\":30,\\\\\\"interest_rate\\\\\\":12},{\\\\\\"duration_min\\\\\\":31,\\\\\\"duration_max\\\\\\":60,\\\\\\"interest_rate\\\\\\":15},{\\\\\\"duration_min\\\\\\":61,\\\\\\"duration_max\\\\\\":90,\\\\\\"interest_rate\\\\\\":20}]}\\"", "packet_number_code": "BR0001/GL/2026/000013", "last_paid_date": null, "next_due_date": "2026-05-28", "current_month_number": 1, "no_of_due": 1, "approved_at": null, "approved_by": null, "business_loan_id": 13}', '{"tenant_id": 1, "branch_id": 1, "user_id": 27, "customer_id": 56, "payment_type": "BPM", "loan_amount": 12000.00, "actual_loan_amount": 12000.00, "principle_payamount": 0.00, "appraised_value": 80000.000, "gold_rate": 13954.23, "loan_tenure": 10, "interest_rate": 12.00, "interest_calculation_period": "D", "monthly_due": 39, "appraiser_fee": 0, "document_charges": 0, "customize_fine": 0, "loan_date": "2026-05-18", "loan_status": "O", "nominee_name": null, "nominee_relation": "Brother", "nominee_aadhar": null, "referral_by": "Newspaper", "referral_from": "Newspaper", "scheme_details": "\\"{\\\\\\"name\\\\\\":\\\\\\"SCHEMA A\\\\\\",\\\\\\"scheme_type\\\\\\":\\\\\\"day\\\\\\",\\\\\\"tiers\\\\\\":[{\\\\\\"duration_min\\\\\\":1,\\\\\\"duration_max\\\\\\":30,\\\\\\"interest_rate\\\\\\":12},{\\\\\\"duration_min\\\\\\":31,\\\\\\"duration_max\\\\\\":60,\\\\\\"interest_rate\\\\\\":15},{\\\\\\"duration_min\\\\\\":61,\\\\\\"duration_max\\\\\\":90,\\\\\\"interest_rate\\\\\\":20}]}\\"", "packet_number_code": "BR0001/GL/2026/000013", "last_paid_date": null, "next_due_date": "2026-05-28", "current_month_number": 1, "no_of_due": 1, "approved_at": null, "approved_by": null, "business_loan_id": 13}', 'SYSTEM', '2026-07-19 18:40:00', '127.0.0.1', 'Loan 180 updated', 'SYSTEM', '3f58eac5-83a1-11f1-98e6-c018033dfa7f'),
	(166, 'loan', 181, 'UPDATE', '{"tenant_id": 1, "branch_id": 1, "user_id": 27, "customer_id": 56, "payment_type": "BPM", "loan_amount": 15000.00, "actual_loan_amount": 15000.00, "principle_payamount": 0.00, "appraised_value": 98000.000, "gold_rate": 13954.23, "loan_tenure": 10, "interest_rate": 12.00, "interest_calculation_period": "D", "monthly_due": 49, "appraiser_fee": 0, "document_charges": 0, "customize_fine": 0, "loan_date": "2026-05-16", "loan_status": "A", "nominee_name": null, "nominee_relation": "Brother", "nominee_aadhar": null, "referral_by": "Newspaper", "referral_from": "Newspaper", "scheme_details": "\\"{\\\\\\"name\\\\\\":\\\\\\"SCHEMA A\\\\\\",\\\\\\"scheme_type\\\\\\":\\\\\\"day\\\\\\",\\\\\\"tiers\\\\\\":[{\\\\\\"duration_min\\\\\\":1,\\\\\\"duration_max\\\\\\":30,\\\\\\"interest_rate\\\\\\":12},{\\\\\\"duration_min\\\\\\":31,\\\\\\"duration_max\\\\\\":60,\\\\\\"interest_rate\\\\\\":15},{\\\\\\"duration_min\\\\\\":61,\\\\\\"duration_max\\\\\\":90,\\\\\\"interest_rate\\\\\\":20}]}\\"", "packet_number_code": "BR0001/GL/2026/000014", "last_paid_date": null, "next_due_date": "2026-05-26", "current_month_number": 1, "no_of_due": 1, "approved_at": null, "approved_by": null, "business_loan_id": 14}', '{"tenant_id": 1, "branch_id": 1, "user_id": 27, "customer_id": 56, "payment_type": "BPM", "loan_amount": 15000.00, "actual_loan_amount": 15000.00, "principle_payamount": 0.00, "appraised_value": 98000.000, "gold_rate": 13954.23, "loan_tenure": 10, "interest_rate": 12.00, "interest_calculation_period": "D", "monthly_due": 49, "appraiser_fee": 0, "document_charges": 0, "customize_fine": 0, "loan_date": "2026-05-16", "loan_status": "O", "nominee_name": null, "nominee_relation": "Brother", "nominee_aadhar": null, "referral_by": "Newspaper", "referral_from": "Newspaper", "scheme_details": "\\"{\\\\\\"name\\\\\\":\\\\\\"SCHEMA A\\\\\\",\\\\\\"scheme_type\\\\\\":\\\\\\"day\\\\\\",\\\\\\"tiers\\\\\\":[{\\\\\\"duration_min\\\\\\":1,\\\\\\"duration_max\\\\\\":30,\\\\\\"interest_rate\\\\\\":12},{\\\\\\"duration_min\\\\\\":31,\\\\\\"duration_max\\\\\\":60,\\\\\\"interest_rate\\\\\\":15},{\\\\\\"duration_min\\\\\\":61,\\\\\\"duration_max\\\\\\":90,\\\\\\"interest_rate\\\\\\":20}]}\\"", "packet_number_code": "BR0001/GL/2026/000014", "last_paid_date": null, "next_due_date": "2026-05-26", "current_month_number": 1, "no_of_due": 1, "approved_at": null, "approved_by": null, "business_loan_id": 14}', 'Admin@1', '2026-07-19 18:40:00', '127.0.0.1', 'Loan 181 updated', 'SYSTEM', '3f59cf99-83a1-11f1-98e6-c018033dfa7f');

-- Dumping structure for table goldloan.branch
CREATE TABLE IF NOT EXISTS `branch` (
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
) ENGINE=InnoDB AUTO_INCREMENT=12 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

-- Dumping data for table goldloan.branch: ~3 rows (approximately)
INSERT IGNORE INTO `branch` (`branch_id`, `tenant_id`, `branch_name`, `branch_code`, `address`, `city`, `state`, `pincode`, `created_at`, `created_by`, `email`, `phone`, `updated_at`, `updated_by`) VALUES
	(1, 1, 'THENI', 'BR0001', '135,Forest road 4th street', 'Theni', 'Tamil Nadu', '625531', '2025-12-03 12:00:19', 'Test1@', 'brancha@gmail.com', '7708197859', '2026-03-31 18:38:57', 'Admin@123'),
	(10, 1, 'Thirupur', 'BR0010', 'ClinicA,Forest road', 'Thirupur', 'Tamil Nadu', '625531', '2026-05-25 07:40:54', 'Admin@1', 'clinica@gmail.com', '1111111111', '2026-05-25 07:41:21', 'Admin@1'),
	(11, 10, 'PERIYAKULAM', 'BR0011', '135,Forest road 4th street', 'THENI', 'TAMIL NADU', '625533', '2026-05-25 10:00:17', 'AdminA@1234', 'navperiyakulam@gmail.com', '9884399434', '2026-05-25 10:05:44', 'AdminA@1234');

-- Dumping structure for table goldloan.customer
CREATE TABLE IF NOT EXISTS `customer` (
  `customer_id` int(11) NOT NULL AUTO_INCREMENT,
  `user_id` int(7) NOT NULL,
  `tenant_id` int(6) NOT NULL,
  `branch_id` int(6) NOT NULL,
  `first_name` varchar(50) NOT NULL,
  `last_name` varchar(50) NOT NULL,
  `customer_code` varchar(50) DEFAULT NULL,
  `pincode` varchar(6) NOT NULL,
  `phone_number` varchar(15) NOT NULL,
  `aadhar_card_number` varchar(12) NOT NULL,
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
  UNIQUE KEY `email` (`email`),
  UNIQUE KEY `alter_phone_number` (`alter_phone_number`),
  UNIQUE KEY `tenant_id_2` (`tenant_id`,`branch_id`,`business_customer_id`),
  KEY `user_id` (`user_id`),
  KEY `tenant_id` (`tenant_id`),
  KEY `branch_id` (`branch_id`),
  CONSTRAINT `customer_ibfk_1` FOREIGN KEY (`user_id`) REFERENCES `user` (`user_id`) ON DELETE CASCADE,
  CONSTRAINT `customer_ibfk_2` FOREIGN KEY (`tenant_id`) REFERENCES `tenant` (`tenant_id`) ON DELETE CASCADE,
  CONSTRAINT `customer_ibfk_3` FOREIGN KEY (`branch_id`) REFERENCES `branch` (`branch_id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=65 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

-- Dumping data for table goldloan.customer: ~5 rows (approximately)
INSERT IGNORE INTO `customer` (`customer_id`, `user_id`, `tenant_id`, `branch_id`, `first_name`, `last_name`, `customer_code`, `pincode`, `phone_number`, `aadhar_card_number`, `created_at`, `created_by`, `country`, `email`, `state`, `district`, `customer_photo`, `id_card_photo`, `address`, `date_of_birth`, `alter_phone_number`, `id_card_type`, `id_card_number`, `loan_status`, `updated_by`, `updated_at`, `kyc_status`, `gender`, `city`, `business_customer_id`) VALUES
	(56, 27, 1, 1, 'CUSTOMER', 'A', 'TEN001-BR0001-CUS0001', '625531', '7708197854', '565466345345', '2026-05-14 05:28:21', 'Admin@1', 'India', 'customera@gmail.com', 'Tamil Nadu', 'Theni', 'Uploads/tenant_1/Customer/Photos/customerPhoto_1778736501133.jpg', 'Uploads/tenant_1/Customer/Files/idProof_1778736501135.png', '135,Forest road 4th street', '2009-11-07', NULL, NULL, NULL, NULL, NULL, '2026-05-14 05:28:21', 'PENDING', 'M', 'Allinagaram', 1),
	(57, 27, 1, 1, 'CUSTOMER', 'A', 'TEN001-BR0001-CUS0002', '625531', '8787878787', '565466345345', '2026-05-25 06:55:48', 'Admin@1', 'Foreign', 'clinica@gmail.com', 'Tamil Nadu ', 'Bangalore', 'Uploads/tenant_1/Customer/Photos/customerPhoto_1779692148035.jpg', 'Uploads/tenant_1/Customer/Files/idProof_1779692148037.jpg', 'ClinicA,Forest road', '2026-05-22', NULL, NULL, NULL, NULL, 'Admin@1', '2026-05-25 07:08:24', 'PENDING', 'M', 'Theni', 2),
	(60, 27, 1, 1, 'MUTHU', 'KUMAR', 'TEN001-BR0001-CUS0003', '625531', '9786778678', '574567567566', '2026-07-01 06:17:10', 'Admin@1', 'India', 'muthukumar@gmail.com', 'Tamil Nadu / India', 'Theni', 'Uploads/tenant_1/Customer/Photos/customerPhoto_1782886630130.jpg', 'Uploads/tenant_1/Customer/Files/idProof_1782886630132.jpg', '135,Forest road 4th street', '2003-11-15', NULL, NULL, NULL, NULL, NULL, '2026-07-01 06:17:10', 'PENDING', 'M', 'Allinagaram', 3),
	(63, 27, 1, 1, 'TEST', 'JENI', 'TEN001-BR0001-CUS0004', '625522', '8867656756', '354645634648', '2026-07-01 07:27:54', 'Admin@1', 'India', 'customermaa@gmail.com', 'Tamil Nadu / India', 'Madurai', 'Uploads/tenant_1/Customer/Photos/customerPhoto_1782890874255.jpg', 'Uploads/tenant_1/Customer/Files/idProof_1782890874257.png', '144,Guru street', '2006-07-15', '8867656756', NULL, NULL, NULL, 'Admin@1', '2026-07-03 11:10:32', 'PENDING', 'M', 'Kombai', 4),
	(64, 27, 1, 1, 'TEST', 'CUSTOMER', 'TEN001-BR0001-CUS0005', '625531', '7857675757', '567745364546', '2026-07-03 10:57:10', 'Admin@1', 'India', 'testcustomer@gmail.com', 'Tamil Nadu / India', 'Theni', 'Uploads/tenant_1/Customer/Photos/customerPhoto_1783076230750.jpg', 'Uploads/tenant_1/Customer/Files/idProof_1783076230752.jpeg', '135,Forest road 4th street', '2007-09-02', NULL, NULL, NULL, NULL, 'Admin@1', '2026-07-03 10:58:50', 'PENDING', 'M', 'Allinagaram', 5);

-- Dumping structure for table goldloan.customer_kyc
CREATE TABLE IF NOT EXISTS `customer_kyc` (
  `kyc_id` bigint(20) NOT NULL AUTO_INCREMENT,
  `customer_id` int(11) NOT NULL,
  `doc_type` enum('AADHAR','PAN','VOTER','DL') NOT NULL DEFAULT 'AADHAR',
  `doc_number` varchar(50) NOT NULL,
  `verified` tinyint(1) DEFAULT 0,
  `created_at` datetime DEFAULT current_timestamp(),
  PRIMARY KEY (`kyc_id`),
  KEY `fk_customer_kyc_customer` (`customer_id`),
  CONSTRAINT `fk_customer_kyc_customer` FOREIGN KEY (`customer_id`) REFERENCES `customer` (`customer_id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=29 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

-- Dumping data for table goldloan.customer_kyc: ~5 rows (approximately)
INSERT IGNORE INTO `customer_kyc` (`kyc_id`, `customer_id`, `doc_type`, `doc_number`, `verified`, `created_at`) VALUES
	(21, 56, 'AADHAR', '565466345345', 1, '2026-05-14 05:28:21'),
	(22, 57, 'AADHAR', '565466345346', 0, '2026-05-25 06:55:48'),
	(24, 60, 'AADHAR', '879797854565', 1, '2026-07-01 06:17:10'),
	(27, 63, 'AADHAR', '989865758678', 1, '2026-07-01 07:27:54'),
	(28, 64, 'AADHAR', '766345253453', 1, '2026-07-03 10:57:10');

-- Dumping structure for table goldloan.document
CREATE TABLE IF NOT EXISTS `document` (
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
) ENGINE=InnoDB AUTO_INCREMENT=66 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

-- Dumping data for table goldloan.document: ~3 rows (approximately)
INSERT IGNORE INTO `document` (`document_id`, `tenant_id`, `branch_id`, `user_id`, `loan_id`, `document_file`, `created_by`, `created_at`, `updated_by`, `updated_at`) VALUES
	(62, 1, 1, 27, 168, 'Uploads/tenant_1/Documents/Files/docs_1778736721954_eqkses.png', 'Admin@1', '2026-05-14 05:32:01', 'Admin@1', NULL),
	(63, 1, 1, 27, 170, 'Uploads/tenant_1/Documents/Files/docs_1779122009514_7rene4.png', 'Admin@1', '2026-05-18 16:33:29', 'Admin@1', NULL),
	(65, 1, 1, 27, 185, 'Uploads/tenant_1/Documents/Files/docs_1783077917345_yljwm9.jpeg', 'Admin@1', '2026-07-03 11:25:17', 'Admin@1', NULL);

-- Dumping structure for table goldloan.gold
CREATE TABLE IF NOT EXISTS `gold` (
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
  `appraised_value` decimal(12,3) NOT NULL,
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
) ENGINE=InnoDB AUTO_INCREMENT=203 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

-- Dumping data for table goldloan.gold: ~17 rows (approximately)
INSERT IGNORE INTO `gold` (`gold_id`, `gold_name`, `tenant_id`, `branch_id`, `user_id`, `weight`, `gross_weight`, `stone_weight`, `slack`, `percentage_deduction`, `quantity`, `purity`, `referred_by`, `gold_image`, `gold_rate`, `bank_gold_rate`, `appraised_value`, `created_by`, `created_at`, `gold_type`, `hallmark`, `comments`, `updated_by`, `updated_at`, `customer_id`) VALUES
	(186, 'Casting Items', 1, 1, 27, 8.000, 10.000, 1.000, 0.000, 1.00, 1, 22.00, 'Admin@1', '["Uploads/tenant_1/Gold/Photos/gold_1778736721949_mwsoh3.png"]', 14510.83, 12000.00, 96000.000, 'Admin@1', '2026-05-14 05:32:01', 'NECKLACE', 'BIS', NULL, 'Admin@1', NULL, NULL),
	(187, 'Casting Items', 1, 1, 27, 10.000, 12.000, 1.000, 0.000, 1.00, 1, 18.00, 'Admin@1', '["Uploads/tenant_1/Gold/Photos/gold_1778830463734_zcyz6w.png"]', 14437.56, 10000.00, 100000.000, 'Admin@1', '2026-05-15 07:34:23', 'RING', 'BIS', NULL, 'Admin@1', NULL, NULL),
	(188, 'Casting Items', 1, 1, 27, 5.000, 7.000, 1.000, 0.000, 1.00, 1, 22.00, 'Admin@1', '["Uploads/tenant_1/Gold/Photos/gold_1779122009508_ou42cf.png"]', 14012.19, 12000.00, 60000.000, 'Admin@1', '2026-05-18 16:33:29', 'NECKLACE', 'BIS', NULL, 'Admin@1', NULL, NULL),
	(189, 'Casting Items', 1, 1, 27, 3.000, 5.000, 1.000, 0.000, 1.00, 1, 22.00, 'Admin@1', '["Uploads/tenant_1/Gold/Photos/gold_1779125869634_2qfbur.png"]', 14012.19, 12345.00, 37035.000, 'Admin@1', '2026-05-18 17:37:49', 'NECKLACE', 'BIS', NULL, 'Admin@1', NULL, NULL),
	(190, 'Casting Items', 1, 1, 27, 2.000, 5.000, 2.000, 0.000, 1.00, 1, 22.00, 'Admin@1', '["Uploads/tenant_1/Gold/Photos/gold_1779126379766_yllevm.png"]', 14012.19, 7890.00, 15780.000, 'Admin@1', '2026-05-18 17:46:19', 'NECKLACE', 'BIS', NULL, 'Admin@1', NULL, NULL),
	(191, 'Casting Items', 1, 1, 27, 2.000, 5.000, 2.000, 0.000, 1.00, 1, 22.00, 'Admin@1', '["Uploads/tenant_1/Gold/Photos/gold_1779126696650_7y7jhr.png"]', 14012.19, 8000.00, 16000.000, 'Admin@1', '2026-05-18 17:51:36', 'NECKLACE', 'BIS', NULL, 'Admin@1', NULL, NULL),
	(192, 'Filigree Items', 1, 1, 27, 2.000, 4.000, 1.000, 0.000, 1.00, 1, 22.00, 'Admin@1', '["Uploads/tenant_1/Gold/Photos/gold_1779126903115_d6p888.png"]', 14012.19, 9800.00, 19600.000, 'Admin@1', '2026-05-18 17:55:03', 'BANGLE', 'BIS', NULL, 'Admin@1', NULL, NULL),
	(193, 'Casting Items', 1, 1, 27, 4.000, 6.000, 1.000, 0.000, 1.00, 1, 22.00, 'Admin@1', '["Uploads/tenant_1/Gold/Photos/gold_1779127147399_9dvhms.png"]', 14012.19, 13000.00, 52000.000, 'Admin@1', '2026-05-18 17:59:07', 'RING', 'BIS', NULL, 'Admin@1', NULL, NULL),
	(194, 'Casting Items', 1, 1, 27, 3.000, 5.000, 1.000, 0.000, 1.00, 1, 22.00, 'Admin@1', '["Uploads/tenant_1/Gold/Photos/gold_1779185283332_4p8py7.png"]', 13973.38, 10000.00, 30000.000, 'Admin@1', '2026-05-19 10:08:03', 'RING', 'BIS', NULL, 'Admin@1', NULL, NULL),
	(195, 'Casting Items', 1, 1, 27, 3.000, 5.000, 1.000, 0.000, 1.00, 1, 22.00, 'Admin@1', '["Uploads/tenant_1/Gold/Photos/gold_1779185524295_nq9nv2.png"]', 13973.38, 10000.00, 30000.000, 'Admin@1', '2026-05-19 10:12:04', 'NECKLACE', 'BIS', NULL, 'Admin@1', NULL, NULL),
	(196, 'Casting Items', 1, 1, 27, 4.000, 6.000, 1.000, 0.000, 1.00, 1, 18.00, 'Admin@1', '["Uploads/tenant_1/Gold/Photos/gold_1779257420941_n0s2s6.png"]', 14166.78, 9000.00, 36000.000, 'Admin@1', '2026-05-20 06:10:20', 'RING', 'BIS', NULL, 'Admin@1', NULL, NULL),
	(197, 'Casting Items', 1, 1, 27, 2.000, 4.000, 1.000, 0.000, 1.00, 1, 22.00, 'Admin@1', '["Uploads/tenant_1/Gold/Photos/gold_1779338651095_fqrn8q.jpg"]', 13954.23, 12000.00, 24000.000, 'Admin@1', '2026-05-21 04:44:11', 'NECKLACE', 'BIS', NULL, 'Admin@1', NULL, NULL),
	(198, 'Filigree Items', 1, 1, 27, 10.000, 12.000, 1.000, 0.000, 1.00, 1, 22.00, 'Admin@1', '["Uploads/tenant_1/Gold/Photos/gold_1779347773732_7ae4ry.jpg"]', 13954.23, 8000.00, 80000.000, 'Admin@1', '2026-05-21 07:16:13', 'NECKLACE', 'BIS', NULL, 'Admin@1', NULL, NULL),
	(199, 'Casting Items', 1, 1, 27, 10.000, 12.000, 1.000, 0.000, 1.00, 1, 22.00, 'Admin@1', '["Uploads/tenant_1/Gold/Photos/gold_1779354794727_w9fshj.jpg"]', 13954.23, 9800.00, 98000.000, 'Admin@1', '2026-05-21 09:13:14', 'RING', 'BIS', NULL, 'Admin@1', NULL, NULL),
	(200, 'Casting Items', 1, 1, 27, 2.000, 12.000, 8.000, 0.000, 2.00, 1, 22.00, 'Admin@1', '["Uploads/tenant_1/Gold/Photos/gold_1782903103032_0o02i2.jpg","Uploads/tenant_1/Gold/Photos/gold_1782905206996_nq6fj0.jpg"]', 2500.00, 10000.00, 20000.000, 'Admin@1', '2026-07-01 10:15:14', 'RING', 'BIS', '', 'Admin@1', '2026-07-01 16:56:47', NULL),
	(201, 'Filigree Items', 1, 1, 27, 1.000, 3.000, 1.000, 0.000, 1.00, 1, 22.00, 'Admin@1', '["Uploads/tenant_1/Gold/Photos/gold_1782971803558_je8w5f.jpg","Uploads/tenant_1/Gold/Photos/gold_1783077784422_tzxk3o.jpeg"]', 2500.00, 8900.00, 8900.000, 'Admin@1', '2026-07-02 05:56:43', 'NECKLACE', 'BIS', '', 'Admin@1', '2026-07-03 16:53:04', NULL),
	(202, 'Casting Items', 1, 1, 27, 16.000, 21.000, 2.000, 0.000, 3.00, 1, 22.00, 'Admin@1', '["Uploads/tenant_1/Gold/Photos/gold_1783077917334_9kjk7l.jpg"]', 12382.82, 9000.00, 144000.000, 'Admin@1', '2026-07-03 11:25:17', 'NECKLACE', 'BIS', NULL, 'Admin@1', NULL, NULL);

-- Dumping structure for table goldloan.group_details
CREATE TABLE IF NOT EXISTS `group_details` (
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
) ENGINE=InnoDB AUTO_INCREMENT=59 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

-- Dumping data for table goldloan.group_details: ~28 rows (approximately)
INSERT IGNORE INTO `group_details` (`groupcode`, `tenant_id`, `group_name`, `nature_of_group`, `primary_group`, `created_by`, `updated_by`, `created_at`, `updated_at`) VALUES
	(1, 1, 'DIRECT EXPENSES', '', 'EXPENSE', 'ADMIN@123', NULL, '2026-02-18 12:57:00', '2026-02-25 06:14:00'),
	(2, 1, 'DIRECT INCOMES', '', 'INCOME', 'ADMIN@123', 'Admin@123', '2026-02-18 12:57:44', '2026-02-20 17:33:02'),
	(3, 1, 'PURCHASE', '', 'EXPENSE', 'ADMIN@123', 'Admin@123', '2026-02-18 12:59:56', '2026-02-25 06:14:03'),
	(4, 1, 'INDIRECT EXPENSES', '', 'EXPENSE', 'Admin@123', NULL, '2026-02-20 17:34:32', '2026-02-25 06:14:06'),
	(5, 1, 'SALEACCOUNT', '', 'INCOME', 'Admin@123', NULL, '2026-02-20 17:35:20', '2026-02-24 12:41:33'),
	(6, 1, 'SUNDR DEBITORS', 'CURRENT ASSETS', 'ASSETS', 'Admin@123', NULL, '2026-02-20 17:35:59', '2026-02-24 12:41:35'),
	(7, 1, 'CASH', 'CURRENT ASSETS', 'ASSETS', 'Admin@123', NULL, '2026-02-20 17:36:20', '2026-02-24 12:41:41'),
	(38, 9, 'DIRECT EXPENSES', '', 'EXPENSE', 'dev1', NULL, '2026-05-25 08:19:38', NULL),
	(39, 9, 'DIRECT INCOMES', '', 'INCOME', 'dev1', NULL, '2026-05-25 08:19:38', NULL),
	(40, 9, 'PURCHASE', '', 'EXPENSE', 'dev1', NULL, '2026-05-25 08:19:38', NULL),
	(41, 9, 'INDIRECT EXPENSES', '', 'EXPENSE', 'dev1', NULL, '2026-05-25 08:19:38', NULL),
	(42, 9, 'SALEACCOUNT', '', 'INCOME', 'dev1', NULL, '2026-05-25 08:19:38', NULL),
	(43, 9, 'SUNDRY DEBITORS', 'CURRENT ASSETS', 'ASSET', 'dev1', NULL, '2026-05-25 08:19:38', NULL),
	(44, 9, 'CASH', 'CURRENT ASSETS', 'ASSET', 'dev1', NULL, '2026-05-25 08:19:38', NULL),
	(45, 10, 'DIRECT EXPENSES', '', 'EXPENSE', 'dev1', NULL, '2026-05-25 08:22:22', NULL),
	(46, 10, 'DIRECT INCOMES', '', 'INCOME', 'dev1', NULL, '2026-05-25 08:22:22', NULL),
	(47, 10, 'PURCHASE', '', 'EXPENSE', 'dev1', NULL, '2026-05-25 08:22:22', NULL),
	(48, 10, 'INDIRECT EXPENSES', '', 'EXPENSE', 'dev1', NULL, '2026-05-25 08:22:22', NULL),
	(49, 10, 'SALEACCOUNT', '', 'INCOME', 'dev1', NULL, '2026-05-25 08:22:22', NULL),
	(50, 10, 'SUNDRY DEBITORS', 'CURRENT ASSETS', 'ASSET', 'dev1', NULL, '2026-05-25 08:22:22', NULL),
	(51, 10, 'CASH', 'CURRENT ASSETS', 'ASSET', 'dev1', NULL, '2026-05-25 08:22:22', NULL),
	(52, 11, 'DIRECT EXPENSES', '', 'EXPENSE', 'dev1', NULL, '2026-05-25 10:59:47', NULL),
	(53, 11, 'DIRECT INCOMES', '', 'INCOME', 'dev1', NULL, '2026-05-25 10:59:47', NULL),
	(54, 11, 'PURCHASE', '', 'EXPENSE', 'dev1', NULL, '2026-05-25 10:59:47', NULL),
	(55, 11, 'INDIRECT EXPENSES', '', 'EXPENSE', 'dev1', NULL, '2026-05-25 10:59:47', NULL),
	(56, 11, 'SALEACCOUNT', '', 'INCOME', 'dev1', NULL, '2026-05-25 10:59:47', NULL),
	(57, 11, 'SUNDRY DEBITORS', 'CURRENT ASSETS', 'ASSET', 'dev1', NULL, '2026-05-25 10:59:47', NULL),
	(58, 11, 'CASH', 'CURRENT ASSETS', 'ASSET', 'dev1', NULL, '2026-05-25 10:59:47', NULL);

-- Dumping structure for table goldloan.ledger_details
CREATE TABLE IF NOT EXISTS `ledger_details` (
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
) ENGINE=InnoDB AUTO_INCREMENT=50 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

-- Dumping data for table goldloan.ledger_details: ~33 rows (approximately)
INSERT IGNORE INTO `ledger_details` (`ledgercode`, `tenant_id`, `ledger_name`, `groupcode`, `created_by`, `updated_by`, `created_at`, `updated_at`) VALUES
	(1, 1, 'LOANAMOUNT', 1, 'Admin@123', NULL, '2026-02-20 18:21:44', NULL),
	(2, 1, 'INTEREST', 2, 'Admin@123', NULL, '2026-02-20 18:21:55', NULL),
	(3, 1, 'OVERDUE', 2, 'Admin@123', 'Admin@123', '2026-02-20 18:22:08', '2026-02-26 07:27:05'),
	(4, 1, 'DOCUMENTCHARGES', 2, 'Admin@123', 'Admin@123', '2026-02-20 18:22:29', '2026-02-26 06:22:16'),
	(5, 1, 'OTHERS', 2, 'Admin@123', 'Admin@123', '2026-02-20 18:22:38', '2026-02-26 06:24:20'),
	(6, 1, 'PRINCIPLE', 2, 'Admin@123', 'Admin@123', '2026-02-20 18:35:46', '2026-02-26 06:22:52'),
	(7, 1, 'SALARY', 1, 'Admin@123', NULL, '2026-02-26 05:08:06', NULL),
	(8, 1, 'MISC', 1, 'Admin@123', NULL, '2026-02-26 08:49:42', NULL),
	(9, 1, 'PETROL', 1, 'Admin@123', NULL, '2026-02-27 07:59:55', NULL),
	(26, 9, 'LOANAMOUNT', 38, 'dev1', NULL, '2026-05-25 08:19:38', NULL),
	(27, 9, 'INTEREST', 39, 'dev1', NULL, '2026-05-25 08:19:38', NULL),
	(28, 9, 'OVERDUE', 39, 'dev1', NULL, '2026-05-25 08:19:38', NULL),
	(29, 9, 'DOCUMENTCHARGES', 39, 'dev1', NULL, '2026-05-25 08:19:38', NULL),
	(30, 9, 'OTHERS', 39, 'dev1', NULL, '2026-05-25 08:19:38', NULL),
	(31, 9, 'PRINCIPLE', 39, 'dev1', NULL, '2026-05-25 08:19:38', NULL),
	(32, 9, 'SALARY', 38, 'dev1', NULL, '2026-05-25 08:19:38', NULL),
	(33, 9, 'MISC', 38, 'dev1', NULL, '2026-05-25 08:19:38', NULL),
	(34, 10, 'LOANAMOUNT', 45, 'dev1', NULL, '2026-05-25 08:22:22', NULL),
	(35, 10, 'INTEREST', 46, 'dev1', NULL, '2026-05-25 08:22:22', NULL),
	(36, 10, 'OVERDUE', 46, 'dev1', NULL, '2026-05-25 08:22:22', NULL),
	(37, 10, 'DOCUMENTCHARGES', 46, 'dev1', NULL, '2026-05-25 08:22:22', NULL),
	(38, 10, 'OTHERS', 46, 'dev1', NULL, '2026-05-25 08:22:22', NULL),
	(39, 10, 'PRINCIPLE', 46, 'dev1', NULL, '2026-05-25 08:22:22', NULL),
	(40, 10, 'SALARY', 45, 'dev1', NULL, '2026-05-25 08:22:22', NULL),
	(41, 10, 'MISC', 45, 'dev1', NULL, '2026-05-25 08:22:22', NULL),
	(42, 11, 'LOANAMOUNT', 52, 'dev1', NULL, '2026-05-25 10:59:47', NULL),
	(43, 11, 'INTEREST', 53, 'dev1', NULL, '2026-05-25 10:59:47', NULL),
	(44, 11, 'OVERDUE', 53, 'dev1', NULL, '2026-05-25 10:59:47', NULL),
	(45, 11, 'DOCUMENTCHARGES', 53, 'dev1', NULL, '2026-05-25 10:59:47', NULL),
	(46, 11, 'OTHERS', 53, 'dev1', NULL, '2026-05-25 10:59:47', NULL),
	(47, 11, 'PRINCIPLE', 53, 'dev1', NULL, '2026-05-25 10:59:47', NULL),
	(48, 11, 'SALARY', 52, 'dev1', NULL, '2026-05-25 10:59:47', NULL),
	(49, 11, 'MISC', 52, 'dev1', NULL, '2026-05-25 10:59:47', NULL);

-- Dumping structure for table goldloan.loan
CREATE TABLE IF NOT EXISTS `loan` (
  `loan_id` int(11) NOT NULL AUTO_INCREMENT,
  `tenant_id` int(6) NOT NULL,
  `branch_id` int(6) NOT NULL,
  `user_id` int(11) NOT NULL,
  `customer_id` int(11) NOT NULL,
  `payment_type` enum('E','BP','BPM') NOT NULL DEFAULT 'E',
  `nominee_name` varchar(50) DEFAULT NULL,
  `nominee_relation` varchar(50) DEFAULT NULL,
  `nominee_aadhar` varchar(12) DEFAULT NULL,
  `referral_by` varchar(50) DEFAULT NULL,
  `referral_from` varchar(100) DEFAULT NULL,
  `appraised_value` decimal(12,3) DEFAULT NULL,
  `gold_rate` decimal(10,2) DEFAULT NULL,
  `loan_amount` decimal(15,2) DEFAULT NULL,
  `principle_payamount` decimal(15,2) DEFAULT 0.00,
  `actual_loan_amount` decimal(15,2) DEFAULT 0.00,
  `loan_tenure` smallint(6) DEFAULT NULL,
  `interest_calculation_period` enum('D','M','Y') DEFAULT 'M',
  `appraiser_fee` decimal(6,0) DEFAULT NULL,
  `interest_rate` decimal(5,2) DEFAULT NULL,
  `scheme_details` text DEFAULT NULL,
  `document_charges` int(6) DEFAULT NULL,
  `monthly_due` int(6) DEFAULT NULL,
  `customize_fine` int(6) DEFAULT NULL,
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
  `loan_status` enum('P','A','RN','C','O','R') NOT NULL DEFAULT 'P',
  `approved_at` datetime DEFAULT NULL,
  `approved_by` varchar(50) DEFAULT NULL,
  `business_loan_id` int(11) DEFAULT NULL,
  PRIMARY KEY (`loan_id`),
  KEY `tenant_id` (`tenant_id`),
  KEY `branch_id` (`branch_id`),
  KEY `user_id` (`user_id`),
  KEY `customer_id` (`customer_id`),
  KEY `idx_loan_approved` (`approved_at`),
  KEY `idx_loan_status` (`loan_status`)
) ENGINE=InnoDB AUTO_INCREMENT=186 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

-- Dumping data for table goldloan.loan: ~17 rows (approximately)
INSERT IGNORE INTO `loan` (`loan_id`, `tenant_id`, `branch_id`, `user_id`, `customer_id`, `payment_type`, `nominee_name`, `nominee_relation`, `nominee_aadhar`, `referral_by`, `referral_from`, `appraised_value`, `gold_rate`, `loan_amount`, `principle_payamount`, `actual_loan_amount`, `loan_tenure`, `interest_calculation_period`, `appraiser_fee`, `interest_rate`, `scheme_details`, `document_charges`, `monthly_due`, `customize_fine`, `loan_date`, `last_paid_date`, `next_due_date`, `current_month_number`, `no_of_due`, `packet_number_code`, `created_by`, `created_at`, `updated_by`, `updated_at`, `loan_status`, `approved_at`, `approved_by`, `business_loan_id`) VALUES
	(168, 1, 1, 27, 56, 'BPM', NULL, 'Brother', NULL, 'Newspaper', 'Newspaper', 96000.000, 14510.83, 30000.00, 0.00, 30000.00, 55, 'D', 0, 12.00, '"{\\"name\\":\\"SCHEMA A\\",\\"scheme_type\\":\\"day\\",\\"tiers\\":[{\\"duration_min\\":1,\\"duration_max\\":30,\\"interest_rate\\":12},{\\"duration_min\\":31,\\"duration_max\\":60,\\"interest_rate\\":15},{\\"duration_min\\":61,\\"duration_max\\":90,\\"interest_rate\\":19.99}]}"', 100, 271, 0, '2026-04-01', NULL, '2026-05-26', 1, 2, 'GL/GL/2026/000001', 'Admin@1', '2026-05-14 05:32:01', 'SYSTEM', '2026-06-24 07:38:07', 'C', NULL, NULL, 1),
	(169, 1, 1, 27, 56, 'BPM', NULL, 'Brother', NULL, 'Newspaper', 'Newspaper', 100000.000, 14437.56, 50000.00, 50000.00, 0.00, 50, 'D', 0, 12.00, '"{\\"name\\":\\"SCHEMA A\\",\\"scheme_type\\":\\"day\\",\\"tiers\\":[{\\"duration_min\\":1,\\"duration_max\\":30,\\"interest_rate\\":12},{\\"duration_min\\":31,\\"duration_max\\":60,\\"interest_rate\\":15},{\\"duration_min\\":61,\\"duration_max\\":90,\\"interest_rate\\":20}]}"', 0, 411, 0, '2026-01-01', '2026-06-24', '2026-02-20', 1, 2, 'GL/GL/2026/000002', 'Admin@1', '2026-05-15 07:34:23', 'SYSTEM', '2026-06-24 07:56:20', 'C', NULL, NULL, 2),
	(170, 1, 1, 27, 56, 'BPM', NULL, 'Brother', NULL, 'Newspaper', 'Newspaper', 60000.000, 14012.19, 10000.00, 5000.00, 5000.00, 10, 'D', 0, 12.00, '"{\\"name\\":\\"SCHEMA A\\",\\"scheme_type\\":\\"day\\",\\"tiers\\":[{\\"duration_min\\":1,\\"duration_max\\":30,\\"interest_rate\\":12},{\\"duration_min\\":31,\\"duration_max\\":60,\\"interest_rate\\":15},{\\"duration_min\\":61,\\"duration_max\\":90,\\"interest_rate\\":20}]}"', 1000, 33, 0, '2026-05-15', '2026-05-17', '2026-05-27', 1, 1, 'BR0001/GL/2026/000003', 'Admin@1', '2026-05-18 16:33:29', 'SYSTEM', '2026-06-24 07:40:33', 'C', NULL, NULL, 3),
	(171, 1, 1, 27, 56, 'BPM', NULL, 'Brother', NULL, 'Newspaper', 'Newspaper', 37035.000, 14012.19, 20000.00, 20000.00, 0.00, 15, 'D', 0, 12.00, '"{\\"name\\":\\"SCHEMA A\\",\\"scheme_type\\":\\"day\\",\\"tiers\\":[{\\"duration_min\\":1,\\"duration_max\\":30,\\"interest_rate\\":12},{\\"duration_min\\":31,\\"duration_max\\":60,\\"interest_rate\\":15},{\\"duration_min\\":61,\\"duration_max\\":90,\\"interest_rate\\":20}]}"', 0, 99, 0, '2026-05-01', '2026-05-18', '2026-05-16', 1, 1, 'BR0001/GL/2026/000004', 'Admin@1', '2026-05-18 17:37:49', 'SYSTEM', '2026-05-18 17:38:18', 'C', NULL, NULL, 4),
	(172, 1, 1, 27, 56, 'BPM', NULL, 'Brother', NULL, 'Newspaper', 'Newspaper', 15780.000, 14012.19, 5000.00, 5000.00, 0.00, 10, 'D', 0, 12.00, '"{\\"name\\":\\"SCHEMA A\\",\\"scheme_type\\":\\"day\\",\\"tiers\\":[{\\"duration_min\\":1,\\"duration_max\\":30,\\"interest_rate\\":12},{\\"duration_min\\":31,\\"duration_max\\":60,\\"interest_rate\\":15},{\\"duration_min\\":61,\\"duration_max\\":90,\\"interest_rate\\":20}]}"', 0, 16, 0, '2026-05-10', '2026-05-18', '2026-05-20', 1, 1, 'BR0001/GL/2026/000005', 'Admin@1', '2026-05-18 17:46:19', 'SYSTEM', '2026-05-18 17:48:09', 'C', NULL, NULL, 5),
	(173, 1, 1, 27, 56, 'BPM', NULL, 'Brother', NULL, 'Newspaper', 'Newspaper', 16000.000, 14012.19, 12000.00, 12000.00, 0.00, 10, 'D', 0, 12.00, '"{\\"name\\":\\"SCHEMA A\\",\\"scheme_type\\":\\"day\\",\\"tiers\\":[{\\"duration_min\\":1,\\"duration_max\\":30,\\"interest_rate\\":12},{\\"duration_min\\":31,\\"duration_max\\":60,\\"interest_rate\\":15},{\\"duration_min\\":61,\\"duration_max\\":90,\\"interest_rate\\":20}]}"', 0, 39, 0, '2026-05-10', '2026-05-18', '2026-05-20', 1, 1, 'BR0001/GL/2026/000006', 'Admin@1', '2026-05-18 17:51:36', 'SYSTEM', '2026-05-18 17:52:26', 'C', NULL, NULL, 6),
	(174, 1, 1, 27, 56, 'BPM', NULL, 'Brother', NULL, 'Newspaper', 'Newspaper', 19600.000, 14012.19, 14000.00, 14000.00, 0.00, 16, 'D', 0, 12.00, '"{\\"name\\":\\"SCHEMA A\\",\\"scheme_type\\":\\"day\\",\\"tiers\\":[{\\"duration_min\\":1,\\"duration_max\\":30,\\"interest_rate\\":12},{\\"duration_min\\":31,\\"duration_max\\":60,\\"interest_rate\\":15},{\\"duration_min\\":61,\\"duration_max\\":90,\\"interest_rate\\":20}]}"', 0, 74, 0, '2026-05-09', '2026-05-18', '2026-05-25', 1, 1, 'BR0001/GL/2026/000007', 'Admin@1', '2026-05-18 17:55:03', 'SYSTEM', '2026-05-18 17:55:26', 'C', NULL, NULL, 7),
	(175, 1, 1, 27, 56, 'BPM', NULL, 'Brother', NULL, 'Newspaper', 'Newspaper', 52000.000, 14012.19, 10000.00, 10000.00, 0.00, 15, 'D', 0, 12.00, '"{\\"name\\":\\"SCHEMA A\\",\\"scheme_type\\":\\"day\\",\\"tiers\\":[{\\"duration_min\\":1,\\"duration_max\\":30,\\"interest_rate\\":12},{\\"duration_min\\":31,\\"duration_max\\":60,\\"interest_rate\\":15},{\\"duration_min\\":61,\\"duration_max\\":90,\\"interest_rate\\":20}]}"', 0, 49, 0, '2026-05-07', '2026-05-18', '2026-05-22', 1, 1, 'BR0001/GL/2026/000008', 'Admin@1', '2026-05-18 17:59:07', 'SYSTEM', '2026-05-18 17:59:38', 'C', NULL, NULL, 8),
	(176, 1, 1, 27, 56, 'BPM', NULL, 'Brother', NULL, 'Newspaper', 'Newspaper', 30000.000, 13973.38, 20000.00, 20000.00, 0.00, 5, 'D', 0, 12.00, '"{\\"name\\":\\"SCHEMA A\\",\\"scheme_type\\":\\"day\\",\\"tiers\\":[{\\"duration_min\\":1,\\"duration_max\\":30,\\"interest_rate\\":12},{\\"duration_min\\":31,\\"duration_max\\":60,\\"interest_rate\\":15},{\\"duration_min\\":61,\\"duration_max\\":90,\\"interest_rate\\":20}]}"', 0, 33, 0, '2026-05-10', '2026-05-19', '2026-05-15', 1, 1, 'BR0001/GL/2026/000009', 'Admin@1', '2026-05-19 10:08:03', 'SYSTEM', '2026-05-19 10:08:42', 'C', NULL, NULL, 9),
	(177, 1, 1, 27, 56, 'BPM', NULL, 'Brother', NULL, 'Newspaper', 'Newspaper', 30000.000, 13973.38, 23000.00, 23000.00, 0.00, 14, 'D', 0, 12.00, '"{\\"name\\":\\"SCHEMA A\\",\\"scheme_type\\":\\"day\\",\\"tiers\\":[{\\"duration_min\\":1,\\"duration_max\\":30,\\"interest_rate\\":12},{\\"duration_min\\":31,\\"duration_max\\":60,\\"interest_rate\\":15},{\\"duration_min\\":61,\\"duration_max\\":90,\\"interest_rate\\":20}]}"', 0, 106, 0, '2026-05-13', '2026-05-19', '2026-05-27', 1, 1, 'BR0001/GL/2026/000010', 'Admin@1', '2026-05-19 10:12:04', 'SYSTEM', '2026-05-19 10:12:25', 'C', NULL, NULL, 10),
	(178, 1, 1, 27, 56, 'BPM', NULL, 'Brother', NULL, 'Newspaper', 'Newspaper', 36000.000, 14166.78, 25000.00, 25000.00, 0.00, 10, 'D', 0, 12.00, '"{\\"name\\":\\"SCHEMA A\\",\\"scheme_type\\":\\"day\\",\\"tiers\\":[{\\"duration_min\\":1,\\"duration_max\\":30,\\"interest_rate\\":12},{\\"duration_min\\":31,\\"duration_max\\":60,\\"interest_rate\\":15},{\\"duration_min\\":61,\\"duration_max\\":90,\\"interest_rate\\":20}]}"', 0, 82, 0, '2026-05-08', '2026-05-20', '2026-05-18', 1, 1, 'BR0001/GL/2026/000011', 'Admin@1', '2026-05-20 06:10:20', 'SYSTEM', '2026-05-20 06:11:05', 'C', NULL, NULL, 11),
	(179, 1, 1, 27, 56, 'BPM', NULL, 'Brother', NULL, 'Newspaper', 'Newspaper', 24000.000, 13954.23, 10000.00, 5500.00, 4500.00, 10, 'D', 0, 12.00, '"{\\"name\\":\\"SCHEMA A\\",\\"scheme_type\\":\\"day\\",\\"tiers\\":[{\\"duration_min\\":1,\\"duration_max\\":30,\\"interest_rate\\":12},{\\"duration_min\\":31,\\"duration_max\\":60,\\"interest_rate\\":15},{\\"duration_min\\":61,\\"duration_max\\":90,\\"interest_rate\\":20}]}"', 0, 33, 0, '2026-06-26', '2026-06-30', '2026-07-06', 1, 1, 'BR0001/GL/2026/000012', 'Admin@1', '2026-05-21 04:44:11', 'Admin@1', '2026-07-19 18:40:00', 'O', NULL, NULL, 12),
	(180, 1, 1, 27, 56, 'BPM', NULL, 'Brother', NULL, 'Newspaper', 'Newspaper', 80000.000, 13954.23, 12000.00, 0.00, 12000.00, 10, 'D', 0, 12.00, '"{\\"name\\":\\"SCHEMA A\\",\\"scheme_type\\":\\"day\\",\\"tiers\\":[{\\"duration_min\\":1,\\"duration_max\\":30,\\"interest_rate\\":12},{\\"duration_min\\":31,\\"duration_max\\":60,\\"interest_rate\\":15},{\\"duration_min\\":61,\\"duration_max\\":90,\\"interest_rate\\":20}]}"', 0, 39, 0, '2026-05-18', NULL, '2026-05-28', 1, 1, 'BR0001/GL/2026/000013', 'Admin@1', '2026-05-21 07:16:13', 'SYSTEM', '2026-07-19 18:40:00', 'O', NULL, NULL, 13),
	(181, 1, 1, 27, 56, 'BPM', NULL, 'Brother', NULL, 'Newspaper', 'Newspaper', 98000.000, 13954.23, 15000.00, 0.00, 15000.00, 10, 'D', 0, 12.00, '"{\\"name\\":\\"SCHEMA A\\",\\"scheme_type\\":\\"day\\",\\"tiers\\":[{\\"duration_min\\":1,\\"duration_max\\":30,\\"interest_rate\\":12},{\\"duration_min\\":31,\\"duration_max\\":60,\\"interest_rate\\":15},{\\"duration_min\\":61,\\"duration_max\\":90,\\"interest_rate\\":20}]}"', 0, 49, 0, '2026-05-16', NULL, '2026-05-26', 1, 1, 'BR0001/GL/2026/000014', 'Admin@1', '2026-05-21 09:13:14', 'Admin@1', '2026-07-19 18:40:00', 'O', NULL, NULL, 14),
	(182, 1, 1, 1, 1, 'E', NULL, NULL, NULL, NULL, NULL, NULL, NULL, 50000.00, 0.00, 0.00, NULL, 'M', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 1, NULL, NULL, 'admin', '2026-06-25 16:01:38', NULL, NULL, 'P', NULL, NULL, NULL),
	(184, 1, 1, 27, 63, 'BPM', '', 'Brother', '', 'Newspaper', 'Newspaper', 8900.000, 12382.82, 5000.00, 0.00, 5000.00, 10, 'D', 0, 12.00, '{"name":"SCHEMA A","scheme_type":"day","tiers":[{"duration_min":1,"duration_max":30,"interest_rate":12},{"duration_min":31,"duration_max":60,"interest_rate":15},{"duration_min":61,"duration_max":90,"interest_rate":20}]}', 0, 17, 0, '2026-07-03', NULL, '2026-07-12', 1, 1, 'BR0001/GL/2026/000015', 'Admin@1', '2026-07-02 05:56:43', 'Admin@1', '2026-07-03 16:53:04', 'P', NULL, NULL, 15),
	(185, 1, 1, 27, 64, 'BPM', NULL, 'Brother', NULL, 'Newspaper', 'Newspaper', 144000.000, 12382.82, 100000.00, 0.00, 100000.00, 10, 'D', 0, 12.00, '"{\\"name\\":\\"SCHEMA A\\",\\"scheme_type\\":\\"day\\",\\"tiers\\":[{\\"duration_min\\":1,\\"duration_max\\":30,\\"interest_rate\\":12},{\\"duration_min\\":31,\\"duration_max\\":60,\\"interest_rate\\":15},{\\"duration_min\\":61,\\"duration_max\\":90,\\"interest_rate\\":20}]}"', 0, 329, 0, '2026-07-19', NULL, '2026-07-29', 1, 1, 'BR0001/GL/2026/000016', 'Admin@1', '2026-07-03 11:25:17', 'Admin@1', '2026-07-18 06:21:11', 'A', NULL, NULL, 16);

-- Dumping structure for table goldloan.loan_gold
CREATE TABLE IF NOT EXISTS `loan_gold` (
  `loan_id` int(11) NOT NULL,
  `gold_id` int(11) NOT NULL,
  PRIMARY KEY (`loan_id`,`gold_id`),
  KEY `gold_id` (`gold_id`),
  CONSTRAINT `loan_gold_ibfk_1` FOREIGN KEY (`loan_id`) REFERENCES `loan` (`loan_id`) ON DELETE CASCADE,
  CONSTRAINT `loan_gold_ibfk_2` FOREIGN KEY (`gold_id`) REFERENCES `gold` (`gold_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

-- Dumping data for table goldloan.loan_gold: ~16 rows (approximately)
INSERT IGNORE INTO `loan_gold` (`loan_id`, `gold_id`) VALUES
	(168, 186),
	(169, 187),
	(170, 188),
	(171, 189),
	(172, 190),
	(173, 191),
	(174, 192),
	(175, 193),
	(176, 194),
	(177, 195),
	(178, 196),
	(179, 197),
	(180, 198),
	(181, 199),
	(184, 201),
	(185, 202);

-- Dumping structure for table goldloan.loan_status_history
CREATE TABLE IF NOT EXISTS `loan_status_history` (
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
) ENGINE=InnoDB AUTO_INCREMENT=407 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

-- Dumping data for table goldloan.loan_status_history: ~77 rows (approximately)
INSERT IGNORE INTO `loan_status_history` (`history_id`, `loan_id`, `old_status`, `new_status`, `changed_by`, `changed_at`, `remarks`) VALUES
	(315, 168, 'P', 'A', 'Admin@1', '2026-05-14 05:32:19', 'Loan status changed: P → A'),
	(316, 168, 'PAYMENT:192:D1', 'PAYMENT_DELETED:192', 'SYSTEM', '2026-05-14 05:41:48', 'Payment 192 deleted: reversed ₹0 principal, next_due_date reduced by 30 days (due_amount: 272)'),
	(317, 168, 'A', 'P', 'Admin@1', '2026-05-14 05:42:02', 'Loan status changed: A → P'),
	(318, 168, 'P', 'O', 'Admin@1', '2026-05-14 05:42:31', 'Auto-overdue: next_due_date 2026-04-12 passed'),
	(319, 168, 'O', 'P', 'Admin@1', '2026-05-14 08:17:26', 'Loan status changed: O → P'),
	(320, 168, 'P', 'A', 'Admin@1', '2026-05-14 08:17:43', 'Loan status changed: P → A'),
	(321, 168, 'PAYMENT:193:D1', 'PAYMENT_DELETED:193', 'SYSTEM', '2026-05-14 08:29:08', 'Payment 193 deleted: reversed ₹0 principal, next_due_date reduced by 30 days (due_amount: 272)'),
	(322, 169, 'P', 'A', 'Admin@1', '2026-05-15 07:34:37', 'Loan status changed: P → A'),
	(323, 169, 'A', 'P', 'Admin@1', '2026-05-15 07:35:11', 'Loan status changed: A → P'),
	(324, 169, 'P', 'O', 'Admin@1', '2026-05-15 07:35:20', 'Auto-overdue: next_due_date 2026-03-03 passed'),
	(325, 170, 'P', 'A', 'Admin@1', '2026-05-18 16:33:43', 'Loan status changed: P → A'),
	(326, 171, 'P', 'A', 'Admin@1', '2026-05-18 17:38:02', 'Loan status changed: P → A'),
	(327, 172, 'P', 'A', 'Admin@1', '2026-05-18 17:46:32', 'Loan status changed: P → A'),
	(328, 173, 'P', 'A', 'Admin@1', '2026-05-18 17:51:48', 'Loan status changed: P → A'),
	(329, 174, 'P', 'A', 'Admin@1', '2026-05-18 17:55:13', 'Loan status changed: P → A'),
	(330, 175, 'P', 'A', 'Admin@1', '2026-05-18 17:59:19', 'Loan status changed: P → A'),
	(331, 176, 'P', 'A', 'Admin@1', '2026-05-19 10:08:22', 'Loan status changed: P → A'),
	(332, 177, 'P', 'A', 'Admin@1', '2026-05-19 10:12:12', 'Loan status changed: P → A'),
	(333, 178, 'P', 'A', 'Admin@1', '2026-05-20 06:10:45', 'Loan status changed: P → A'),
	(334, 179, 'P', 'A', 'Admin@1', '2026-05-21 04:44:23', 'Loan status changed: P → A'),
	(335, 180, 'P', 'A', 'Admin@1', '2026-05-21 07:16:23', 'Loan status changed: P → A'),
	(336, 180, 'PAYMENT:209:D1', 'PAYMENT_DELETED:209', 'SYSTEM', '2026-05-21 07:17:54', 'Payment 209 deleted: reversed ₹5000 principal, next_due_date reduced by 30 days (due_amount: 40)'),
	(337, 180, 'A', 'P', 'Admin@1', '2026-05-21 07:19:32', 'Loan status changed: A → P'),
	(338, 180, 'P', 'O', 'Admin@1', '2026-05-21 07:19:41', 'Auto-overdue: next_due_date 2026-05-19 passed'),
	(339, 180, 'PAYMENT:210:D1', 'PAYMENT_DELETED:210', 'SYSTEM', '2026-05-21 07:20:13', 'Payment 210 deleted: reversed ₹2000 principal, next_due_date reduced by 30 days (due_amount: 40)'),
	(340, 180, 'O', 'P', 'Admin@1', '2026-05-21 07:29:19', 'Loan status changed: O → P'),
	(341, 180, 'P', 'O', 'Admin@1', '2026-05-21 07:29:28', 'Auto-overdue: next_due_date 2026-05-20 passed'),
	(347, 180, 'PAYMENT:211:D1', 'PAYMENT_DELETED:211', 'SYSTEM', '2026-05-21 07:38:24', 'Payment 211 deleted: reversed ₹1000 principal, next_due_date recalculated using tenure days'),
	(348, 180, 'O', 'P', 'Admin@1', '2026-05-21 07:45:54', 'Loan status changed: O → P'),
	(349, 180, 'P', 'A', 'Admin@1', '2026-05-21 07:46:03', 'Loan status changed: P → A'),
	(350, 180, 'PAYMENT:212:D1', 'PAYMENT_DELETED:212', 'SYSTEM', '2026-05-21 07:46:27', 'Payment 212 deleted: reversed ₹2000 principal, next_due_date recalculated from remaining payment history'),
	(351, 180, 'A', 'P', 'Admin@1', '2026-05-21 07:51:23', 'Loan status changed: A → P'),
	(352, 180, 'P', 'A', 'Admin@1', '2026-05-21 07:51:33', 'Loan status changed: P → A'),
	(353, 180, 'PAYMENT:213:D1', 'PAYMENT_DELETED:213', 'SYSTEM', '2026-05-21 07:52:09', 'Payment 213 deleted: reversed ₹5000 principal, next_due_date recalculated from remaining payment history'),
	(354, 181, 'P', 'A', 'Admin@1', '2026-05-21 09:14:19', 'Loan status changed: P → A'),
	(355, 168, 'PAYMENT:197:D2', 'PAYMENT_DELETED:197', 'SYSTEM', '2026-06-24 07:37:58', 'Payment 197 deleted: reversed ₹30000 principal, next_due_date recalculated from remaining payment history'),
	(356, 168, 'PAYMENT:194:D1', 'PAYMENT_DELETED:194', 'SYSTEM', '2026-06-24 07:38:07', 'Payment 194 deleted: reversed ₹0 principal, next_due_date recalculated from remaining payment history'),
	(357, 170, 'PAYMENT:199:D2', 'PAYMENT_DELETED:199', 'SYSTEM', '2026-06-24 07:40:33', 'Payment 199 deleted: reversed ₹5000 principal, next_due_date recalculated from remaining payment history'),
	(358, 169, 'PAYMENT:195:D1', 'PAYMENT_DELETED:195', 'SYSTEM', '2026-06-24 07:54:01', 'Payment 195 deleted: reversed ₹50000 principal, next_due_date recalculated from remaining payment history'),
	(359, 181, 'PAYMENT:215:D1', 'PAYMENT_DELETED:215', 'SYSTEM', '2026-06-24 07:59:20', 'Payment 215 deleted: reversed ₹15000 principal, next_due_date recalculated from remaining payment history'),
	(360, 181, 'PAYMENT:219:D2', 'PAYMENT_DELETED:219', 'SYSTEM', '2026-06-24 08:06:57', 'Payment 219 deleted: reversed ₹10000 principal, next_due_date recalculated from remaining payment history'),
	(361, 181, 'PAYMENT:220:D2', 'PAYMENT_DELETED:220', 'admin@1', '2026-06-25 05:38:38', 'Payment 220 deleted: reversed ₹0 principal, next_due_date recalculated from remaining payment history'),
	(362, 179, 'PAYMENT:208:D1', 'PAYMENT_DELETED:208', 'SYSTEM', '2026-06-25 11:49:56', 'Payment 208 deleted: reversed ₹10000 principal, next_due_date recalculated from remaining payment history'),
	(363, 179, 'PAYMENT:208:D1', 'PAYMENT_DELETED:208', 'admin@1', '2026-06-25 11:54:56', 'Payment 208 deleted: reversed ₹10000 principal, next_due_date recalculated from remaining payment history'),
	(364, 179, 'PAYMENT:208:D1', 'PAYMENT_DELETED:208', 'admin@1', '2026-06-25 12:03:18', 'Payment 208 deleted: reversed ₹10000 principal, next_due_date recalculated from remaining payment history'),
	(365, 179, 'PAYMENT:208:D1', 'PAYMENT_DELETED:208', 'admin@1', '2026-06-25 12:06:16', 'Payment 208 deleted: reversed ₹10000 principal, next_due_date recalculated from remaining payment history'),
	(366, 180, 'PAYMENT:214:D1', 'PAYMENT_DELETED:214', 'admin@1', '2026-06-25 12:12:59', 'Payment 214 deleted: reversed ₹12000 principal, next_due_date recalculated from remaining payment history'),
	(367, 179, 'A', 'P', 'Admin@1', '2026-06-25 13:55:52', 'Loan status changed: A → P'),
	(368, 179, 'P', 'O', 'Admin@1', '2026-06-25 14:09:10', 'Auto-overdue: next_due_date 2026-05-25 passed'),
	(369, 179, 'PAYMENT:223:D1', 'PAYMENT_DELETED:223', 'SYSTEM', '2026-06-25 14:31:11', 'Payment 223 deleted'),
	(370, 179, 'O', 'P', 'Admin@1', '2026-06-25 14:31:27', 'Loan status changed: O → P'),
	(371, 179, 'P', 'O', 'Admin@1', '2026-06-25 14:51:00', 'Auto-overdue: next_due_date 2026-06-16 passed'),
	(372, 180, 'PAYMENT:222:D1', 'PAYMENT_DELETED:222', 'SYSTEM', '2026-06-29 12:56:33', 'Payment 222 deleted'),
	(373, 179, 'O', 'P', 'Admin@1', '2026-06-30 11:47:03', 'Loan status changed: O → P'),
	(374, 179, 'P', 'O', 'Admin@1', '2026-06-30 12:10:13', 'Auto-overdue: next_due_date 2026-06-16 passed'),
	(375, 179, 'O', 'P', 'Admin@1', '2026-06-30 12:11:27', 'Loan status changed: O → P'),
	(376, 179, 'P', 'A', 'Admin@1', '2026-06-30 12:12:39', 'Loan status changed: P → A'),
	(377, 179, 'A', 'P', 'Admin@1', '2026-06-30 12:18:05', 'Loan status changed: A → P'),
	(378, 179, 'P', 'A', 'Admin@1', '2026-06-30 12:23:08', 'Loan status changed: P → A'),
	(379, 179, 'A', 'P', 'Admin@1', '2026-06-30 12:24:35', 'Loan status changed: A → P'),
	(380, 179, 'P', 'A', 'Admin@1', '2026-06-30 12:28:33', 'Loan status changed: P → A'),
	(381, 181, 'PAYMENT:218:D1', 'PAYMENT_DELETED:218', 'Admin@1', '2026-06-30 15:57:28', 'Payment 218 deleted'),
	(383, 181, 'PAYMENT:221:D3', 'PAYMENT_DELETED:221', 'Admin@1', '2026-07-01 10:04:25', 'Payment 221 deleted'),
	(384, 181, 'PAYMENT:225:D1', 'PAYMENT_DELETED:225', 'Admin@1', '2026-07-01 10:06:21', 'Payment 225 deleted'),
	(391, 184, 'P', 'A', 'Admin@1', '2026-07-02 05:56:54', 'Loan status changed: P → A'),
	(392, 184, 'A', 'P', 'Admin@1', '2026-07-02 05:57:15', 'Loan status changed: A → P'),
	(393, 184, 'P', 'A', 'Admin@1', '2026-07-02 05:57:23', 'Loan status changed: P → A'),
	(394, 184, 'PAYMENT:226:D1', 'PAYMENT_DELETED:226', 'SYSTEM', '2026-07-02 05:57:58', 'Payment 226 deleted: reversed ₹5000 principal, next_due_date recalculated from remaining payment history'),
	(395, 184, 'PAYMENT:227:D1', 'PAYMENT_DELETED:227', 'Admin@1', '2026-07-02 06:59:18', 'Payment 227 deleted'),
	(396, 184, 'PAYMENT:230:D3', 'PAYMENT_DELETED:230', 'Admin@1', '2026-07-02 07:57:44', 'Payment 230 deleted'),
	(397, 184, 'PAYMENT:229:D2', 'PAYMENT_DELETED:229', 'Admin@1', '2026-07-02 08:11:22', 'Payment 229 deleted'),
	(398, 184, 'PAYMENT:232:D3', 'PAYMENT_DELETED:232', 'Admin@1', '2026-07-02 08:17:56', 'Payment 232 deleted'),
	(400, 184, 'PAYMENT:231:D2', 'PAYMENT_DELETED:231', 'Admin@1', '2026-07-03 11:11:18', 'Payment 231 deleted'),
	(401, 184, 'PAYMENT:233:D2', 'PAYMENT_DELETED:233', 'Admin@1', '2026-07-03 11:13:01', 'Payment 233 deleted'),
	(402, 184, 'PAYMENT:228:D1', 'PAYMENT_DELETED:228', 'Admin@1', '2026-07-03 11:13:04', 'Payment 228 deleted'),
	(405, 184, 'A', 'P', 'Admin@1', '2026-07-03 11:22:30', 'Loan status changed: A → P'),
	(406, 185, 'P', 'A', 'Admin@1', '2026-07-18 06:21:11', 'Loan status changed: P → A');

-- Dumping structure for table goldloan.login_history
CREATE TABLE IF NOT EXISTS `login_history` (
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
) ENGINE=InnoDB AUTO_INCREMENT=333 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

-- Dumping data for table goldloan.login_history: ~102 rows (approximately)
INSERT IGNORE INTO `login_history` (`log_id`, `tenant_id`, `branch_id`, `user_id`, `session_id`, `login_time`, `logout_time`, `ip_address`, `device_info`, `browser_info`, `created_at`) VALUES
	(227, 1, 0, 1, 'f9774af3-203f-4dd9-b036-f3c8979175e7', '2026-05-12 14:33:21', '2026-05-12 14:35:20', '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-12 14:33:21'),
	(228, 1, 0, 27, 'a6625823-e4ae-405a-bd2f-8e6deec691a4', '2026-05-12 14:35:30', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-12 14:35:30'),
	(229, 1, 0, 1, '546f7875-81fe-4108-87ce-d24c64c7008c', '2026-05-12 14:44:04', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-12 14:44:04'),
	(230, 1, 1, 27, 'bbc5c902-05cc-4449-b70c-df6f530855e6', '2026-05-13 12:47:36', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-13 12:47:36'),
	(231, 1, 1, 27, 'a7ecb383-0e71-4574-b43c-480198560b54', '2026-05-14 05:26:41', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-14 05:26:41'),
	(232, 1, 1, 27, '3d4a62fc-2c75-4888-8bf2-1e09fc4bcc2e', '2026-05-14 05:35:47', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-14 05:35:47'),
	(233, 1, 1, 27, 'aaecd306-1482-47b7-9b06-753ceede762c', '2026-05-14 08:17:00', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-14 08:17:00'),
	(234, 1, 1, 27, '04274d82-469d-4f2b-8886-d22f613f77bc', '2026-05-15 06:27:11', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-15 06:27:11'),
	(235, 1, 1, 27, '52392c1c-d6dd-43bf-9522-c729e2bafc23', '2026-05-15 06:35:38', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-15 06:35:38'),
	(236, 1, 1, 27, '49c9041a-00b9-4f86-a0f2-561fac4d4294', '2026-05-15 06:36:25', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-15 06:36:25'),
	(237, 1, 1, 27, 'd7ea557a-ecca-40cf-9691-92449dac60aa', '2026-05-15 06:42:47', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-15 06:42:47'),
	(238, 1, 1, 27, 'b232089d-5c7a-4145-9b0b-574e89e2234f', '2026-05-15 06:43:19', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-15 06:43:19'),
	(239, 1, 1, 27, 'fa4c94ad-4b55-4c03-ab35-2c9018bd7cfd', '2026-05-15 06:44:17', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-15 06:44:17'),
	(240, 1, 1, 27, '90a87303-0452-4c5e-93ad-778ff75048bc', '2026-05-15 06:46:58', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-15 06:46:58'),
	(241, 1, 1, 27, '21c73d24-b52b-4487-93af-c3bb43baeda5', '2026-05-15 06:49:34', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-15 06:49:34'),
	(242, 1, 1, 27, '9c001bfd-424d-4ac7-b7e1-0a7af9aebb37', '2026-05-15 06:52:51', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-15 06:52:51'),
	(243, 1, 1, 27, '6860d9bf-3d1e-4fa6-bcb3-768856d14dba', '2026-05-15 07:08:41', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-15 07:08:41'),
	(244, 1, 1, 27, '88fad58a-c7ca-44c5-9f2f-ba4e16876da0', '2026-05-15 07:11:18', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-15 07:11:18'),
	(245, 1, 1, 27, '551908b1-3409-455f-8fc1-8c7db70433fd', '2026-05-15 07:13:24', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-15 07:13:24'),
	(246, 1, 1, 27, '6e5d11ab-1652-4d4e-9c90-aca85165dcae', '2026-05-15 07:15:54', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-15 07:15:54'),
	(247, 1, 1, 27, '857843e0-f12f-4728-b109-2e0d59cee752', '2026-05-15 07:16:23', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-15 07:16:23'),
	(248, 1, 1, 27, '282cf3e5-b9dd-4a01-8ba0-1907be5a9eb6', '2026-05-15 07:18:15', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-15 07:18:15'),
	(249, 1, 1, 27, 'aa83aba2-2187-4a0a-8a5f-6e6de8466e35', '2026-05-15 07:56:08', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-15 07:56:08'),
	(250, 1, 1, 27, 'bb65fc0c-c49c-4836-97bb-e7e28609e6ef', '2026-05-15 08:00:57', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-15 08:00:57'),
	(251, 1, 1, 27, '96fb3a1b-1cec-4b44-8620-23de5d138279', '2026-05-15 08:22:05', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-15 08:22:05'),
	(252, 1, 1, 27, '32db25c1-1500-4743-b1dc-0be9dd2fd618', '2026-05-15 08:24:04', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-15 08:24:04'),
	(253, 1, 1, 27, 'dfc6d752-f75c-4a51-9a91-6e5f56c33ee4', '2026-05-15 08:27:37', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-15 08:27:37'),
	(254, 1, 1, 27, '0f504214-d24d-449c-8021-1f7c18ab5f2a', '2026-05-15 08:34:16', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-15 08:34:16'),
	(255, 1, 1, 27, 'f5726be9-c8b2-432b-8832-d3a099bb4203', '2026-05-15 09:16:04', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-15 09:16:04'),
	(256, 1, 1, 27, '605a151c-0647-4027-9d47-14b5fc914798', '2026-05-15 09:26:29', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-15 09:26:29'),
	(257, 1, 1, 27, 'b63882cc-70b6-4bad-a933-088ca2963bdf', '2026-05-15 09:29:38', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-15 09:29:38'),
	(258, 1, 1, 27, '79266169-0b87-432d-bf62-460d6e1b16a5', '2026-05-15 09:30:57', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-15 09:30:57'),
	(259, 1, 1, 27, 'ecee0143-6b4c-4294-b012-8d708461ed5d', '2026-05-15 09:34:28', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-15 09:34:28'),
	(260, 1, 1, 27, 'ddb58fc9-79e8-43a8-a401-cfcf8f1351f4', '2026-05-15 09:35:06', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-15 09:35:06'),
	(261, 1, 1, 27, 'ee342c43-76ad-4583-8389-fd36b9b4e087', '2026-05-15 09:36:49', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-15 09:36:49'),
	(262, 1, 1, 27, '08db3cb1-fdb3-4d30-988a-485a49fc7b87', '2026-05-15 09:38:55', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-15 09:38:55'),
	(263, 1, 1, 27, '96987acb-1f71-458c-9783-0a00810aba5e', '2026-05-15 09:39:24', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-15 09:39:24'),
	(264, 1, 1, 27, '92d8716c-8514-4ec6-a346-57ab26c6a3d7', '2026-05-15 09:42:13', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-15 09:42:13'),
	(265, 1, 1, 27, '8044a4f7-092d-4b25-8689-23fd0f6f5e54', '2026-05-15 09:42:47', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-15 09:42:47'),
	(266, 1, 1, 27, '5258a397-9f14-475c-88c8-53442b6345d2', '2026-05-15 09:44:09', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-15 09:44:09'),
	(267, 1, 1, 27, '1b45234a-50e3-4b37-938a-a71b0f5c4e55', '2026-05-15 09:45:07', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-15 09:45:07'),
	(268, 1, 1, 27, 'a6c9b885-a401-452f-a3f3-f93479374de3', '2026-05-15 09:51:19', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-15 09:51:19'),
	(269, 1, 1, 27, '4be1a320-73fd-4df1-a392-0aeffc5cab74', '2026-05-15 09:52:43', '2026-05-15 09:52:49', '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-15 09:52:43'),
	(270, 1, 1, 27, '87764a09-3e7f-4b88-aafa-d2d2511c4143', '2026-05-16 08:15:21', '2026-05-16 08:21:32', '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-16 08:15:21'),
	(271, 1, 1, 27, 'a4ddc674-57a3-4198-9995-fe1d715bc409', '2026-05-16 08:22:05', '2026-05-16 08:22:15', '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-16 08:22:05'),
	(272, 1, 1, 27, '82d6b014-0556-4b10-b92b-87feef24d2e8', '2026-05-16 08:22:32', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-16 08:22:32'),
	(273, 1, 1, 27, '516a64fa-3d0c-4027-b0c3-9c60dd15725d', '2026-05-18 10:34:04', '2026-05-18 10:47:46', '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-18 10:34:04'),
	(274, 1, 1, 27, '23772f7e-1030-417e-84e0-562d50ae736f', '2026-05-18 10:48:02', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-18 10:48:02'),
	(275, 1, 1, 27, '7a6f8c4e-ee7d-422d-b528-54f64a98fa85', '2026-05-18 13:01:58', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-18 13:01:58'),
	(276, 1, 1, 27, 'ab9185f0-18b9-4f55-b120-fa9d04dd972e', '2026-05-18 13:11:02', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-18 13:11:02'),
	(277, 1, 1, 27, 'bd242092-bea2-4b50-8364-2cd0ecb9cf0e', '2026-05-18 15:46:53', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-18 15:46:53'),
	(278, 1, 1, 27, '46068459-d72b-46df-8443-fef84d355657', '2026-05-18 15:47:34', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-18 15:47:34'),
	(279, 1, 1, 27, '6adc3d44-27d3-471f-ada5-3d9bbe6d68ad', '2026-05-18 16:01:08', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-18 16:01:08'),
	(280, 1, 1, 27, '9a9c43f3-24d9-44d5-b00f-f2808c2737d8', '2026-05-18 16:06:28', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-18 16:06:28'),
	(281, 1, 1, 27, '2f02c3df-2bc4-4a9e-873e-7ea877e5bdad', '2026-05-18 16:09:51', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-18 16:09:51'),
	(282, 1, 1, 27, 'b7f2e7a9-8b8f-45ae-83c9-796aee090b6d', '2026-05-18 16:14:06', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-18 16:14:06'),
	(283, 1, 1, 27, '76c8d785-f4d9-4665-96d6-05839942bc2d', '2026-05-18 16:17:56', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-18 16:17:56'),
	(284, 1, 1, 27, 'de85fab6-d8bb-4318-a68a-a9da637c5478', '2026-05-18 16:31:01', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-18 16:31:01'),
	(285, 1, 1, 27, '15e2b574-f463-4556-93af-f809ffb3d27b', '2026-05-18 16:31:55', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-18 16:31:55'),
	(286, 1, 1, 27, 'b3303bb0-eb96-4e13-9d56-01ee5cb25af4', '2026-05-19 05:26:56', '2026-05-19 05:30:31', '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-19 05:26:56'),
	(287, 1, 1, 27, 'ee3e2b9b-15c4-414d-899d-030fede1be24', '2026-05-19 05:38:02', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-19 05:38:02'),
	(288, 1, 1, 27, 'e816853d-dbef-48ce-afcf-0a37d0b189e2', '2026-05-19 07:24:52', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-19 07:24:52'),
	(289, 1, 1, 27, '09df85cc-df12-4a2a-8b51-59f87f8f548f', '2026-05-19 10:07:17', '2026-05-19 10:10:13', '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-19 10:07:17'),
	(290, 1, 1, 27, 'ddf7e520-2b12-4a2c-939e-2df7e0bc427c', '2026-05-19 10:10:24', '2026-05-19 10:11:10', '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-19 10:10:24'),
	(291, 1, 1, 27, '0ac947b1-c16e-4a13-a962-7cb26c458e00', '2026-05-19 10:11:28', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-19 10:11:28'),
	(292, 1, 1, 27, '3138eecb-0e49-4697-8b93-3a01d718e7ad', '2026-05-20 06:09:29', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-20 06:09:29'),
	(293, 1, 1, 27, '2dd51e44-f024-498c-976f-7b20175d1a32', '2026-05-21 04:42:58', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-21 04:42:58'),
	(294, 1, 1, 27, '505d8f3c-332e-454f-aaec-78943cf31014', '2026-05-21 07:00:05', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-21 07:00:05'),
	(295, 1, 1, 27, '5def83e7-76d3-4d0a-8ec9-ec17804c5d17', '2026-05-21 08:52:16', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-21 08:52:16'),
	(296, 1, 1, 27, '24b071df-8d40-4cce-a88f-0256d541545b', '2026-05-25 05:39:28', '2026-05-25 05:46:44', '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-25 05:39:28'),
	(297, 1, 1, 27, 'ea5c0a7b-4527-47c2-ac16-daa0de4392ec', '2026-05-25 05:50:28', '2026-05-25 05:50:50', '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-25 05:50:28'),
	(298, 1, 1, 27, '5a677182-cb31-497f-93f6-280d436fb11c', '2026-05-25 06:00:51', '2026-05-25 06:00:56', '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-25 06:00:51'),
	(299, 1, 1, 27, '2061e665-a8c6-48f5-9122-24272a219260', '2026-05-25 06:26:22', '2026-05-25 07:41:40', '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-25 06:26:22'),
	(300, 1, 1, 27, 'a20569f6-3874-41bb-ab96-84000801cbfd', '2026-05-25 06:29:24', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-25 06:29:24'),
	(301, 10, 0, 29, 'c821493e-b0db-4a4a-8b26-7c383cb153ab', '2026-05-25 09:59:00', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-25 09:59:00'),
	(302, 10, 0, 29, '332a509a-d15a-4302-9d49-a678a0bb338e', '2026-05-25 10:04:01', '2026-05-25 10:06:10', '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-25 10:04:01'),
	(303, 1, 1, 27, 'a89d21f4-b812-44d3-9734-fcbeadf9c859', '2026-05-25 10:58:02', '2026-05-25 10:58:37', '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-25 10:58:02'),
	(304, 1, 1, 27, 'a3c3ea51-0359-4b74-8179-1c8aa462a83d', '2026-05-25 13:50:14', '2026-05-25 14:13:59', '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-25 13:50:14'),
	(305, 1, 1, 27, '57cc5833-020d-4c14-a393-3cc4c442244d', '2026-05-25 14:14:12', '2026-05-25 14:16:28', '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-25 14:14:12'),
	(306, 1, 1, 27, 'c515908f-01ba-45e3-bbca-cdac70920dd2', '2026-05-25 14:16:43', NULL, '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-25 14:16:43'),
	(307, 1, 1, 27, 'f81026ee-41e9-42cc-a842-067755bd1fc9', '2026-05-25 17:59:25', '2026-05-25 18:06:11', '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-25 17:59:25'),
	(308, 1, 1, 27, 'd9947415-9695-4f50-82a6-97323cf92c5f', '2026-05-25 18:11:22', '2026-05-25 18:11:26', '127.0.0.1', 'Desktop', 'Chrome 148.0.0.0', '2026-05-25 18:11:22'),
	(309, 1, 1, 27, '00f1f5f1-cfa2-4692-8742-b5539c5d7534', '2026-06-24 07:24:28', '2026-06-24 07:36:35', '127.0.0.1', 'Desktop', 'Chrome 149.0.0.0', '2026-06-24 07:24:28'),
	(310, 1, 1, 27, 'c4595a3c-97a2-4bea-bf18-de5a7b61847e', '2026-06-24 07:37:00', NULL, '127.0.0.1', 'Desktop', 'Chrome 149.0.0.0', '2026-06-24 07:37:00'),
	(311, 1, 1, 27, '4a0dbf70-0d45-4253-9fd2-0c900fa2d961', '2026-06-24 08:02:39', NULL, '127.0.0.1', 'Desktop', 'Chrome 149.0.0.0', '2026-06-24 08:02:39'),
	(312, 1, 1, 27, '566ae74b-ef1a-443c-8356-529ccc5fd94e', '2026-06-24 08:03:11', NULL, '127.0.0.1', 'Desktop', 'Chrome 149.0.0.0', '2026-06-24 08:03:11'),
	(313, 1, 1, 27, 'd982605a-d0a6-491e-a376-dd3b4be46fb4', '2026-06-25 05:23:33', '2026-06-25 16:17:40', '127.0.0.1', 'Desktop', 'Chrome 149.0.0.0', '2026-06-25 05:23:33'),
	(314, 1, 1, 27, '4e118a97-fa52-44a5-a2d6-2fcb47d16e36', '2026-06-25 16:18:19', NULL, '127.0.0.1', 'Desktop', 'Chrome 149.0.0.0', '2026-06-25 16:18:19'),
	(315, 1, 1, 27, 'f1f3adca-13ce-4612-a42b-a780be94c67e', '2026-06-27 09:18:33', NULL, '127.0.0.1', 'Desktop', 'Chrome 149.0.0.0', '2026-06-27 09:18:33'),
	(316, 1, 1, 27, '8af4bd00-9395-4515-a1bc-0cfe319b1753', '2026-06-29 11:07:52', NULL, '127.0.0.1', 'Desktop', 'Chrome 149.0.0.0', '2026-06-29 11:07:52'),
	(317, 1, 1, 27, '49cdf0d6-89df-41e6-ae01-ae7c7ae35092', '2026-06-30 11:46:32', '2026-06-30 12:22:06', '127.0.0.1', 'Desktop', 'Chrome 149.0.0.0', '2026-06-30 11:46:32'),
	(318, 1, 1, 27, '87297da1-ce95-470d-bd89-c2cfd3426dcf', '2026-06-30 12:22:44', NULL, '127.0.0.1', 'Desktop', 'Chrome 149.0.0.0', '2026-06-30 12:22:44'),
	(319, 1, 1, 27, '526e2ca1-4de9-4b56-bdfe-33451463737c', '2026-06-30 13:37:05', '2026-06-30 15:59:57', '127.0.0.1', 'Desktop', 'Chrome 149.0.0.0', '2026-06-30 13:37:05'),
	(320, 1, 1, 27, 'c321ce9d-6f1c-4f81-90dd-925432971ddd', '2026-06-30 16:00:09', '2026-06-30 16:02:03', '127.0.0.1', 'Desktop', 'Chrome 149.0.0.0', '2026-06-30 16:00:09'),
	(321, 1, 1, 27, '646cea87-67a1-4697-a87b-0c7a379f4f7b', '2026-06-30 16:02:16', NULL, '127.0.0.1', 'Desktop', 'Chrome 149.0.0.0', '2026-06-30 16:02:16'),
	(322, 1, 1, 27, 'e1d3fcc4-7c46-4970-b5f2-967f8ed4e045', '2026-06-30 16:51:30', NULL, '127.0.0.1', 'Desktop', 'Chrome 149.0.0.0', '2026-06-30 16:51:30'),
	(323, 1, 1, 27, '356cccf5-948e-4db6-b323-c8ab76072870', '2026-07-01 05:58:05', NULL, '127.0.0.1', 'Desktop', 'Chrome 149.0.0.0', '2026-07-01 05:58:05'),
	(324, 1, 1, 27, 'b5f608ed-95c9-400a-8235-742ccf84e834', '2026-07-02 05:31:39', '2026-07-02 05:59:41', '127.0.0.1', 'Desktop', 'Chrome 149.0.0.0', '2026-07-02 05:31:39'),
	(325, 1, 1, 27, 'ca8baecb-8778-4c67-8551-c2a5b998ae66', '2026-07-02 06:01:01', '2026-07-02 06:01:05', '127.0.0.1', 'Desktop', 'Chrome 149.0.0.0', '2026-07-02 06:01:01'),
	(326, 1, 1, 27, '58f938f2-f7cb-4c0f-97a6-5f50fae9c0f6', '2026-07-02 06:58:59', NULL, '127.0.0.1', 'Desktop', 'Chrome 149.0.0.0', '2026-07-02 06:58:59'),
	(327, 1, 1, 27, '1478d2ee-6439-4497-8793-d4296d34488c', '2026-07-03 10:55:51', NULL, '127.0.0.1', 'Desktop', 'Chrome 149.0.0.0', '2026-07-03 10:55:51'),
	(328, 1, 1, 27, 'eae324e5-dc32-4de9-b138-3e541e60fcc3', '2026-07-18 06:20:35', NULL, '127.0.0.1', 'Desktop', 'Chrome 150.0.0.0', '2026-07-18 06:20:35'),
	(329, 1, 1, 27, 'c19754f0-ef57-4900-b24e-e7ec88ac5a5d', '2026-07-19 18:39:43', NULL, '127.0.0.1', 'Desktop', 'Chrome 150.0.0.0', '2026-07-19 18:39:43'),
	(330, 1, 1, 27, 'ea9b76c0-4a7a-4059-81a2-f443d045ba50', '2026-07-19 19:02:05', NULL, '127.0.0.1', 'Desktop', 'Chrome 150.0.0.0', '2026-07-19 19:02:05'),
	(331, 1, 1, 27, '260f4cce-0679-46e9-b7e7-7e5d896f0726', '2026-07-19 19:06:20', '2026-07-19 19:14:29', '127.0.0.1', 'Desktop', 'Chrome 150.0.0.0', '2026-07-19 19:06:20'),
	(332, 1, 1, 27, '15aeabcc-978b-4302-9a9e-201d3b8eda7b', '2026-07-19 19:26:43', NULL, '127.0.0.1', 'Desktop', 'Chrome 150.0.0.0', '2026-07-19 19:26:43');

-- Dumping structure for table goldloan.payment
CREATE TABLE IF NOT EXISTS `payment` (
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
  UNIQUE KEY `uk_branch_receipt` (`branch_id`,`receipt_number`),
  KEY `tenant_id` (`tenant_id`),
  KEY `branch_id` (`branch_id`),
  KEY `user_id` (`user_id`),
  KEY `loan_id` (`loan_id`),
  KEY `idx_payment_receipt` (`receipt_number`),
  CONSTRAINT `payment_ibfk_1` FOREIGN KEY (`tenant_id`) REFERENCES `tenant` (`tenant_id`) ON DELETE CASCADE,
  CONSTRAINT `payment_ibfk_2` FOREIGN KEY (`branch_id`) REFERENCES `branch` (`branch_id`) ON DELETE CASCADE,
  CONSTRAINT `payment_ibfk_3` FOREIGN KEY (`user_id`) REFERENCES `user` (`user_id`) ON DELETE CASCADE,
  CONSTRAINT `payment_ibfk_4` FOREIGN KEY (`loan_id`) REFERENCES `loan` (`loan_id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=234 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

-- Dumping data for table goldloan.payment: ~12 rows (approximately)
INSERT IGNORE INTO `payment` (`payment_id`, `tenant_id`, `branch_id`, `user_id`, `loan_id`, `dues`, `monthly_due`, `due_amount`, `od_amount`, `other_amount`, `total`, `principle_payamount`, `receipt_date`, `collection_date`, `payment_mode`, `payment_status`, `payment_type`, `created_by`, `created_at`, `updated_by`, `updated_at`, `receipt_number`) VALUES
	(198, 1, 1, 27, 170, 1, 33.00, 33.00, 0.00, 0.00, 33.00, 5000.00, '2026-05-17', '2026-05-17', 'CASH', 'P', NULL, 'Admin@1', '2026-05-18 16:36:01', NULL, NULL, '5'),
	(200, 1, 1, 27, 171, 1, 99.00, 99.00, 0.00, 0.00, 99.00, 20000.00, '2026-05-18', '2026-05-18', 'CASH', 'P', NULL, 'Admin@1', '2026-05-18 17:38:18', NULL, NULL, '7'),
	(201, 1, 1, 27, 172, 1, 16.00, 17.00, 0.00, 0.00, 17.00, 5000.00, '2026-05-18', '2026-05-18', 'CASH', 'P', NULL, 'Admin@1', '2026-05-18 17:48:09', NULL, NULL, '8'),
	(202, 1, 1, 27, 173, 1, 39.00, 40.00, 0.00, 0.00, 40.00, 12000.00, '2026-05-18', '2026-05-18', 'CASH', 'P', NULL, 'Admin@1', '2026-05-18 17:52:26', NULL, NULL, '9'),
	(203, 1, 1, 27, 174, 1, 74.00, 74.00, 0.00, 0.00, 74.00, 14000.00, '2026-05-18', '2026-05-18', 'CASH', 'P', NULL, 'Admin@1', '2026-05-18 17:55:26', NULL, NULL, '10'),
	(204, 1, 1, 27, 175, 1, 49.00, 50.00, 0.00, 0.00, 50.00, 10000.00, '2026-05-18', '2026-05-18', 'CASH', 'P', NULL, 'Admin@1', '2026-05-18 17:59:38', NULL, NULL, '11'),
	(205, 1, 1, 27, 176, 1, 33.00, 33.00, 0.00, 0.00, 33.00, 20000.00, '2026-05-19', '2026-05-19', 'CASH', 'P', NULL, 'Admin@1', '2026-05-19 10:08:42', NULL, NULL, '12'),
	(206, 1, 1, 27, 177, 1, 106.00, 106.00, 0.00, 0.00, 106.00, 23000.00, '2026-05-19', '2026-05-19', 'CASH', 'P', NULL, 'Admin@1', '2026-05-19 10:12:25', NULL, NULL, '13'),
	(207, 1, 1, 27, 178, 1, 82.00, 83.00, 0.00, 0.00, 83.00, 25000.00, '2026-05-20', '2026-05-20', 'CASH', 'P', NULL, 'Admin@1', '2026-05-20 06:11:05', NULL, NULL, '14'),
	(216, 1, 1, 27, 169, 1, 411.00, 411.00, 0.00, 0.00, 411.00, 20000.00, '2026-04-09', '2026-04-11', 'CASH', 'P', NULL, 'Admin@1', '2026-06-24 07:55:21', NULL, NULL, '2001'),
	(217, 1, 1, 27, 169, 2, 411.00, 2470.00, 0.00, 0.00, 2470.00, 30000.00, '2026-06-04', '2026-06-24', 'CASH', 'P', NULL, 'Admin@1', '2026-06-24 07:55:48', 'Admin@1', '2026-06-24 07:56:20', '2002'),
	(224, 1, 1, 27, 179, 1, 33.00, 33.00, 0.00, 0.00, 33.00, 5500.00, '2026-06-30', '2026-06-30', 'CASH', 'P', NULL, 'Admin@1', '2026-06-30 12:33:11', 'Admin@1', '2026-06-30 12:33:22', '1201');

-- Dumping structure for table goldloan.renewal
CREATE TABLE IF NOT EXISTS `renewal` (
  `renewal_id` int(11) NOT NULL AUTO_INCREMENT,
  `tenant_id` int(6) NOT NULL,
  `branch_id` int(6) NOT NULL,
  `user_id` int(11) NOT NULL,
  `old_loan_id` int(11) DEFAULT NULL,
  `new_loan_id` int(11) DEFAULT NULL,
  `renewal_date` date DEFAULT NULL,
  `previous_date` date DEFAULT NULL,
  `renewed_amount` int(11) DEFAULT NULL,
  `renewal_tenture` int(11) DEFAULT NULL,
  `renewal_fee` int(6) DEFAULT NULL,
  `renewal_interest_rate` decimal(4,2) DEFAULT NULL,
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
) ENGINE=InnoDB AUTO_INCREMENT=42 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

-- Dumping data for table goldloan.renewal: ~0 rows (approximately)

-- Dumping structure for table goldloan.statustype
CREATE TABLE IF NOT EXISTS `statustype` (
  `status_type_id` int(11) NOT NULL AUTO_INCREMENT,
  `status_type` varchar(50) NOT NULL,
  `created_by` varchar(20) NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_by` varchar(20) DEFAULT NULL,
  `updated_at` datetime DEFAULT NULL ON UPDATE current_timestamp(),
  PRIMARY KEY (`status_type_id`),
  UNIQUE KEY `status_type` (`status_type`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

-- Dumping data for table goldloan.statustype: ~4 rows (approximately)
INSERT IGNORE INTO `statustype` (`status_type_id`, `status_type`, `created_by`, `created_at`, `updated_by`, `updated_at`) VALUES
	(1, 'gold_type', 'ADMIN', '2025-10-13 11:50:03', NULL, NULL),
	(2, 'nominee_relation', 'ADMIN', '2025-10-13 11:50:03', NULL, NULL),
	(3, 'referral_by', 'ADMIN', '2025-10-13 11:50:03', NULL, '2025-11-04 11:03:54'),
	(4, 'payment_mode', 'ADMIN', '2025-10-13 11:50:03', NULL, NULL);

-- Dumping structure for table goldloan.statustypesub
CREATE TABLE IF NOT EXISTS `statustypesub` (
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
) ENGINE=InnoDB AUTO_INCREMENT=134 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

-- Dumping data for table goldloan.statustypesub: ~75 rows (approximately)
INSERT IGNORE INTO `statustypesub` (`status_type_sub_id`, `tenant_id`, `status_type_id`, `status_type_sub`, `status_type_sub_ref`, `created_by`, `created_at`, `updated_by`, `updated_at`) VALUES
	(1, 1, 1, 'Necklace', 'NECKLACE', 'ADMIN', '2025-10-13 11:50:03', NULL, NULL),
	(2, 1, 1, 'Ring', 'RING', 'ADMIN', '2025-10-13 11:50:03', NULL, NULL),
	(3, 1, 1, 'Bangle', 'BANGLE', 'ADMIN', '2025-10-13 11:50:03', NULL, NULL),
	(4, 1, 1, 'Chain', 'CHAIN', 'ADMIN', '2025-10-13 11:50:03', NULL, NULL),
	(5, 1, 2, 'Father', 'FATHER', 'ADMIN', '2025-10-13 11:50:03', NULL, NULL),
	(6, 1, 2, 'Mother', 'MOTHER', 'ADMIN', '2025-10-13 11:50:03', NULL, NULL),
	(7, 1, 2, 'Spouse', 'SPOUSE', 'ADMIN', '2025-10-13 11:50:03', NULL, NULL),
	(8, 1, 2, 'Brother', 'BROTHER', 'ADMIN', '2025-10-13 11:50:03', NULL, NULL),
	(9, 1, 2, 'Sister', 'SISTER', 'ADMIN', '2025-10-13 11:50:03', NULL, NULL),
	(10, 1, 3, 'Friend', 'FRIEND', 'ADMIN', '2025-10-13 11:50:03', NULL, NULL),
	(11, 1, 3, 'Relative', 'RELATIVE', 'ADMIN', '2025-10-13 11:50:03', NULL, NULL),
	(12, 1, 3, 'Advertisement', 'ADVT', 'ADMIN', '2025-10-13 11:50:03', NULL, NULL),
	(13, 1, 3, 'Agent', 'AGENT', 'ADMIN', '2025-10-13 11:50:03', NULL, NULL),
	(14, 1, 4, 'Cash', 'CASH', 'ADMIN', '2025-10-13 11:50:03', NULL, NULL),
	(15, 1, 4, 'Cheque', 'CHEQUE', 'ADMIN', '2025-10-13 11:50:03', NULL, NULL),
	(16, 1, 4, 'Bank Transfer', 'BANK_TRANSFER', 'ADMIN', '2025-10-13 11:50:03', NULL, NULL),
	(17, 1, 4, 'UPI', 'UPI', 'ADMIN', '2025-10-13 11:50:03', NULL, NULL),
	(18, 1, 4, 'Card Payment', 'CARD', 'ADMIN', '2025-10-13 11:50:03', NULL, NULL),
	(19, 1, 1, 'Necklace', 'NECKLACE', 'ADMIN', '2025-10-15 08:54:44', NULL, NULL),
	(20, 1, 1, 'Ring', 'RING', 'ADMIN', '2025-10-15 08:54:44', NULL, NULL),
	(21, 1, 1, 'Bangle', 'BANGLE', 'ADMIN', '2025-10-15 08:54:44', NULL, NULL),
	(22, 1, 1, 'Chain', 'CHAIN', 'ADMIN', '2025-10-15 08:54:44', NULL, NULL),
	(23, 1, 2, 'Father', 'FATHER', 'ADMIN', '2025-10-15 08:54:44', NULL, NULL),
	(24, 1, 2, 'Mother', 'MOTHER', 'ADMIN', '2025-10-15 08:54:44', NULL, NULL),
	(25, 1, 2, 'Spouse', 'SPOUSE', 'ADMIN', '2025-10-15 08:54:44', NULL, NULL),
	(26, 1, 2, 'Brother', 'BROTHER', 'ADMIN', '2025-10-15 08:54:44', NULL, NULL),
	(27, 1, 2, 'Sister', 'SISTER', 'ADMIN', '2025-10-15 08:54:44', NULL, NULL),
	(29, 1, 3, 'Relative', 'RELATIVE', 'ADMIN', '2025-10-15 08:54:44', NULL, NULL),
	(30, 1, 3, 'Advertisement', 'ADVT', 'ADMIN', '2025-10-15 08:54:44', NULL, NULL),
	(31, 1, 3, 'Agent', 'AGENT', 'ADMIN', '2025-10-15 08:54:44', NULL, NULL),
	(32, 1, 4, 'Cash', 'CASH', 'ADMIN', '2025-10-15 08:54:44', NULL, NULL),
	(33, 1, 4, 'Cheque', 'CHEQUE', 'ADMIN', '2025-10-15 08:54:44', NULL, NULL),
	(34, 1, 4, 'Bank Transfer', 'BANK_TRANSFER', 'ADMIN', '2025-10-15 08:54:44', NULL, NULL),
	(35, 1, 4, 'UPI', 'UPI', 'ADMIN', '2025-10-15 08:54:44', NULL, NULL),
	(36, 1, 4, 'Card Payment', 'CARD', 'ADMIN', '2025-10-15 08:54:44', NULL, NULL),
	(37, 1, 1, 'BRACELET', 'BRACELET', 'test', '2025-10-21 10:52:18', NULL, NULL),
	(38, 1, 2, 'FRIEND', 'FRIEND', 'test', '2025-10-21 11:14:21', NULL, NULL),
	(39, 1, 3, 'BRO', 'BRO', 'test', '2025-12-01 07:33:13', NULL, NULL),
	(40, 1, 1, 'JEWELLERY', 'JEWELLER', 'test', '2025-12-01 12:13:23', NULL, NULL),
	(41, 1, 2, 'FRIENDS', 'FRIENDS', 'test', '2025-12-01 12:13:41', NULL, NULL),
	(42, 1, 3, 'OFFICER', 'OFFICER', 'test', '2025-12-01 12:13:51', NULL, NULL),
	(43, 1, 2, 'SS', 'SS', 'test', '2025-12-01 12:17:08', NULL, NULL),
	(101, 9, 2, 'Father', 'Father', 'dev1', '2026-05-25 08:19:38', NULL, NULL),
	(102, 9, 2, 'Mother', 'Mother', 'dev1', '2026-05-25 08:19:38', NULL, NULL),
	(103, 9, 2, 'Brother', 'Brother', 'dev1', '2026-05-25 08:19:38', NULL, NULL),
	(104, 9, 4, 'Cash', 'Cash', 'dev1', '2026-05-25 08:19:38', NULL, NULL),
	(105, 9, 4, 'Card', 'Card', 'dev1', '2026-05-25 08:19:38', NULL, NULL),
	(106, 9, 4, 'UPI', 'UPI', 'dev1', '2026-05-25 08:19:38', NULL, NULL),
	(107, 9, 1, 'Bangle', 'Bangle', 'dev1', '2026-05-25 08:19:38', NULL, NULL),
	(108, 9, 1, 'Ring', 'Ring', 'dev1', '2026-05-25 08:19:38', NULL, NULL),
	(109, 9, 1, 'Necklace', 'Necklace', 'dev1', '2026-05-25 08:19:38', NULL, NULL),
	(110, 9, 3, 'Newspaper', 'Newspaper', 'dev1', '2026-05-25 08:19:38', NULL, NULL),
	(111, 9, 3, 'Ads', 'Ads', 'dev1', '2026-05-25 08:19:38', NULL, NULL),
	(112, 10, 2, 'Father', 'Father', 'dev1', '2026-05-25 08:22:22', NULL, NULL),
	(113, 10, 2, 'Mother', 'Mother', 'dev1', '2026-05-25 08:22:22', NULL, NULL),
	(114, 10, 2, 'Brother', 'Brother', 'dev1', '2026-05-25 08:22:22', NULL, NULL),
	(115, 10, 4, 'Cash', 'Cash', 'dev1', '2026-05-25 08:22:22', NULL, NULL),
	(116, 10, 4, 'Card', 'Card', 'dev1', '2026-05-25 08:22:22', NULL, NULL),
	(117, 10, 4, 'UPI', 'UPI', 'dev1', '2026-05-25 08:22:22', NULL, NULL),
	(118, 10, 1, 'Bangle', 'Bangle', 'dev1', '2026-05-25 08:22:22', NULL, NULL),
	(119, 10, 1, 'Ring', 'Ring', 'dev1', '2026-05-25 08:22:22', NULL, NULL),
	(120, 10, 1, 'Necklace', 'Necklace', 'dev1', '2026-05-25 08:22:22', NULL, NULL),
	(121, 10, 3, 'Newspaper', 'Newspaper', 'dev1', '2026-05-25 08:22:22', NULL, NULL),
	(122, 10, 3, 'Ads', 'Ads', 'dev1', '2026-05-25 08:22:22', NULL, NULL),
	(123, 11, 2, 'Father', 'Father', 'dev1', '2026-05-25 10:59:47', NULL, NULL),
	(124, 11, 2, 'Mother', 'Mother', 'dev1', '2026-05-25 10:59:47', NULL, NULL),
	(125, 11, 2, 'Brother', 'Brother', 'dev1', '2026-05-25 10:59:47', NULL, NULL),
	(126, 11, 4, 'Cash', 'Cash', 'dev1', '2026-05-25 10:59:47', NULL, NULL),
	(127, 11, 4, 'Card', 'Card', 'dev1', '2026-05-25 10:59:47', NULL, NULL),
	(128, 11, 4, 'UPI', 'UPI', 'dev1', '2026-05-25 10:59:47', NULL, NULL),
	(129, 11, 1, 'Bangle', 'Bangle', 'dev1', '2026-05-25 10:59:47', NULL, NULL),
	(130, 11, 1, 'Ring', 'Ring', 'dev1', '2026-05-25 10:59:47', NULL, NULL),
	(131, 11, 1, 'Necklace', 'Necklace', 'dev1', '2026-05-25 10:59:47', NULL, NULL),
	(132, 11, 3, 'Newspaper', 'Newspaper', 'dev1', '2026-05-25 10:59:47', NULL, NULL),
	(133, 11, 3, 'Ads', 'Ads', 'dev1', '2026-05-25 10:59:47', NULL, NULL);

-- Dumping structure for table goldloan.tenant
CREATE TABLE IF NOT EXISTS `tenant` (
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
) ENGINE=InnoDB AUTO_INCREMENT=12 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

-- Dumping data for table goldloan.tenant: ~4 rows (approximately)
INSERT IGNORE INTO `tenant` (`tenant_id`, `tenant_code`, `tenant_name`, `tenant_domain`, `tenant_app_name`, `tenant_app_logo`, `tenant_app_font`, `tenant_app_themes`, `otp`, `otp_type`, `interest_schemes`, `payment_type`, `created_at`, `created_by`, `updated_at`, `updated_by`, `is_active`, `timezone`, `last_interest_run`, `head_branch`) VALUES
	(1, 'TEN001', 'GOLDLOAN_1', 'www.goldloan.com', 'GOLDLOANAPP', 'Uploads/tenant_1/Logo/logo_1782285934257.jpg', 'Poppins', '{"background":"#481951","primary":"#836FFF","secondary":"#aa772a","tertiary":"#EEF5FF"}', 0, 'sms', '{"schemes":[{"name":"SCHEMA A","scheme_type":"day","tiers":[{"duration_min":1,"duration_max":30,"interest_rate":12},{"duration_min":31,"duration_max":60,"interest_rate":15},{"duration_min":61,"duration_max":90,"interest_rate":20}]}]}', 'BPM', '2026-05-12 17:31:25', 'ADMIN', '2026-07-19 18:40:00', 'Admin@1', 1, 'Asia/Calcutta', '2026-07-20', 1),
	(9, 'TEN004', 'SRIVELAVANAJ_9', 'http://test.com', 'SMILECARE', '', '', '{"background":null,"primary":null,"secondary":null,"tertiary":null}', 1, 'sms', '[]', NULL, '2026-05-25 08:19:38', 'dev1', '2026-05-25 17:33:06', 'dev1', 1, NULL, NULL, NULL),
	(10, 'TEN002', 'NAVATHI_10', 'http://nav.com', 'BHEEMA LOANS', 'Uploads/tenant_10/Logo/logo_1779703483020.jpg', 'Arial', '{"background":null,"primary":null,"secondary":null,"tertiary":null}', 0, 'sms', '[]', NULL, '2026-05-25 08:22:22', 'dev1', '2026-05-25 12:52:12', 'dev1', 0, 'Asia/Calcutta', NULL, NULL),
	(11, 'TEN003', 'BHEEMA11_11', 'www.democompany.com', 'BHEEMA LOANS', '', '', '{"background":null,"primary":null,"secondary":null,"tertiary":null}', 0, 'sms', '[]', NULL, '2026-05-25 10:59:47', 'dev1', '2026-05-25 12:03:37', 'dev1', 1, NULL, NULL, NULL);

-- Dumping structure for table goldloan.user
CREATE TABLE IF NOT EXISTS `user` (
  `user_id` int(7) NOT NULL AUTO_INCREMENT,
  `tenant_id` int(6) DEFAULT 0,
  `first_name` varchar(50) DEFAULT NULL,
  `last_name` varchar(50) DEFAULT NULL,
  `keycloak_id` varchar(50) NOT NULL,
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
  `aadhaar_number` varchar(20) DEFAULT NULL,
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
  UNIQUE KEY `keycloak_id` (`keycloak_id`),
  KEY `user_ibfk_2` (`branch_id`)
) ENGINE=InnoDB AUTO_INCREMENT=31 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

-- Dumping data for table goldloan.user: ~4 rows (approximately)
INSERT IGNORE INTO `user` (`user_id`, `tenant_id`, `first_name`, `last_name`, `keycloak_id`, `username`, `email`, `phone_number`, `password_hash`, `created_at`, `created_by`, `updated_by`, `updated_at`, `user_photo`, `id_card_photo`, `aadhaar_number`, `address`, `district`, `state`, `country`, `pincode`, `last_login`, `role`, `status`, `city`, `failed_attempt_count`, `account_locked`, `branch_id`) VALUES
	(27, 1, 'ADMIN', 'ONE', '6492df56-f3f6-456d-a2e9-02ed5a9aed1f', 'ADMIN@1', 'admin1@gmail.com', '9880899390', '$2b$10$1lHuc4rdOgBs30axCdWGae9shDsks40VXgUQ.cj1qnuitkpH8ICLy', '2026-05-12 14:35:14', 'dev1', NULL, '2026-07-19 19:01:17', 'Uploads/tenant_1/User/Photos/userPhoto_1778596514525.jpg', 'Uploads/tenant_1/User/Files/idProof_1778596514527.png', '809099348843', '135,Forest road 4th street', 'Theni', 'Tamil Nadu', 'India', '625531', NULL, 'ADMIN', 'A', 'Allinagaram', 11, 0, NULL),
	(28, 0, NULL, NULL, '9b464f2a-1912-4271-aa48-1ed47689d8fd', 'DEV2', 'kumarkannan@gmail.com', NULL, '$2b$10$1lHuc4rdOgBs30axCdWGae9shDsks40VXgUQ.cj1qnuitkpH8ICLy', '2026-05-13 17:43:33', 'system', NULL, '2026-07-19 17:50:55', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'DEV', 'A', NULL, 0, 0, 0),
	(29, 10, 'ADMIN', 'A', '7a4b1ae5-2fa8-4736-8812-4e48ab9e6612', 'AdminA@1234', 'admina1234@gmail.com', '7565454564', '$2b$10$1lHuc4rdOgBs30axCdWGae9shDsks40VXgUQ.cj1qnuitkpH8ICLy', '2026-05-25 09:57:25', 'dev1', NULL, '2026-07-19 17:50:55', 'Uploads/tenant_10/User/Photos/userPhoto_1779703045320.jpg', 'Uploads/tenant_10/User/Files/idProof_1779703045321.jpg', '235575675645', 'ClinicA,Forest road', 'Theni', 'Tamil Nadu', 'India', '625531', NULL, 'ADMIN', 'A', 'Theni', 0, 0, NULL),
	(30, 11, 'ADMIN', 'DEMO', '241d5aab-ffa0-419f-9a7f-8252b161558a', 'Admindemo@1234', 'democompany@gmail.com', '9080566566', '$2b$10$1lHuc4rdOgBs30axCdWGae9shDsks40VXgUQ.cj1qnuitkpH8ICLy', '2026-05-25 11:01:19', 'dev1', 'dev1', '2026-07-19 17:50:55', 'Uploads/tenant_11/User/Photos/userPhoto_1779706879523.jpg', 'Uploads/tenant_11/User/Files/idProof_1779706879525.jpg', '902838794546', 'ClinicA,Forest road', 'Theni', 'Tamil Nadu', 'India', '625531', NULL, 'ADMIN', 'A', 'Theni', 0, 0, NULL);

-- Dumping structure for table goldloan.user_activity
CREATE TABLE IF NOT EXISTS `user_activity` (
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
  PRIMARY KEY (`user_activity_id`) USING BTREE,
  KEY `idx_user_id` (`user_id`),
  CONSTRAINT `fk_user_activity_user` FOREIGN KEY (`user_id`) REFERENCES `user` (`user_id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=326 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

-- Dumping data for table goldloan.user_activity: ~100 rows (approximately)
INSERT IGNORE INTO `user_activity` (`user_activity_id`, `user_id`, `ip_address`, `browser`, `device`, `login_time`, `logout_time`, `duration`, `created_at`, `session_id`, `login_status`, `session_source`, `country`, `state`, `city`, `isp_provider`, `network_type`, `failed_attempt_count`, `two_factor_used`, `password_changed_recently`, `suspicious_flag`, `api_calls_count`, `logout_reason`, `last_activity_time`) VALUES
	(221, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-12 14:35:30', NULL, NULL, '2026-05-12 14:35:30', 'a6625823-e4ae-405a-bd2f-8e6deec691a4', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, NULL, NULL),
	(223, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-13 12:47:36', NULL, NULL, '2026-05-13 12:47:36', 'bbc5c902-05cc-4449-b70c-df6f530855e6', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, NULL, NULL),
	(224, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-14 05:26:41', NULL, NULL, '2026-05-14 05:26:41', 'a7ecb383-0e71-4574-b43c-480198560b54', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, NULL, NULL),
	(225, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-14 05:35:47', NULL, NULL, '2026-05-14 05:35:47', '3d4a62fc-2c75-4888-8bf2-1e09fc4bcc2e', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, NULL, NULL),
	(226, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-14 08:17:00', NULL, NULL, '2026-05-14 08:17:00', 'aaecd306-1482-47b7-9b06-753ceede762c', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, NULL, NULL),
	(227, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-15 06:27:11', NULL, NULL, '2026-05-15 06:27:11', '04274d82-469d-4f2b-8886-d22f613f77bc', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, NULL, NULL),
	(228, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-15 06:35:38', NULL, NULL, '2026-05-15 06:35:38', '52392c1c-d6dd-43bf-9522-c729e2bafc23', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, NULL, NULL),
	(229, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-15 06:36:25', NULL, NULL, '2026-05-15 06:36:25', '49c9041a-00b9-4f86-a0f2-561fac4d4294', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, NULL, NULL),
	(230, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-15 06:42:47', NULL, NULL, '2026-05-15 06:42:47', 'd7ea557a-ecca-40cf-9691-92449dac60aa', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, NULL, NULL),
	(231, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-15 06:43:19', NULL, NULL, '2026-05-15 06:43:19', 'b232089d-5c7a-4145-9b0b-574e89e2234f', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, NULL, NULL),
	(232, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-15 06:44:17', NULL, NULL, '2026-05-15 06:44:17', 'fa4c94ad-4b55-4c03-ab35-2c9018bd7cfd', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, NULL, NULL),
	(233, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-15 06:46:58', NULL, NULL, '2026-05-15 06:46:58', '90a87303-0452-4c5e-93ad-778ff75048bc', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, NULL, NULL),
	(234, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-15 06:49:34', NULL, NULL, '2026-05-15 06:49:34', '21c73d24-b52b-4487-93af-c3bb43baeda5', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, NULL, NULL),
	(235, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-15 06:52:51', NULL, NULL, '2026-05-15 06:52:51', '9c001bfd-424d-4ac7-b7e1-0a7af9aebb37', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, NULL, NULL),
	(236, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-15 07:08:41', NULL, NULL, '2026-05-15 07:08:41', '6860d9bf-3d1e-4fa6-bcb3-768856d14dba', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, NULL, NULL),
	(237, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-15 07:11:18', NULL, NULL, '2026-05-15 07:11:18', '88fad58a-c7ca-44c5-9f2f-ba4e16876da0', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, NULL, NULL),
	(238, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-15 07:13:24', NULL, NULL, '2026-05-15 07:13:24', '551908b1-3409-455f-8fc1-8c7db70433fd', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, NULL, NULL),
	(239, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-15 07:15:54', NULL, NULL, '2026-05-15 07:15:54', '6e5d11ab-1652-4d4e-9c90-aca85165dcae', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, NULL, NULL),
	(240, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-15 07:16:23', NULL, NULL, '2026-05-15 07:16:23', '857843e0-f12f-4728-b109-2e0d59cee752', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, NULL, NULL),
	(241, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-15 07:18:15', NULL, NULL, '2026-05-15 07:18:15', '282cf3e5-b9dd-4a01-8ba0-1907be5a9eb6', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, NULL, NULL),
	(242, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-15 07:56:08', NULL, NULL, '2026-05-15 07:56:08', 'aa83aba2-2187-4a0a-8a5f-6e6de8466e35', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, NULL, NULL),
	(243, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-15 08:00:57', NULL, NULL, '2026-05-15 08:00:57', 'bb65fc0c-c49c-4836-97bb-e7e28609e6ef', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, NULL, NULL),
	(244, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-15 08:22:05', NULL, NULL, '2026-05-15 08:22:05', '96fb3a1b-1cec-4b44-8620-23de5d138279', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, NULL, NULL),
	(245, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-15 08:24:04', NULL, NULL, '2026-05-15 08:24:04', '32db25c1-1500-4743-b1dc-0be9dd2fd618', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, NULL, NULL),
	(246, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-15 08:27:37', NULL, NULL, '2026-05-15 08:27:37', 'dfc6d752-f75c-4a51-9a91-6e5f56c33ee4', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, NULL, NULL),
	(247, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-15 08:34:16', NULL, NULL, '2026-05-15 08:34:16', '0f504214-d24d-449c-8021-1f7c18ab5f2a', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, NULL, NULL),
	(248, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-15 09:16:04', NULL, NULL, '2026-05-15 09:16:04', 'f5726be9-c8b2-432b-8832-d3a099bb4203', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, NULL, NULL),
	(249, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-15 09:26:29', NULL, NULL, '2026-05-15 09:26:29', '605a151c-0647-4027-9d47-14b5fc914798', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, NULL, NULL),
	(250, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-15 09:29:38', NULL, NULL, '2026-05-15 09:29:38', 'b63882cc-70b6-4bad-a933-088ca2963bdf', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, NULL, NULL),
	(251, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-15 09:30:57', NULL, NULL, '2026-05-15 09:30:57', '79266169-0b87-432d-bf62-460d6e1b16a5', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, NULL, NULL),
	(252, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-15 09:34:28', NULL, NULL, '2026-05-15 09:34:28', 'ecee0143-6b4c-4294-b012-8d708461ed5d', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, NULL, NULL),
	(253, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-15 09:35:06', NULL, NULL, '2026-05-15 09:35:06', 'ddb58fc9-79e8-43a8-a401-cfcf8f1351f4', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, NULL, NULL),
	(254, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-15 09:36:49', NULL, NULL, '2026-05-15 09:36:49', 'ee342c43-76ad-4583-8389-fd36b9b4e087', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, NULL, NULL),
	(255, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-15 09:38:55', NULL, NULL, '2026-05-15 09:38:55', '08db3cb1-fdb3-4d30-988a-485a49fc7b87', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, NULL, NULL),
	(256, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-15 09:39:24', NULL, NULL, '2026-05-15 09:39:24', '96987acb-1f71-458c-9783-0a00810aba5e', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, NULL, NULL),
	(257, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-15 09:42:13', NULL, NULL, '2026-05-15 09:42:13', '92d8716c-8514-4ec6-a346-57ab26c6a3d7', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, NULL, NULL),
	(258, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-15 09:42:47', NULL, NULL, '2026-05-15 09:42:47', '8044a4f7-092d-4b25-8689-23fd0f6f5e54', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, NULL, NULL),
	(259, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-15 09:44:09', NULL, NULL, '2026-05-15 09:44:09', '5258a397-9f14-475c-88c8-53442b6345d2', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, NULL, NULL),
	(260, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-15 09:45:07', NULL, NULL, '2026-05-15 09:45:07', '1b45234a-50e3-4b37-938a-a71b0f5c4e55', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, NULL, NULL),
	(261, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-15 09:51:19', NULL, NULL, '2026-05-15 09:51:19', 'a6c9b885-a401-452f-a3f3-f93479374de3', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, NULL, NULL),
	(262, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-15 09:52:43', '2026-05-15 09:52:49', 6, '2026-05-15 09:52:43', '4be1a320-73fd-4df1-a392-0aeffc5cab74', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, 'manual', '2026-05-15 09:52:49'),
	(263, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-16 08:15:21', '2026-05-16 08:21:32', 371, '2026-05-16 08:15:21', '87764a09-3e7f-4b88-aafa-d2d2511c4143', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, 'manual', '2026-05-16 08:21:32'),
	(264, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-16 08:22:05', '2026-05-16 08:22:15', 10, '2026-05-16 08:22:05', 'a4ddc674-57a3-4198-9995-fe1d715bc409', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, 'manual', '2026-05-16 08:22:15'),
	(265, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-16 08:22:32', NULL, NULL, '2026-05-16 08:22:32', '82d6b014-0556-4b10-b92b-87feef24d2e8', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, NULL, NULL),
	(266, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-18 10:34:04', '2026-05-18 10:47:46', 822, '2026-05-18 10:34:04', '516a64fa-3d0c-4027-b0c3-9c60dd15725d', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, 'manual', '2026-05-18 10:47:46'),
	(267, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-18 10:48:02', NULL, NULL, '2026-05-18 10:48:02', '23772f7e-1030-417e-84e0-562d50ae736f', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, NULL, NULL),
	(268, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-18 13:01:58', NULL, NULL, '2026-05-18 13:01:58', '7a6f8c4e-ee7d-422d-b528-54f64a98fa85', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 3, 'No', 0, 'Yes', 0, NULL, NULL),
	(269, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-18 13:11:02', NULL, NULL, '2026-05-18 13:11:02', 'ab9185f0-18b9-4f55-b120-fa9d04dd972e', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 3, 'No', 0, 'Yes', 0, NULL, NULL),
	(270, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-18 15:46:53', NULL, NULL, '2026-05-18 15:46:53', 'bd242092-bea2-4b50-8364-2cd0ecb9cf0e', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 3, 'No', 0, 'Yes', 0, NULL, NULL),
	(271, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-18 15:47:34', NULL, NULL, '2026-05-18 15:47:34', '46068459-d72b-46df-8443-fef84d355657', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 3, 'No', 0, 'Yes', 0, NULL, NULL),
	(272, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-18 16:01:08', NULL, NULL, '2026-05-18 16:01:08', '6adc3d44-27d3-471f-ada5-3d9bbe6d68ad', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 3, 'No', 0, 'Yes', 0, NULL, NULL),
	(273, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-18 16:06:28', NULL, NULL, '2026-05-18 16:06:28', '9a9c43f3-24d9-44d5-b00f-f2808c2737d8', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 3, 'No', 0, 'Yes', 0, NULL, NULL),
	(274, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-18 16:09:51', NULL, NULL, '2026-05-18 16:09:51', '2f02c3df-2bc4-4a9e-873e-7ea877e5bdad', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 3, 'No', 0, 'Yes', 0, NULL, NULL),
	(275, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-18 16:14:06', NULL, NULL, '2026-05-18 16:14:06', 'b7f2e7a9-8b8f-45ae-83c9-796aee090b6d', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 3, 'No', 0, 'Yes', 0, NULL, NULL),
	(276, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-18 16:17:56', NULL, NULL, '2026-05-18 16:17:56', '76c8d785-f4d9-4665-96d6-05839942bc2d', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 3, 'No', 0, 'Yes', 0, NULL, NULL),
	(277, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-18 16:31:01', NULL, NULL, '2026-05-18 16:31:01', 'de85fab6-d8bb-4318-a68a-a9da637c5478', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 4, 'No', 0, 'Yes', 0, NULL, NULL),
	(278, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-18 16:31:55', NULL, NULL, '2026-05-18 16:31:55', '15e2b574-f463-4556-93af-f809ffb3d27b', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 4, 'No', 0, 'Yes', 0, NULL, NULL),
	(279, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-19 05:26:56', '2026-05-19 05:30:31', 215, '2026-05-19 05:26:56', 'b3303bb0-eb96-4e13-9d56-01ee5cb25af4', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 4, 'No', 0, 'Yes', 0, 'manual', '2026-05-19 05:30:31'),
	(280, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-19 05:38:02', NULL, NULL, '2026-05-19 05:38:02', 'ee3e2b9b-15c4-414d-899d-030fede1be24', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 4, 'No', 0, 'Yes', 0, NULL, NULL),
	(281, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-19 07:24:52', NULL, NULL, '2026-05-19 07:24:52', 'e816853d-dbef-48ce-afcf-0a37d0b189e2', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 4, 'No', 0, 'Yes', 0, NULL, NULL),
	(282, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-19 10:07:17', '2026-05-19 10:10:13', 176, '2026-05-19 10:07:17', '09df85cc-df12-4a2a-8b51-59f87f8f548f', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 4, 'No', 0, 'Yes', 0, 'manual', '2026-05-19 10:10:13'),
	(283, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-19 10:10:24', '2026-05-19 10:11:10', 46, '2026-05-19 10:10:24', 'ddf7e520-2b12-4a2c-939e-2df7e0bc427c', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 4, 'No', 0, 'Yes', 0, 'manual', '2026-05-19 10:11:10'),
	(284, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-19 10:11:28', NULL, NULL, '2026-05-19 10:11:28', '0ac947b1-c16e-4a13-a962-7cb26c458e00', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 4, 'No', 0, 'Yes', 0, NULL, NULL),
	(285, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-20 06:09:29', NULL, NULL, '2026-05-20 06:09:29', '3138eecb-0e49-4697-8b93-3a01d718e7ad', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 4, 'No', 0, 'Yes', 0, NULL, NULL),
	(286, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-21 04:42:58', NULL, NULL, '2026-05-21 04:42:58', '2dd51e44-f024-498c-976f-7b20175d1a32', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 4, 'No', 0, 'Yes', 0, NULL, NULL),
	(287, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-21 07:00:05', NULL, NULL, '2026-05-21 07:00:05', '505d8f3c-332e-454f-aaec-78943cf31014', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 4, 'No', 0, 'Yes', 0, NULL, NULL),
	(288, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-21 08:52:16', NULL, NULL, '2026-05-21 08:52:16', '5def83e7-76d3-4d0a-8ec9-ec17804c5d17', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 4, 'No', 0, 'Yes', 0, NULL, NULL),
	(289, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-25 05:39:28', '2026-05-25 05:46:44', 436, '2026-05-25 05:39:28', '24b071df-8d40-4cce-a88f-0256d541545b', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 4, 'No', 0, 'Yes', 0, 'manual', '2026-05-25 05:46:44'),
	(290, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-25 05:50:28', '2026-05-25 05:50:51', 23, '2026-05-25 05:50:28', 'ea5c0a7b-4527-47c2-ac16-daa0de4392ec', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 5, 'No', 0, 'Yes', 0, 'manual', '2026-05-25 05:50:51'),
	(291, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-25 06:00:51', '2026-05-25 06:00:56', 5, '2026-05-25 06:00:51', '5a677182-cb31-497f-93f6-280d436fb11c', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 5, 'No', 0, 'Yes', 0, 'manual', '2026-05-25 06:00:56'),
	(292, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-25 06:26:22', '2026-05-25 07:41:40', 4518, '2026-05-25 06:26:22', '2061e665-a8c6-48f5-9122-24272a219260', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 5, 'No', 0, 'Yes', 0, 'manual', '2026-05-25 07:41:40'),
	(293, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-25 06:29:24', NULL, NULL, '2026-05-25 06:29:24', 'a20569f6-3874-41bb-ab96-84000801cbfd', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 5, 'No', 0, 'Yes', 0, NULL, NULL),
	(294, 29, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-25 09:59:00', NULL, NULL, '2026-05-25 09:59:00', 'c821493e-b0db-4a4a-8b26-7c383cb153ab', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, NULL, NULL),
	(295, 29, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-25 10:04:01', '2026-05-25 10:06:10', 129, '2026-05-25 10:04:01', '332a509a-d15a-4302-9d49-a678a0bb338e', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 0, 'No', 0, 'Yes', 0, 'manual', '2026-05-25 10:06:10'),
	(296, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-25 10:58:02', '2026-05-25 10:58:37', 35, '2026-05-25 10:58:02', 'a89d21f4-b812-44d3-9734-fcbeadf9c859', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 6, 'No', 0, 'Yes', 0, 'manual', '2026-05-25 10:58:37'),
	(297, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-25 13:50:14', '2026-05-25 14:13:59', 1425, '2026-05-25 13:50:14', 'a3c3ea51-0359-4b74-8179-1c8aa462a83d', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 6, 'No', 0, 'Yes', 0, 'manual', '2026-05-25 14:13:59'),
	(298, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-25 14:14:12', '2026-05-25 14:16:28', 136, '2026-05-25 14:14:12', '57cc5833-020d-4c14-a393-3cc4c442244d', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 6, 'No', 0, 'Yes', 0, 'manual', '2026-05-25 14:16:28'),
	(299, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-25 14:16:43', NULL, NULL, '2026-05-25 14:16:43', 'c515908f-01ba-45e3-bbca-cdac70920dd2', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 6, 'No', 0, 'Yes', 0, NULL, NULL),
	(300, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-25 17:59:25', '2026-05-25 18:06:11', 406, '2026-05-25 17:59:25', 'f81026ee-41e9-42cc-a842-067755bd1fc9', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 6, 'No', 0, 'Yes', 0, 'manual', '2026-05-25 18:06:11'),
	(301, 27, '127.0.0.1', 'Chrome 148.0.0.0', 'Desktop', '2026-05-25 18:11:22', '2026-05-25 18:11:26', 4, '2026-05-25 18:11:22', 'd9947415-9695-4f50-82a6-97323cf92c5f', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 6, 'No', 0, 'Yes', 0, 'manual', '2026-05-25 18:11:26'),
	(302, 27, '127.0.0.1', 'Chrome 149.0.0.0', 'Desktop', '2026-06-24 07:24:28', '2026-06-24 07:36:35', 727, '2026-06-24 07:24:28', '00f1f5f1-cfa2-4692-8742-b5539c5d7534', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 6, 'No', 0, 'Yes', 0, 'manual', '2026-06-24 07:36:35'),
	(303, 27, '127.0.0.1', 'Chrome 149.0.0.0', 'Desktop', '2026-06-24 07:37:00', NULL, NULL, '2026-06-24 07:37:00', 'c4595a3c-97a2-4bea-bf18-de5a7b61847e', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 6, 'No', 0, 'Yes', 0, NULL, NULL),
	(304, 27, '127.0.0.1', 'Chrome 149.0.0.0', 'Desktop', '2026-06-24 08:02:39', NULL, NULL, '2026-06-24 08:02:39', '4a0dbf70-0d45-4253-9fd2-0c900fa2d961', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 6, 'No', 0, 'Yes', 0, NULL, NULL),
	(305, 27, '127.0.0.1', 'Chrome 149.0.0.0', 'Desktop', '2026-06-24 08:03:11', NULL, NULL, '2026-06-24 08:03:11', '566ae74b-ef1a-443c-8356-529ccc5fd94e', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 6, 'No', 0, 'Yes', 0, NULL, NULL),
	(306, 27, '127.0.0.1', 'Chrome 149.0.0.0', 'Desktop', '2026-06-25 05:23:33', '2026-06-25 16:17:40', 39247, '2026-06-25 05:23:33', 'd982605a-d0a6-491e-a376-dd3b4be46fb4', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 6, 'No', 0, 'Yes', 0, 'manual', '2026-06-25 16:17:40'),
	(307, 27, '127.0.0.1', 'Chrome 149.0.0.0', 'Desktop', '2026-06-25 16:18:19', NULL, NULL, '2026-06-25 16:18:19', '4e118a97-fa52-44a5-a2d6-2fcb47d16e36', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 8, 'No', 0, 'Yes', 0, NULL, NULL),
	(308, 27, '127.0.0.1', 'Chrome 149.0.0.0', 'Desktop', '2026-06-27 09:18:33', NULL, NULL, '2026-06-27 09:18:33', 'f1f3adca-13ce-4612-a42b-a780be94c67e', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 11, 'No', 0, 'Yes', 0, NULL, NULL),
	(309, 27, '127.0.0.1', 'Chrome 149.0.0.0', 'Desktop', '2026-06-29 11:07:52', NULL, NULL, '2026-06-29 11:07:52', '8af4bd00-9395-4515-a1bc-0cfe319b1753', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 11, 'No', 0, 'Yes', 0, NULL, NULL),
	(310, 27, '127.0.0.1', 'Chrome 149.0.0.0', 'Desktop', '2026-06-30 11:46:32', '2026-06-30 12:22:06', 2134, '2026-06-30 11:46:32', '49cdf0d6-89df-41e6-ae01-ae7c7ae35092', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 11, 'No', 0, 'Yes', 0, 'manual', '2026-06-30 12:22:06'),
	(311, 27, '127.0.0.1', 'Chrome 149.0.0.0', 'Desktop', '2026-06-30 12:22:44', NULL, NULL, '2026-06-30 12:22:44', '87297da1-ce95-470d-bd89-c2cfd3426dcf', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 11, 'No', 0, 'Yes', 0, NULL, NULL),
	(312, 27, '127.0.0.1', 'Chrome 149.0.0.0', 'Desktop', '2026-06-30 13:37:05', '2026-06-30 15:59:57', 8572, '2026-06-30 13:37:05', '526e2ca1-4de9-4b56-bdfe-33451463737c', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 11, 'No', 0, 'Yes', 0, 'manual', '2026-06-30 15:59:57'),
	(313, 27, '127.0.0.1', 'Chrome 149.0.0.0', 'Desktop', '2026-06-30 16:00:09', '2026-06-30 16:02:03', 114, '2026-06-30 16:00:09', 'c321ce9d-6f1c-4f81-90dd-925432971ddd', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 11, 'No', 0, 'Yes', 0, 'manual', '2026-06-30 16:02:03'),
	(314, 27, '127.0.0.1', 'Chrome 149.0.0.0', 'Desktop', '2026-06-30 16:02:16', NULL, NULL, '2026-06-30 16:02:16', '646cea87-67a1-4697-a87b-0c7a379f4f7b', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 11, 'No', 0, 'Yes', 0, NULL, NULL),
	(315, 27, '127.0.0.1', 'Chrome 149.0.0.0', 'Desktop', '2026-06-30 16:51:30', NULL, NULL, '2026-06-30 16:51:30', 'e1d3fcc4-7c46-4970-b5f2-967f8ed4e045', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 11, 'No', 0, 'Yes', 0, NULL, NULL),
	(316, 27, '127.0.0.1', 'Chrome 149.0.0.0', 'Desktop', '2026-07-01 05:58:05', NULL, NULL, '2026-07-01 05:58:05', '356cccf5-948e-4db6-b323-c8ab76072870', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 11, 'No', 0, 'Yes', 0, NULL, NULL),
	(317, 27, '127.0.0.1', 'Chrome 149.0.0.0', 'Desktop', '2026-07-02 05:31:39', '2026-07-02 05:59:41', 1682, '2026-07-02 05:31:39', 'b5f608ed-95c9-400a-8235-742ccf84e834', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 11, 'No', 0, 'Yes', 0, 'manual', '2026-07-02 05:59:41'),
	(318, 27, '127.0.0.1', 'Chrome 149.0.0.0', 'Desktop', '2026-07-02 06:01:02', '2026-07-02 06:01:05', 3, '2026-07-02 06:01:02', 'ca8baecb-8778-4c67-8551-c2a5b998ae66', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 11, 'No', 0, 'Yes', 0, 'manual', '2026-07-02 06:01:05'),
	(319, 27, '127.0.0.1', 'Chrome 149.0.0.0', 'Desktop', '2026-07-02 06:58:59', NULL, NULL, '2026-07-02 06:58:59', '58f938f2-f7cb-4c0f-97a6-5f50fae9c0f6', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 11, 'No', 0, 'Yes', 0, NULL, NULL),
	(320, 27, '127.0.0.1', 'Chrome 149.0.0.0', 'Desktop', '2026-07-03 10:55:51', NULL, NULL, '2026-07-03 10:55:51', '1478d2ee-6439-4497-8793-d4296d34488c', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 11, 'No', 0, 'Yes', 0, NULL, NULL),
	(321, 27, '127.0.0.1', 'Chrome 150.0.0.0', 'Desktop', '2026-07-18 06:20:35', NULL, NULL, '2026-07-18 06:20:35', 'eae324e5-dc32-4de9-b138-3e541e60fcc3', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 11, 'No', 0, 'Yes', 0, NULL, NULL),
	(322, 27, '127.0.0.1', 'Chrome 150.0.0.0', 'Desktop', '2026-07-19 18:39:43', NULL, NULL, '2026-07-19 18:39:43', 'c19754f0-ef57-4900-b24e-e7ec88ac5a5d', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 11, 'No', 0, 'Yes', 0, NULL, NULL),
	(323, 27, '127.0.0.1', 'Chrome 150.0.0.0', 'Desktop', '2026-07-19 19:02:05', NULL, NULL, '2026-07-19 19:02:05', 'ea9b76c0-4a7a-4059-81a2-f443d045ba50', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 11, 'No', 0, 'Yes', 0, NULL, NULL),
	(324, 27, '127.0.0.1', 'Chrome 150.0.0.0', 'Desktop', '2026-07-19 19:06:20', '2026-07-19 19:14:29', 489, '2026-07-19 19:06:20', '260f4cce-0679-46e9-b7e7-7e5d896f0726', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 11, 'No', 0, 'Yes', 0, 'manual', '2026-07-19 19:14:29'),
	(325, 27, '127.0.0.1', 'Chrome 150.0.0.0', 'Desktop', '2026-07-19 19:26:43', NULL, NULL, '2026-07-19 19:26:43', '15aeabcc-978b-4302-9a9e-201d3b8eda7b', 'success', 'web', 'Local', 'Local', 'Local', 'Local Network', 'Unknown', 11, 'No', 0, 'Yes', 0, NULL, NULL);

-- Dumping structure for table goldloan.user_branch
CREATE TABLE IF NOT EXISTS `user_branch` (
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
  CONSTRAINT `fk_user_branch_user` FOREIGN KEY (`user_id`) REFERENCES `user` (`user_id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

-- Dumping data for table goldloan.user_branch: ~0 rows (approximately)

-- Dumping structure for table goldloan.voucher_entry
CREATE TABLE IF NOT EXISTS `voucher_entry` (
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
) ENGINE=InnoDB AUTO_INCREMENT=417 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

-- Dumping data for table goldloan.voucher_entry: ~5 rows (approximately)
INSERT IGNORE INTO `voucher_entry` (`sno`, `tenant_id`, `branch_id`, `voucher_number`, `voucher_type_code`, `voucher_type`, `voucher_date`, `particular`, `amount`, `cr_dr`, `transaction_type`, `transaction_date`, `reference_details`, `bank_name`, `narration`, `ledger_code`, `bill_no`, `created_by`, `updated_by`, `created_at`, `updated_at`, `source_type`, `source_id`) VALUES
	(379, 1, 1, 2, 2, 'RECEIPT', '2026-06-30', 'PAYMENT', 33.00, 'cr', 'CASH', '2026-06-30', NULL, NULL, 'INTEREST credited', 2, NULL, 'Admin@1', NULL, '2026-06-30 12:33:22', NULL, 'payment_id', 224),
	(380, 1, 1, 2, 2, 'RECEIPT', '2026-06-30', 'PAYMENT', 5500.00, 'cr', 'CASH', '2026-06-30', NULL, NULL, 'PRINCIPLE credited', 6, NULL, 'Admin@1', NULL, '2026-06-30 12:33:22', NULL, 'payment_id', 224),
	(384, 1, 1, 1, 3, 'EMPLOYEE', '2026-06-30', 'SALARY', 10000.00, 'cr', 'GPAY', '2026-06-30', NULL, NULL, NULL, 7, 103, 'Admin@1', NULL, '2026-06-30 17:28:58', NULL, NULL, NULL),
	(385, 1, 1, 1, 3, 'EMPLOYEE', '2026-06-18', 'OTHERS', 20000.00, 'dr', 'CASH', '2026-06-30', NULL, NULL, NULL, 5, 104, 'Admin@1', NULL, '2026-06-30 17:34:20', NULL, NULL, NULL),
	(416, 1, 1, 2, 1, 'LOAN', '2026-07-19', 'LOANAMOUNT', 100000.00, 'dr', 'cash', '2026-07-19', NULL, NULL, 'LOANAMOUNT entry', 1, NULL, 'Admin@1', NULL, '2026-07-18 06:21:11', NULL, 'loan_id', 185);

-- Dumping structure for table goldloan.voucher_types
CREATE TABLE IF NOT EXISTS `voucher_types` (
  `voucher_type_code` int(11) NOT NULL AUTO_INCREMENT,
  `tenant_id` int(11) NOT NULL DEFAULT 0,
  `voucher_type` varchar(50) DEFAULT NULL,
  `voucher_number` int(11) DEFAULT NULL,
  `created_by` varchar(30) NOT NULL,
  `updated_by` varchar(30) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime DEFAULT NULL ON UPDATE current_timestamp(),
  PRIMARY KEY (`voucher_type_code`) USING BTREE
) ENGINE=InnoDB AUTO_INCREMENT=25 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

-- Dumping data for table goldloan.voucher_types: ~15 rows (approximately)
INSERT IGNORE INTO `voucher_types` (`voucher_type_code`, `tenant_id`, `voucher_type`, `voucher_number`, `created_by`, `updated_by`, `created_at`, `updated_at`) VALUES
	(1, 1, 'LOAN', 2, 'ADMIN@123', 'Admin@123', '2026-02-18 13:23:48', '2026-02-20 17:43:18'),
	(2, 1, 'PAYMENT', 2, 'Admin@123', NULL, '2026-02-20 14:03:19', NULL),
	(3, 1, 'EMPLOYEE', 1, 'Admin@123', NULL, '2026-02-26 05:08:45', NULL),
	(13, 9, 'LOAN', 2, 'dev1', NULL, '2026-05-25 08:19:38', NULL),
	(14, 9, 'PAYMENT', 2, 'dev1', NULL, '2026-05-25 08:19:38', NULL),
	(15, 9, 'EMPLOYEE', 3, 'dev1', NULL, '2026-05-25 08:19:38', NULL),
	(16, 9, 'OFFICE', 4, 'dev1', NULL, '2026-05-25 08:19:38', NULL),
	(17, 10, 'LOAN', 2, 'dev1', NULL, '2026-05-25 08:22:22', NULL),
	(18, 10, 'PAYMENT', 2, 'dev1', NULL, '2026-05-25 08:22:22', NULL),
	(19, 10, 'EMPLOYEE', 3, 'dev1', NULL, '2026-05-25 08:22:22', NULL),
	(20, 10, 'OFFICE', 4, 'dev1', NULL, '2026-05-25 08:22:22', NULL),
	(21, 11, 'LOAN', 2, 'dev1', NULL, '2026-05-25 10:59:47', NULL),
	(22, 11, 'PAYMENT', 2, 'dev1', NULL, '2026-05-25 10:59:47', NULL),
	(23, 11, 'EMPLOYEE', 3, 'dev1', NULL, '2026-05-25 10:59:47', NULL),
	(24, 11, 'OFFICE', 4, 'dev1', NULL, '2026-05-25 10:59:47', NULL);

-- Dumping structure for view goldloan.v_loan_history
-- Creating temporary table to overcome VIEW dependency errors
CREATE TABLE `v_loan_history` (
	`audit_id` BIGINT(20) NOT NULL,
	`loan_id` INT(11) NOT NULL,
	`action` VARCHAR(1) NOT NULL COLLATE 'utf8mb4_uca1400_ai_ci',
	`changed_by` VARCHAR(1) NULL COLLATE 'utf8mb4_uca1400_ai_ci',
	`changed_at` DATETIME NOT NULL,
	`old_amount` LONGTEXT NULL COLLATE 'utf8mb4_bin',
	`new_amount` LONGTEXT NULL COLLATE 'utf8mb4_bin',
	`old_status` LONGTEXT NULL COLLATE 'utf8mb4_bin',
	`new_status` LONGTEXT NULL COLLATE 'utf8mb4_bin',
	`customer_id` LONGTEXT NULL COLLATE 'utf8mb4_bin',
	`loan_date` LONGTEXT NULL COLLATE 'utf8mb4_bin',
	`remarks` VARCHAR(1) NULL COLLATE 'utf8mb4_uca1400_ai_ci'
) ENGINE=MyISAM;

-- Dumping structure for view goldloan.v_payment_history
-- Creating temporary table to overcome VIEW dependency errors
CREATE TABLE `v_payment_history` (
	`audit_id` BIGINT(20) NOT NULL,
	`payment_id` INT(11) NOT NULL,
	`action` VARCHAR(1) NOT NULL COLLATE 'utf8mb4_uca1400_ai_ci',
	`changed_by` VARCHAR(1) NULL COLLATE 'utf8mb4_uca1400_ai_ci',
	`changed_at` DATETIME NOT NULL,
	`old_total` LONGTEXT NULL COLLATE 'utf8mb4_bin',
	`new_total` LONGTEXT NULL COLLATE 'utf8mb4_bin',
	`old_status` LONGTEXT NULL COLLATE 'utf8mb4_bin',
	`new_status` LONGTEXT NULL COLLATE 'utf8mb4_bin',
	`loan_id` LONGTEXT NULL COLLATE 'utf8mb4_bin',
	`receipt_number` LONGTEXT NULL COLLATE 'utf8mb4_bin',
	`remarks` VARCHAR(1) NULL COLLATE 'utf8mb4_uca1400_ai_ci'
) ENGINE=MyISAM;

-- Dumping structure for trigger goldloan.customer_after_insert
SET @OLDTMP_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO';
DELIMITER //
CREATE TRIGGER `customer_after_insert`
    AFTER INSERT ON `customer`
    FOR EACH ROW
    BEGIN
        INSERT INTO audit_log (
            table_name, record_id, action, old_data, new_data,
            changed_by, changed_at, ip_address, user_agent, session_id, remarks
        )
        VALUES (
            'customer', NEW.customer_id, 'INSERT', NULL,
            JSON_OBJECT(
                'customer_id', NEW.customer_id,
                'user_id', NEW.user_id,
                'tenant_id', NEW.tenant_id,
                'branch_id', NEW.branch_id,
                'first_name', NEW.first_name,
                'last_name', NEW.last_name,
                'customer_code', NEW.customer_code,
                'phone_number', NEW.phone_number,
                'alter_phone_number', NEW.alter_phone_number,
                'email', NEW.email,
                'aadhar_card_number', NEW.aadhar_card_number,
                'id_card_type', NEW.id_card_type,
                'id_card_number', NEW.id_card_number,
                'address', NEW.address,
                'city', NEW.city,
                'district', NEW.district,
                'state', NEW.state,
                'country', NEW.country,
                'pincode', NEW.pincode,
                'date_of_birth', NEW.date_of_birth,
                'gender', NEW.gender,
                'loan_status', NEW.loan_status,
                'kyc_status', NEW.kyc_status,
                'customer_photo', NEW.customer_photo,
                'id_card_photo', NEW.id_card_photo,
                'business_customer_id', NEW.business_customer_id
            ),
            COALESCE(@audit_username, NEW.created_by, 'SYSTEM'),
            UTC_TIMESTAMP(),
            COALESCE(@audit_ip, '127.0.0.1'),
            COALESCE(@audit_user_agent, 'SYSTEM'),
            COALESCE(@audit_session_id, UUID()),
            COALESCE(@audit_remarks, CONCAT('Customer ', NEW.customer_id, ' created'))
        );
    END//
DELIMITER ;
SET SQL_MODE=@OLDTMP_SQL_MODE;

-- Dumping structure for trigger goldloan.customer_after_update
SET @OLDTMP_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO';
DELIMITER //
CREATE TRIGGER `customer_after_update`
    AFTER UPDATE ON `customer`
    FOR EACH ROW
    BEGIN
        IF NOT (
            OLD.user_id <=> NEW.user_id AND
            OLD.tenant_id <=> NEW.tenant_id AND
            OLD.branch_id <=> NEW.branch_id AND
            OLD.first_name <=> NEW.first_name AND
            OLD.last_name <=> NEW.last_name AND
            OLD.customer_code <=> NEW.customer_code AND
            OLD.phone_number <=> NEW.phone_number AND
            OLD.alter_phone_number <=> NEW.alter_phone_number AND
            OLD.email <=> NEW.email AND
            OLD.aadhar_card_number <=> NEW.aadhar_card_number AND
            OLD.id_card_type <=> NEW.id_card_type AND
            OLD.id_card_number <=> NEW.id_card_number AND
            OLD.address <=> NEW.address AND
            OLD.city <=> NEW.city AND
            OLD.district <=> NEW.district AND
            OLD.state <=> NEW.state AND
            OLD.country <=> NEW.country AND
            OLD.pincode <=> NEW.pincode AND
            OLD.date_of_birth <=> NEW.date_of_birth AND
            OLD.gender <=> NEW.gender AND
            OLD.loan_status <=> NEW.loan_status AND
            OLD.kyc_status <=> NEW.kyc_status AND
            OLD.customer_photo <=> NEW.customer_photo AND
            OLD.id_card_photo <=> NEW.id_card_photo AND
            OLD.business_customer_id <=> NEW.business_customer_id
        ) THEN
            INSERT INTO audit_log (
                table_name, record_id, action, old_data, new_data,
                changed_by, changed_at, ip_address, user_agent, session_id, remarks
            )
            VALUES (
                'customer', NEW.customer_id, 'UPDATE',
                JSON_OBJECT(
                    'user_id', OLD.user_id,
                    'tenant_id', OLD.tenant_id,
                    'branch_id', OLD.branch_id,
                    'first_name', OLD.first_name,
                    'last_name', OLD.last_name,
                    'customer_code', OLD.customer_code,
                    'phone_number', OLD.phone_number,
                    'alter_phone_number', OLD.alter_phone_number,
                    'email', OLD.email,
                    'aadhar_card_number', OLD.aadhar_card_number,
                    'id_card_type', OLD.id_card_type,
                    'id_card_number', OLD.id_card_number,
                    'address', OLD.address,
                    'city', OLD.city,
                    'district', OLD.district,
                    'state', OLD.state,
                    'country', OLD.country,
                    'pincode', OLD.pincode,
                    'date_of_birth', OLD.date_of_birth,
                    'gender', OLD.gender,
                    'loan_status', OLD.loan_status,
                    'kyc_status', OLD.kyc_status,
                    'customer_photo', OLD.customer_photo,
                    'id_card_photo', OLD.id_card_photo,
                    'business_customer_id', OLD.business_customer_id
                ),
                JSON_OBJECT(
                    'user_id', NEW.user_id,
                    'tenant_id', NEW.tenant_id,
                    'branch_id', NEW.branch_id,
                    'first_name', NEW.first_name,
                    'last_name', NEW.last_name,
                    'customer_code', NEW.customer_code,
                    'phone_number', NEW.phone_number,
                    'alter_phone_number', NEW.alter_phone_number,
                    'email', NEW.email,
                    'aadhar_card_number', NEW.aadhar_card_number,
                    'id_card_type', NEW.id_card_type,
                    'id_card_number', NEW.id_card_number,
                    'address', NEW.address,
                    'city', NEW.city,
                    'district', NEW.district,
                    'state', NEW.state,
                    'country', NEW.country,
                    'pincode', NEW.pincode,
                    'date_of_birth', NEW.date_of_birth,
                    'gender', NEW.gender,
                    'loan_status', NEW.loan_status,
                    'kyc_status', NEW.kyc_status,
                    'customer_photo', NEW.customer_photo,
                    'id_card_photo', NEW.id_card_photo,
                    'business_customer_id', NEW.business_customer_id
                ),
                COALESCE(@audit_username, NEW.updated_by, 'SYSTEM'),
                UTC_TIMESTAMP(),
                COALESCE(@audit_ip, '127.0.0.1'),
                COALESCE(@audit_user_agent, 'SYSTEM'),
                COALESCE(@audit_session_id, UUID()),
                COALESCE(@audit_remarks, CONCAT('Customer ', NEW.customer_id, ' updated'))
            );
        END IF;
    END//
DELIMITER ;
SET SQL_MODE=@OLDTMP_SQL_MODE;

-- Dumping structure for trigger goldloan.customer_before_delete
SET @OLDTMP_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO';
DELIMITER //
CREATE TRIGGER `customer_before_delete`
    BEFORE DELETE ON `customer`
    FOR EACH ROW
    BEGIN
        INSERT INTO audit_log (
            table_name, record_id, action, old_data, new_data,
            changed_by, changed_at, ip_address, user_agent, session_id, remarks
        )
        VALUES (
            'customer', OLD.customer_id, 'DELETE',
            JSON_OBJECT(
                'customer_id', OLD.customer_id,
                'user_id', OLD.user_id,
                'tenant_id', OLD.tenant_id,
                'branch_id', OLD.branch_id,
                'first_name', OLD.first_name,
                'last_name', OLD.last_name,
                'customer_code', OLD.customer_code,
                'phone_number', OLD.phone_number,
                'alter_phone_number', OLD.alter_phone_number,
                'email', OLD.email,
                'aadhar_card_number', OLD.aadhar_card_number,
                'id_card_type', OLD.id_card_type,
                'id_card_number', OLD.id_card_number,
                'address', OLD.address,
                'city', OLD.city,
                'district', OLD.district,
                'state', OLD.state,
                'country', OLD.country,
                'pincode', OLD.pincode,
                'date_of_birth', OLD.date_of_birth,
                'gender', OLD.gender,
                'loan_status', OLD.loan_status,
                'kyc_status', OLD.kyc_status,
                'customer_photo', OLD.customer_photo,
                'id_card_photo', OLD.id_card_photo,
                'business_customer_id', OLD.business_customer_id
            ),
            NULL,
            COALESCE(@audit_username, OLD.updated_by, 'SYSTEM'),
            UTC_TIMESTAMP(),
            COALESCE(@audit_ip, '127.0.0.1'),
            COALESCE(@audit_user_agent, 'SYSTEM'),
            COALESCE(@audit_session_id, UUID()),
            COALESCE(@audit_remarks, CONCAT('Customer ', OLD.customer_id, ' deleted'))
        );
    END//
DELIMITER ;
SET SQL_MODE=@OLDTMP_SQL_MODE;

-- Dumping structure for trigger goldloan.gold_after_insert
SET @OLDTMP_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO';
DELIMITER //
CREATE TRIGGER `gold_after_insert`
    AFTER INSERT ON `gold`
    FOR EACH ROW
    BEGIN
        INSERT INTO audit_log (
            table_name, record_id, action, old_data, new_data,
            changed_by, changed_at, ip_address, user_agent, session_id, remarks
        )
        VALUES (
            'gold', NEW.gold_id, 'INSERT', NULL,
            JSON_OBJECT(
                'gold_name', NEW.gold_name,
                'gold_type', NEW.gold_type,
                'weight', NEW.weight,
                'gross_weight', NEW.gross_weight,
                'stone_weight', NEW.stone_weight,
                'purity', NEW.purity,
                'quantity', NEW.quantity,
                'gold_rate', NEW.gold_rate,
                'appraised_value', NEW.appraised_value,
                'hallmark', NEW.hallmark,
                'customer_id', NEW.customer_id,
                'comments', NEW.comments,
                'slack', NEW.slack,
                'percentage_deduction', NEW.percentage_deduction,
                'bank_gold_rate', NEW.bank_gold_rate,
                'referred_by', NEW.referred_by
            ),
            COALESCE(@audit_username, NEW.created_by, 'SYSTEM'),
            UTC_TIMESTAMP(),
            COALESCE(@audit_ip, '127.0.0.1'),
            COALESCE(@audit_user_agent, 'SYSTEM'),
            COALESCE(@audit_session_id, UUID()),
            COALESCE(@audit_remarks, CONCAT('Gold ', NEW.gold_id, ' created'))
        );
    END//
DELIMITER ;
SET SQL_MODE=@OLDTMP_SQL_MODE;

-- Dumping structure for trigger goldloan.gold_after_update
SET @OLDTMP_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO';
DELIMITER //
CREATE TRIGGER `gold_after_update`
    AFTER UPDATE ON `gold`
    FOR EACH ROW
    BEGIN
        IF NOT (
            OLD.gold_name <=> NEW.gold_name AND
            OLD.gold_type <=> NEW.gold_type AND
            OLD.weight <=> NEW.weight AND
            OLD.gross_weight <=> NEW.gross_weight AND
            OLD.stone_weight <=> NEW.stone_weight AND
            OLD.purity <=> NEW.purity AND
            OLD.quantity <=> NEW.quantity AND
            OLD.gold_rate <=> NEW.gold_rate AND
            OLD.appraised_value <=> NEW.appraised_value AND
            OLD.hallmark <=> NEW.hallmark AND
            OLD.gold_image <=> NEW.gold_image AND
            OLD.customer_id <=> NEW.customer_id AND
            OLD.comments <=> NEW.comments AND
            OLD.slack <=> NEW.slack AND
            OLD.percentage_deduction <=> NEW.percentage_deduction AND
            OLD.bank_gold_rate <=> NEW.bank_gold_rate AND
            OLD.referred_by <=> NEW.referred_by
        ) THEN
            INSERT INTO audit_log (
                table_name, record_id, action, old_data, new_data,
                changed_by, changed_at, ip_address, user_agent, session_id, remarks
            )
            VALUES (
                'gold', NEW.gold_id, 'UPDATE',
                JSON_OBJECT(
                    'gold_name', OLD.gold_name,
                    'gold_type', OLD.gold_type,
                    'weight', OLD.weight,
                    'gross_weight', OLD.gross_weight,
                    'stone_weight', OLD.stone_weight,
                    'purity', OLD.purity,
                    'quantity', OLD.quantity,
                    'gold_rate', OLD.gold_rate,
                    'appraised_value', OLD.appraised_value,
                    'hallmark', OLD.hallmark,
                    'gold_image', OLD.gold_image,
                    'customer_id', OLD.customer_id,
                    'comments', OLD.comments,
                    'slack', OLD.slack,
                    'percentage_deduction', OLD.percentage_deduction,
                    'bank_gold_rate', OLD.bank_gold_rate,
                    'referred_by', OLD.referred_by
                ),
                JSON_OBJECT(
                    'gold_name', NEW.gold_name,
                    'gold_type', NEW.gold_type,
                    'weight', NEW.weight,
                    'gross_weight', NEW.gross_weight,
                    'stone_weight', NEW.stone_weight,
                    'purity', NEW.purity,
                    'quantity', NEW.quantity,
                    'gold_rate', NEW.gold_rate,
                    'appraised_value', NEW.appraised_value,
                    'hallmark', NEW.hallmark,
                    'gold_image', NEW.gold_image,
                    'customer_id', NEW.customer_id,
                    'comments', NEW.comments,
                    'slack', NEW.slack,
                    'percentage_deduction', NEW.percentage_deduction,
                    'bank_gold_rate', NEW.bank_gold_rate,
                    'referred_by', NEW.referred_by
                ),
                COALESCE(@audit_username, NEW.updated_by, 'SYSTEM'),
                UTC_TIMESTAMP(),
                COALESCE(@audit_ip, '127.0.0.1'),
                COALESCE(@audit_user_agent, 'SYSTEM'),
                COALESCE(@audit_session_id, UUID()),
                COALESCE(@audit_remarks, CONCAT('Gold ', NEW.gold_id, ' updated'))
            );
        END IF;
    END//
DELIMITER ;
SET SQL_MODE=@OLDTMP_SQL_MODE;

-- Dumping structure for trigger goldloan.gold_before_delete
SET @OLDTMP_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO';
DELIMITER //
CREATE TRIGGER `gold_before_delete`
    BEFORE DELETE ON `gold`
    FOR EACH ROW
    BEGIN
        INSERT INTO audit_log (
            table_name, record_id, action, old_data, new_data,
            changed_by, changed_at, ip_address, user_agent, session_id, remarks
        )
        VALUES (
            'gold', OLD.gold_id, 'DELETE',
            JSON_OBJECT(
                'gold_name', OLD.gold_name,
                'gold_type', OLD.gold_type,
                'weight', OLD.weight,
                'gross_weight', OLD.gross_weight,
                'stone_weight', OLD.stone_weight,
                'purity', OLD.purity,
                'quantity', OLD.quantity,
                'gold_rate', OLD.gold_rate,
                'appraised_value', OLD.appraised_value,
                'hallmark', OLD.hallmark,
                'customer_id', OLD.customer_id,
                'comments', OLD.comments,
                'slack', OLD.slack,
                'percentage_deduction', OLD.percentage_deduction,
                'bank_gold_rate', OLD.bank_gold_rate,
                'referred_by', OLD.referred_by
            ),
            NULL,
            COALESCE(@audit_username, OLD.updated_by, 'SYSTEM'),
            UTC_TIMESTAMP(),
            COALESCE(@audit_ip, '127.0.0.1'),
            COALESCE(@audit_user_agent, 'SYSTEM'),
            COALESCE(@audit_session_id, UUID()),
            COALESCE(@audit_remarks, CONCAT('Gold ', OLD.gold_id, ' deleted'))
        );
    END//
DELIMITER ;
SET SQL_MODE=@OLDTMP_SQL_MODE;

-- Dumping structure for trigger goldloan.loan_after_insert
SET @OLDTMP_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO';
DELIMITER //
CREATE TRIGGER `loan_after_insert`
    AFTER INSERT ON `loan`
    FOR EACH ROW
    BEGIN
        INSERT INTO audit_log (
            table_name, record_id, action, old_data, new_data,
            changed_by, changed_at, ip_address, user_agent, session_id, remarks
        )
        VALUES (
            'loan', NEW.loan_id, 'INSERT', NULL,
            JSON_OBJECT(
                'loan_id', NEW.loan_id,
                'tenant_id', NEW.tenant_id,
                'branch_id', NEW.branch_id,
                'user_id', NEW.user_id,
                'customer_id', NEW.customer_id,
                'payment_type', NEW.payment_type,
                'loan_amount', NEW.loan_amount,
                'actual_loan_amount', NEW.actual_loan_amount,
                'principle_payamount', NEW.principle_payamount,
                'appraised_value', NEW.appraised_value,
                'gold_rate', NEW.gold_rate,
                'loan_tenure', NEW.loan_tenure,
                'interest_rate', NEW.interest_rate,
                'interest_calculation_period', NEW.interest_calculation_period,
                'monthly_due', NEW.monthly_due,
                'appraiser_fee', NEW.appraiser_fee,
                'document_charges', NEW.document_charges,
                'customize_fine', NEW.customize_fine,
                'loan_date', NEW.loan_date,
                'loan_status', NEW.loan_status,
                'nominee_name', NEW.nominee_name,
                'nominee_relation', NEW.nominee_relation,
                'nominee_aadhar', NEW.nominee_aadhar,
                'referral_by', NEW.referral_by,
                'referral_from', NEW.referral_from,
                'scheme_details', NEW.scheme_details,
                'packet_number_code', NEW.packet_number_code,
                'last_paid_date', NEW.last_paid_date,
                'next_due_date', NEW.next_due_date,
                'current_month_number', NEW.current_month_number,
                'no_of_due', NEW.no_of_due,
                'approved_at', NEW.approved_at,
                'approved_by', NEW.approved_by,
                'business_loan_id', NEW.business_loan_id
            ),
            COALESCE(@audit_username, NEW.created_by, 'SYSTEM'),
            UTC_TIMESTAMP(),
            COALESCE(@audit_ip, '127.0.0.1'),
            COALESCE(@audit_user_agent, 'SYSTEM'),
            COALESCE(@audit_session_id, UUID()),
            COALESCE(@audit_remarks, CONCAT('Loan ', NEW.loan_id, ' created'))
        );
    END//
DELIMITER ;
SET SQL_MODE=@OLDTMP_SQL_MODE;

-- Dumping structure for trigger goldloan.loan_after_update
SET @OLDTMP_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO';
DELIMITER //
CREATE TRIGGER `loan_after_update`
    AFTER UPDATE ON `loan`
    FOR EACH ROW
    BEGIN
        IF NOT (
            OLD.tenant_id <=> NEW.tenant_id AND
            OLD.branch_id <=> NEW.branch_id AND
            OLD.user_id <=> NEW.user_id AND
            OLD.customer_id <=> NEW.customer_id AND
            OLD.payment_type <=> NEW.payment_type AND
            OLD.loan_amount <=> NEW.loan_amount AND
            OLD.actual_loan_amount <=> NEW.actual_loan_amount AND
            OLD.principle_payamount <=> NEW.principle_payamount AND
            OLD.appraised_value <=> NEW.appraised_value AND
            OLD.gold_rate <=> NEW.gold_rate AND
            OLD.loan_tenure <=> NEW.loan_tenure AND
            OLD.interest_rate <=> NEW.interest_rate AND
            OLD.interest_calculation_period <=> NEW.interest_calculation_period AND
            OLD.monthly_due <=> NEW.monthly_due AND
            OLD.appraiser_fee <=> NEW.appraiser_fee AND
            OLD.document_charges <=> NEW.document_charges AND
            OLD.customize_fine <=> NEW.customize_fine AND
            OLD.loan_date <=> NEW.loan_date AND
            OLD.loan_status <=> NEW.loan_status AND
            OLD.nominee_name <=> NEW.nominee_name AND
            OLD.nominee_relation <=> NEW.nominee_relation AND
            OLD.nominee_aadhar <=> NEW.nominee_aadhar AND
            OLD.referral_by <=> NEW.referral_by AND
            OLD.referral_from <=> NEW.referral_from AND
            OLD.scheme_details <=> NEW.scheme_details AND
            OLD.packet_number_code <=> NEW.packet_number_code AND
            OLD.last_paid_date <=> NEW.last_paid_date AND
            OLD.next_due_date <=> NEW.next_due_date AND
            OLD.current_month_number <=> NEW.current_month_number AND
            OLD.no_of_due <=> NEW.no_of_due AND
            OLD.approved_at <=> NEW.approved_at AND
            OLD.approved_by <=> NEW.approved_by AND
            OLD.business_loan_id <=> NEW.business_loan_id
        ) THEN
            INSERT INTO audit_log (
                table_name, record_id, action, old_data, new_data,
                changed_by, changed_at, ip_address, user_agent, session_id, remarks
            )
            VALUES (
                'loan', NEW.loan_id, 'UPDATE',
                JSON_OBJECT(
                    'tenant_id', OLD.tenant_id,
                    'branch_id', OLD.branch_id,
                    'user_id', OLD.user_id,
                    'customer_id', OLD.customer_id,
                    'payment_type', OLD.payment_type,
                    'loan_amount', OLD.loan_amount,
                    'actual_loan_amount', OLD.actual_loan_amount,
                    'principle_payamount', OLD.principle_payamount,
                    'appraised_value', OLD.appraised_value,
                    'gold_rate', OLD.gold_rate,
                    'loan_tenure', OLD.loan_tenure,
                    'interest_rate', OLD.interest_rate,
                    'interest_calculation_period', OLD.interest_calculation_period,
                    'monthly_due', OLD.monthly_due,
                    'appraiser_fee', OLD.appraiser_fee,
                    'document_charges', OLD.document_charges,
                    'customize_fine', OLD.customize_fine,
                    'loan_date', OLD.loan_date,
                    'loan_status', OLD.loan_status,
                    'nominee_name', OLD.nominee_name,
                    'nominee_relation', OLD.nominee_relation,
                    'nominee_aadhar', OLD.nominee_aadhar,
                    'referral_by', OLD.referral_by,
                    'referral_from', OLD.referral_from,
                    'scheme_details', OLD.scheme_details,
                    'packet_number_code', OLD.packet_number_code,
                    'last_paid_date', OLD.last_paid_date,
                    'next_due_date', OLD.next_due_date,
                    'current_month_number', OLD.current_month_number,
                    'no_of_due', OLD.no_of_due,
                    'approved_at', OLD.approved_at,
                    'approved_by', OLD.approved_by,
                    'business_loan_id', OLD.business_loan_id
                ),
                JSON_OBJECT(
                    'tenant_id', NEW.tenant_id,
                    'branch_id', NEW.branch_id,
                    'user_id', NEW.user_id,
                    'customer_id', NEW.customer_id,
                    'payment_type', NEW.payment_type,
                    'loan_amount', NEW.loan_amount,
                    'actual_loan_amount', NEW.actual_loan_amount,
                    'principle_payamount', NEW.principle_payamount,
                    'appraised_value', NEW.appraised_value,
                    'gold_rate', NEW.gold_rate,
                    'loan_tenure', NEW.loan_tenure,
                    'interest_rate', NEW.interest_rate,
                    'interest_calculation_period', NEW.interest_calculation_period,
                    'monthly_due', NEW.monthly_due,
                    'appraiser_fee', NEW.appraiser_fee,
                    'document_charges', NEW.document_charges,
                    'customize_fine', NEW.customize_fine,
                    'loan_date', NEW.loan_date,
                    'loan_status', NEW.loan_status,
                    'nominee_name', NEW.nominee_name,
                    'nominee_relation', NEW.nominee_relation,
                    'nominee_aadhar', NEW.nominee_aadhar,
                    'referral_by', NEW.referral_by,
                    'referral_from', NEW.referral_from,
                    'scheme_details', NEW.scheme_details,
                    'packet_number_code', NEW.packet_number_code,
                    'last_paid_date', NEW.last_paid_date,
                    'next_due_date', NEW.next_due_date,
                    'current_month_number', NEW.current_month_number,
                    'no_of_due', NEW.no_of_due,
                    'approved_at', NEW.approved_at,
                    'approved_by', NEW.approved_by,
                    'business_loan_id', NEW.business_loan_id
                ),
                COALESCE(@audit_username, NEW.updated_by, 'SYSTEM'),
                UTC_TIMESTAMP(),
                COALESCE(@audit_ip, '127.0.0.1'),
                COALESCE(@audit_user_agent, 'SYSTEM'),
                COALESCE(@audit_session_id, UUID()),
                COALESCE(@audit_remarks, CONCAT('Loan ', NEW.loan_id, ' updated'))
            );
        END IF;
    END//
DELIMITER ;
SET SQL_MODE=@OLDTMP_SQL_MODE;

-- Dumping structure for trigger goldloan.loan_before_delete
SET @OLDTMP_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO';
DELIMITER //
CREATE TRIGGER `loan_before_delete`
    BEFORE DELETE ON `loan`
    FOR EACH ROW
    BEGIN
        INSERT INTO audit_log (
            table_name, record_id, action, old_data, new_data,
            changed_by, changed_at, ip_address, user_agent, session_id, remarks
        )
        VALUES (
            'loan', OLD.loan_id, 'DELETE',
            JSON_OBJECT(
                'loan_id', OLD.loan_id,
                'tenant_id', OLD.tenant_id,
                'branch_id', OLD.branch_id,
                'user_id', OLD.user_id,
                'customer_id', OLD.customer_id,
                'payment_type', OLD.payment_type,
                'loan_amount', OLD.loan_amount,
                'actual_loan_amount', OLD.actual_loan_amount,
                'principle_payamount', OLD.principle_payamount,
                'appraised_value', OLD.appraised_value,
                'gold_rate', OLD.gold_rate,
                'loan_tenure', OLD.loan_tenure,
                'interest_rate', OLD.interest_rate,
                'interest_calculation_period', OLD.interest_calculation_period,
                'monthly_due', OLD.monthly_due,
                'appraiser_fee', OLD.appraiser_fee,
                'document_charges', OLD.document_charges,
                'customize_fine', OLD.customize_fine,
                'loan_date', OLD.loan_date,
                'loan_status', OLD.loan_status,
                'nominee_name', OLD.nominee_name,
                'nominee_relation', OLD.nominee_relation,
                'nominee_aadhar', OLD.nominee_aadhar,
                'referral_by', OLD.referral_by,
                'referral_from', OLD.referral_from,
                'scheme_details', OLD.scheme_details,
                'packet_number_code', OLD.packet_number_code,
                'last_paid_date', OLD.last_paid_date,
                'next_due_date', OLD.next_due_date,
                'current_month_number', OLD.current_month_number,
                'no_of_due', OLD.no_of_due,
                'approved_at', OLD.approved_at,
                'approved_by', OLD.approved_by,
                'business_loan_id', OLD.business_loan_id
            ),
            NULL,
            COALESCE(@audit_username, OLD.updated_by, 'SYSTEM'),
            UTC_TIMESTAMP(),
            COALESCE(@audit_ip, '127.0.0.1'),
            COALESCE(@audit_user_agent, 'SYSTEM'),
            COALESCE(@audit_session_id, UUID()),
            COALESCE(@audit_remarks, CONCAT('Loan ', OLD.loan_id, ' deleted'))
        );
    END//
DELIMITER ;
SET SQL_MODE=@OLDTMP_SQL_MODE;

-- Dumping structure for trigger goldloan.payment_after_insert
SET @OLDTMP_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO';
DELIMITER //
CREATE TRIGGER `payment_after_insert` 
    AFTER INSERT ON `payment` 
    FOR EACH ROW 
    BEGIN
        INSERT INTO audit_log (
            table_name, record_id, action, new_data, 
            changed_by, changed_at, ip_address, remarks, user_agent, session_id
        )
        VALUES (
            'payment', NEW.payment_id, 'INSERT',
            JSON_OBJECT(
                'total', NEW.total,
                'principle_payamount', NEW.principle_payamount,
                'due_amount', NEW.due_amount,
                'od_amount', NEW.od_amount,
                'other_amount', NEW.other_amount,
                'monthly_due', NEW.monthly_due,
                'payment_status', NEW.payment_status,
                'payment_mode', NEW.payment_mode,
                'receipt_number', NEW.receipt_number,
                'receipt_date', NEW.receipt_date,
                'collection_date', NEW.collection_date,
                'dues', NEW.dues,
                'loan_id', NEW.loan_id
            ),
            COALESCE(@audit_username, NEW.created_by, 'SYSTEM'),
            UTC_TIMESTAMP(),
            COALESCE(@audit_ip, '127.0.0.1'),
            COALESCE(@audit_remarks, CONCAT('Payment ', NEW.payment_id, ' created')),
            COALESCE(@audit_user_agent, 'SYSTEM'),
            COALESCE(@audit_session_id, UUID())
        );
    END//
DELIMITER ;
SET SQL_MODE=@OLDTMP_SQL_MODE;

-- Dumping structure for trigger goldloan.payment_after_update
SET @OLDTMP_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO';
DELIMITER //
CREATE TRIGGER `payment_after_update` 
    AFTER UPDATE ON `payment` 
    FOR EACH ROW 
    BEGIN
        IF NOT (
            OLD.total <=> NEW.total AND
            OLD.principle_payamount <=> NEW.principle_payamount AND
            OLD.due_amount <=> NEW.due_amount AND
            OLD.od_amount <=> NEW.od_amount AND
            OLD.other_amount <=> NEW.other_amount AND
            OLD.monthly_due <=> NEW.monthly_due AND
            OLD.payment_status <=> NEW.payment_status AND
            OLD.payment_mode <=> NEW.payment_mode AND
            OLD.receipt_number <=> NEW.receipt_number AND
            OLD.receipt_date <=> NEW.receipt_date AND
            OLD.collection_date <=> NEW.collection_date AND
            OLD.dues <=> NEW.dues
        ) THEN
            INSERT INTO audit_log (
                table_name, record_id, action, old_data, new_data,
                changed_by, changed_at, ip_address, remarks, user_agent, session_id
            )
            VALUES (
                'payment', NEW.payment_id, 'UPDATE',
                JSON_OBJECT(
                    'total', OLD.total,
                    'principle_payamount', OLD.principle_payamount,
                    'due_amount', OLD.due_amount,
                    'od_amount', OLD.od_amount,
                    'other_amount', OLD.other_amount,
                    'monthly_due', OLD.monthly_due,
                    'payment_status', OLD.payment_status,
                    'payment_mode', OLD.payment_mode,
                    'receipt_number', OLD.receipt_number,
                    'receipt_date', OLD.receipt_date,
                    'collection_date', OLD.collection_date,
                    'dues', OLD.dues
                ),
                JSON_OBJECT(
                    'total', NEW.total,
                    'principle_payamount', NEW.principle_payamount,
                    'due_amount', NEW.due_amount,
                    'od_amount', NEW.od_amount,
                    'other_amount', NEW.other_amount,
                    'monthly_due', NEW.monthly_due,
                    'payment_status', NEW.payment_status,
                    'payment_mode', NEW.payment_mode,
                    'receipt_number', NEW.receipt_number,
                    'receipt_date', NEW.receipt_date,
                    'collection_date', NEW.collection_date,
                    'dues', NEW.dues
                ),
                COALESCE(@audit_username, NEW.updated_by, 'SYSTEM'),
                UTC_TIMESTAMP(),
                COALESCE(@audit_ip, '127.0.0.1'),
                COALESCE(@audit_remarks, CONCAT('Payment ', NEW.payment_id, ' updated')),
                COALESCE(@audit_user_agent, 'SYSTEM'),
                COALESCE(@audit_session_id, UUID())
            );
        END IF;
    END//
DELIMITER ;
SET SQL_MODE=@OLDTMP_SQL_MODE;

-- Dumping structure for trigger goldloan.payment_before_delete
SET @OLDTMP_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO';
DELIMITER //
CREATE TRIGGER `payment_before_delete` 
    BEFORE DELETE ON `payment` 
    FOR EACH ROW 
    BEGIN
        INSERT INTO audit_log (
            table_name, record_id, action, old_data,
            changed_by, changed_at, ip_address, remarks, user_agent, session_id
        )
        VALUES (
            'payment', OLD.payment_id, 'DELETE',
            JSON_OBJECT(
                'total', OLD.total,
                'principle_payamount', OLD.principle_payamount,
                'due_amount', OLD.due_amount,
                'od_amount', OLD.od_amount,
                'other_amount', OLD.other_amount,
                'monthly_due', OLD.monthly_due,
                'payment_status', OLD.payment_status,
                'payment_mode', OLD.payment_mode,
                'receipt_number', OLD.receipt_number,
                'receipt_date', OLD.receipt_date,
                'collection_date', OLD.collection_date,
                'dues', OLD.dues,
                'loan_id', OLD.loan_id
            ),
            COALESCE(@audit_username, OLD.updated_by, 'SYSTEM'),
            UTC_TIMESTAMP(),
            COALESCE(@audit_ip, '127.0.0.1'),
            COALESCE(@audit_remarks, CONCAT('Payment ', OLD.payment_id, ' deleted')),
            COALESCE(@audit_user_agent, 'SYSTEM'),
            COALESCE(@audit_session_id, UUID())
        );
    END//
DELIMITER ;
SET SQL_MODE=@OLDTMP_SQL_MODE;

-- Dumping structure for trigger goldloan.voucher_after_insert
SET @OLDTMP_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO';
DELIMITER //
CREATE TRIGGER `voucher_after_insert`
    AFTER INSERT ON `voucher_entry`
    FOR EACH ROW
    BEGIN
        INSERT INTO audit_log (
            table_name, record_id, action, new_data,
            changed_by, changed_at, ip_address, user_agent, session_id, remarks
        )
        VALUES (
            'voucher_entry', NEW.sno, 'INSERT',
            JSON_OBJECT(
                'voucher_type', NEW.voucher_type,
                'voucher_number', NEW.voucher_number,
                'voucher_date', NEW.voucher_date,
                'particular', NEW.particular,
                'amount', NEW.amount,
                'cr_dr', NEW.cr_dr,
                'source_type', NEW.source_type,
                'source_id', NEW.source_id,
                'ledger_code', NEW.ledger_code,
                'bill_no', NEW.bill_no
            ),
            COALESCE(@audit_username, NEW.created_by, 'SYSTEM'),
            UTC_TIMESTAMP(),
            COALESCE(@audit_ip, '127.0.0.1'),
            COALESCE(@audit_user_agent, 'SYSTEM'),
            COALESCE(@audit_session_id, UUID()),
            COALESCE(@audit_remarks, CONCAT('Voucher ', NEW.sno, ' created'))
        );
    END//
DELIMITER ;
SET SQL_MODE=@OLDTMP_SQL_MODE;

-- Dumping structure for trigger goldloan.voucher_after_update
SET @OLDTMP_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO';
DELIMITER //
CREATE TRIGGER `voucher_after_update`
    AFTER UPDATE ON `voucher_entry`
    FOR EACH ROW
    BEGIN
        IF NOT (
            OLD.voucher_type <=> NEW.voucher_type AND
            OLD.voucher_number <=> NEW.voucher_number AND
            OLD.voucher_date <=> NEW.voucher_date AND
            OLD.particular <=> NEW.particular AND
            OLD.amount <=> NEW.amount AND
            OLD.cr_dr <=> NEW.cr_dr AND
            OLD.source_type <=> NEW.source_type AND
            OLD.source_id <=> NEW.source_id AND
            OLD.ledger_code <=> NEW.ledger_code AND
            OLD.bill_no <=> NEW.bill_no
        ) THEN
            INSERT INTO audit_log (
                table_name, record_id, action, old_data, new_data,
                changed_by, changed_at, ip_address, user_agent, session_id, remarks
            )
            VALUES (
                'voucher_entry', NEW.sno, 'UPDATE',
                JSON_OBJECT(
                    'voucher_type', OLD.voucher_type,
                    'voucher_number', OLD.voucher_number,
                    'voucher_date', OLD.voucher_date,
                    'particular', OLD.particular,
                    'amount', OLD.amount,
                    'cr_dr', OLD.cr_dr,
                    'source_type', OLD.source_type,
                    'source_id', OLD.source_id,
                    'ledger_code', OLD.ledger_code,
                    'bill_no', OLD.bill_no
                ),
                JSON_OBJECT(
                    'voucher_type', NEW.voucher_type,
                    'voucher_number', NEW.voucher_number,
                    'voucher_date', NEW.voucher_date,
                    'particular', NEW.particular,
                    'amount', NEW.amount,
                    'cr_dr', NEW.cr_dr,
                    'source_type', NEW.source_type,
                    'source_id', NEW.source_id,
                    'ledger_code', NEW.ledger_code,
                    'bill_no', NEW.bill_no
                ),
                COALESCE(@audit_username, NEW.updated_by, 'SYSTEM'),
                UTC_TIMESTAMP(),
                COALESCE(@audit_ip, '127.0.0.1'),
                COALESCE(@audit_user_agent, 'SYSTEM'),
                COALESCE(@audit_session_id, UUID()),
                COALESCE(@audit_remarks, CONCAT('Voucher ', NEW.sno, ' updated'))
            );
        END IF;
    END//
DELIMITER ;
SET SQL_MODE=@OLDTMP_SQL_MODE;

-- Dumping structure for trigger goldloan.voucher_before_delete
SET @OLDTMP_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO';
DELIMITER //
CREATE TRIGGER `voucher_before_delete`
    BEFORE DELETE ON `voucher_entry`
    FOR EACH ROW
    BEGIN
        INSERT INTO audit_log (
            table_name, record_id, action, old_data,
            changed_by, changed_at, ip_address, user_agent, session_id, remarks
        )
        VALUES (
            'voucher_entry', OLD.sno, 'DELETE',
            JSON_OBJECT(
                'voucher_type', OLD.voucher_type,
                'voucher_number', OLD.voucher_number,
                'voucher_date', OLD.voucher_date,
                'particular', OLD.particular,
                'amount', OLD.amount,
                'cr_dr', OLD.cr_dr,
                'source_type', OLD.source_type,
                'source_id', OLD.source_id,
                'ledger_code', OLD.ledger_code,
                'bill_no', OLD.bill_no
            ),
            COALESCE(@audit_username, OLD.updated_by, 'SYSTEM'),
            UTC_TIMESTAMP(),
            COALESCE(@audit_ip, '127.0.0.1'),
            COALESCE(@audit_user_agent, 'SYSTEM'),
            COALESCE(@audit_session_id, UUID()),
            COALESCE(@audit_remarks, CONCAT('Voucher ', OLD.sno, ' deleted'))
        );
    END//
DELIMITER ;
SET SQL_MODE=@OLDTMP_SQL_MODE;

-- Removing temporary table and create final VIEW structure
DROP TABLE IF EXISTS `v_loan_history`;
CREATE ALGORITHM=UNDEFINED SQL SECURITY DEFINER VIEW `v_loan_history` AS SELECT 
    audit_id,
    record_id AS loan_id,
    action,
    changed_by,
    changed_at,
    JSON_EXTRACT(old_data, '$.loan_amount') AS old_amount,
    JSON_EXTRACT(new_data, '$.loan_amount') AS new_amount,
    JSON_EXTRACT(old_data, '$.loan_status') AS old_status,
    JSON_EXTRACT(new_data, '$.loan_status') AS new_status,
    JSON_EXTRACT(new_data, '$.customer_id') AS customer_id,
    JSON_EXTRACT(new_data, '$.loan_date') AS loan_date,
    remarks
FROM audit_log
WHERE table_name = 'loan'
ORDER BY changed_at DESC 
;

-- Removing temporary table and create final VIEW structure
DROP TABLE IF EXISTS `v_payment_history`;
CREATE ALGORITHM=UNDEFINED SQL SECURITY DEFINER VIEW `v_payment_history` AS SELECT 
    audit_id,
    record_id AS payment_id,
    action,
    changed_by,
    changed_at,
    JSON_EXTRACT(old_data, '$.total') AS old_total,
    JSON_EXTRACT(new_data, '$.total') AS new_total,
    JSON_EXTRACT(old_data, '$.payment_status') AS old_status,
    JSON_EXTRACT(new_data, '$.payment_status') AS new_status,
    JSON_EXTRACT(new_data, '$.loan_id') AS loan_id,
    JSON_EXTRACT(new_data, '$.receipt_number') AS receipt_number,
    remarks
FROM audit_log
WHERE table_name = 'payment'
ORDER BY changed_at DESC 
;

/*!40103 SET TIME_ZONE=IFNULL(@OLD_TIME_ZONE, 'system') */;
/*!40101 SET SQL_MODE=IFNULL(@OLD_SQL_MODE, '') */;
/*!40014 SET FOREIGN_KEY_CHECKS=IFNULL(@OLD_FOREIGN_KEY_CHECKS, 1) */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40111 SET SQL_NOTES=IFNULL(@OLD_SQL_NOTES, 1) */;
