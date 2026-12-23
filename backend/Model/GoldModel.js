const pool = require("../Config/DbConfig");

const createGoldTable = async () => {
  const conn = await pool.getConnection();
  await conn
    .query(
      `
CREATE TABLE IF NOT EXISTS gold (
  gold_id int(11) NOT NULL AUTO_INCREMENT,
  gold_name varchar(100) DEFAULT NULL,
  tenant_id int(6) NOT NULL,
  branch_id int(6) NOT NULL,
  user_id int(11) NOT NULL,
  quantity int(2) NOT NULL,
  weight decimal(10,3) NOT NULL,
  purity decimal(5,2) NOT NULL,
  referred_by varchar(50) NOT NULL,
  gold_image varchar(255) NOT NULL DEFAULT '',
  gold_rate decimal(10,2) NOT NULL,
  appraised_value decimal(12,3) NOT NULL,
  created_by varchar(20) NOT NULL,
  created_at datetime NOT NULL DEFAULT current_timestamp(),
  gold_type varchar(100) DEFAULT NULL,
  hallmark varchar(10) DEFAULT NULL,
  comments varchar(300) DEFAULT NULL,
  updated_by varchar(20) DEFAULT NULL,
  updated_at datetime DEFAULT NULL ON UPDATE current_timestamp(),
  PRIMARY KEY (gold_id),
  KEY tenant_id (tenant_id),
  KEY branch_id (branch_id),
  KEY user_id (user_id),
  CONSTRAINT gold_ibfk_1 FOREIGN KEY (tenant_id) REFERENCES tenant (tenant_id) ON DELETE CASCADE,
  CONSTRAINT gold_ibfk_2 FOREIGN KEY (branch_id) REFERENCES branch (branch_id) ON DELETE CASCADE,
  CONSTRAINT gold_ibfk_3 FOREIGN KEY (user_id) REFERENCES user (user_id) ON DELETE CASCADE
) ENGINE=InnoDB  DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;
`
      ).then((res) => console.log("Gold DB created Successfully"))
    .catch((err) => console.log(err.message));
  conn.release();
};

createGoldTable();
