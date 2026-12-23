const { getCustomersWithStanding } = require("../Service/BranchAnalyticsService");
const customerService = require("../Service/CustomerService");
const { relativePath } = require("../Logics/RelativePath");
const customerValidation = require("../Validation/CustomerValidation");
const userValidation = require("../Validation/UserValidation");
const tenantValidation = require("../Validation/TenantValidation");
const { AppError } = require("../Logics/AppError");
const logger = require("../utils/Logger");

const addCustomer = async (req, res, next) => {
  try {
    const details = req.body;

    let customer_photo = details?.customer_photo || null;
    let id_card_photo = details?.id_card_photo || null;

    if (customer_photo) customer_photo = await relativePath(customer_photo);
    if (id_card_photo) id_card_photo = await relativePath(id_card_photo);

    const sessionId =
      req.cookies?.session_id ||
      req.session?.id ||
      req.headers["x-session-id"] ||
      null;

    const auditContext = {
      username: req.username || "SYSTEM",
      ipAddress:
        req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
        req.ip ||
        req.connection?.remoteAddress ||
        null,
      userAgent: req.headers["user-agent"] || null,
      sessionId: sessionId, // ✅ From cookies
      remarks: req.body.remarks || `Customer ${req.body.first_name} ${req.body.last_name} Added`,
    };

    await customerValidation.addCustomerValidation(details);
    const result = await customerService.addCustomer(
      details,
      customer_photo,
      id_card_photo,
      auditContext,
    );

    if (!result) {
      throw new AppError("Query error", 500);
    }
    logger.info("Customer Added Successfully");
    res.status(201).send({ success: true, data: result.toString() });
  } catch (err) {
    next(err);
  }
};

const getAllCustomer = async (req, res, next) => {
  try {
    const results = await customerService.getAllCustomer();
    logger.info("getAllCustomer Fetched Successfully");
    res.status(200).send({ success: true, data: results });
  } catch (err) {
    next(err);
  }
};

const getAllCustomerByUserId = async (req, res, next) => {
  try {
    const { user_id } = req.params;
    await userValidation.getUserValidation(user_id);
    const results = await customerService.getAllCustomerByUserId(user_id);
    logger.info("getAllCustomerByUserId Fetched Successfully");
    res.status(200).send({ success: true, data: results });
  } catch (err) {
    next(err);
  }
};

const getAllCustomerByTenantId = async (req, res, next) => {
  try {
    const { tenant_id } = req.params;
    await tenantValidation.getTenantValidation(tenant_id);
    const results = await customerService.getAllCustomerByTenantId(tenant_id);
    logger.info("getAllCustomerByTenantId Fetched Successfully");
    res.status(200).send({ success: true, data: results });
  } catch (err) {
    next(err);
  }
};

const getAllCustomerByTenantIdAndBranchId = async (req, res, next) => {
  try {
    const { tenant_id, branch_id } = req.params;
    await tenantValidation.getTenantValidation(tenant_id);
    await tenantValidation.getBranchValidation(branch_id);
    const results = await customerService.getAllCustomerByTenantIdAndBranchId(
      tenant_id,
      branch_id,
    );
    // console.log('results:',results)
    logger.info("getAllCustomerByTenantIdAndBranchId Fetched Successfully");
    res.status(200).send({ success: true, data: results });
  } catch (err) {
    next(err);
  }
};

const getCustomer = async (req, res, next) => {
  try {
    const { customer_id } = req.params;
    await customerValidation.getCustomerValidation(customer_id);
    const results = await customerService.getCustomer(customer_id);

    if (!results) {
      throw new AppError("Customer not found", 404);
    }
    logger.info("getCustomer Fetched Successfully");
    res.status(200).send({ success: true, data: results });
  } catch (err) {
    next(err);
  }
};
const getCustomerByAadharNumberAndTenantId = async (req, res, next) => {
  try {
    const { tenant_id, aadhar_card_number } = req.params;
    //console.log("customer:",tenant_id,aadhar_card_number)
    await customerValidation.getCustomerByAadharNumberAndTenantIdValidation(
      aadhar_card_number,
      tenant_id,
    );
    const results = await customerService.getCustomerByAadharNumberAndTenantId(
      aadhar_card_number,
      tenant_id,
    );
    if (!results) {
      throw new AppError("Customer not found", 404);
    }
    logger.info("getCustomerByAadharNumberAndTenantId Fetched Successfully");
    res.status(200).send({ success: true, data: results });
  } catch (err) {
    next(err);
  }
};

const getCustomerByCustomerIdAndTenantId = async (req, res, next) => {
  try {
    const { tenant_id, branch_id, customer_id, loan_id } = req.params;
    await customerValidation.getCustomerByCustomerIdAndTenantIdValidation(
      tenant_id,
      branch_id,
      customer_id,
      loan_id,
    );

    const results = await customerService.getCustomerByCustomerIdAndTenantId(
      tenant_id,
      branch_id,
      customer_id,
      loan_id,
    );

    if (!results) {
      throw new AppError(
        "No customer found for the given ID and Tenant ID.",
        404,
      );
    }
    logger.info("getCustomerByCustomerIdAndTenantId Fetched Successfully");
    res.status(200).send({ success: true, data: results });
  } catch (err) {
    next(err);
  }
};

const getCustomerByTenantIdAndBranchIdAndCustomerId = async (
  req,
  res,
  next,
) => {
  try {
    const { customer_id, branch_id, tenant_id } = req.params;
    await customerValidation.getCustomerByCustomerIdAndTenantIdValidation(
      customer_id,
      tenant_id,
    );
    await tenantValidation.getBranchValidation(branch_id);

    const results =
      await customerService.getCustomerByTenantIdAndBranchIdAndCustomerId(
        tenant_id,
        branch_id,
        customer_id,
      );
    logger.info(
      "getCustomerByTenantIdAndBranchIdAndCustomerId Fetched Successfully",
    );
    res.status(200).send({ success: true, data: results });
  } catch (err) {
    next(err);
  }
};

const updateCustomer = async (req, res, next) => {
  try {
    const { customer_id } = req.params;
    const details = req.body;

    let customer_photo = details?.customer_photo || null;
    let id_card_photo = details?.id_card_photo || null;

    if (customer_photo) customer_photo = await relativePath(customer_photo);
    if (id_card_photo) id_card_photo = await relativePath(id_card_photo);

    console.log(customer_photo);
    const sessionId =
      req.cookies?.session_id ||
      req.session?.id ||
      req.headers["x-session-id"] ||
      null;

    const auditContext = {
      username: req.username || "SYSTEM",
      ipAddress:
        req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
        req.ip ||
        req.connection?.remoteAddress ||
        null,
      userAgent: req.headers["user-agent"] || null,
      sessionId: sessionId, // ✅ From cookies
      remarks: req.body.remarks || `Customer ${customer_id} Updated`,
    };

    await customerValidation.updateCustomerValidation(customer_id, details);
    const updated = await customerService.updateCustomer(
      customer_id,
      details,
      customer_photo,
      id_card_photo,
      auditContext,
    );

    if (!updated) {
      throw new AppError("Customer update failed.", 500);
    }
    logger.info("Update Customer Successfully");
    res
      .status(200)
      .send({ success: true, message: "Customer Updated Successfully" });
  } catch (err) {
    next(err);
  }
};

const deleteCustomer = async (req, res, next) => {
  try {
    const { customer_id } = req.params;
    const sessionId =
      req.cookies?.session_id ||
      req.session?.id ||
      req.headers["x-session-id"] ||
      null;

    const auditContext = {
      username: req.username || "SYSTEM",
      ipAddress:
        req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
        req.ip ||
        req.connection?.remoteAddress ||
        null,
      userAgent: req.headers["user-agent"] || null,
      sessionId: sessionId, // ✅ From cookies
      remarks: req.body.remarks || `Customer ${customer_id} Deleted`,
    };
    await customerValidation.deleteCustomerValidation(customer_id);
    const deleted = await customerService.deleteCustomer(
      customer_id,
      auditContext,
    );

    if (!deleted) {
      throw new AppError("Customer deletion failed.", 500);
    }
    logger.info("deleteCustomer Successfully");
    res
      .status(200)
      .send({ success: true, message: "Customer Deleted Successfully" });
  } catch (err) {
    next(err);
  }
};


/**
 * GET /v1/customers
 *
 * Paged customer list including each customer's standing with the branch —
 * active loans, outstanding, gold held, overdue count. See
 * Service/BranchAnalyticsService.js for why those belong here rather than
 * being fetched per row.
 *
 * Scope comes from the verified session, never the query string.
 */
const listCustomers = async (req, res, next) => {
  try {
    const result = await getCustomersWithStanding(
      {
        tenant_id: req.scopedTenantId || req.tenant_id,
        branch_id: req.scopedBranchId || req.branch_id || null,
      },
      req.query,
    );
    res.status(200).send(result);
  } catch (err) {
    next(err);
  }
};

module.exports = {
  listCustomers,
  addCustomer,
  getAllCustomer,
  getCustomer,
  updateCustomer,
  deleteCustomer,
  getAllCustomerByUserId,
  getAllCustomerByTenantId,
  getAllCustomerByTenantIdAndBranchId,
  getCustomerByCustomerIdAndTenantId,
  getCustomerByTenantIdAndBranchIdAndCustomerId,
  getCustomerByAadharNumberAndTenantId,
};
