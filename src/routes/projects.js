// projects.js - all project-related routes
//
// GET    /projects          -> list projects the current user owns or has tasks in
// POST   /projects          -> create a new project
// GET    /projects/:id      -> get one project with its tasks
// PATCH  /projects/:id      -> update name/description (owner only)
// DELETE /projects/:id      -> delete project and all its tasks (owner only)

const express = require("express");
const pool = require("../db");
const logger = require("../logger");

const router = express.Router();

// -----------------------------------------------------------------------
// GET /projects
// -----------------------------------------------------------------------
router.get("/", async (req, res) => {
  try {
    // we want projects where the user is either the owner
    // OR has at least one task assigned to them in that project
    const result = await pool.query(
      `SELECT DISTINCT p.id, p.name, p.description, p.owner_id, p.created_at
       FROM projects p
       LEFT JOIN tasks t ON t.project_id = p.id
       WHERE p.owner_id = $1
          OR t.assignee_id = $1
       ORDER BY p.created_at DESC`,
      [req.user.id]
    );

    return res.status(200).json({ projects: result.rows });
  } catch (err) {
    logger.error("Error fetching projects", { error: err.message });
    return res.status(500).json({ error: "something went wrong" });
  }
});

// -----------------------------------------------------------------------
// POST /projects
// -----------------------------------------------------------------------
router.post("/", async (req, res) => {
  const { name, description } = req.body;

  // validate required fields
  const errors = {};

  if (!name || name.trim() === "") {
    errors.name = "is required";
  }

  if (Object.keys(errors).length > 0) {
    return res.status(400).json({ error: "validation failed", fields: errors });
  }

  try {
    const result = await pool.query(
      `INSERT INTO projects (name, description, owner_id)
       VALUES ($1, $2, $3)
       RETURNING id, name, description, owner_id, created_at`,
      [name.trim(), description ? description.trim() : null, req.user.id]
    );

    const project = result.rows[0];

    logger.info("Project created", { projectId: project.id, ownerId: req.user.id });

    return res.status(201).json(project);
  } catch (err) {
    logger.error("Error creating project", { error: err.message });
    return res.status(500).json({ error: "something went wrong" });
  }
});

// -----------------------------------------------------------------------
// GET /projects/:id
// -----------------------------------------------------------------------
router.get("/:id", async (req, res) => {
  const { id } = req.params;

  try {
    // get the project itself
    const projectResult = await pool.query(
      "SELECT id, name, description, owner_id, created_at FROM projects WHERE id = $1",
      [id]
    );

    if (projectResult.rows.length === 0) {
      return res.status(404).json({ error: "not found" });
    }

    const project = projectResult.rows[0];

    // check that the user has access to this project
    // they need to be the owner OR have a task assigned to them
    const accessCheck = await pool.query(
      `SELECT 1 FROM projects p
       LEFT JOIN tasks t ON t.project_id = p.id
       WHERE p.id = $1 AND (p.owner_id = $2 OR t.assignee_id = $2)
       LIMIT 1`,
      [id, req.user.id]
    );

    if (accessCheck.rows.length === 0) {
      return res.status(403).json({ error: "forbidden" });
    }

    // get all tasks for this project
    const tasksResult = await pool.query(
      `SELECT id, title, description, status, priority, project_id,
              assignee_id, due_date, created_at, updated_at
       FROM tasks
       WHERE project_id = $1
       ORDER BY created_at DESC`,
      [id]
    );

    return res.status(200).json({
      ...project,
      tasks: tasksResult.rows,
    });
  } catch (err) {
    logger.error("Error fetching project", { error: err.message, projectId: id });
    return res.status(500).json({ error: "something went wrong" });
  }
});

// -----------------------------------------------------------------------
// PATCH /projects/:id
// -----------------------------------------------------------------------
router.patch("/:id", async (req, res) => {
  const { id } = req.params;
  const { name, description } = req.body;

  try {
    // first check the project exists
    const projectResult = await pool.query(
      "SELECT id, owner_id FROM projects WHERE id = $1",
      [id]
    );

    if (projectResult.rows.length === 0) {
      return res.status(404).json({ error: "not found" });
    }

    const project = projectResult.rows[0];

    // only the owner can update project details
    if (project.owner_id !== req.user.id) {
      return res.status(403).json({ error: "forbidden" });
    }

    // build the update - only change fields that were actually sent
    // if they only sent "name" we should not wipe out the description
    const updates = [];
    const values = [];
    let paramCount = 1;

    if (name !== undefined) {
      if (!name || name.trim() === "") {
        return res.status(400).json({
          error: "validation failed",
          fields: { name: "cannot be empty" },
        });
      }
      updates.push(`name = $${paramCount}`);
      values.push(name.trim());
      paramCount++;
    }

    if (description !== undefined) {
      updates.push(`description = $${paramCount}`);
      values.push(description ? description.trim() : null);
      paramCount++;
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: "no fields to update" });
    }

    values.push(id); // the WHERE id = $N

    const result = await pool.query(
      `UPDATE projects SET ${updates.join(", ")}
       WHERE id = $${paramCount}
       RETURNING id, name, description, owner_id, created_at`,
      values
    );

    return res.status(200).json(result.rows[0]);
  } catch (err) {
    logger.error("Error updating project", { error: err.message, projectId: id });
    return res.status(500).json({ error: "something went wrong" });
  }
});

// -----------------------------------------------------------------------
// DELETE /projects/:id
// -----------------------------------------------------------------------
router.delete("/:id", async (req, res) => {
  const { id } = req.params;

  try {
    const projectResult = await pool.query(
      "SELECT id, owner_id FROM projects WHERE id = $1",
      [id]
    );

    if (projectResult.rows.length === 0) {
      return res.status(404).json({ error: "not found" });
    }

    const project = projectResult.rows[0];

    // only the owner can delete the project
    if (project.owner_id !== req.user.id) {
      return res.status(403).json({ error: "forbidden" });
    }

    // deleting the project also deletes all its tasks
    // because we set ON DELETE CASCADE in the migration
    await pool.query("DELETE FROM projects WHERE id = $1", [id]);

    logger.info("Project deleted", { projectId: id, deletedBy: req.user.id });

    return res.status(204).send();
  } catch (err) {
    logger.error("Error deleting project", { error: err.message, projectId: id });
    return res.status(500).json({ error: "something went wrong" });
  }
});

module.exports = router;
