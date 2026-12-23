const {AppError} = require("../Logics/AppError");

// Helper to check roles
const hasRole = (roles, allowedRoles) =>
  roles.some((role) => allowedRoles.includes(role));

const managerCheck = async (req, res, next) => {
  try {
    if (process.env.NODE_ENV === "development" || process.env.NODE_ENV === "testing") {
      //console.log("Skipping managerCheck in", process.env.NODE_ENV, "environment");
      return next();
    }

    const tokenData = req.tokenData;
    if (!tokenData) return next(new AppError("Invalid token", 400));

    const client = req.headers["x-client-id"];
    if (!client) return next(new AppError("Missing client ID in request headers", 400));

    const roles = tokenData.resource_access?.[client]?.roles || [];
    //console.log("User Roles:", roles);

    if (!roles.length) return next(new AppError("Access Denied: No roles assigned", 403));

    if (hasRole(roles, ["ADMIN", "DEV", "M"])) {
      //console.log("✅ User is authorized (Admin/Manager)");
      return next();
    } else {
      return next(new AppError("Access Denied: Manager role required", 403));
    }
  } catch (error) {
    console.error("Error in managerCheck middleware:", error);
    return next(new AppError(error.message || "Internal Server Error", 500));
  }
};

module.exports = { managerCheck };
