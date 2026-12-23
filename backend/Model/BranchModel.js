const pool = require("../Config/DbConfig");

const createBranchTable = async () => {
  const conn = await pool.getConnection();
  await conn
    .query(
      `CREATE TABLE IF NOT EXISTS branch (
  branch_id int(6) NOT NULL AUTO_INCREMENT,
  tenant_id int(6) NOT NULL,
  branch_name varchar(100) NOT NULL,
  branch_code varchar(50) NOT NULL,
  address varchar(300) NOT NULL,
  city varchar(100) NOT NULL,
  state varchar(100) NOT NULL,
  pincode varchar(10) NOT NULL,
  created_at datetime NOT NULL DEFAULT current_timestamp(),
  created_by varchar(20) NOT NULL DEFAULT 'ADMIN',
  email varchar(255) DEFAULT NULL,
  phone varchar(15) DEFAULT NULL,
  updated_at datetime DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  updated_by varchar(20) DEFAULT NULL,
  PRIMARY KEY (branch_id),
  UNIQUE KEY branch_code (branch_code),
  KEY tenant_id (tenant_id),
  CONSTRAINT branch_ibfk_1 FOREIGN KEY (tenant_id) REFERENCES tenant (tenant_id) ON DELETE CASCADE
) ENGINE=InnoDB  DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;`

    )
    .then((res) => console.log("Branch DB created Successfully"))
    .catch((err) => console.log(err.message));
  conn.release();
};

createBranchTable();
