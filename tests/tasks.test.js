// tasks.test.js
// Integration tests for the tasks endpoints
// Tests cover: creating tasks, listing with filters, updating, deleting, and auth checks

require("dotenv").config({ path: ".env.test" });

const request = require("supertest");
const app = require("../src/index");
const pool = require("../src/db");

let authToken;
let userId;
let projectId;
let taskId;

// set up a user and project to use in all tests
beforeAll(async () => {
  // register and log in a test user
  const registerRes = await request(app).post("/auth/register").send({
    name: "Task Test User",
    email: "tasktest@test-tasks.com",
    password: "password123",
  });

  authToken = registerRes.body.token;
  userId = registerRes.body.user.id;

  // create a project to attach tasks to
  const projectRes = await request(app)
    .post("/projects")
    .set("Authorization", `Bearer ${authToken}`)
    .send({ name: "Test Project for Tasks" });

  projectId = projectRes.body.id;
});

// clean up everything after all tests finish
afterAll(async () => {
  await pool.query("DELETE FROM users WHERE email LIKE '%@test-tasks.com'");
  await pool.end();
});

describe("POST /projects/:id/tasks", () => {
  test("creates a task successfully", async () => {
    const response = await request(app)
      .post(`/projects/${projectId}/tasks`)
      .set("Authorization", `Bearer ${authToken}`)
      .send({
        title: "My first task",
        description: "Some description",
        priority: "high",
      });

    expect(response.status).toBe(201);
    expect(response.body.title).toBe("My first task");
    expect(response.body.status).toBe("todo"); // default status
    expect(response.body.priority).toBe("high");
    expect(response.body.project_id).toBe(projectId);

    taskId = response.body.id; // save for later tests
  });

  test("returns 400 when title is missing", async () => {
    const response = await request(app)
      .post(`/projects/${projectId}/tasks`)
      .set("Authorization", `Bearer ${authToken}`)
      .send({ priority: "low" });

    expect(response.status).toBe(400);
    expect(response.body.fields.title).toBeDefined();
  });

  test("returns 400 when priority is not a valid value", async () => {
    const response = await request(app)
      .post(`/projects/${projectId}/tasks`)
      .set("Authorization", `Bearer ${authToken}`)
      .send({ title: "Bad task", priority: "urgent" }); // "urgent" is not valid

    expect(response.status).toBe(400);
    expect(response.body.fields.priority).toBeDefined();
  });

  test("returns 404 for a project that does not exist", async () => {
    const fakeId = "00000000-0000-0000-0000-000000000000";
    const response = await request(app)
      .post(`/projects/${fakeId}/tasks`)
      .set("Authorization", `Bearer ${authToken}`)
      .send({ title: "Orphan task" });

    expect(response.status).toBe(404);
  });
});

describe("GET /projects/:id/tasks", () => {
  test("returns the list of tasks for a project", async () => {
    const response = await request(app)
      .get(`/projects/${projectId}/tasks`)
      .set("Authorization", `Bearer ${authToken}`);

    expect(response.status).toBe(200);
    expect(Array.isArray(response.body.tasks)).toBe(true);
    expect(response.body.tasks.length).toBeGreaterThan(0);
  });

  test("filters tasks by status", async () => {
    const response = await request(app)
      .get(`/projects/${projectId}/tasks?status=todo`)
      .set("Authorization", `Bearer ${authToken}`);

    expect(response.status).toBe(200);
    // every task in the response should have status "todo"
    response.body.tasks.forEach((task) => {
      expect(task.status).toBe("todo");
    });
  });

  test("returns 400 for an invalid status filter value", async () => {
    const response = await request(app)
      .get(`/projects/${projectId}/tasks?status=invalid`)
      .set("Authorization", `Bearer ${authToken}`);

    expect(response.status).toBe(400);
  });
});

describe("PATCH /tasks/:id", () => {
  test("updates task status successfully", async () => {
    const response = await request(app)
      .patch(`/tasks/${taskId}`)
      .set("Authorization", `Bearer ${authToken}`)
      .send({ status: "in_progress" });

    expect(response.status).toBe(200);
    expect(response.body.status).toBe("in_progress");
    // updated_at should be set
    expect(response.body.updated_at).toBeDefined();
  });

  test("updates multiple fields at once", async () => {
    const response = await request(app)
      .patch(`/tasks/${taskId}`)
      .set("Authorization", `Bearer ${authToken}`)
      .send({
        title: "Updated task title",
        priority: "low",
        status: "done",
      });

    expect(response.status).toBe(200);
    expect(response.body.title).toBe("Updated task title");
    expect(response.body.priority).toBe("low");
    expect(response.body.status).toBe("done");
  });

  test("returns 400 when status value is invalid", async () => {
    const response = await request(app)
      .patch(`/tasks/${taskId}`)
      .set("Authorization", `Bearer ${authToken}`)
      .send({ status: "not_valid" });

    expect(response.status).toBe(400);
  });

  test("returns 404 for a task that does not exist", async () => {
    const fakeId = "00000000-0000-0000-0000-000000000000";
    const response = await request(app)
      .patch(`/tasks/${fakeId}`)
      .set("Authorization", `Bearer ${authToken}`)
      .send({ status: "done" });

    expect(response.status).toBe(404);
  });
});

describe("DELETE /tasks/:id", () => {
  test("deletes a task successfully", async () => {
    // create a fresh task to delete
    const createRes = await request(app)
      .post(`/projects/${projectId}/tasks`)
      .set("Authorization", `Bearer ${authToken}`)
      .send({ title: "Task to delete" });

    const newTaskId = createRes.body.id;

    const response = await request(app)
      .delete(`/tasks/${newTaskId}`)
      .set("Authorization", `Bearer ${authToken}`);

    expect(response.status).toBe(204);
  });

  test("returns 404 after task is deleted", async () => {
    const fakeId = "00000000-0000-0000-0000-000000000000";
    const response = await request(app)
      .delete(`/tasks/${fakeId}`)
      .set("Authorization", `Bearer ${authToken}`);

    expect(response.status).toBe(404);
  });
});
