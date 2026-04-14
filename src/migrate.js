// migrate.js
// This is our own simple migration runner
// It reads .sql files from the migrations/ folder and runs them in order
// It also keeps track of which migrations have already been run
// so it does not run them again next time

require("dotenv").config();

const fs = require("fs");
const path = require("path");
const { Pool } = require("pg");

const pool = new Pool({
  host: process.env.DB_HOST || "localhost",
  port: parseInt(process.env.DB_PORT || "5432"),
  database: process.env.DB_NAME || "taskflow",
  user: process.env.DB_USER || "postgres",
  password: process.env.DB_PASSWORD || "postgres",
});

// folder where all our .sql migration files live
const MIGRATIONS_DIR = path.join(__dirname, "../migrations");

async function runMigrations() {
  const client = await pool.connect();

  try {
    // first make sure the migrations table exists
    // this table keeps track of which files we have already run
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id SERIAL PRIMARY KEY,
        filename VARCHAR(255) UNIQUE NOT NULL,
        applied_at TIMESTAMP DEFAULT NOW()
      )
    `);

    // get the list of sql UP files from the migrations folder
    // we only want *_up.sql files, sorted by name so they run in order
    const allFiles = fs.readdirSync(MIGRATIONS_DIR).sort();
    const upFiles = allFiles.filter((f) => f.endsWith("_up.sql"));

    if (upFiles.length === 0) {
      console.log("No migration files found.");
      return;
    }

    for (const filename of upFiles) {
      // check if this migration was already applied
      const result = await client.query(
        "SELECT id FROM schema_migrations WHERE filename = $1",
        [filename]
      );

      if (result.rows.length > 0) {
        console.log(`Skipping (already applied): ${filename}`);
        continue;
      }

      // read the sql file and run it
      const filePath = path.join(MIGRATIONS_DIR, filename);
      const sql = fs.readFileSync(filePath, "utf8");

      console.log(`Applying migration: ${filename}`);

      // run the migration SQL inside a transaction
      // if it fails we roll back so we do not end up with a half-applied migration
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query(
          "INSERT INTO schema_migrations (filename) VALUES ($1)",
          [filename]
        );
        await client.query("COMMIT");
        console.log(`Applied: ${filename}`);
      } catch (err) {
        await client.query("ROLLBACK");
        throw new Error(`Migration failed for ${filename}: ${err.message}`);
      }
    }

    console.log("All migrations applied successfully.");
  } finally {
    client.release();
    await pool.end();
  }
}

async function rollbackLastMigration() {
  const client = await pool.connect();

  try {
    // find the last applied migration
    const result = await client.query(
      "SELECT filename FROM schema_migrations ORDER BY applied_at DESC LIMIT 1"
    );

    if (result.rows.length === 0) {
      console.log("No migrations to roll back.");
      return;
    }

    const lastFilename = result.rows[0].filename;

    // the down file has the same number prefix, just ends with _down.sql instead of _up.sql
    const downFilename = lastFilename.replace("_up.sql", "_down.sql");
    const downFilePath = path.join(MIGRATIONS_DIR, downFilename);

    if (!fs.existsSync(downFilePath)) {
      throw new Error(`Down migration file not found: ${downFilename}`);
    }

    const sql = fs.readFileSync(downFilePath, "utf8");

    console.log(`Rolling back: ${lastFilename}`);

    await client.query("BEGIN");
    try {
      await client.query(sql);
      await client.query(
        "DELETE FROM schema_migrations WHERE filename = $1",
        [lastFilename]
      );
      await client.query("COMMIT");
      console.log(`Rolled back: ${lastFilename}`);
    } catch (err) {
      await client.query("ROLLBACK");
      throw new Error(`Rollback failed: ${err.message}`);
    }
  } finally {
    client.release();
    await pool.end();
  }
}

// which command was passed: "up" or "down"
const command = process.argv[2] || "up";

if (command === "up") {
  runMigrations().catch((err) => {
    console.error("Migration error:", err.message);
    process.exit(1);
  });
} else if (command === "down") {
  rollbackLastMigration().catch((err) => {
    console.error("Rollback error:", err.message);
    process.exit(1);
  });
} else {
  console.error("Unknown command. Use: node migrate.js up   OR   node migrate.js down");
  process.exit(1);
}
