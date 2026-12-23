const path = require("path");
const config = require("../Config/config");

const relativePath = (absolutePath) => {
    const normalizedPath = absolutePath.replace(/\\/g, "/");
    const uploadsIndex = normalizedPath.indexOf("/Uploads/");
    if (uploadsIndex !== -1) {
      return normalizedPath.substring(uploadsIndex + 1);
    }
    return normalizedPath;
  };
  

module.exports = { relativePath };
