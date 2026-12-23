const pool = require("../Config/DbConfig");

const createUserActivityTable = async () => {
  const conn = await pool.getConnection();
  await conn
    .query(
        `CREATE TABLE user_activity (
            session_id INT(11) NOT NULL AUTO_INCREMENT,
            user_id INT(11) NOT NULL DEFAULT '0',
            ip_address VARCHAR(45) NOT NULL COLLATE ,
            browser VARCHAR(100) NOT NULL COLLATE ,
            device VARCHAR(50) NOT NULL COLLATE ,
            login_time TIMESTAMP NOT NULL,
            logout_time TIMESTAMP NULL DEFAULT NULL,
            duration INT(11) NULL DEFAULT NULL,
            created_at TIMESTAMP NULL DEFAULT current_timestamp(),
            PRIMARY KEY (session_id) USING BTREE,
            INDEX user_id (user_id) USING BTREE,
            CONSTRAINT user_id FOREIGN KEY (user_id) REFERENCES user (user_id) ON UPDATE RESTRICT ON DELETE CASCADE
        )
        ENGINE=InnoDB
        ;`
        
).then(()=>console.log('User Activity db created Successfully'))
    .catch((err) => console.log(err.message));
  conn.release();
};


createUserActivityTable();