-- Migration 003 UP: Create tasks table
-- Tasks belong to a project and can optionally be assigned to a user

CREATE TYPE task_status AS ENUM ('todo', 'in_progress', 'done');
CREATE TYPE task_priority AS ENUM ('low', 'medium', 'high');

CREATE TABLE tasks (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    title       VARCHAR(255) NOT NULL,
    description TEXT,
    status      task_status NOT NULL DEFAULT 'todo',
    priority    task_priority NOT NULL DEFAULT 'medium',
    project_id  UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    assignee_id UUID REFERENCES users(id) ON DELETE SET NULL,
    due_date    DATE,
    created_at  TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMP NOT NULL DEFAULT NOW()
);

-- index so we can quickly find all tasks in a project (used on almost every query)
CREATE INDEX idx_tasks_project_id ON tasks(project_id);

-- index for filtering tasks by assignee
CREATE INDEX idx_tasks_assignee_id ON tasks(assignee_id);

-- index for filtering tasks by status (common filter in the UI)
CREATE INDEX idx_tasks_status ON tasks(status);
