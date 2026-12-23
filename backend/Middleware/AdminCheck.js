const {AppError} = require("../Logics/AppError");

// Helper to check roles
const hasRole = (roles, allowedRoles) =>
  roles.some((role) => allowedRoles.includes(role));

const adminCheck = async (req, res, next) => {
  try {
    // if (process.env.NODE_ENV === "development" || process.env.NODE_ENV === "testing") {
    //   //console.log("Skipping adminCheck in", process.env.NODE_ENV, "environment");
    //   return next();
    // }

    const tokenData = req.tokenData;
    if (!tokenData) return next(new AppError("Invalid token", 400));

    const client = req.headers["x-client-id"];
    if (!client) return next(new AppError("Missing client ID in request headers", 400));

    const roles = tokenData.resource_access?.[client]?.roles || [];
    //console.log("User Roles:", roles);

    if (!roles.length) return next(new AppError("Access Denied: No roles assigned", 403));

    if (hasRole(roles, ["ADMIN", "DEV"])) {
      //console.log("✅ User is authorized (Admin)");
      return next();
    } else {
      return next(new AppError("Access Denied: Admin role required", 403));
    }
  } catch (error) {
    console.error("Error in adminCheck middleware:", error);
    return next(new AppError(error.message || "Internal Server Error", 500));
  }
};

module.exports = { adminCheck };
