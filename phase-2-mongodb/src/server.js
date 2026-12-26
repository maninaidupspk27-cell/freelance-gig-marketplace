const app = require('./app');
const { env, requireEnv } = require('./config/env');
const { connectDb, closeDb } = require('./config/db');

async function startServer() {
  requireEnv('JWT_SECRET', process.env.JWT_SECRET || env.jwtSecret);
  requireEnv('MONGODB_URI', process.env.MONGODB_URI || env.mongoUri);

  await connectDb();
  console.log('Connected to MongoDB successfully.');

  const server = app.listen(env.port, () => {
    console.log(
      `LG-7 Phase 2 server running at http://localhost:${env.port} (${env.nodeEnv})`
    );
  });

  const shutdown = (signal) => {
    console.log(`\nReceived ${signal}. Closing server...`);
    server.close(async () => {
      await closeDb();
      console.log('Server and MongoDB connection closed cleanly.');
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer().catch((err) => {
  console.error('Failed to start Phase 2 server:', err.message);
  process.exit(1);
});
