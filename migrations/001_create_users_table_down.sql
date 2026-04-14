-- Migration 001 DOWN: Drop users table
-- This undoes everything the UP migration did

DROP INDEX IF EXISTS idx_users_email;
DROP TABLE IF EXISTS users;
