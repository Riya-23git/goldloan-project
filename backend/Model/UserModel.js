const pool = require("../Config/DbConfig");

const createUserTable = async () => {
  const conn = await pool.getConnection();
  await conn
    .query(
      `CREATE TABLE IF NOT EXISTS user (
  user_id int(7) NOT NULL AUTO_INCREMENT,
  tenant_id int(6) NOT NULL,
  branch_id int(6) NOT NULL,
  full_name varchar(50) NOT NULL,
  email varchar(255) DEFAULT NULL,
  phone_number varchar(15) NOT NULL,
  role varchar(50) NOT NULL,
  status enum('ACTIVE','INACTIVE') NOT NULL DEFAULT 'ACTIVE',
  password_hash varchar(100) NOT NULL,
  created_at datetime NOT NULL DEFAULT current_timestamp(),
  created_by varchar(20) NOT NULL,
  updated_by varchar(20) DEFAULT NULL,
  updated_at datetime DEFAULT NULL ON UPDATE current_timestamp(),
  PRIMARY KEY (user_id),
  UNIQUE KEY email (email),
  KEY tenant_id (tenant_id),
  KEY branch_id (branch_id),
  CONSTRAINT user_ibfk_1 FOREIGN KEY (tenant_id) REFERENCES tenant (tenant_id) ON DELETE CASCADE,
  CONSTRAINT user_ibfk_2 FOREIGN KEY (branch_id) REFERENCES branch (branch_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;`
).then(()=>console.log('Userdb created Successfully'))
    .catch((err) => console.log(err.message));
  conn.release();
};


createUserTable();
