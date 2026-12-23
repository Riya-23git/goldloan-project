const CryptoJS = require("crypto-js");

const mergeWithExistingData = (existingData, updatedData) => {
  const finalData = {};

  Object.keys(existingData).forEach((key) => {
    const newValue = updatedData[key];

    finalData[key] =
      newValue !== undefined && newValue !== null && newValue !== ""
        ? newValue
        : existingData[key];
  });

  return finalData;
};

const normalizeValue = (value) => {
  if (value === undefined) return null;

  if (Array.isArray(value)) {
    return JSON.stringify(value);
  }

  return value;
};

// Used only by KeycloakOperation/SSOAuth.js (legacy Keycloak login).
// The old version console.logged SECRET_KEY and the decrypted payload;
// those logs are removed so the key and credentials never reach log files.
const decryptData = (encryptedData) => {
  const bytes = CryptoJS.AES.decrypt(encryptedData, process.env.SECRET_KEY);
  const decrypted = bytes.toString(CryptoJS.enc.Utf8);
  return JSON.parse(decrypted);
};

module.exports = {
  mergeWithExistingData,
  normalizeValue,
  decryptData,
};
