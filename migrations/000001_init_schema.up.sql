-- ====================================================================
-- CBT 46 - SMK NEGERI 46 JAKARTA
-- DATABASE MIGRATION: 000001_init_schema.up.sql
-- PostgreSQL Schema for Authentication, RBAC, Users, and Audit Logs
-- ====================================================================

-- Enable UUID extension if supported
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. ROLES TABLE (ENUM-like or Lookup)
CREATE TYPE user_role AS ENUM ('admin', 'teacher', 'student');
CREATE TYPE user_status AS ENUM ('active', 'inactive');

-- 2. USERS TABLE
CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(64) PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    email VARCHAR(100) NOT NULL UNIQUE,
    full_name VARCHAR(150) NOT NULL,
    role user_role NOT NULL DEFAULT 'student',
    status user_status NOT NULL DEFAULT 'active',
    school_id VARCHAR(50), -- NIP / NISN / No Peserta
    password_hash VARCHAR(255) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at TIMESTAMP WITH TIME ZONE DEFAULT NULL,
    last_login_at TIMESTAMP WITH TIME ZONE DEFAULT NULL
);

-- Indexing for fast search and unique checks
CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_status ON users(status);
CREATE INDEX IF NOT EXISTS idx_users_school_id ON users(school_id);
CREATE INDEX IF NOT EXISTS idx_users_deleted_at ON users(deleted_at);

-- 3. REFRESH TOKENS TABLE
CREATE TABLE IF NOT EXISTS refresh_tokens (
    id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token TEXT NOT NULL UNIQUE,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    revoked BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    user_agent TEXT,
    ip_address VARCHAR(45)
);

CREATE INDEX IF NOT EXISTS idx_refresh_tokens_token ON refresh_tokens(token);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user_id ON refresh_tokens(user_id);

-- 4. AUDIT LOGS TABLE
CREATE TABLE IF NOT EXISTS audit_logs (
    id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
    username VARCHAR(50) NOT NULL,
    action VARCHAR(50) NOT NULL,
    resource VARCHAR(50) NOT NULL,
    resource_id VARCHAR(64),
    details TEXT NOT NULL,
    ip_address VARCHAR(45) NOT NULL,
    user_agent TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id ON audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC);

-- 5. EXAM SESSIONS TABLE (Integrity check for soft deletion)
CREATE TABLE IF NOT EXISTS exam_sessions (
    id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    exam_id VARCHAR(64) NOT NULL,
    exam_title VARCHAR(255) NOT NULL,
    score NUMERIC(5, 2),
    submitted_at TIMESTAMP WITH TIME ZONE,
    status VARCHAR(20) NOT NULL DEFAULT 'completed',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_exam_sessions_user_id ON exam_sessions(user_id);

-- SEED INITIAL ADMINISTRATOR (Bootstrap)
-- Password bcrypt for 'AdminSMK46!2026'
INSERT INTO users (id, username, email, full_name, role, status, school_id, password_hash)
VALUES (
    'usr_admin_001',
    'admin',
    'admin@smkn46jkt.sch.id',
    'Administrator CBT SMKN 46',
    'admin',
    'active',
    'ADM-46001',
    '$2a$10$wTfZmN0z59Q8Z48aW8o6qu00sX/Zz99f9JpQ3gR7F48zK1J1C3gC6'
) ON CONFLICT (username) DO NOTHING;

-- SEED SAMPLE GURU
INSERT INTO users (id, username, email, full_name, role, status, school_id, password_hash)
VALUES (
    'usr_teach_001',
    'guru.budi',
    'budi.santoso@smkn46jkt.sch.id',
    'Budi Santoso, M.Kom.',
    'teacher',
    'active',
    '198205122008011009',
    '$2a$10$wTfZmN0z59Q8Z48aW8o6qu00sX/Zz99f9JpQ3gR7F48zK1J1C3gC6'
) ON CONFLICT (username) DO NOTHING;

-- SEED SAMPLE SISWA
INSERT INTO users (id, username, email, full_name, role, status, school_id, password_hash)
VALUES (
    'usr_stud_001',
    'siswa.ahmad',
    'ahmad.fauzi@smkn46jkt.sch.id',
    'Ahmad Fauzi (XII RPL 1)',
    'student',
    'active',
    '0081928374',
    '$2a$10$wTfZmN0z59Q8Z48aW8o6qu00sX/Zz99f9JpQ3gR7F48zK1J1C3gC6'
) ON CONFLICT (username) DO NOTHING;
