const pool = require("../Config/DbConfig");
const {AppError} = require("../Logics/AppError");

const addStatusType = async (details) => {
  const conn = await pool.getConnection();
  try {
    const result = await conn.query(
      "Insert into statustype (tenant_id,Status_Type) values(?,?)",
      [details.tenant_id,details.statusType]
    );
    return Number(result.insertId);
  } catch (err) {
    throw new AppError(err.message,404)
  } finally {
    conn.release();
  }
};

const getAllStatusTypeByTenantId = async (tenantId) => {
  const conn = await pool.getConnection();
  try {
    const results = await conn.query("select * from statustype where tenant_id=?",[tenantId]);
    return results;
  } catch (err) {
    throw new AppError(err.message,404)
  } finally {
    conn.release();
  }
};

const getStatusTypeByStatusTypeIdAndTenantId = async (id,tenantId) => {
  const conn = await pool.getConnection();
  try {
    const result = await conn.query(
      "select * from statustype where status_type_id =? and tenant_id=?",
      [id,tenantId]
    );
    return result;
  } catch (err) {
    throw new AppError('StatusType not found',404)
  } finally {
    conn.release();
  }
};
const getStatusTypeIdByStatustype = async (statusType) => {
  const conn = await pool.getConnection();
  try {
    const result = await conn.query(
      "select * from statustype where status_type=?",
      [statusType]
    );
    return result;
  } catch (err) {
    throw new AppError('StatusType not found',404)
  } finally {
    conn.release();
  }
};

const updateStatusTypeByTenantId = async (id, details) => {
  const conn = await pool.getConnection();
  try {
    const result = await conn.query(
      "Update StatusTypes set status_type=? where status_type_id=? and tenant_id=?",
      [details.statusType, id,details.tenantId]
    );
    return result;
  } catch (err) {
    throw new AppError(err.message,404)
  } finally {
    conn.release();
  }
};

const deleteStatusTypeByStatusTypeIdAndTenantId = async (id,tenantId) => {
  const conn = await pool.getConnection();
  try {
    const result = await conn.query(
      "delete from statustype where status_type_id =? and tenant_id=?",
      [id,tenantId]
    );
    return result
  } catch (err) {
    throw new AppError(err.message,404)
  } finally {
    conn.release();
  }
};

//tenant_id disabled
const getStatusTypeIdByStatusTypeAndTenantId=async(status)=>{
  const conn = await pool.getConnection();

  try{
    const result=await conn.query(
      "select status_type_id from statustype where status_type=?",[status]
    )
    return result;
  }
  catch(err)
  {
    throw new AppError(err.message,404)
  }
  finally{
    conn.release();
  }
}

const deleteStatusTypeByStatusByTenantId = async (status,tenantId) => {
  const conn = await pool.getConnection();
  try {
    const result = await conn.query(
      "delete from statustype where status_type =? and tenant_id=?",
      [status,tenantId]
    );
    return result.affectedRows > 0;
  } catch (err) {
    throw new AppError(err.message,404)
  } finally {
    conn.release();
  }
};

module.exports = {
  addStatusType,
  getAllStatusTypeByTenantId,
  updateStatusTypeByTenantId,
  deleteStatusTypeByStatusTypeIdAndTenantId,
  getStatusTypeIdByStatusTypeAndTenantId,
  deleteStatusTypeByStatusByTenantId,
  getStatusTypeByStatusTypeIdAndTenantId,
  getStatusTypeIdByStatustype
};
