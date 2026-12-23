const pool = require("../Config/DbConfig")

const createLoanGoldJunctionTable = async () => {
  const conn = await pool.getConnection();
  await conn
    .query(
      `CREATE TABLE IF NOT EXISTS loan_gold (
  loan_id int(11) NOT NULL,
  gold_id int(11) NOT NULL,
  PRIMARY KEY (loan_id,gold_id),
  KEY gold_id (gold_id),
  CONSTRAINT loan_gold_ibfk_1 FOREIGN KEY (loan_id) REFERENCES loan (loan_id) ON DELETE CASCADE,
  CONSTRAINT loan_gold_ibfk_2 FOREIGN KEY (gold_id) REFERENCES gold (gold_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;`


    )
    .then((res) => console.log("LoanGoldJunctionTable created Successfully"))
    .catch((err) => console.log(err.message));
  conn.release();
};

createLoanGoldJunctionTable();
