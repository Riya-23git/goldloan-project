const pool = require("../Config/DbConfig");

const createDocumentApplicationTable = async () => {
  const conn = await pool.getConnection();
  await conn
    .query(
      `
  CREATE TABLE IF NOT EXISTS document (
  document_id int(11) NOT NULL AUTO_INCREMENT,
  tenant_id int(6) NOT NULL,
  branch_id int(6) NOT NULL,
  user_id int(11) NOT NULL,
  loan_id int(11) NOT NULL,
  document_file varchar(255) NOT NULL DEFAULT '',
  created_by varchar(20) NOT NULL,
  created_at datetime NOT NULL DEFAULT current_timestamp(),
  updated_by varchar(20) DEFAULT NULL,
  updated_at datetime DEFAULT NULL ON UPDATE current_timestamp(),
  PRIMARY KEY (document_id),
  KEY tenant_id (tenant_id),
  KEY branch_id (branch_id),
  KEY user_id (user_id),
  KEY loan_id (loan_id),
  CONSTRAINT document_ibfk_1 FOREIGN KEY (tenant_id) REFERENCES tenant (tenant_id) ON DELETE CASCADE,
  CONSTRAINT document_ibfk_2 FOREIGN KEY (branch_id) REFERENCES branch (branch_id) ON DELETE CASCADE,
  CONSTRAINT document_ibfk_3 FOREIGN KEY (user_id) REFERENCES user (user_id) ON DELETE CASCADE,
  CONSTRAINT document_ibfk_4 FOREIGN KEY (loan_id) REFERENCES loan (loan_id) ON DELETE CASCADE
) ENGINE=InnoDB  DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;

`
    )
    .then((res) => console.log("Document DB created Successfully"))
    .catch((err) => console.log(err.message));
  conn.release();
};

createDocumentApplicationTable();
