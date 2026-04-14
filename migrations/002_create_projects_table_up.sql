-- Migration 002 UP: Create projects table
-- Each project belongs to one user (the owner)

CREATE TABLE projects (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name        VARCHAR(255) NOT NULL,
    description TEXT,
    owner_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at  TIMESTAMP NOT NULL DEFAULT NOW()
);

-- index so we can quickly find all projects owned by a user
CREATE INDEX idx_projects_owner_id ON projects(owner_id);
