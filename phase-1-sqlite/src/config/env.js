const path = require('path');
const dotenv = require('dotenv');

const projectRoot = path.resolve(__dirname, '../..');

dotenv.config({ path: path.join(projectRoot, '.env') });

const rawPort = process.env.PORT || '5000';
const port = Number(rawPort);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error(`Invalid PORT value in environment: "${rawPort}"`);
}

function resolveFromRoot(targetPath, fallbackRelative) {
  const chosen = targetPath || fallbackRelative;
  return path.isAbsolute(chosen) ? chosen : path.resolve(projectRoot, chosen);
}

const env = {
  projectRoot,
  port,
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction: process.env.NODE_ENV === 'production',
  corsOrigin: process.env.CORS_ORIGIN || '*',
  dbPath: resolveFromRoot(process.env.DB_PATH, 'data/marketplace.db'),
  uploadDir: resolveFromRoot(process.env.UPLOAD_DIR, 'storage/uploads'),
  reportDir: resolveFromRoot(process.env.REPORT_DIR, 'storage/reports'),
  jwtSecret: process.env.JWT_SECRET || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '1d',
};

function requireEnv(key, value) {
  if (!value || value.trim() === '' || value === 'replace_with_a_long_random_secret') {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

module.exports = { env, requireEnv };
