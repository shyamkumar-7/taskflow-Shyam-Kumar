-- Migration 001 UP: Create users table
-- This is the first table we need because projects and tasks both reference users

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TABLE users (
    id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name        VARCHAR(255) NOT NULL,
    email       VARCHAR(255) UNIQUE NOT NULL,
    password    VARCHAR(255) NOT NULL,  -- will store bcrypt hash
    created_at  TIMESTAMP NOT NULL DEFAULT NOW()
);

-- index on email because we look up users by email when they log in
CREATE INDEX idx_users_email ON users(email);
