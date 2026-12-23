const dotenv = require("dotenv");
const path = require("path");

const env = process.env.NODE_ENV || "development";

// Look inside Config folder, not root
dotenv.config({ path: path.join(__dirname, `.env.${env}`) });


module.exports = {
  api: {
    baseUrl: process.env.API_BASE_URL || "http://localhost:8003",
  },
  port: process.env.PORT || 8003,
  keycloak_base_url: process.env.KEYCLOAK_BASE_URL || "http://localhost:8080",
  keycloak_realm: process.env.KEYCLOAK_REALM || "GoldLoan",
  gold_rate: parseFloat(process.env.GOLD_RATE) || 4000,
  ltv_ratio: parseFloat(process.env.LTV_RATIO) || 0.75,
  interest_rate: parseFloat(process.env.INTEREST_RATE) || 10,
  photo_url: process.env.PHOTO_URL || "uploads/",
  default_client: process.env.DEFAULT_CLIENT || "default-client",
  tenant_names: process.env.REALM_TENANT_MAP || "default-client",
  tenant_domains: process.env.REALM_TENANT_DOMAIN_MAP || "default-client",
};
