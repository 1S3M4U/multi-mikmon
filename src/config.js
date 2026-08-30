require('dotenv').config();

function requireEnv(name, fallback) {
  const value = process.env[name];
  if (value === undefined || value === '') {
    if (fallback !== undefined) return fallback;
    throw new Error(`Environment variable ${name} wajib diisi (lihat .env.example)`);
  }
  return value;
}

module.exports = {
  port: parseInt(requireEnv('PORT', '3000'), 10),
  adminUser: requireEnv('ADMIN_USER', 'admin'),
  adminPassword: requireEnv('ADMIN_PASSWORD', 'admin'),
  sessionSecret: requireEnv('SESSION_SECRET', 'dev-secret-ganti-ini'),
  pollIntervalMs: parseInt(requireEnv('POLL_INTERVAL_MS', '10000'), 10),
  mikrotikTimeoutSec: parseInt(requireEnv('MIKROTIK_TIMEOUT_SEC', '5'), 10),
};
