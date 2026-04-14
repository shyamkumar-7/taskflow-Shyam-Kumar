// db.js
// This file sets up the connection to PostgreSQL
// I am using a "pool" which means we keep a few connections open
// instead of opening and closing a new connection for every request
// This is much faster in practice

const { Pool } = require("pg");
const logger = require("./logger");

// pg reads these environment variables automatically but I am being
// explicit here so it is clear what settings we are using
const pool = new Pool({
  host: process.env.DB_HOST || "localhost",
  port: parseInt(process.env.DB_PORT || "5432"),
  database: process.env.DB_NAME || "taskflow",
  user: process.env.DB_USER || "postgres",
  password: process.env.DB_PASSWORD || "postgres",
  // max 10 connections at the same time - enough for a small app
  max: 10,
  // if a connection is idle for 30 seconds, close it
  idleTimeoutMillis: 30000,
});

// test the connection when the app starts so we know right away if something is wrong
pool.connect((err, client, release) => {
  if (err) {
    logger.error("Failed to connect to database", { error: err.message });
    process.exit(1); // no point running the app without a database
  }
  logger.info("Connected to PostgreSQL database");
  release(); // release this test connection back to the pool
});

module.exports = pool;
