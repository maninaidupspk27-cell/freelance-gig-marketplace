const { MongoMemoryServer } = require('mongodb-memory-server');
const { connectDb, closeDb } = require('../../src/config/db');
const { seedDatabase } = require('../../src/db/seed');

let mongoServer;

async function startTestMongo() {
  mongoServer = await MongoMemoryServer.create();
  const uri = mongoServer.getUri();
  await connectDb(uri);
  const seeded = await seedDatabase();
  return { uri, ...seeded };
}

async function stopTestMongo() {
  await closeDb();
  if (mongoServer) {
    await mongoServer.stop();
    mongoServer = null;
  }
}

module.exports = { startTestMongo, stopTestMongo };
