require('dotenv').config();

const parseRefreshMs = () => {
  const val = process.env.JWT_REFRESH_EXPIRES_IN ?? "7d";
  const num = parseInt(val, 10);
  const unit = val.replace(/[0-9]/g, "").toLowerCase();
  const multipliers = { s: 1000, m: 60000, h: 3600000, d: 86400000 };
  return num * (multipliers[unit] ?? 86400000);
};

const REFRESH_TOKEN_MS = parseRefreshMs();

module.exports = {
  parseRefreshMs,
  REFRESH_TOKEN_MS
};
