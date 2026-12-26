const fs = require('fs/promises');
const path = require('path');
const app = require('./app');
const { env } = require('./config/env');

async function ensureDirectories() {
  const dirs = [path.dirname(env.dbPath), env.uploadDir, env.reportDir];
  await Promise.all(dirs.map((dir) => fs.mkdir(dir, { recursive: true })));
}

async function startServer() {
  await ensureDirectories();

  const server = app.listen(env.port, () => {
    console.log(
      `LG-7 Phase 1 server running at http://localhost:${env.port} (${env.nodeEnv})`
    );
  });

  const shutdown = (signal) => {
    console.log(`\nReceived ${signal}. Closing server...`);
    server.close(() => {
      console.log('Server closed cleanly.');
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer().catch((err) => {
  console.error('Failed to start server:', err.message);
  process.exit(1);
});
