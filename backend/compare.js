const fs = require("fs");
const dotenv = require("dotenv");

function loadEnv(path) {
  if (!fs.existsSync(path)) {
    throw new Error(`File not found: ${path}`);
  }

  return dotenv.parse(fs.readFileSync(path));
}

const localEnv = loadEnv(".env.development");
const serverEnv = loadEnv(".env.server");

const allKeys = new Set([
  ...Object.keys(localEnv),
  ...Object.keys(serverEnv),
]);

console.log("\n===== ENV DIFFERENCE REPORT =====\n");

for (const key of allKeys) {
  const localValue = localEnv[key];
  const serverValue = serverEnv[key];

  // Missing in server
  if (!(key in serverEnv)) {
    console.log(`❌ Missing in SERVER: ${key}`);
    continue;
  }

  // Missing in local
  if (!(key in localEnv)) {
    console.log(`❌ Missing in LOCAL: ${key}`);
    continue;
  }

  // Different values
  if (localValue !== serverValue) {
    console.log(`⚠️ Different Value: ${key}`);
    console.log(`   LOCAL  = ${localValue}`);
    console.log(`   SERVER = ${serverValue}`);
    console.log();
  }
}

console.log("✅ Compare completed.\n");