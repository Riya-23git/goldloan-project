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

const SECRET_KEY = process.env.SECRET_KEY;

const decryptData = (encryptedData) => {
  console.log("================================");
  console.log("SECRET_KEY:", SECRET_KEY);
  console.log("Encrypted Payload:", encryptedData);

  const bytes = CryptoJS.AES.decrypt(encryptedData, SECRET_KEY);
  const decrypted = bytes.toString(CryptoJS.enc.Utf8);

  console.log("Decrypted Text:", JSON.stringify(decrypted));
  console.log("================================");

  return JSON.parse(decrypted);
};

module.exports = {
  mergeWithExistingData,
  normalizeValue,
  decryptData,
};
