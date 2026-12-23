const tenantConfig = {
  "SRI VELAVAN": {
    code: "SVF",
    branches: {
      "RAJAPALAYAM": "RJP",
      "THENI": "TNI",
    }
  }
};

function normalize(str) {
  return str.trim().toUpperCase();
}

const getNextCustomerNumber = async (conn, tenantId, branchId) => {
  const customers = await conn.query(
    `
    SELECT business_customer_id 
  FROM customer 
  WHERE tenant_id = ? AND branch_id = ?
  ORDER BY business_customer_id DESC
  LIMIT 1
    `,
    [tenantId, branchId]
  );

  return customers[0].business_customer_id + 1;
};


function generateCustomerCodeNew(tenantName, branchName, nextNumber) {
  const tenant = tenantConfig[normalize(tenantName)];

  if (!tenant) throw new Error("Invalid tenant name");

  const branchCode = tenant.branches[normalize(branchName)];

  if (!branchCode) throw new Error("Invalid branch name");

  return `${tenant.code}-${branchCode}-CUS${String(nextNumber).padStart(4, "0")}`;
}


module.exports={tenantConfig,getNextCustomerNumber,generateCustomerCodeNew}