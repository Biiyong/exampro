-- ====================================================================
-- CBT 46 - SMK NEGERI 46 JAKARTA
-- DATABASE MIGRATION: 000003_schedules_and_sessions.up.sql
-- Exam Schedules, Sessions, Student Attempts, Answers, and Anti-cheat Violations
-- ====================================================================

-- 1. ENUMS FOR SCHEDULES & ATTEMPTS
DO $$ BEGIN
    CREATE TYPE schedule_status AS ENUM ('scheduled', 'active', 'closed', 'archived');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE attempt_status AS ENUM ('in_progress', 'submitted', 'timed_out', 'force_submitted');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- 2. EXAM SCHEDULES TABLE
CREATE TABLE IF NOT EXISTS exam_schedules (
    id VARCHAR(64) PRIMARY KEY,
    exam_id VARCHAR(64) NOT NULL REFERENCES exams(id) ON DELETE RESTRICT,
    exam_title VARCHAR(200) NOT NULL,
    subject_name VARCHAR(150) NOT NULL,
    session_name VARCHAR(150) NOT NULL,
    target_classes TEXT[] NOT NULL DEFAULT '{"XII RPL 1"}',
    assigned_student_ids TEXT[] NOT NULL DEFAULT '{}',
    start_time TIMESTAMP WITH TIME ZONE NOT NULL,
    end_time TIMESTAMP WITH TIME ZONE NOT NULL,
    duration_minutes INT NOT NULL DEFAULT 90 CHECK (duration_minutes > 0),
    token VARCHAR(32) NOT NULL DEFAULT 'SMK46A',
    require_token BOOLEAN NOT NULL DEFAULT FALSE,
    status schedule_status NOT NULL DEFAULT 'scheduled',
    proctor_name VARCHAR(150) NOT NULL,
    proctor_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at TIMESTAMP WITH TIME ZONE DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS idx_schedules_exam ON exam_schedules(exam_id);
CREATE INDEX IF NOT EXISTS idx_schedules_proctor ON exam_schedules(proctor_id);
CREATE INDEX IF NOT EXISTS idx_schedules_status ON exam_schedules(status);
CREATE INDEX IF NOT EXISTS idx_schedules_time ON exam_schedules(start_time, end_time);

-- 3. STUDENT EXAM ATTEMPTS TABLE
CREATE TABLE IF NOT EXISTS student_exam_attempts (
    id VARCHAR(64) PRIMARY KEY,
    schedule_id VARCHAR(64) NOT NULL REFERENCES exam_schedules(id) ON DELETE RESTRICT,
    exam_id VARCHAR(64) NOT NULL REFERENCES exams(id) ON DELETE RESTRICT,
    exam_title VARCHAR(200) NOT NULL,
    student_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    student_name VARCHAR(150) NOT NULL,
    student_school_id VARCHAR(64) NOT NULL,
    student_class VARCHAR(64) NOT NULL,
    started_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    submitted_at TIMESTAMP WITH TIME ZONE DEFAULT NULL,
    status attempt_status NOT NULL DEFAULT 'in_progress',
    answers_json JSONB NOT NULL DEFAULT '{}',
    question_order TEXT[] NOT NULL DEFAULT '{}',
    violations_count INT NOT NULL DEFAULT 0,
    total_score NUMERIC(7, 2) DEFAULT NULL,
    max_score NUMERIC(7, 2) DEFAULT NULL,
    percentage NUMERIC(5, 2) DEFAULT NULL,
    is_passed BOOLEAN DEFAULT NULL,
    client_ip VARCHAR(64) NOT NULL DEFAULT '127.0.0.1',
    user_agent TEXT DEFAULT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT uq_student_schedule_attempt UNIQUE (schedule_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_attempts_schedule ON student_exam_attempts(schedule_id);
CREATE INDEX IF NOT EXISTS idx_attempts_student ON student_exam_attempts(student_id);
CREATE INDEX IF NOT EXISTS idx_attempts_status ON student_exam_attempts(status);
CREATE INDEX IF NOT EXISTS idx_attempts_expires ON student_exam_attempts(expires_at);

-- 4. ATTEMPT VIOLATION AUDIT LOG
CREATE TABLE IF NOT EXISTS exam_attempt_violations (
    id VARCHAR(64) PRIMARY KEY,
    attempt_id VARCHAR(64) NOT NULL REFERENCES student_exam_attempts(id) ON DELETE CASCADE,
    student_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    violation_type VARCHAR(64) NOT NULL, -- 'tab_switch', 'exit_fullscreen', 'window_blur'
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_violations_attempt ON exam_attempt_violations(attempt_id);
