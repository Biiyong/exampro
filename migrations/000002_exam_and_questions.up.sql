-- ====================================================================
-- CBT 46 - SMK NEGERI 46 JAKARTA
-- DATABASE MIGRATION: 000002_exam_and_questions.up.sql
-- Question Banks, Questions, Options, Answer Keys, Exams, Snapshots
-- ====================================================================

-- 1. ENUMS FOR QUESTIONS & EXAMS
DO $$ BEGIN
    CREATE TYPE question_type AS ENUM ('single_choice', 'multiple_choice', 'true_false', 'essay');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE question_difficulty AS ENUM ('easy', 'medium', 'hard');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE question_status AS ENUM ('draft', 'active', 'archived');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE exam_status AS ENUM ('draft', 'ready', 'locked', 'completed', 'archived');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- 2. SUBJECTS TABLE
CREATE TABLE IF NOT EXISTS subjects (
    id VARCHAR(64) PRIMARY KEY,
    code VARCHAR(32) NOT NULL UNIQUE,
    name VARCHAR(150) NOT NULL,
    department VARCHAR(64) NOT NULL DEFAULT 'Umum',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);

-- Seed initial subjects for SMK Negeri 46 Jakarta (DKV, MP, RPL, BR, AKL, Umum)
INSERT INTO subjects (id, code, name, department) VALUES
('sbj_rpl_01', 'RPL-PWPB', 'Pemrograman Web & Perangkat Bergerak', 'RPL'),
('sbj_rpl_02', 'RPL-BD', 'Basis Data & Pemodelan Relasional', 'RPL'),
('sbj_rpl_03', 'RPL-PBO', 'Pemrograman Berorientasi Objek', 'RPL'),
('sbj_dkv_01', 'DKV-DG', 'Desain Grafis & Multimedia Kreatif', 'DKV'),
('sbj_mp_01', 'MP-KP', 'Korespondensi & Manajemen Perkantoran', 'MP'),
('sbj_akl_01', 'AKL-AK', 'Akuntansi Keuangan & Perbankan', 'AKL'),
('sbj_br_01', 'BR-BD', 'Bisnis Retail & Pemasaran Digital', 'BR'),
('sbj_gen_01', 'UMUM-IND', 'Bahasa Indonesia Kejuruan', 'Umum'),
('sbj_gen_02', 'UMUM-MAT', 'Matematika Terapan', 'Umum')
ON CONFLICT (code) DO NOTHING;

-- 3. QUESTIONS TABLE
CREATE TABLE IF NOT EXISTS questions (
    id VARCHAR(64) PRIMARY KEY,
    subject_id VARCHAR(64) NOT NULL REFERENCES subjects(id) ON DELETE RESTRICT,
    subject_name VARCHAR(150) NOT NULL,
    grade_level VARCHAR(32) NOT NULL DEFAULT 'XII',
    major VARCHAR(64) DEFAULT 'Semua',
    topic VARCHAR(200) NOT NULL,
    type question_type NOT NULL DEFAULT 'single_choice',
    question_text TEXT NOT NULL,
    weight NUMERIC(6, 2) NOT NULL CHECK (weight > 0),
    difficulty question_difficulty NOT NULL DEFAULT 'medium',
    status question_status NOT NULL DEFAULT 'active',
    author_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    author_name VARCHAR(150) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at TIMESTAMP WITH TIME ZONE DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS idx_questions_subject ON questions(subject_id);
CREATE INDEX IF NOT EXISTS idx_questions_author ON questions(author_id);
CREATE INDEX IF NOT EXISTS idx_questions_type ON questions(type);
CREATE INDEX IF NOT EXISTS idx_questions_status ON questions(status);
CREATE INDEX IF NOT EXISTS idx_questions_deleted ON questions(deleted_at);

-- 4. QUESTION OPTIONS TABLE (For choices and true/false)
CREATE TABLE IF NOT EXISTS question_options (
    id VARCHAR(64) PRIMARY KEY,
    question_id VARCHAR(64) NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
    label VARCHAR(8) NOT NULL, -- 'A', 'B', 'C', 'D', 'E'
    text TEXT NOT NULL,
    order_index INT NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_options_question ON question_options(question_id);

-- 5. QUESTION ANSWER KEYS TABLE (Strictly separated for security)
CREATE TABLE IF NOT EXISTS question_answer_keys (
    question_id VARCHAR(64) PRIMARY KEY REFERENCES questions(id) ON DELETE CASCADE,
    correct_option_ids TEXT[] NOT NULL DEFAULT '{}',
    essay_rubric TEXT,
    scoring_method VARCHAR(32) DEFAULT 'all_or_nothing', -- 'all_or_nothing' or 'partial_with_penalty'
    explanation TEXT,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_by VARCHAR(64) NOT NULL REFERENCES users(id)
);

-- 6. EXAMS TABLE
CREATE TABLE IF NOT EXISTS exams (
    id VARCHAR(64) PRIMARY KEY,
    title VARCHAR(200) NOT NULL,
    description TEXT NOT NULL,
    subject_id VARCHAR(64) NOT NULL REFERENCES subjects(id) ON DELETE RESTRICT,
    subject_name VARCHAR(150) NOT NULL,
    target_grade VARCHAR(64) NOT NULL,
    teacher_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    teacher_name VARCHAR(150) NOT NULL,
    question_ids TEXT[] NOT NULL DEFAULT '{}',
    total_questions INT NOT NULL DEFAULT 0,
    total_weight NUMERIC(7, 2) NOT NULL DEFAULT 0,
    duration_minutes INT NOT NULL DEFAULT 90,
    passing_score NUMERIC(5, 2) NOT NULL DEFAULT 75.00,
    shuffle_questions BOOLEAN NOT NULL DEFAULT TRUE,
    shuffle_options BOOLEAN NOT NULL DEFAULT TRUE,
    review_policy VARCHAR(32) NOT NULL DEFAULT 'after_exam',
    status exam_status NOT NULL DEFAULT 'draft',
    is_locked BOOLEAN NOT NULL DEFAULT FALSE,
    locked_at TIMESTAMP WITH TIME ZONE DEFAULT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    deleted_at TIMESTAMP WITH TIME ZONE DEFAULT NULL
);

CREATE INDEX IF NOT EXISTS idx_exams_subject ON exams(subject_id);
CREATE INDEX IF NOT EXISTS idx_exams_teacher ON exams(teacher_id);
CREATE INDEX IF NOT EXISTS idx_exams_status ON exams(status);
CREATE INDEX IF NOT EXISTS idx_exams_locked ON exams(is_locked);

-- 7. EXAM QUESTION SNAPSHOTS (Frozen immutability when exam is locked)
CREATE TABLE IF NOT EXISTS exam_question_snapshots (
    id VARCHAR(64) PRIMARY KEY,
    exam_id VARCHAR(64) NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
    question_id VARCHAR(64) NOT NULL REFERENCES questions(id) ON DELETE RESTRICT,
    order_index INT NOT NULL,
    question_text TEXT NOT NULL,
    type question_type NOT NULL,
    options_json JSONB NOT NULL DEFAULT '[]',
    weight NUMERIC(6, 2) NOT NULL,
    correct_option_ids TEXT[] NOT NULL DEFAULT '{}',
    essay_rubric TEXT,
    scoring_method VARCHAR(32) DEFAULT 'all_or_nothing',
    explanation TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_snapshot_exam ON exam_question_snapshots(exam_id);
CREATE INDEX IF NOT EXISTS idx_snapshot_question ON exam_question_snapshots(question_id);
