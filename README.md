# TaskFlow Backend

A REST API for a task management system. Users can register, log in, create projects, and manage tasks inside those projects.

---

## 1. Overview

**What it does:**
- Users can register and log in with email/password
- Logged in users can create projects and add tasks to them
- Tasks can be assigned to other users, and have a status (todo / in_progress / done) and priority (low / medium / high)
- All endpoints are protected with JWT tokens

**Tech stack:**
- **Runtime:** Node.js (v20)
- **Framework:** Express.js
- **Database:** PostgreSQL 16
- **Auth:** JWT (jsonwebtoken) + bcrypt for password hashing
- **Logging:** Winston (structured JSON logs)
- **Testing:** Jest + Supertest
- **Containerisation:** Docker + Docker Compose

---

## 2. Architecture Decisions

**Why Node.js instead of Go?**
The assignment says Go is preferred but allows other languages. I chose Node.js because I know it well enough to build something complete and correct within the time limit. A half-working Go project is worse than a working Node.js project.

**Why Express and not NestJS or Fastify?**
Express is simple and explicit. For a small API like this, a framework with more structure (NestJS) would add boilerplate without benefit. I can see every route and middleware in a few files.

**Why a custom migration runner instead of a library like knex or node-pg-migrate?**
The migration runner in `src/migrate.js` is about 80 lines. I could have pulled in a library but for 3 migration files, the custom runner is simpler to understand and has no extra dependency. It does what we need: runs `.sql` files in order, tracks what has been applied, supports rollbacks.

**Why raw SQL instead of an ORM?**
The schema is simple and the queries are not complex. Using raw SQL with `pg` means I can see exactly what is happening in the database. ORMs are great for large projects but they can hide what queries are actually running.

**What I left out:**
- Pagination on list endpoints - the spec marks this as a bonus and I ran out of time
- The stats endpoint `GET /projects/:id/stats` - also a bonus
- Rate limiting on the auth endpoints - important in production but out of scope here
- HTTPS - handled by a load balancer in production, not the app itself

**Security decisions:**
- JWT secret is in `.env` and never hardcoded
- Passwords are hashed with bcrypt at cost factor 12
- Login errors say "invalid credentials" not "user not found" - so attackers cannot check which emails are registered
- SQL queries use parameterized values (`$1`, `$2`) to prevent SQL injection
- The Docker container runs as the `node` user, not root

---

## 3. Running Locally

You need Docker Desktop installed. That is the only requirement.

```bash
# 1. clone the repo
git clone https://github.com/your-name/taskflow-backend
cd taskflow-backend

# 2. create the .env file from the example
cp .env.example .env

# 3. start everything
docker compose up
```

The API will be available at `http://localhost:8080`

On first start, Docker will:
1. Pull the PostgreSQL image
2. Build the Node.js image
3. Start the database
4. Run migrations automatically
5. Load seed data
6. Start the API server

---

## 4. Running Migrations

Migrations run automatically when the container starts (see the `command` in `docker-compose.yml`).

To run them manually (outside Docker):

```bash
# make sure your .env file is configured first

# apply all pending migrations
npm run migrate:up

# roll back the last migration
npm run migrate:down
```

To load seed data manually:

```bash
npm run seed
```

---

## 5. Test Credentials

After running `docker compose up`, you can log in immediately with:

```
Email:    test@example.com
Password: password123
```

A second test account:

```
Email:    jane@example.com
Password: password123
```

---

## 6. API Reference

**Base URL:** `http://localhost:8080`

All endpoints except `/auth/register` and `/auth/login` require the header:
```
Authorization: Bearer <your_token>
```

### Auth

#### POST /auth/register
```json
// Request
{ "name": "Jane Doe", "email": "jane@example.com", "password": "password123" }

// Response 201
{
  "token": "eyJhbGci...",
  "user": { "id": "uuid", "name": "Jane Doe", "email": "jane@example.com", "created_at": "..." }
}
```

#### POST /auth/login
```json
// Request
{ "email": "jane@example.com", "password": "password123" }

// Response 200
{
  "token": "eyJhbGci...",
  "user": { "id": "uuid", "name": "Jane Doe", "email": "jane@example.com" }
}
```

### Projects

#### GET /projects
Returns projects where the logged-in user is the owner OR has a task assigned to them.
```json
// Response 200
{
  "projects": [
    { "id": "uuid", "name": "Website Redesign", "description": "Q2 project", "owner_id": "uuid", "created_at": "..." }
  ]
}
```

#### POST /projects
```json
// Request
{ "name": "New Project", "description": "Optional" }

// Response 201
{ "id": "uuid", "name": "New Project", "description": "Optional", "owner_id": "uuid", "created_at": "..." }
```

#### GET /projects/:id
Returns the project with all its tasks.
```json
// Response 200
{
  "id": "uuid", "name": "Website Redesign",
  "tasks": [
    { "id": "uuid", "title": "Design homepage", "status": "todo", "priority": "high", ... }
  ]
}
```

#### PATCH /projects/:id
Owner only. All fields optional.
```json
// Request
{ "name": "New name", "description": "New description" }
// Response 200 — updated project object
```

#### DELETE /projects/:id
Owner only. Also deletes all tasks in the project.
```
Response 204 No Content
```

### Tasks

#### GET /projects/:id/tasks
Supports optional filters: `?status=todo` and `?assignee=<uuid>`
```json
// Response 200
{ "tasks": [ ... ] }
```

#### POST /projects/:id/tasks
```json
// Request
{
  "title": "Design homepage",
  "description": "...",
  "priority": "high",
  "assignee_id": "uuid",
  "due_date": "2026-04-15"
}
// Response 201 — created task object
```

#### PATCH /tasks/:id
All fields optional.
```json
// Request
{ "title": "Updated title", "status": "in_progress", "priority": "low" }
// Response 200 — updated task object
```

#### DELETE /tasks/:id
Project owner or task assignee can delete.
```
Response 204 No Content
```

### Error responses
```json
// 400 Validation error
{ "error": "validation failed", "fields": { "email": "is required" } }

// 401 Unauthenticated
{ "error": "unauthorized" }

// 403 Forbidden (authenticated but not allowed)
{ "error": "forbidden" }

// 404 Not found
{ "error": "not found" }
```

**A Postman collection is included at `postman/taskflow.postman_collection.json`** — import it into Postman and run the Register request first to automatically save your token.

---

## 7. Running Tests

Tests require a separate test database. Update `.env.test` if needed (default: `taskflow_test`), then:

```bash
# install dependencies
npm install

# create the test database and run migrations
DB_NAME=taskflow_test npm run migrate:up

# run tests
npm test
```

---

## 8. What I Would Do With More Time

**Things I know are missing or rough:**

- **Pagination** — the `GET /projects` and `GET /projects/:id/tasks` endpoints return everything. For a real product with many tasks this would be slow. I would add `?page=1&limit=20` with a total count in the response.

- **Input sanitisation** — right now I do `.trim()` on string inputs but I do not strip HTML or other potentially dangerous characters. This matters more for a frontend-rendered app but it is good practice anyway.

- **Rate limiting on auth endpoints** — without rate limiting, anyone can try thousands of passwords against a known email. In production I would add express-rate-limit or handle this at the gateway level.

- **Refresh tokens** — the JWT expires in 24 hours and there is no way to get a new one without logging in again. A refresh token flow would fix this.

- **More tests** — I wrote tests for auth and tasks but not for projects. The project routes follow the same patterns so the coverage would be quick to add.

- **Better error messages** — the 500 error just says "something went wrong". In a real app I would give the error an ID so you can find it in the logs.

- **The stats endpoint** (`GET /projects/:id/stats`) — I skipped this because it was marked as a bonus and I was close to the time limit.

- **Stricter UUID validation** — if you pass a non-UUID string as `:id`, PostgreSQL throws an error which I catch and return as 500. I should validate the UUID format first and return 400.
