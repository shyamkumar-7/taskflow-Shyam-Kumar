// auth.js - routes for register and login
// POST /auth/register  -> create a new user account
// POST /auth/login     -> check credentials and return a JWT token

const express = require("express");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const pool = require("../db");
const logger = require("../logger");

const router = express.Router();

// how many times bcrypt should hash the password
// 12 is the minimum required in the spec - higher is more secure but slower
const BCRYPT_ROUNDS = 12;

// -----------------------------------------------------------------------
// POST /auth/register
// -----------------------------------------------------------------------
router.post("/register", async (req, res) => {
  const { name, email, password } = req.body;

  // basic input validation - we need all three fields
  const errors = {};

  if (!name || name.trim() === "") {
    errors.name = "is required";
  }

  if (!email || email.trim() === "") {
    errors.email = "is required";
  } else if (!email.includes("@")) {
    // a very simple email check - just making sure there is an @ symbol
    errors.email = "must be a valid email";
  }

  if (!password || password.length < 8) {
    errors.password = "must be at least 8 characters";
  }

  if (Object.keys(errors).length > 0) {
    return res.status(400).json({ error: "validation failed", fields: errors });
  }

  try {
    // check if someone already registered with this email
    const existing = await pool.query(
      "SELECT id FROM users WHERE email = $1",
      [email.toLowerCase().trim()]
    );

    if (existing.rows.length > 0) {
      return res.status(400).json({
        error: "validation failed",
        fields: { email: "already in use" },
      });
    }

    // hash the password before saving it
    // we never store the plain text password
    const hashedPassword = await bcrypt.hash(password, BCRYPT_ROUNDS);

    const result = await pool.query(
      `INSERT INTO users (name, email, password)
       VALUES ($1, $2, $3)
       RETURNING id, name, email, created_at`,
      [name.trim(), email.toLowerCase().trim(), hashedPassword]
    );

    const newUser = result.rows[0];

    logger.info("New user registered", { userId: newUser.id, email: newUser.email });

    // create a JWT token for the new user so they are immediately logged in
    const token = jwt.sign(
      { user_id: newUser.id, email: newUser.email },
      process.env.JWT_SECRET,
      { expiresIn: "24h" }
    );

    return res.status(201).json({
      token,
      user: {
        id: newUser.id,
        name: newUser.name,
        email: newUser.email,
        created_at: newUser.created_at,
      },
    });
  } catch (err) {
    logger.error("Error during register", { error: err.message });
    return res.status(500).json({ error: "something went wrong" });
  }
});

// -----------------------------------------------------------------------
// POST /auth/login
// -----------------------------------------------------------------------
router.post("/login", async (req, res) => {
  const { email, password } = req.body;

  // validate inputs
  const errors = {};

  if (!email || email.trim() === "") {
    errors.email = "is required";
  }

  if (!password || password.trim() === "") {
    errors.password = "is required";
  }

  if (Object.keys(errors).length > 0) {
    return res.status(400).json({ error: "validation failed", fields: errors });
  }

  try {
    // find the user by email
    const result = await pool.query(
      "SELECT id, name, email, password FROM users WHERE email = $1",
      [email.toLowerCase().trim()]
    );

    if (result.rows.length === 0) {
      // we say "invalid credentials" instead of "user not found"
      // so we do not tell attackers which emails are registered
      return res.status(401).json({ error: "invalid credentials" });
    }

    const user = result.rows[0];

    // compare the password they sent with the hash stored in the database
    const passwordMatch = await bcrypt.compare(password, user.password);

    if (!passwordMatch) {
      return res.status(401).json({ error: "invalid credentials" });
    }

    // generate a JWT token valid for 24 hours
    const token = jwt.sign(
      { user_id: user.id, email: user.email },
      process.env.JWT_SECRET,
      { expiresIn: "24h" }
    );

    logger.info("User logged in", { userId: user.id });

    return res.status(200).json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
      },
    });
  } catch (err) {
    logger.error("Error during login", { error: err.message });
    return res.status(500).json({ error: "something went wrong" });
  }
});

module.exports = router;
