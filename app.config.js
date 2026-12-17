// Extends app.json. Android push (FCM) needs the Firebase config file for this package name;
// it's added only when present, so builds still work without it (push stays off on Android).
const fs = require("fs");
const path = require("path");

module.exports = ({ config }) => {
  const googleServices = path.join(__dirname, "google-services.json");
  if (fs.existsSync(googleServices)) {
    config.android = { ...config.android, googleServicesFile: "./google-services.json" };
  }
  return config;
};
