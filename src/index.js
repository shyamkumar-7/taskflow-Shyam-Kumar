// index.js
// This is the entry point of the application
// It creates the Express app, registers all routes, and starts the server

require("dotenv").config(); // load .env file first, before anything else

const express = require("express");
const logger = require("./logger");
const authMiddleware = require("./middleware/authMiddleware");

// import all route files
const authRoutes = require("./routes/auth");
const projectRoutes = require("./routes/projects");
const taskRoutes = require("./routes/tasks");

const app = express();

// parse incoming JSON request bodies
app.use(express.json());

// simple request logger - logs every incoming request
app.use((req, res, next) => {
  logger.info("Incoming request", {
    method: req.method,
    path: req.path,
  });
  next();
});

// auth routes - no token needed for these
app.use("/auth", authRoutes);

// all other routes need a valid JWT token
// authMiddleware checks the Authorization header
app.use("/projects", authMiddleware, projectRoutes);

// tasks are split across two url patterns:
//   /projects/:id/tasks  (listing + creating)
//   /tasks/:id           (updating + deleting)
// so we attach them at "/" but the route handlers use the full paths
app.use("/", authMiddleware, taskRoutes);

// 404 handler - if no route matched, return a clean error
app.use((req, res) => {
  return res.status(404).json({ error: "not found" });
});

// global error handler - catches any unhandled errors thrown in routes
// Express passes errors here when a route calls next(err)
app.use((err, req, res, next) => {
  logger.error("Unhandled error", { error: err.message, stack: err.stack });
  return res.status(500).json({ error: "something went wrong" });
});

const PORT = process.env.PORT || 8080;

const server = app.listen(PORT, () => {
  logger.info(`Server started on port ${PORT}`);
});

function shutdown(signal) {
  logger.info(`Received ${signal}, shutting down gracefully...`);

  server.close(() => {
    logger.info("HTTP server closed");
    // the database pool will close naturally when the process exits
    process.exit(0);
  });

  // if server has not closed in 10 seconds, force exit
  setTimeout(() => {
    logger.warn("Forced shutdown after timeout");
    process.exit(1);
  }, 10000);
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));

module.exports = app; // export for tests
