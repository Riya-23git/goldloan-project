const pool = require("../Config/DbConfig");

const createLoanApplicationTable = async () => {
  const conn = await pool.getConnection();
  try {
    await conn.query(
      
  `CREATE TABLE IF NOT EXISTS loan (
  loan_id int(11) NOT NULL AUTO_INCREMENT,
  tenant_id int(6) NOT NULL,
  branch_id int(6) NOT NULL,
  user_id int(11) NOT NULL,
  customer_id int(11) NOT NULL,
  payment_type enum('E','BP') NOT NULL DEFAULT 'E',
  nominee_name varchar(50) DEFAULT NULL,
  nominee_relation varchar(50) DEFAULT NULL,
  nominee_aadhar varchar(12) DEFAULT NULL,
  referral_by varchar(50) DEFAULT NULL,
  referral_from varchar(100) DEFAULT NULL,
  appraised_value decimal(12,3) DEFAULT NULL,
  gold_rate decimal(10,2) DEFAULT NULL,
  loan_amount decimal(15,2) DEFAULT NULL,
  loan_tenure smallint(6) DEFAULT NULL,
  appraiser_fee decimal(6,0) DEFAULT NULL,
  interest_rate decimal(4,2) DEFAULT NULL,
  document_charges int(6) DEFAULT NULL,
  monthly_due int(6) DEFAULT NULL,
  customize_fine int(6) DEFAULT NULL,
  loan_date date DEFAULT NULL,
  no_of_due int(3) DEFAULT NULL,
  loan_status enum('P','A','R') NOT NULL DEFAULT 'P',
  created_by varchar(20) NOT NULL,
  created_at datetime NOT NULL DEFAULT current_timestamp(),
  updated_by varchar(20) DEFAULT NULL,
  updated_at datetime DEFAULT NULL ON UPDATE current_timestamp(),
  PRIMARY KEY (loan_id),
  KEY tenant_id (tenant_id),
  KEY branch_id (branch_id),
  KEY user_id (user_id),
  KEY customer_id (customer_id),
  CONSTRAINT loan_ibfk_1 FOREIGN KEY (tenant_id) REFERENCES tenant (tenant_id) ON DELETE CASCADE,
  CONSTRAINT loan_ibfk_2 FOREIGN KEY (branch_id) REFERENCES branch (branch_id) ON DELETE CASCADE,
  CONSTRAINT loan_ibfk_3 FOREIGN KEY (user_id) REFERENCES user (user_id) ON DELETE CASCADE,
  CONSTRAINT loan_ibfk_4 FOREIGN KEY (customer_id) REFERENCES customer (customer_id) ON DELETE CASCADE
) ENGINE=InnoDB  DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;`


    );
    console.log("Loan DB created successfully");
  } catch (err) {
    console.error("Error creating loan table:", err.message);
  } finally {
    conn.release();
  }
};

createLoanApplicationTable();
