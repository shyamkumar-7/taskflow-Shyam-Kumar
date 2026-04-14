-- Migration 002 DOWN: Drop projects table

DROP INDEX IF EXISTS idx_projects_owner_id;
DROP TABLE IF EXISTS projects;
