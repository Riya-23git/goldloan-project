const pool = require("../Config/DbConfig");

const createCustomerTable = async () => {
  const conn = await pool.getConnection();
  await conn
    .query(
      `
    CREATE TABLE IF NOT EXISTS customer (
  customer_id int(11) NOT NULL AUTO_INCREMENT,
  user_id int(7) NOT NULL,
  tenant_id int(6) NOT NULL,
  branch_id int(6) NOT NULL,
  first_name varchar(50) NOT NULL,
  last_name varchar(50) NOT NULL,
  pincode varchar(6) NOT NULL,
  phone_number varchar(15) NOT NULL,
  aadhar_card_number varchar(12) NOT NULL,
  created_at datetime NOT NULL DEFAULT current_timestamp(),
  created_by varchar(20) NOT NULL,
  country varchar(25) DEFAULT NULL,
  email varchar(255) DEFAULT NULL,
  state varchar(25) DEFAULT NULL,
  district varchar(75) DEFAULT NULL,
  customer_photo varchar(255) DEFAULT NULL,
  id_card_photo varchar(255) DEFAULT NULL,
  address varchar(300) DEFAULT NULL,
  date_of_birth date DEFAULT NULL,
  gender enum('MALE','FEMALE','TRANSGENDER') DEFAULT NULL,
  alter_phone_number varchar(15) DEFAULT NULL,
  id_card_type varchar(75) DEFAULT NULL,
  id_card_number varchar(20) DEFAULT NULL,
  loan_status enum('O','C','FP','PC','FC','B') DEFAULT NULL,
  updated_by varchar(20) DEFAULT NULL,
  updated_at datetime DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (customer_id),
  UNIQUE KEY email (email),
  UNIQUE KEY alter_phone_number (alter_phone_number),
  KEY user_id (user_id),
  KEY tenant_id (tenant_id),
  KEY branch_id (branch_id),
  CONSTRAINT customer_ibfk_1 FOREIGN KEY (user_id) REFERENCES user (user_id) ON DELETE CASCADE,
  CONSTRAINT customer_ibfk_2 FOREIGN KEY (tenant_id) REFERENCES tenant (tenant_id) ON DELETE CASCADE,
  CONSTRAINT customer_ibfk_3 FOREIGN KEY (branch_id) REFERENCES branch (branch_id) ON DELETE CASCADE
) ENGINE=InnoDB  DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;
`
    )
    .then((res) => console.log("Customer DB created Successfully"))
    .catch((err) => console.log(err.message));
  conn.release();
};

createCustomerTable();
