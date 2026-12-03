-- ====================================================================
-- CBT 46 - SMK NEGERI 46 JAKARTA
-- DATABASE MIGRATION: 000004_grading_and_results.up.sql
-- Tahap 4: Penilaian Otomatis, Hasil Ujian, Koreksi Esai, Publikasi & Audit Log Nilai
-- ====================================================================

-- 1. ENUMS FOR GRADING STATUS
DO $$ BEGIN
    CREATE TYPE grading_status AS ENUM (
        'not_graded',
        'grading_in_progress',
        'waiting_essay_grading',
        'ready_to_publish',
        'published'
    );
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE essay_grading_status AS ENUM (
        'pending',
        'draft',
        'graded'
    );
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- 2. EXAM RESULTS TABLE
CREATE TABLE IF NOT EXISTS exam_results (
    id VARCHAR(64) PRIMARY KEY,
    attempt_id VARCHAR(64) NOT NULL REFERENCES student_exam_attempts(id) ON DELETE CASCADE,
    schedule_id VARCHAR(64) NOT NULL REFERENCES exam_schedules(id) ON DELETE RESTRICT,
    exam_id VARCHAR(64) NOT NULL REFERENCES exams(id) ON DELETE RESTRICT,
    student_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    student_name VARCHAR(150) NOT NULL,
    student_school_id VARCHAR(64) NOT NULL,
    student_class VARCHAR(64) NOT NULL,
    subject_name VARCHAR(150) NOT NULL,
    exam_title VARCHAR(200) NOT NULL,
    session_name VARCHAR(150) NOT NULL,
    started_at TIMESTAMP WITH TIME ZONE NOT NULL,
    submitted_at TIMESTAMP WITH TIME ZONE NOT NULL,
    total_points_earned NUMERIC(7, 2) NOT NULL DEFAULT 0.00,
    total_points_max NUMERIC(7, 2) NOT NULL DEFAULT 0.00,
    final_score NUMERIC(5, 2) DEFAULT NULL, -- Null if waiting_essay_grading
    percentage NUMERIC(5, 2) DEFAULT NULL,
    is_passed BOOLEAN DEFAULT NULL,
    passing_score NUMERIC(5, 2) NOT NULL DEFAULT 75.00,
    grading_status grading_status NOT NULL DEFAULT 'grading_in_progress',
    is_published BOOLEAN NOT NULL DEFAULT FALSE,
    published_at TIMESTAMP WITH TIME ZONE DEFAULT NULL,
    published_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
    has_essay BOOLEAN NOT NULL DEFAULT FALSE,
    unreviewed_essay_count INT NOT NULL DEFAULT 0,
    correct_count INT NOT NULL DEFAULT 0,
    wrong_count INT NOT NULL DEFAULT 0,
    empty_count INT NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT uq_attempt_result UNIQUE (attempt_id)
);

CREATE INDEX IF NOT EXISTS idx_results_schedule ON exam_results(schedule_id);
CREATE INDEX IF NOT EXISTS idx_results_exam ON exam_results(exam_id);
CREATE INDEX IF NOT EXISTS idx_results_student ON exam_results(student_id);
CREATE INDEX IF NOT EXISTS idx_results_class ON exam_results(student_class);
CREATE INDEX IF NOT EXISTS idx_results_status ON exam_results(grading_status);
CREATE INDEX IF NOT EXISTS idx_results_published ON exam_results(is_published);

-- 3. QUESTION SCORES TABLE (Score breakdown per question)
CREATE TABLE IF NOT EXISTS question_scores (
    id VARCHAR(64) PRIMARY KEY,
    exam_result_id VARCHAR(64) NOT NULL REFERENCES exam_results(id) ON DELETE CASCADE,
    attempt_id VARCHAR(64) NOT NULL REFERENCES student_exam_attempts(id) ON DELETE CASCADE,
    question_id VARCHAR(64) NOT NULL,
    question_number INT NOT NULL,
    question_text TEXT NOT NULL,
    question_type question_type NOT NULL,
    weight NUMERIC(7, 2) NOT NULL DEFAULT 10.00,
    points_earned NUMERIC(7, 2) NOT NULL DEFAULT 0.00,
    is_correct BOOLEAN DEFAULT NULL,
    selected_option_ids TEXT[] NOT NULL DEFAULT '{}',
    essay_answer TEXT NOT NULL DEFAULT '',
    correct_option_ids TEXT[] DEFAULT NULL,
    scoring_method VARCHAR(64) NOT NULL DEFAULT 'exact',
    is_manually_graded BOOLEAN NOT NULL DEFAULT FALSE,
    teacher_notes TEXT DEFAULT NULL,
    graded_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
    graded_at TIMESTAMP WITH TIME ZONE DEFAULT NULL,
    CONSTRAINT uq_result_question UNIQUE (exam_result_id, question_id)
);

CREATE INDEX IF NOT EXISTS idx_qscores_result ON question_scores(exam_result_id);
CREATE INDEX IF NOT EXISTS idx_qscores_question ON question_scores(question_id);

-- 4. ESSAY GRADES TABLE (Dedicated essay correction queue)
CREATE TABLE IF NOT EXISTS essay_grades (
    id VARCHAR(64) PRIMARY KEY,
    exam_result_id VARCHAR(64) NOT NULL REFERENCES exam_results(id) ON DELETE CASCADE,
    attempt_id VARCHAR(64) NOT NULL REFERENCES student_exam_attempts(id) ON DELETE CASCADE,
    question_id VARCHAR(64) NOT NULL,
    student_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    student_name VARCHAR(150) NOT NULL,
    student_school_id VARCHAR(64) NOT NULL,
    student_class VARCHAR(64) NOT NULL,
    exam_id VARCHAR(64) NOT NULL REFERENCES exams(id) ON DELETE RESTRICT,
    exam_title VARCHAR(200) NOT NULL,
    subject_name VARCHAR(150) NOT NULL,
    question_number INT NOT NULL,
    question_text TEXT NOT NULL,
    student_answer TEXT NOT NULL DEFAULT '',
    max_score NUMERIC(7, 2) NOT NULL DEFAULT 10.00,
    score_given NUMERIC(7, 2) DEFAULT NULL CHECK (score_given IS NULL OR (score_given >= 0 AND score_given <= max_score)),
    feedback TEXT NOT NULL DEFAULT '',
    status essay_grading_status NOT NULL DEFAULT 'pending',
    graded_by VARCHAR(64) REFERENCES users(id) ON DELETE SET NULL,
    graded_by_name VARCHAR(150) DEFAULT NULL,
    graded_at TIMESTAMP WITH TIME ZONE DEFAULT NULL,
    rubric TEXT DEFAULT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT uq_attempt_essay_question UNIQUE (attempt_id, question_id)
);

CREATE INDEX IF NOT EXISTS idx_essay_exam ON essay_grades(exam_id);
CREATE INDEX IF NOT EXISTS idx_essay_student ON essay_grades(student_id);
CREATE INDEX IF NOT EXISTS idx_essay_status ON essay_grades(status);
CREATE INDEX IF NOT EXISTS idx_essay_teacher ON essay_grades(graded_by);

-- 5. GRADE PUBLICATIONS TABLE
CREATE TABLE IF NOT EXISTS grade_publications (
    id VARCHAR(64) PRIMARY KEY,
    exam_id VARCHAR(64) NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
    schedule_id VARCHAR(64) NOT NULL REFERENCES exam_schedules(id) ON DELETE CASCADE,
    exam_result_id VARCHAR(64) REFERENCES exam_results(id) ON DELETE CASCADE,
    published_by VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    published_by_name VARCHAR(150) NOT NULL,
    published_role VARCHAR(32) NOT NULL,
    published_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'published',
    notes TEXT DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS idx_pub_exam ON grade_publications(exam_id);
CREATE INDEX IF NOT EXISTS idx_pub_schedule ON grade_publications(schedule_id);

-- 6. GRADE CHANGE LOGS TABLE (Audit log for grade revisions and adjustments)
CREATE TABLE IF NOT EXISTS grade_change_logs (
    id VARCHAR(64) PRIMARY KEY,
    exam_result_id VARCHAR(64) NOT NULL REFERENCES exam_results(id) ON DELETE CASCADE,
    attempt_id VARCHAR(64) NOT NULL REFERENCES student_exam_attempts(id) ON DELETE CASCADE,
    student_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    student_name VARCHAR(150) NOT NULL,
    exam_id VARCHAR(64) NOT NULL REFERENCES exams(id) ON DELETE RESTRICT,
    exam_title VARCHAR(200) NOT NULL,
    previous_score NUMERIC(5, 2) DEFAULT NULL,
    new_score NUMERIC(5, 2) NOT NULL,
    reason TEXT NOT NULL,
    changed_by VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    changed_by_name VARCHAR(150) NOT NULL,
    changed_by_role VARCHAR(32) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_changelog_result ON grade_change_logs(exam_result_id);
CREATE INDEX IF NOT EXISTS idx_changelog_exam ON grade_change_logs(exam_id);
CREATE INDEX IF NOT EXISTS idx_changelog_user ON grade_change_logs(changed_by);
