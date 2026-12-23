const Joi = require("joi");

// --------------------------------------------------------
// Branch Table Validation
// --------------------------------------------------------
exports.branchCreateSchema = Joi.object({
  tenant_id: Joi.number().required(),
  branch_name: Joi.string().trim().max(100).required(),
  branch_code: Joi.string().trim().max(50).required(),
  address: Joi.string().trim().max(300).required(),
  city: Joi.string().trim().max(100).required(),
  state: Joi.string().trim().max(100).required(),
  pincode: Joi.string().trim().max(10).allow(null, ""),
  email: Joi.string().trim().max(255).email().allow(null, ""),
  phone: Joi.string().trim().max(15).allow(null, ""),
  created_by: Joi.string().trim().max(20).required(),
});

exports.branchUpdateSchema = Joi.object({
  branch_id: Joi.number().required(),
  tenant_id: Joi.number().required(),
  branch_name: Joi.string().trim().max(100),
  branch_code: Joi.string().trim().max(50),
  address: Joi.string().trim().max(300),
  city: Joi.string().trim().max(100),
  state: Joi.string().trim().max(100),
  pincode: Joi.string().trim().max(10).allow(null, ""),
  email: Joi.string().trim().max(255).email().allow(null, ""),
  phone: Joi.string().trim().max(15).allow(null, ""),
  updated_by: Joi.string().trim().max(20).required(),
});

// --------------------------------------------------------
// Customer Table Validation
// --------------------------------------------------------
exports.customerCreateSchema = Joi.object({
  user_id: Joi.number().required(),
  tenant_id: Joi.number().required(),
  branch_id: Joi.number().required(),
  first_name: Joi.string().trim().max(50).required(),
  last_name: Joi.string().trim().max(50).required(),
  customer_code: Joi.string().trim().max(50).allow(null, ""),
  pincode: Joi.string().trim().max(6).required(),
  phone_number: Joi.string().trim().max(15).required(),
  aadhar_card_number: Joi.string().trim().max(12).required(),
  created_by: Joi.string().trim().max(20).required(),
  country: Joi.string().trim().max(25).allow(null, ""),
  email: Joi.string().trim().max(255).email().allow(null, ""),
  state: Joi.string().trim().max(25).allow(null, ""),
  district: Joi.string().trim().max(75).allow(null, ""),
  customer_photo: Joi.string().trim().max(255).allow(null, ""),
  id_card_photo: Joi.string().trim().max(255).allow(null, ""),
  address: Joi.string().trim().max(300).allow(null, ""),
  date_of_birth: Joi.date().allow(null),
  alter_phone_number: Joi.string().trim().max(15).allow(null, ""),
  id_card_type: Joi.string().trim().max(75).allow(null, ""),
  id_card_number: Joi.string().trim().max(20).allow(null, ""),
  loan_status: Joi.string().valid('O', 'C', 'FP', 'PC', 'FC', 'B').allow(null),
  kyc_status: Joi.string().valid('PENDING', 'VERIFIED', 'REJECTED').default('PENDING'),
  gender: Joi.string().valid('M', 'F', 'O').allow(null),
  city: Joi.string().trim().max(30).allow(null, ""),
  business_customer_id: Joi.number().allow(null),
});

exports.customerUpdateSchema = Joi.object({
  customer_id: Joi.number().required(),
  user_id: Joi.number(),
  tenant_id: Joi.number(),
  branch_id: Joi.number(),
  first_name: Joi.string().trim().max(50),
  last_name: Joi.string().trim().max(50),
  phone_number: Joi.string().trim().max(15),
  aadhar_card_number: Joi.string().trim().max(12),
  email: Joi.string().trim().max(255).email().allow(null, ""),
  address: Joi.string().trim().max(300).allow(null, ""),
  kyc_status: Joi.string().valid('PENDING', 'VERIFIED', 'REJECTED'),
  loan_status: Joi.string().valid('O', 'C', 'FP', 'PC', 'FC', 'B').allow(null),
  updated_by: Joi.string().trim().max(20).required(),
});

// --------------------------------------------------------
// Customer KYC Table Validation
// --------------------------------------------------------
exports.customerKycCreateSchema = Joi.object({
  customer_id: Joi.number().required(),
  doc_type: Joi.string().valid('AADHAR', 'PAN', 'VOTER', 'DL').required(),
  doc_number: Joi.string().trim().max(50).required(),
  verified: Joi.boolean().default(false),
});

exports.customerKycUpdateSchema = Joi.object({
  kyc_id: Joi.number().required(),
  doc_number: Joi.string().trim().max(50),
  verified: Joi.boolean(),
});

// --------------------------------------------------------
// Document Table Validation
// --------------------------------------------------------
exports.documentCreateSchema = Joi.object({
  tenant_id: Joi.number().required(),
  branch_id: Joi.number().required(),
  user_id: Joi.number().required(),
  loan_id: Joi.number().required(),
  document_file: Joi.string().trim().max(255).required(),
  created_by: Joi.string().trim().max(20).required(),
});

exports.documentUpdateSchema = Joi.object({
  document_id: Joi.number().required(),
  document_file: Joi.string().trim().max(255),
  updated_by: Joi.string().trim().max(20),
});

// --------------------------------------------------------
// Gold Table Validation
// --------------------------------------------------------
exports.goldCreateSchema = Joi.object({
  gold_name: Joi.string().trim().max(100).allow(null, ""),
  tenant_id: Joi.number().required(),
  branch_id: Joi.number().required(),
  user_id: Joi.number().required(),
  weight: Joi.number().precision(3).required(),
  gross_weight: Joi.number().precision(3).required(),
  stone_weight: Joi.number().precision(3).required(),
  slack: Joi.number().precision(3).default(0),
  percentage_deduction: Joi.number().precision(2).allow(null),
  quantity: Joi.number().integer().required(),
  purity: Joi.number().precision(2).required(),
  referred_by: Joi.string().trim().max(50).required(),
  gold_image: Joi.string().allow(null, ""),
  gold_rate: Joi.number().precision(2).required(),
  bank_gold_rate: Joi.number().precision(2).required(),
  appraised_value: Joi.number().precision(3).required(),
  created_by: Joi.string().trim().max(20).required(),
  gold_type: Joi.string().trim().max(100).allow(null, ""),
  hallmark: Joi.string().trim().max(10).allow(null, ""),
  comments: Joi.string().trim().max(300).allow(null, ""),
});

exports.goldUpdateSchema = Joi.object({
  gold_id: Joi.number().required(),
  weight: Joi.number().precision(3),
  gross_weight: Joi.number().precision(3),
  stone_weight: Joi.number().precision(3),
  purity: Joi.number().precision(2),
  gold_rate: Joi.number().precision(2),
  bank_gold_rate: Joi.number().precision(2),
  appraised_value: Joi.number().precision(3),
  updated_by: Joi.string().trim().max(20),
});

// --------------------------------------------------------
// Group Details Table Validation
// --------------------------------------------------------
exports.groupDetailsCreateSchema = Joi.object({
  tenant_id: Joi.number().default(0),
  group_name: Joi.string().trim().max(50).allow(null, ""),
  nature_of_group: Joi.string().trim().max(50).allow(null, ""),
  primary_group: Joi.string().trim().max(50).allow(null, ""),
  created_by: Joi.string().trim().max(30).required(),
});

exports.groupDetailsUpdateSchema = Joi.object({
  groupcode: Joi.number().required(),
  group_name: Joi.string().trim().max(50),
  nature_of_group: Joi.string().trim().max(50),
  primary_group: Joi.string().trim().max(50),
  updated_by: Joi.string().trim().max(30),
});

// --------------------------------------------------------
// Ledger Details Table Validation
// --------------------------------------------------------
exports.ledgerDetailsCreateSchema = Joi.object({
  tenant_id: Joi.number().default(0),
  ledger_name: Joi.string().trim().max(50).allow(null, ""),
  groupcode: Joi.number().allow(null),
  created_by: Joi.string().trim().max(30).required(),
});

exports.ledgerDetailsUpdateSchema = Joi.object({
  ledgercode: Joi.number().required(),
  ledger_name: Joi.string().trim().max(50),
  groupcode: Joi.number().allow(null),
  updated_by: Joi.string().trim().max(30),
});

// --------------------------------------------------------
// Loan Table Validation
// --------------------------------------------------------
exports.loanCreateSchema = Joi.object({
  tenant_id: Joi.number().required(),
  branch_id: Joi.number().required(),
  user_id: Joi.number().required(),
  customer_id: Joi.number().required(),
  payment_type: Joi.string().valid('E', 'BP', 'BPM').required(),
  nominee_name: Joi.string().trim().max(50).allow(null, ""),
  nominee_relation: Joi.string().trim().max(50).allow(null, ""),
  nominee_aadhar: Joi.string().trim().max(12).allow(null, ""),
  referral_by: Joi.string().trim().max(50).allow(null, ""),
  referral_from: Joi.string().trim().max(100).allow(null, ""),
  appraised_value: Joi.number().precision(3).allow(null),
  gold_rate: Joi.number().precision(2).allow(null),
  loan_amount: Joi.number().precision(2).allow(null),
  principle_payamount: Joi.number().precision(2).default(0),
  actual_loan_amount: Joi.number().precision(2).default(0),
  loan_tenure: Joi.number().integer().allow(null),
  interest_calculation_period: Joi.string().valid('D', 'M', 'Y').default('M'),
  appraiser_fee: Joi.number().allow(null),
  interest_rate: Joi.number().precision(2).allow(null),
  scheme_details: Joi.string().allow(null, ""),
  document_charges: Joi.number().integer().allow(null),
  monthly_due: Joi.number().integer().allow(null),
  customize_fine: Joi.number().integer().allow(null),
  loan_date: Joi.date().allow(null),
  last_paid_date: Joi.date().allow(null),
  next_due_date: Joi.date().allow(null),
  current_month_number: Joi.number().integer().default(1),
  no_of_due: Joi.number().integer().allow(null),
  packet_number_code: Joi.string().trim().max(30).allow(null, ""),
  created_by: Joi.string().trim().max(20).required(),
  loan_status: Joi.string().valid('P', 'A', 'RN', 'C', 'O', 'R').required(),
  business_loan_id: Joi.number().allow(null),
});

exports.loanUpdateSchema = Joi.object({
  loan_id: Joi.number().required(),
  loan_status: Joi.string().valid('P', 'A', 'RN', 'C', 'O', 'R'),
  last_paid_date: Joi.date().allow(null),
  next_due_date: Joi.date().allow(null),
  current_month_number: Joi.number().integer(),
  approved_at: Joi.date().allow(null),
  approved_by: Joi.string().trim().max(50).allow(null, ""),
  updated_by: Joi.string().trim().max(20),
});

// --------------------------------------------------------
// Loan Gold Junction Table Validation
// --------------------------------------------------------
exports.loanGoldCreateSchema = Joi.object({
  loan_id: Joi.number().required(),
  gold_id: Joi.number().required(),
});

// --------------------------------------------------------
// Loan Status History Table Validation
// --------------------------------------------------------
exports.loanStatusHistoryCreateSchema = Joi.object({
  loan_id: Joi.number().required(),
  old_status: Joi.string().trim().max(20).allow(null, ""),
  new_status: Joi.string().trim().max(20).allow(null, ""),
  changed_by: Joi.string().trim().max(50).allow(null, ""),
});

// --------------------------------------------------------
// Login History Table Validation
// --------------------------------------------------------
exports.loginHistoryCreateSchema = Joi.object({
  tenant_id: Joi.number().required(),
  branch_id: Joi.number().allow(null),
  user_id: Joi.number().required(),
  session_id: Joi.string().length(36).required(),
  login_time: Joi.date().required(),
  logout_time: Joi.date().allow(null),
  ip_address: Joi.string().allow(null, ""),
  device_info: Joi.string().allow(null, ""),
  browser_info: Joi.string().allow(null, ""),
});

// --------------------------------------------------------
// Payment Table Validation
// --------------------------------------------------------
exports.paymentCreateSchema = Joi.object({
  tenant_id: Joi.number().required(),
  branch_id: Joi.number().required(),
  user_id: Joi.number().required(),
  loan_id: Joi.number().required(),
  dues: Joi.number().integer().required(),
  monthly_due: Joi.number().precision(2).allow(null),
  due_amount: Joi.number().precision(2).allow(null),
  od_amount: Joi.number().precision(2).allow(null),
  other_amount: Joi.number().precision(2).allow(null),
  total: Joi.number().precision(2).allow(null),
  principle_payamount: Joi.number().precision(2).allow(null),
  receipt_date: Joi.date().required(),
  collection_date: Joi.date().required(),
  payment_mode: Joi.string().trim().max(20).allow(null, ""),
  payment_status: Joi.string().valid('P', 'C').required(),
  payment_type: Joi.alternatives().try(Joi.object(), Joi.string()).allow(null), // JSON text or object
  created_by: Joi.string().trim().max(20).required(),
  receipt_number: Joi.string().trim().max(30).allow(null, ""),
});

exports.paymentUpdateSchema = Joi.object({
  payment_id: Joi.number().required(),
  payment_status: Joi.string().valid('P', 'C'),
  updated_by: Joi.string().trim().max(20),
});

// --------------------------------------------------------
// Renewal Table Validation
// --------------------------------------------------------
exports.renewalCreateSchema = Joi.object({
  tenant_id: Joi.number().required(),
  branch_id: Joi.number().required(),
  user_id: Joi.number().required(),
  old_loan_id: Joi.number().allow(null),
  new_loan_id: Joi.number().allow(null),
  renewal_date: Joi.date().allow(null),
  previous_date: Joi.date().allow(null),
  renewed_amount: Joi.number().integer().allow(null),
  renewal_tenure: Joi.number().integer().allow(null),
  renewal_fee: Joi.number().integer().allow(null),
  renewal_interest_rate: Joi.number().precision(2).allow(null),
  approved_by: Joi.string().trim().max(50).allow(null, ""),
  status: Joi.string().valid('P', 'A', 'OD').allow(null),
  created_by: Joi.string().trim().max(30).required(),
});

exports.renewalUpdateSchema = Joi.object({
  renewal_id: Joi.number().required(),
  status: Joi.string().valid('P', 'A', 'OD'),
  approved_by: Joi.string().trim().max(50),
  updated_by: Joi.string().trim().max(30),
});

// --------------------------------------------------------
// Status Type Table Validation
// --------------------------------------------------------
exports.statustypeCreateSchema = Joi.object({
  status_type: Joi.string().trim().max(50).required(),
  created_by: Joi.string().trim().max(20).required(),
});

exports.statustypeUpdateSchema = Joi.object({
  status_type_id: Joi.number().required(),
  status_type: Joi.string().trim().max(50),
  updated_by: Joi.string().trim().max(20),
});

// --------------------------------------------------------
// Status Type Sub Table Validation
// --------------------------------------------------------
exports.statustypesubCreateSchema = Joi.object({
  tenant_id: Joi.number().required(),
  status_type_id: Joi.number().required(),
  status_type_sub: Joi.string().trim().max(50).required(),
  status_type_sub_ref: Joi.string().trim().max(50).required(),
  created_by: Joi.string().trim().max(20).required(),
});

exports.statustypesubUpdateSchema = Joi.object({
  status_type_sub_id: Joi.number().required(),
  status_type_sub: Joi.string().trim().max(50),
  status_type_sub_ref: Joi.string().trim().max(50),
  updated_by: Joi.string().trim().max(20),
});

// --------------------------------------------------------
// Tenant Table Validation
// --------------------------------------------------------
exports.tenantCreateSchema = Joi.object({
  tenant_name: Joi.string().trim().max(50).required(),
  tenant_domain: Joi.string().trim().max(255).required(),
  tenant_app_name: Joi.string().trim().max(100).allow(null, ""),
  tenant_app_logo: Joi.string().trim().max(255).allow(null, ""),
  tenant_app_font: Joi.string().trim().max(50).allow(null, ""),
  tenant_app_themes: Joi.alternatives().try(Joi.object(), Joi.string()).allow(null), // JSON
  otp: Joi.boolean().default(false),
  otp_type: Joi.string().valid('sms', 'whatsapp', 'gmail').default('sms'),
  interest_schemes: Joi.string().allow(null, ""),
  payment_type: Joi.string().allow(null, ""), // SET stored as string
  created_by: Joi.string().trim().max(20).default('ADMIN'),
  is_active: Joi.boolean().default(true),
  timezone: Joi.string().trim().max(50).allow(null, ""),
});

exports.tenantUpdateSchema = Joi.object({
  tenant_id: Joi.number().required(),
  tenant_name: Joi.string().trim().max(50),
  tenant_domain: Joi.string().trim().max(255),
  tenant_app_themes: Joi.alternatives().try(Joi.object(), Joi.string()).allow(null),
  otp: Joi.boolean(),
  otp_type: Joi.string().valid('sms', 'whatsapp', 'gmail'),
  is_active: Joi.boolean(),
  updated_by: Joi.string().trim().max(20),
});

// --------------------------------------------------------
// User Table Validation
// --------------------------------------------------------
exports.userCreateSchema = Joi.object({
  tenant_id: Joi.number().default(0),
  first_name: Joi.string().trim().max(50).allow(null, ""),
  last_name: Joi.string().trim().max(50).allow(null, ""),
  auth_subject_id: Joi.string().trim().max(50), // generated server-side (internal user UUID); no longer supplied by client
  username: Joi.string().trim().max(50).required(),
  email: Joi.string().trim().max(255).email().allow(null, ""),
  phone_number: Joi.string().trim().max(15).allow(null, ""),
  password_hash: Joi.string().trim().max(100).allow(null, ""),
  created_by: Joi.string().trim().max(20).required(),
  role: Joi.string().valid('ADMIN', 'MANAGER', 'OPERATOR', 'DEV', 'APPRAISER', 'STAFF').required(),
  status: Joi.string().valid('A', 'IA').default('A'),
  address: Joi.string().trim().max(300).allow(null, ""),
  pincode: Joi.string().trim().max(10).allow(null, ""),
  failed_attempt_count: Joi.number().integer().default(0),
  account_locked: Joi.boolean().default(false),
});

exports.userUpdateSchema = Joi.object({
  user_id: Joi.number().required(),
  first_name: Joi.string().trim().max(50),
  last_name: Joi.string().trim().max(50),
  email: Joi.string().trim().max(255).email().allow(null, ""),
  phone_number: Joi.string().trim().max(15).allow(null, ""),
  role: Joi.string().valid('ADMIN', 'MANAGER', 'OPERATOR', 'DEV', 'APPRAISER', 'STAFF'),
  status: Joi.string().valid('A', 'IA'),
  account_locked: Joi.boolean(),
  updated_by: Joi.string().trim().max(20),
});

// --------------------------------------------------------
// User Activity Table Validation
// --------------------------------------------------------
exports.userActivityCreateSchema = Joi.object({
  user_id: Joi.number().default(0),
  ip_address: Joi.string().required(),
  browser: Joi.string().required(),
  device: Joi.string().required(),
  login_time: Joi.date().required(),
  logout_time: Joi.date().allow(null),
  duration: Joi.number().integer().allow(null),
  session_id: Joi.string().length(36).allow(null, ""),
  login_status: Joi.string().trim().max(20).default('success'),
  session_source: Joi.string().trim().max(20).default('web'),
  country: Joi.string().trim().max(100).allow(null, ""),
  state: Joi.string().trim().max(100).allow(null, ""),
  city: Joi.string().trim().max(100).allow(null, ""),
  isp_provider: Joi.string().trim().max(255).allow(null, ""),
  network_type: Joi.string().trim().max(50).allow(null, ""),
  failed_attempt_count: Joi.number().integer().default(0),
  two_factor_used: Joi.string().valid('Yes', 'No').default('No'),
  password_changed_recently: Joi.boolean().default(false),
  suspicious_flag: Joi.string().valid('Yes', 'No').default('No'),
  api_calls_count: Joi.number().integer().default(0),
  logout_reason: Joi.string().trim().max(20).allow(null, ""),
  last_activity_time: Joi.date().allow(null),
});

// --------------------------------------------------------
// User Branch Table Validation
// --------------------------------------------------------
exports.userBranchCreateSchema = Joi.object({
  tenant_id: Joi.number().required(),
  branch_id: Joi.number().required(),
  user_id: Joi.number().required(),
  created_by: Joi.string().trim().max(30).default('admin'),
});

// --------------------------------------------------------
// Voucher Entry Table Validation (Based on provided example)
// --------------------------------------------------------
exports.voucherEntryCreateSchema = Joi.object({
  tenant_id: Joi.number().required(),
  branch_id: Joi.number().required(),
  voucher_type: Joi.string().trim().required(),
  voucher_type_code: Joi.number().required(),
  source_type: Joi.string().trim().allow(null, ""),
  source_id: Joi.number().allow(null),
  voucher_number: Joi.number().required(),
  voucher_date: Joi.date().required(),
  particular: Joi.string().trim().max(200).required(),
  amount: Joi.number().precision(2).required(),
  cr_dr: Joi.string().valid("dr", "cr", "DR", "CR").required(),
  transaction_type: Joi.string().trim().allow(null, "").optional(),
  transaction_date: Joi.date().allow(null).optional(),
  reference_details: Joi.string().trim().max(200).allow(null, "").optional(),
  bank_name: Joi.string().trim().max(100).allow(null, "").optional(),
  narration: Joi.string().trim().max(300).allow(null, "").optional(),
  ledger_code: Joi.number().required(),
  bill_no: Joi.number().allow(null).optional(),
  created_by: Joi.string().trim().required(),
});

exports.voucherEntryUpdateSchema = Joi.object({
  sno: Joi.number().required(),
  voucher_type_code: Joi.number().required(),
  tenant_id: Joi.number().required(),
  branch_id: Joi.number().required(),
  source_type: Joi.string().trim().allow(null, ""),
  source_id: Joi.number().allow(null),
  voucher_type: Joi.string().trim(),
  voucher_number: Joi.number(),
  voucher_date: Joi.date(),
  particular: Joi.string().trim().max(200),
  amount: Joi.number().precision(2),
  cr_dr: Joi.string().valid("dr", "cr", "DR", "CR"),
  transaction_type: Joi.string().trim().allow(null, ""),
  transaction_date: Joi.date().allow(null),
  reference_details: Joi.string().trim().max(200).allow(null, ""),
  bank_name: Joi.string().trim().max(100).allow(null, ""),
  narration: Joi.string().trim().max(300).allow(null, ""),
  ledger_code: Joi.number(),
  bill_no: Joi.number().allow(null),
  updated_by: Joi.string().trim().required(),
});

// --------------------------------------------------------
// Voucher Types Table Validation
// --------------------------------------------------------
exports.voucherTypesCreateSchema = Joi.object({
  tenant_id: Joi.number().default(0),
  voucher_type: Joi.string().trim().max(50).allow(null, ""),
  voucher_number: Joi.number().allow(null),
  created_by: Joi.string().trim().max(30).required(),
});

exports.voucherTypesUpdateSchema = Joi.object({
  voucher_type_code: Joi.number().required(),
  voucher_type: Joi.string().trim().max(50),
  voucher_number: Joi.number().allow(null),
  updated_by: Joi.string().trim().max(30),
});