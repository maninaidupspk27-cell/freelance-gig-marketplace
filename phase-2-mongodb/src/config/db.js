const mongoose = require('mongoose');
const { env, requireEnv } = require('./env');

async function connectDb(customUri) {
  const uri = customUri || requireEnv('MONGODB_URI', process.env.MONGODB_URI || env.mongoUri);

  mongoose.set('strictQuery', true);
  mongoose.set('sanitizeFilter', false);

  await mongoose.connect(uri, {
    autoIndex: true,
    serverSelectionTimeoutMS: 10000,
  });

  return mongoose.connection;
}

async function closeDb() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close();
  }
}

function isDbConnected() {
  return mongoose.connection.readyState === 1;
}

/**
 * Runs a multi-document operation inside a MongoDB transaction when connected
 * to a replica set or mongos. Falls back gracefully for standalone local MongoDB
 * instances (where callers still guard writes with atomic conditional updates
 * and unique indexes).
 */
async function runWithTransaction(callback) {
  const session = await mongoose.startSession();
  try {
    let result;
    try {
      await session.withTransaction(async () => {
        result = await callback(session);
      });
      return result;
    } catch (err) {
      const msg = String(err.message || '');
      if (
        msg.includes('Transaction numbers are only allowed on a replica set') ||
        msg.includes('does not support retryable writes')
      ) {
        return callback(null);
      }
      throw err;
    }
  } finally {
    await session.endSession();
  }
}

module.exports = {
  connectDb,
  closeDb,
  isDbConnected,
  runWithTransaction,
};
