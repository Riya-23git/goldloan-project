/**
 * ============================================================================
 * COLUMNS  —  explicit projections instead of SELECT *
 * ============================================================================
 *
 * THE PROBLEM THIS SOLVES  (weak-point #17)
 *
 *   There were 87 `SELECT *` queries in the service layer. On most tables that
 *   is merely wasteful. On two of them it was a data leak:
 *
 *     SELECT * FROM user WHERE tenant_id=? AND username=? AND status='A'
 *       → pulls password_hash and auth_subject_id
 *
 *     SELECT * FROM customer WHERE ...
 *       → pulls aadhar_card_number and the KYC document numbers
 *
 *   Those rows were frequently passed straight into res.send(), so the bcrypt
 *   hash of every user's password and every borrower's Aadhaar number were
 *   being served to the browser. Anyone with devtools open and a valid session
 *   could read them out of the network tab.
 *
 *   `SELECT *` is also a correctness hazard: adding a column to a table
 *   silently changes what every one of those 87 queries returns.
 *
 * HOW TO USE
 *
 *   const { USER_PUBLIC, cols } = require("../utils/Columns");
 *
 *   // Before
 *   await conn.query("SELECT * FROM user WHERE user_id=?", [id]);
 *
 *   // After
 *   await conn.query(`SELECT ${cols(USER_PUBLIC)} FROM user WHERE user_id=?`, [id]);
 *
 *   With a table alias:
 *     `SELECT ${cols(USER_PUBLIC, "u")} FROM user u JOIN ...`
 *
 * THE RULE
 *   password_hash and auth_subject_id must NEVER appear in a projection that can
 *   reach a response. USER_AUTH exists for the login path, which genuinely
 *   needs the hash — it is the only place that should use it, and it must not
 *   be returned to the client.
 */

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Render a column list for a SELECT.
 * @param {string[]} columns
 * @param {string} [alias]  table alias, e.g. "u" → "u.`user_id`, u.`username`"
 */
const cols = (columns, alias = null) =>
  columns
    .map((c) => (alias ? `${alias}.\`${c}\`` : `\`${c}\``))
    .join(", ");

/**
 * Strip sensitive fields from a row or array of rows that came back from a
 * legacy `SELECT *`. A safety net for query sites not yet migrated — use a
 * proper projection where you can.
 */
const SENSITIVE = [
  "password_hash",
  "password",
  "auth_subject_id",
  "refresh_token",
  "access_token",
];

const redact = (input) => {
  if (Array.isArray(input)) return input.map(redact);
  if (!input || typeof input !== "object") return input;
  const out = { ...input };
  for (const key of SENSITIVE) delete out[key];
  return out;
};

// ---------------------------------------------------------------------------
// user
// ---------------------------------------------------------------------------

/**
 * Safe for any response. Deliberately omits password_hash and auth_subject_id.
 */
const USER_PUBLIC = [
  "user_id",
  "tenant_id",
  "branch_id",
  "username",
  "first_name",
  "last_name",
  "email",
  "phone_number",
  "role",
  "status",
  "user_photo",
  "id_card_photo",
  "address",
  "city",
  "district",
  "state",
  "country",
  "pincode",
  "last_login",
  "created_at",
  "updated_at",
  "created_by",
  "updated_by",
];
// NOTE: `aadhaar_number` exists on this table and is deliberately excluded —
// a staff member's Aadhaar has no business in a user listing.

/**
 * Login path ONLY. Contains the bcrypt hash.
 * Never return a row selected with this to a client.
 */
const USER_AUTH = [...USER_PUBLIC, "password_hash", "auth_subject_id", "account_locked", "failed_attempt_count"];

/** Listings — the minimum a table needs. */
const USER_LIST = [
  "user_id",
  "username",
  "first_name",
  "last_name",
  "email",
  "phone_number",
  "role",
  "status",
  "branch_id",
];

// ---------------------------------------------------------------------------
// customer
// ---------------------------------------------------------------------------

/**
 * Note that aadhar_card_number is NOT here. A borrower's Aadhaar should be
 * fetched deliberately (CUSTOMER_KYC) by a screen that needs it, not shipped
 * with every customer list.
 */
const CUSTOMER_PUBLIC = [
  "customer_id",
  "tenant_id",
  "branch_id",
  "user_id",
  "business_customer_id",
  "customer_code",
  "first_name",
  "last_name",
  "phone_number",
  "alter_phone_number",
  "email",
  "gender",
  "date_of_birth",
  "address",
  "city",
  "district",
  "state",
  "country",
  "pincode",
  "kyc_status",
  "loan_status",
  "customer_photo",
  "created_at",
  "updated_at",
];

/** Only for the KYC screen. Contains identity document numbers. */
const CUSTOMER_KYC = [
  ...CUSTOMER_PUBLIC,
  "aadhar_card_number",
  "id_card_type",
  "id_card_number",
];

const CUSTOMER_LIST = [
  "customer_id",
  "business_customer_id",
  "customer_code",
  "first_name",
  "last_name",
  "phone_number",
  "kyc_status",
  "loan_status",
  "branch_id",
];

// ---------------------------------------------------------------------------
// loan / payment / gold
// ---------------------------------------------------------------------------

const LOAN_PUBLIC = [
  "loan_id",
  "business_loan_id",
  "tenant_id",
  "branch_id",
  "user_id",
  "customer_id",
  "packet_number_code",
  "payment_type",
  "loan_amount",
  "actual_loan_amount",
  "principle_payamount",
  "appraised_value",
  "gold_rate",
  "loan_tenure",
  "interest_calculation_period",
  "interest_rate",
  "monthly_due",
  "appraiser_fee",
  "document_charges",
  "customize_fine",
  "loan_date",
  "last_paid_date",
  "next_due_date",
  "current_month_number",
  "no_of_due",
  "loan_status",
  "approved_at",
  "approved_by",
  "created_at",
  "updated_at",
];

/** Listing view — what a loan table actually renders. */
const LOAN_LIST = [
  "loan_id",
  "business_loan_id",
  "packet_number_code",
  "customer_id",
  "loan_amount",
  "principle_payamount",
  "interest_rate",
  "loan_date",
  "next_due_date",
  "loan_status",
  "payment_type",
];

const PAYMENT_PUBLIC = [
  "payment_id",
  "tenant_id",
  "branch_id",
  "loan_id",
  // NOTE: `payment` has no customer_id — reach it through loan_id.
  "user_id",
  "receipt_number",
  "dues",
  "monthly_due",
  "due_amount",
  "od_amount",
  "other_amount",
  "total",
  "principle_payamount",
  "receipt_date",
  "collection_date",
  "payment_mode",
  "payment_status",
  "payment_type",
  "created_at",
];

const GOLD_PUBLIC = [
  "gold_id",
  "tenant_id",
  "branch_id",
  "customer_id",
  "gold_name",
  "gold_type",
  "weight",
  "gross_weight",
  "stone_weight",
  "slack",
  "percentage_deduction",
  "quantity",
  "purity",
  "gold_rate",
  "bank_gold_rate",
  "appraised_value",
  "hallmark",
  "gold_image",
  "referred_by",
  "created_at",
];

const BRANCH_PUBLIC = [
  "branch_id",
  "tenant_id",
  "branch_name",
  "branch_code",
  "address",
  "city",
  "state",
  "pincode",
  "email",
  "phone",
  "created_at",
];

module.exports = {
  cols,
  redact,
  SENSITIVE,

  USER_PUBLIC,
  USER_AUTH,
  USER_LIST,

  CUSTOMER_PUBLIC,
  CUSTOMER_KYC,
  CUSTOMER_LIST,

  LOAN_PUBLIC,
  LOAN_LIST,
  PAYMENT_PUBLIC,
  GOLD_PUBLIC,
  BRANCH_PUBLIC,
};
