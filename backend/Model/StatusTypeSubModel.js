const pool = require("../Config/DbConfig");

async function createStatusTypeSubTable(){
  const conn = await pool.getConnection();
  const sql=`CREATE TABLE IF NOT EXISTS statustypesub (
  status_type_sub_id int(11) NOT NULL AUTO_INCREMENT,
  tenant_id int(6) NOT NULL,
  status_type_id int(11) NOT NULL,
  status_type_sub varchar(50) NOT NULL,
  status_type_sub_ref varchar(50) NOT NULL,
  created_by varchar(20) NOT NULL,
  created_at datetime NOT NULL DEFAULT current_timestamp(),
  updated_by varchar(20) DEFAULT NULL,
  updated_at datetime DEFAULT NULL ON UPDATE current_timestamp(),
  PRIMARY KEY (status_type_sub_id),
  KEY status_type_id (status_type_id),
  CONSTRAINT statustypesub_ibfk_1 FOREIGN KEY (status_type_id) REFERENCES statustype (status_type_id) ON DELETE CASCADE
) ENGINE=InnoDB  DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_uca1400_ai_ci;`


  try
    {
        await conn.query(sql).then(res=>console.log('StatusTypeSub db created Successfully')).catch(err=>console.error(err.message))
    }
    catch(err)
    {
        console.log(err.messge)
    }
    finally
    {
        if(conn) conn.release()
    }
};


createStatusTypeSubTable();
