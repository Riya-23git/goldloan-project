const pool = require("../Config/DbConfig");

const createTenantTable = async () => {
  const conn = await pool.getConnection();
  await conn
    .query(
      `CREATE TABLE IF NOT EXISTS tenant (
  tenant_id int(6) NOT NULL AUTO_INCREMENT,
  tenant_name varchar(50) NOT NULL,
  tenant_domain varchar(255) NOT NULL,
  tenant_app_name varchar(100) DEFAULT NULL,
  tenant_app_logo varchar(255) DEFAULT NULL,
  tenant_app_font varchar(50) DEFAULT NULL,
  tenant_app_themes longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(tenant_app_themes)),
  created_at datetime NOT NULL DEFAULT current_timestamp(),
  created_by varchar(20) NOT NULL DEFAULT 'ADMIN',
  updated_at datetime DEFAULT NULL ON UPDATE current_timestamp(),
  updated_by varchar(20) DEFAULT NULL,
  PRIMARY KEY (tenant_id)
) ENGINE=InnoDB  DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;`
    )
    .then(() => console.log("Tenant table created successfully"))
    .catch((err) => console.log("Error creating table:", err.message));
  conn.release();
};

createTenantTable();
