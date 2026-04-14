// auth.test.js
// Integration tests for the authentication endpoints
// These tests hit a real test database - not mocks
// Run with: npm test
//
// Make sure you have a test database running before running tests
// The DB connection is configured through environment variables

require("dotenv").config({ path: ".env.test" });

const request = require("supertest");
const app = require("../src/index");
const pool = require("../src/db");

// clean up users created during tests so tests do not interfere with each other
afterAll(async () => {
  await pool.query("DELETE FROM users WHERE email LIKE '%@test-auth.com'");
  await pool.end();
});

describe("POST /auth/register", () => {
  test("registers a new user successfully", async () => {
    const response = await request(app)
      .post("/auth/register")
      .send({
        name: "Test User",
        email: "newuser@test-auth.com",
        password: "password123",
      });

    expect(response.status).toBe(201);
    expect(response.body.token).toBeDefined();
    expect(response.body.user.email).toBe("newuser@test-auth.com");
    expect(response.body.user.name).toBe("Test User");
    // make sure the password hash is not returned in the response
    expect(response.body.user.password).toBeUndefined();
  });

  test("returns 400 when email is missing", async () => {
    const response = await request(app)
      .post("/auth/register")
      .send({
        name: "Test User",
        password: "password123",
      });

    expect(response.status).toBe(400);
    expect(response.body.error).toBe("validation failed");
    expect(response.body.fields.email).toBeDefined();
  });

  test("returns 400 when password is too short", async () => {
    const response = await request(app)
      .post("/auth/register")
      .send({
        name: "Test User",
        email: "shortpass@test-auth.com",
        password: "123",
      });

    expect(response.status).toBe(400);
    expect(response.body.fields.password).toBeDefined();
  });

  test("returns 400 when email is already registered", async () => {
    // first register the user
    await request(app).post("/auth/register").send({
      name: "Duplicate User",
      email: "duplicate@test-auth.com",
      password: "password123",
    });

    // try to register again with the same email
    const response = await request(app)
      .post("/auth/register")
      .send({
        name: "Duplicate User",
        email: "duplicate@test-auth.com",
        password: "password123",
      });

    expect(response.status).toBe(400);
    expect(response.body.fields.email).toBeDefined();
  });
});

describe("POST /auth/login", () => {
  // create a user before running login tests
  beforeAll(async () => {
    await request(app).post("/auth/register").send({
      name: "Login Test User",
      email: "logintest@test-auth.com",
      password: "correctpassword",
    });
  });

  test("logs in successfully with correct credentials", async () => {
    const response = await request(app)
      .post("/auth/login")
      .send({
        email: "logintest@test-auth.com",
        password: "correctpassword",
      });

    expect(response.status).toBe(200);
    expect(response.body.token).toBeDefined();
    expect(response.body.user.email).toBe("logintest@test-auth.com");
  });

  test("returns 401 with wrong password", async () => {
    const response = await request(app)
      .post("/auth/login")
      .send({
        email: "logintest@test-auth.com",
        password: "wrongpassword",
      });

    expect(response.status).toBe(401);
  });

  test("returns 401 with non-existent email", async () => {
    const response = await request(app)
      .post("/auth/login")
      .send({
        email: "nobody@test-auth.com",
        password: "password123",
      });

    expect(response.status).toBe(401);
  });

  test("returns 400 when email field is missing", async () => {
    const response = await request(app)
      .post("/auth/login")
      .send({ password: "password123" });

    expect(response.status).toBe(400);
    expect(response.body.fields.email).toBeDefined();
  });
});

describe("Protected routes", () => {
  test("returns 401 when no Authorization header is sent", async () => {
    const response = await request(app).get("/projects");
    expect(response.status).toBe(401);
  });

  test("returns 401 when token is invalid", async () => {
    const response = await request(app)
      .get("/projects")
      .set("Authorization", "Bearer this_is_not_a_valid_token");
    expect(response.status).toBe(401);
  });
});
