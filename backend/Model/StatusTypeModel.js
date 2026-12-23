const pool = require("../Config/DbConfig");

async function createStatusTypeTable() {
  const conn = await pool.getConnection();
  const sql = `CREATE TABLE IF NOT EXISTS statustype (
  status_type_id int(11) NOT NULL AUTO_INCREMENT,
  status_type varchar(50) NOT NULL,
  created_by varchar(20) NOT NULL,
  created_at datetime NOT NULL DEFAULT current_timestamp(),
  updated_by varchar(20) DEFAULT NULL,
  updated_at datetime DEFAULT NULL ON UPDATE current_timestamp(),
  PRIMARY KEY (status_type_id),
  UNIQUE KEY status_type (status_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;`

;
  try {
    await conn
      .query(sql)
      .then((res) => console.log("StatusType db created Successfully"))
      .catch((err) => console.error(err.message));
  } catch (err) {
    console.log(err.messge);
  } finally {
    if (conn) conn.release();
  }
}

async function addStatusTypeTableData() {
  const conn = await pool.getConnection();
  
  const sql = `
    INSERT IGNORE INTO statustype (status_type_id, Status_Type) 
    VALUES 
    (1, 'gold_type'),
    (2, 'nominee_relation'),
    (3, 'referrals_by'),
    (4, 'payment_mode')
  `;

  try {
    await conn.query(sql);
    console.log("StatusType data added successfully");
  } catch (err) {
    console.error("Error inserting data:", err.message);
  } finally {
    if (conn) conn.release();
  }
}


createStatusTypeTable();
addStatusTypeTableData();
