-- seed.sql
-- This creates some sample data so reviewers can log in and test the app immediately
-- The password for test@example.com is: password123
-- The bcrypt hash below was generated with cost factor 12

DELETE FROM tasks WHERE project_id IN (SELECT id FROM projects WHERE owner_id IN (SELECT id FROM users WHERE email = 'test@example.com'));
DELETE FROM projects WHERE owner_id IN (SELECT id FROM users WHERE email = 'test@example.com');
DELETE FROM users WHERE email IN ('test@example.com', 'jane@example.com');

-- created the main test user
-- password: password123
INSERT INTO users (id, name, email, password, created_at)
VALUES (
  '11111111-1111-1111-1111-111111111111',
  'Test User',
  'test@example.com',
  '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewY8pN3aT0o7R/Fy',
  NOW()
);

-- created a second user to test task assignment
-- password: password123
INSERT INTO users (id, name, email, password, created_at)
VALUES (
  '22222222-2222-2222-2222-222222222222',
  'Jane Doe',
  'jane@example.com',
  '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TtxMQJqhN8/LewY8pN3aT0o7R/Fy',
  NOW()
);

-- created a sample project owned by the test user
INSERT INTO projects (id, name, description, owner_id, created_at)
VALUES (
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  'Website Redesign',
  'Q2 project to redesign the marketing website',
  '11111111-1111-1111-1111-111111111111',
  NOW()
);

-- created 3 tasks with different statuses
INSERT INTO tasks (id, title, description, status, priority, project_id, assignee_id, due_date, created_at, updated_at)
VALUES (
  'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
  'Design new homepage mockup',
  'Create wireframes in Figma for the new homepage layout',
  'done',
  'high',
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  '11111111-1111-1111-1111-111111111111',
  '2026-04-10',
  NOW(),
  NOW()
);

INSERT INTO tasks (id, title, description, status, priority, project_id, assignee_id, due_date, created_at, updated_at)
VALUES (
  'cccccccc-cccc-cccc-cccc-cccccccccccc',
  'Implement responsive navigation',
  'Build the new nav component using the approved Figma designs',
  'in_progress',
  'high',
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  '22222222-2222-2222-2222-222222222222',
  '2026-04-20',
  NOW(),
  NOW()
);

INSERT INTO tasks (id, title, description, status, priority, project_id, assignee_id, due_date, created_at, updated_at)
VALUES (
  'dddddddd-dddd-dddd-dddd-dddddddddddd',
  'Write copy for About page',
  'Draft new content for the about us section',
  'todo',
  'low',
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  NULL,
  '2026-04-30',
  NOW(),
  NOW()
);
