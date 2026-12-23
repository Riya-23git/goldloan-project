const pool = require("../Config/DbConfig")

const createPaymentTable = async () => {
  const conn = await pool.getConnection();
  await conn
    .query(
   `CREATE TABLE IF NOT EXISTS payment (
  payment_id int(11) NOT NULL AUTO_INCREMENT,
  tenant_id int(6) NOT NULL,
  branch_id int(6) NOT NULL,
  user_id int(11) NOT NULL,
  loan_id int(11) NOT NULL,
  dues tinyint(4) NOT NULL,
  monthly_due int(11) NOT NULL,
  due_amount int(11) NOT NULL,
  od_amount int(11) NOT NULL,
  other_amount int(11) NOT NULL,
  total int(11) NOT NULL,
  receipt_date date NOT NULL,
  collection_date date NOT NULL,
  payment_mode varchar(20) DEFAULT NULL,
  payment_status enum('P','C') NOT NULL DEFAULT 'P',
  created_by varchar(20) NOT NULL,
  created_at datetime NOT NULL DEFAULT current_timestamp(),
  updated_by varchar(20) DEFAULT NULL,
  updated_at datetime DEFAULT NULL ON UPDATE current_timestamp(),
  PRIMARY KEY (payment_id),
  KEY tenant_id (tenant_id),
  KEY branch_id (branch_id),
  KEY user_id (user_id),
  KEY loan_id (loan_id),
  CONSTRAINT payment_ibfk_1 FOREIGN KEY (tenant_id) REFERENCES tenant (tenant_id) ON DELETE CASCADE,
  CONSTRAINT payment_ibfk_2 FOREIGN KEY (branch_id) REFERENCES branch (branch_id) ON DELETE CASCADE,
  CONSTRAINT payment_ibfk_3 FOREIGN KEY (user_id) REFERENCES user (user_id) ON DELETE CASCADE,
  CONSTRAINT payment_ibfk_4 FOREIGN KEY (loan_id) REFERENCES loan (loan_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;`


  )
    .then((res) => console.log("Payment DB created Successfully"))
    .catch((err) => console.log(err.message));
  conn.release();
};

createPaymentTable();
