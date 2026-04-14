// seed.js
// Run this script after migrations to load test data into the database
// Usage: node src/seed.js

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

async function runSeed() {
  const client = await pool.connect();

  try {
    const seedFile = path.join(__dirname, "../seeds/seed.sql");
    const sql = fs.readFileSync(seedFile, "utf8");

    console.log("Running seed script...");
    await client.query(sql);
    console.log("Seed data loaded successfully.");
    console.log("Test credentials:");
    console.log("  Email:    test@example.com");
    console.log("  Password: password123");
  } catch (err) {
    console.error("Seed failed:", err.message);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

runSeed();
