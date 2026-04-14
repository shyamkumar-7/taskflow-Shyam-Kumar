// tasks.js - all task-related routes
//
// GET    /projects/:id/tasks    -> list tasks in a project, supports ?status= and ?assignee= filters
// POST   /projects/:id/tasks    -> create a task in a project
// PATCH  /tasks/:id             -> update a task
// DELETE /tasks/:id             -> delete a task (project owner or assignee)

const express = require("express");
const pool = require("../db");
const logger = require("../logger");

const router = express.Router();

// valid values for the status and priority fields
// I am hardcoding these here so I can validate against them
const VALID_STATUSES = ["todo", "in_progress", "done"];
const VALID_PRIORITIES = ["low", "medium", "high"];

// -----------------------------------------------------------------------
// helper: check if a user can access a project
// returns the project row if they have access, or null if not
// -----------------------------------------------------------------------
async function getProjectForUser(projectId, userId) {
  const result = await pool.query(
    `SELECT DISTINCT p.id, p.owner_id
     FROM projects p
     LEFT JOIN tasks t ON t.project_id = p.id
     WHERE p.id = $1 AND (p.owner_id = $2 OR t.assignee_id = $2)`,
    [projectId, userId]
  );
  return result.rows[0] || null;
}

// -----------------------------------------------------------------------
// GET /projects/:id/tasks
// optional query params: ?status=todo  ?assignee=<uuid>
// -----------------------------------------------------------------------
router.get("/projects/:id/tasks", async (req, res) => {
  const { id } = req.params;
  const { status, assignee } = req.query;

  try {
    // first check the project exists
    const projectExists = await pool.query(
      "SELECT id, owner_id FROM projects WHERE id = $1",
      [id]
    );

    if (projectExists.rows.length === 0) {
      return res.status(404).json({ error: "not found" });
    }

    // check user has access
    const project = await getProjectForUser(id, req.user.id);

    if (!project) {
      return res.status(403).json({ error: "forbidden" });
    }

    // validate the status filter if provided
    if (status && !VALID_STATUSES.includes(status)) {
      return res.status(400).json({
        error: "validation failed",
        fields: { status: `must be one of: ${VALID_STATUSES.join(", ")}` },
      });
    }

    // build query dynamically based on which filters were provided
    // using parameterized queries to prevent SQL injection
    let query = `
      SELECT id, title, description, status, priority,
             project_id, assignee_id, due_date, created_at, updated_at
      FROM tasks
      WHERE project_id = $1
    `;
    const params = [id];
    let paramIndex = 2;

    if (status) {
      query += ` AND status = $${paramIndex}`;
      params.push(status);
      paramIndex++;
    }

    if (assignee) {
      query += ` AND assignee_id = $${paramIndex}`;
      params.push(assignee);
      paramIndex++;
    }

    query += " ORDER BY created_at DESC";

    const result = await pool.query(query, params);

    return res.status(200).json({ tasks: result.rows });
  } catch (err) {
    logger.error("Error fetching tasks", { error: err.message, projectId: id });
    return res.status(500).json({ error: "something went wrong" });
  }
});

// -----------------------------------------------------------------------
// POST /projects/:id/tasks
// -----------------------------------------------------------------------
router.post("/projects/:id/tasks", async (req, res) => {
  const { id } = req.params;
  const { title, description, priority, assignee_id, due_date } = req.body;

  // validate required fields
  const errors = {};

  if (!title || title.trim() === "") {
    errors.title = "is required";
  }

  if (priority && !VALID_PRIORITIES.includes(priority)) {
    errors.priority = `must be one of: ${VALID_PRIORITIES.join(", ")}`;
  }

  // basic date format check - just making sure it is not garbage
  if (due_date && isNaN(Date.parse(due_date))) {
    errors.due_date = "must be a valid date";
  }

  if (Object.keys(errors).length > 0) {
    return res.status(400).json({ error: "validation failed", fields: errors });
  }

  try {
    // check the project exists
    const projectExists = await pool.query(
      "SELECT id, owner_id FROM projects WHERE id = $1",
      [id]
    );

    if (projectExists.rows.length === 0) {
      return res.status(404).json({ error: "not found" });
    }

    // only the project owner can create tasks
    if (projectExists.rows[0].owner_id !== req.user.id) {
      return res.status(403).json({ error: "forbidden" });
    }

    // if an assignee_id was given, check that user actually exists
    if (assignee_id) {
      const userExists = await pool.query(
        "SELECT id FROM users WHERE id = $1",
        [assignee_id]
      );
      if (userExists.rows.length === 0) {
        return res.status(400).json({
          error: "validation failed",
          fields: { assignee_id: "user does not exist" },
        });
      }
    }

    const result = await pool.query(
      `INSERT INTO tasks (title, description, priority, project_id, assignee_id, due_date)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, title, description, status, priority, project_id, assignee_id, due_date, created_at, updated_at`,
      [
        title.trim(),
        description ? description.trim() : null,
        priority || "medium",
        id,
        assignee_id || null,
        due_date || null,
      ]
    );

    const task = result.rows[0];

    logger.info("Task created", { taskId: task.id, projectId: id });

    return res.status(201).json(task);
  } catch (err) {
    logger.error("Error creating task", { error: err.message, projectId: id });
    return res.status(500).json({ error: "something went wrong" });
  }
});

// -----------------------------------------------------------------------
// PATCH /tasks/:id
// -----------------------------------------------------------------------
router.patch("/tasks/:id", async (req, res) => {
  const { id } = req.params;
  const { title, description, status, priority, assignee_id, due_date } = req.body;

  try {
    // get the task and also get the project owner in one query
    const taskResult = await pool.query(
      `SELECT t.id, t.project_id, p.owner_id
       FROM tasks t
       JOIN projects p ON p.id = t.project_id
       WHERE t.id = $1`,
      [id]
    );

    if (taskResult.rows.length === 0) {
      return res.status(404).json({ error: "not found" });
    }

    const task = taskResult.rows[0];

    // only the project owner can update tasks
    if (task.owner_id !== req.user.id) {
      return res.status(403).json({ error: "forbidden" });
    }

    // validate the fields that were sent
    const errors = {};

    if (status !== undefined && !VALID_STATUSES.includes(status)) {
      errors.status = `must be one of: ${VALID_STATUSES.join(", ")}`;
    }

    if (priority !== undefined && !VALID_PRIORITIES.includes(priority)) {
      errors.priority = `must be one of: ${VALID_PRIORITIES.join(", ")}`;
    }

    if (title !== undefined && (!title || title.trim() === "")) {
      errors.title = "cannot be empty";
    }

    if (due_date !== undefined && due_date !== null && isNaN(Date.parse(due_date))) {
      errors.due_date = "must be a valid date";
    }

    if (Object.keys(errors).length > 0) {
      return res.status(400).json({ error: "validation failed", fields: errors });
    }

    // check if the new assignee exists
    if (assignee_id !== undefined && assignee_id !== null) {
      const userExists = await pool.query(
        "SELECT id FROM users WHERE id = $1",
        [assignee_id]
      );
      if (userExists.rows.length === 0) {
        return res.status(400).json({
          error: "validation failed",
          fields: { assignee_id: "user does not exist" },
        });
      }
    }

    // build the SET clause dynamically
    const updates = [];
    const values = [];
    let paramIndex = 1;

    if (title !== undefined) {
      updates.push(`title = $${paramIndex}`);
      values.push(title.trim());
      paramIndex++;
    }

    if (description !== undefined) {
      updates.push(`description = $${paramIndex}`);
      values.push(description ? description.trim() : null);
      paramIndex++;
    }

    if (status !== undefined) {
      updates.push(`status = $${paramIndex}`);
      values.push(status);
      paramIndex++;
    }

    if (priority !== undefined) {
      updates.push(`priority = $${paramIndex}`);
      values.push(priority);
      paramIndex++;
    }

    if (assignee_id !== undefined) {
      updates.push(`assignee_id = $${paramIndex}`);
      values.push(assignee_id);
      paramIndex++;
    }

    if (due_date !== undefined) {
      updates.push(`due_date = $${paramIndex}`);
      values.push(due_date);
      paramIndex++;
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: "no fields to update" });
    }

    // always update the updated_at timestamp
    updates.push(`updated_at = NOW()`);

    values.push(id); // the WHERE clause

    const result = await pool.query(
      `UPDATE tasks SET ${updates.join(", ")}
       WHERE id = $${paramIndex}
       RETURNING id, title, description, status, priority, project_id, assignee_id, due_date, created_at, updated_at`,
      values
    );

    return res.status(200).json(result.rows[0]);
  } catch (err) {
    logger.error("Error updating task", { error: err.message, taskId: id });
    return res.status(500).json({ error: "something went wrong" });
  }
});

// -----------------------------------------------------------------------
// DELETE /tasks/:id
// -----------------------------------------------------------------------
router.delete("/tasks/:id", async (req, res) => {
  const { id } = req.params;

  try {
    // get the task and the project owner together
    const taskResult = await pool.query(
      `SELECT t.id, t.assignee_id, p.owner_id
       FROM tasks t
       JOIN projects p ON p.id = t.project_id
       WHERE t.id = $1`,
      [id]
    );

    if (taskResult.rows.length === 0) {
      return res.status(404).json({ error: "not found" });
    }

    const task = taskResult.rows[0];

    // the spec says: project owner OR task assignee can delete
    const isOwner = task.owner_id === req.user.id;
    const isAssignee = task.assignee_id === req.user.id;

    if (!isOwner && !isAssignee) {
      return res.status(403).json({ error: "forbidden" });
    }

    await pool.query("DELETE FROM tasks WHERE id = $1", [id]);

    logger.info("Task deleted", { taskId: id, deletedBy: req.user.id });

    return res.status(204).send();
  } catch (err) {
    logger.error("Error deleting task", { error: err.message, taskId: id });
    return res.status(500).json({ error: "something went wrong" });
  }
});

module.exports = router;
