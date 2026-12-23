const jwt = require("jsonwebtoken");

const extractToken = async (req, res, next) => {
  //console.log("Extracting token...");

  // Skip token validation in development and testing environments
  if (process.env.NODE_ENV === "development" || process.env.NODE_ENV === "testing") {
    //console.log("Skipping token check in", process.env.NODE_ENV, "environment");
    return next();
  }

  try {
    // Decode access token
    const bearerToken = req.headers.authorization; 

    if (!bearerToken) {
      return res.status(401).send("Authorization header missing");
    }

    const tokenParts = bearerToken.split(" ");
    if (tokenParts.length !== 2 || tokenParts[0] !== "Bearer") {
      return res.status(401).send("Invalid token format");
    }

    const token = tokenParts[1];
    req.access_token = token;

    // Decode JWT
    const tokenData = jwt.decode(token);
    if (!tokenData) {
      return res.status(401).send("Invalid token");
    }

    // Token expiration check
    const currentTime = Math.floor(Date.now() / 1000);
    if (tokenData.exp < currentTime) {
      //console.log("Token Expired");
      return res.status(401).send("Token has expired");
    }

    req.tokenData = tokenData;
    next();
  } catch (error) {
    console.error("Error processing token:", error.message);
    return res.status(401).send("Token validation error");
  }
};

module.exports = { extractToken };
