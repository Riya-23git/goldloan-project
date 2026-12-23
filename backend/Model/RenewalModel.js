const pool = require("../Config/DbConfig");

const createRenewalTable = async () => {
  const conn = await pool.getConnection();
  await conn
    .query(
      
     `CREATE TABLE IF NOT EXISTS renewal (
  renewal_id int(11) NOT NULL AUTO_INCREMENT,
  tenant_id int(6) NOT NULL,
  branch_id int(6) NOT NULL,
  user_id int(11) NOT NULL,
  loan_id int(11) NOT NULL,
  renewal_date date DEFAULT NULL,
  previous_date date DEFAULT NULL,
  renewed_amount int(11) DEFAULT NULL,
  renewal_tenure int(11) DEFAULT NULL,
  renewal_fee int(6) DEFAULT NULL,
  renewal_interest_rate decimal(4,2) DEFAULT NULL,
  approved_by varchar(50) DEFAULT NULL,
  status enum('P','A','OD') DEFAULT NULL,
  created_by varchar(30) NOT NULL,
  created_at datetime NOT NULL DEFAULT current_timestamp(),
  updated_by varchar(30) DEFAULT NULL,
  updated_at datetime DEFAULT NULL ON UPDATE current_timestamp(),
  PRIMARY KEY (renewal_id),
  KEY tenant_id (tenant_id),
  KEY branch_id (branch_id),
  KEY user_id (user_id),
  KEY loan_id (loan_id),
  CONSTRAINT renewal_ibfk_1 FOREIGN KEY (tenant_id) REFERENCES tenant (tenant_id) ON DELETE CASCADE,
  CONSTRAINT renewal_ibfk_2 FOREIGN KEY (branch_id) REFERENCES branch (branch_id) ON DELETE CASCADE,
  CONSTRAINT renewal_ibfk_3 FOREIGN KEY (user_id) REFERENCES user (user_id) ON DELETE CASCADE,
  CONSTRAINT renewal_ibfk_4 FOREIGN KEY (loan_id) REFERENCES loan (loan_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;`

      )
    .then((res) => console.log("renewal DB created Successfully"))
    .catch((err) => console.log(err.message));
  conn.release();
};

createRenewalTable();
