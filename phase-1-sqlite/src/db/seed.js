const fs = require('fs/promises');
const path = require('path');
const { connectDb, closeDb } = require('../config/database');
const { hashPassword } = require('../utils/password.util');

const seedSqlPath = path.join(__dirname, 'seed.sql');

async function seedDatabase(db, { demoPassword = process.env.SEED_DEMO_PASSWORD } = {}) {
  const seedSql = await fs.readFile(seedSqlPath, 'utf8');
  await db.exec(seedSql);

  if (demoPassword && demoPassword.trim().length >= 8) {
    const hashed = await hashPassword(demoPassword.trim());
    await db.run(
      `UPDATE users SET password_hash = ?, updated_at = CURRENT_TIMESTAMP
       WHERE email LIKE '%@lg7.local'`,
      [hashed]
    );
    return { updatedDemoPasswords: true };
  }

  return { updatedDemoPasswords: false };
}

async function runSeedCli() {
  try {
    const db = await connectDb();
    const result = await seedDatabase(db);
    console.log('Seed data applied successfully.');
    if (result.updatedDemoPasswords) {
      console.log('Demo account passwords updated from SEED_DEMO_PASSWORD.');
    } else {
      console.log(
        'Tip: Set SEED_DEMO_PASSWORD (8+ chars) in your local .env before seeding to log into @lg7.local sample accounts, or register a new user via /api/v1/auth/register.'
      );
    }
  } finally {
    await closeDb();
  }
}

if (require.main === module) {
  runSeedCli().catch((err) => {
    console.error('Seeding failed:', err.message);
    process.exit(1);
  });
}

module.exports = { seedDatabase };
