const pool = require("../Config/DbConfig");

const createLoginHistoryTable = async () => {
  const conn = await pool.getConnection();
  try {
    await conn.query(
      `CREATE TABLE IF NOT EXISTS login_history (
        log_id INT AUTO_INCREMENT PRIMARY KEY,
        tenant_id INT NOT NULL,
        branch_id INT NOT NULL,
        user_id INT NOT NULL,
        session_id CHAR(36) NOT NULL UNIQUE, -- UUID
        login_time DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        logout_time DATETIME DEFAULT NULL,
        ip_address VARCHAR(45),
        device_details TEXT, -- Renamed for clarity
        browser_details TEXT, -- Renamed for clarity
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

        INDEX idx_tenant_id (tenant_id),
        INDEX idx_branch_id (branch_id),
        INDEX idx_user_id (user_id),

        CONSTRAINT fk_login_history_tenant FOREIGN KEY (tenant_id) REFERENCES tenant (tenant_id) ON UPDATE CASCADE ON DELETE CASCADE,
        CONSTRAINT fk_login_history_branch FOREIGN KEY (branch_id) REFERENCES branch (branch_id) ON UPDATE CASCADE ON DELETE CASCADE,
        CONSTRAINT fk_login_history_user FOREIGN KEY (user_id) REFERENCES user (user_id) ON UPDATE CASCADE ON DELETE CASCADE
      ) ENGINE=InnoDB;`
    );

    console.log("Login History table created successfully");
  } catch (err) {
    console.error("Error creating login history table:", err.message);
  } finally {
    conn.release();
  }
};

createLoginHistoryTable();
