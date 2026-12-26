const fs = require('fs/promises');
const path = require('path');
const sqlite3 = require('sqlite3');
const { open } = require('sqlite');
const { env } = require('./env');

const schemaPath = path.resolve(__dirname, '../db/schema.sql');

let dbInstance = null;
let txQueue = Promise.resolve();

async function connectDb(customDbPath = env.dbPath) {
  if (dbInstance) {
    return dbInstance;
  }

  if (customDbPath !== ':memory:') {
    await fs.mkdir(path.dirname(customDbPath), { recursive: true });
  }

  const db = await open({
    filename: customDbPath,
    driver: sqlite3.Database,
  });

  // SQLite disables foreign key checks by default, so enable them on every connection.
  await db.exec('PRAGMA foreign_keys = ON;');
  await db.exec('PRAGMA busy_timeout = 5000;');

  if (customDbPath !== ':memory:') {
    await db.exec('PRAGMA journal_mode = WAL;');
  }

  const schemaSql = await fs.readFile(schemaPath, 'utf8');
  await db.exec(schemaSql);

  dbInstance = db;
  return dbInstance;
}

function getDb() {
  if (!dbInstance) {
    throw new Error('Database is not connected. Call connectDb() before querying.');
  }
  return dbInstance;
}

async function runInTransaction(callback) {
  const execute = async () => {
    const db = getDb();
    // BEGIN IMMEDIATE reserves the write lock up front to prevent race conditions.
    await db.exec('BEGIN IMMEDIATE');
    try {
      const result = await callback(db);
      await db.exec('COMMIT');
      return result;
    } catch (err) {
      try {
        await db.exec('ROLLBACK');
      } catch (_) {
        // Ignore rollback errors if SQLite already rolled back the transaction.
      }
      throw err;
    }
  };

  // Serialize transactions on the shared connection so concurrent requests never
  // collide with "cannot start a transaction within a transaction".
  const pending = txQueue.then(execute, execute);
  txQueue = pending.catch(() => {});
  return pending;
}

async function closeDb() {
  if (dbInstance) {
    await dbInstance.close();
    dbInstance = null;
    txQueue = Promise.resolve();
  }
}

module.exports = {
  connectDb,
  getDb,
  runInTransaction,
  closeDb,
};
