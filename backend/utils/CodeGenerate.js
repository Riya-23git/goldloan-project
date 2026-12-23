function generateCustomerCode(customerId) {
  return "CUS" + String(customerId).padStart(6, "0");
}
function generateBranchCode(branchId) {
  return "BR" + String(branchId).padStart(4, "0");
}

function getTenantCodeFromEnv(tenantName) {
  try {
    const map = JSON.parse(process.env.TENANT_CODES || "{}");

    const key = tenantName?.toLowerCase()?.trim();
    return map[key] || "TEN"; // default fallback
  } catch (err) {
    console.error("Invalid TENANT_CODES format:", err);
    return "TEN";
  }
}

// async function generateUsername(
//   firstName,
//   lastName,
//   tenantName,
//   getKCUserByUsername,
//   checkDBUserExists
// ) {
//   // STEP 1 — Normalize user name
//   let base = `${firstName}${lastName}`
//     .toLowerCase()
//     .replace(/\s+/g, "")
//     .replace(/[^a-z0-9]/g, "");

//   if (!base || base.length < 3) base = "user";

//   // STEP 2 — Get tenant code from .env map
//   const map = JSON.parse(process.env.TENANT_CODES || "{}");
//   const tenantKey = tenantName?.toLowerCase()?.trim();
//   const prefix = map[tenantKey] || "TEN";

//   let suffix = 1;

//   // FIRST GENERATED USERNAME
//   let username = `${prefix}-${base}-${String(suffix).padStart(4, "0")}`;

//   // STEP 3 — Global duplicate check
//   async function isUsed(name) {
//     const db = await checkDBUserExists(name); // global check, not tenant-based
//     const kc = await getKCUserByUsername(name);
//     return db || kc;
//   }

//   // STEP 4 — Increment until unique
//   while (await isUsed(username)) {
//     suffix++;
//     username = `${prefix}-${base}-${String(suffix).padStart(4, "0")}`;
//   }

//   return username;
// }

module.exports = {
  generateCustomerCode,
  generateBranchCode,
  getTenantCodeFromEnv,
  // generateUsername,
};

// Example
//   console.log(generateCustomerCode(1));     // CUS000001
//   console.log(generateCustomerCode(250));   // CUS000250
