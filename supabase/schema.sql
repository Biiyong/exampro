-- ============================================================================
-- CBT 46 — SMK Negeri 46 Jakarta
-- Supabase PostgreSQL Schema (Idempotent)
-- Jalankan skrip ini di Supabase Dashboard -> SQL Editor jika belum dibuat
-- ============================================================================

-- 1. USERS
CREATE TABLE IF NOT EXISTS public.users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL,
  status TEXT NOT NULL,
  school_id TEXT,
  class_name TEXT,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ,
  last_login_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_users_role_status ON public.users(role, status);
CREATE INDEX IF NOT EXISTS idx_users_school_id ON public.users(school_id);

-- 2. CLASSES
CREATE TABLE IF NOT EXISTS public.classes (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  grade_level TEXT NOT NULL,
  major TEXT NOT NULL,
  homeroom_teacher TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

-- 3. DEPARTMENTS
CREATE TABLE IF NOT EXISTS public.departments (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

-- 4. SUBJECTS
CREATE TABLE IF NOT EXISTS public.subjects (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  department TEXT NOT NULL
);

-- 5. QUESTIONS
CREATE TABLE IF NOT EXISTS public.questions (
  id TEXT PRIMARY KEY,
  subject_id TEXT NOT NULL,
  subject_name TEXT NOT NULL,
  grade_level TEXT NOT NULL,
  major TEXT NOT NULL,
  topic TEXT NOT NULL,
  type TEXT NOT NULL,
  question_text TEXT NOT NULL,
  image_url TEXT,
  attachment_name TEXT,
  options_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  weight DOUBLE PRECISION NOT NULL,
  difficulty TEXT NOT NULL,
  status TEXT NOT NULL,
  author_id TEXT NOT NULL,
  author_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_questions_author ON public.questions(author_id);

-- 6. ANSWER KEYS (terpisah demi keamanan)
CREATE TABLE IF NOT EXISTS public.answer_keys (
  question_id TEXT PRIMARY KEY,
  question_type TEXT NOT NULL,
  correct_option_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  accepted_answers_json JSONB,
  case_sensitive BOOLEAN NOT NULL DEFAULT FALSE,
  essay_rubric TEXT,
  scoring_method TEXT,
  explanation TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by TEXT NOT NULL DEFAULT 'system'
);

-- 7. EXAMS
CREATE TABLE IF NOT EXISTS public.exams (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  subject_id TEXT NOT NULL,
  subject_name TEXT NOT NULL,
  target_grade TEXT NOT NULL,
  target_classes_json JSONB,
  start_time TIMESTAMPTZ,
  end_time TIMESTAMPTZ,
  teacher_id TEXT NOT NULL,
  teacher_name TEXT NOT NULL,
  question_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  total_questions INTEGER NOT NULL,
  total_weight DOUBLE PRECISION NOT NULL,
  duration_minutes INTEGER NOT NULL,
  passing_score DOUBLE PRECISION NOT NULL,
  shuffle_questions BOOLEAN NOT NULL DEFAULT TRUE,
  shuffle_options BOOLEAN NOT NULL DEFAULT TRUE,
  review_policy TEXT NOT NULL,
  auto_publish_results BOOLEAN NOT NULL DEFAULT FALSE,
  exam_password_hash TEXT,
  status TEXT NOT NULL,
  is_locked BOOLEAN NOT NULL DEFAULT FALSE,
  locked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_exams_teacher ON public.exams(teacher_id);

-- 8. EXAM SNAPSHOTS
CREATE TABLE IF NOT EXISTS public.exam_snapshots (
  id TEXT PRIMARY KEY,
  exam_id TEXT NOT NULL,
  question_id TEXT NOT NULL,
  order_index INTEGER NOT NULL,
  question_text TEXT NOT NULL,
  image_url TEXT,
  attachment_name TEXT,
  type TEXT NOT NULL,
  options_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  weight DOUBLE PRECISION NOT NULL,
  correct_option_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  accepted_answers_json JSONB,
  case_sensitive BOOLEAN NOT NULL DEFAULT FALSE,
  essay_rubric TEXT,
  scoring_method TEXT,
  explanation TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_snapshots_exam ON public.exam_snapshots(exam_id);

-- 9. SCHEDULES
CREATE TABLE IF NOT EXISTS public.schedules (
  id TEXT PRIMARY KEY,
  exam_id TEXT NOT NULL,
  exam_title TEXT NOT NULL,
  subject_name TEXT NOT NULL,
  session_name TEXT NOT NULL,
  target_classes_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  assigned_student_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  start_time TIMESTAMPTZ NOT NULL,
  end_time TIMESTAMPTZ NOT NULL,
  duration_minutes INTEGER NOT NULL,
  token TEXT NOT NULL,
  require_token BOOLEAN NOT NULL DEFAULT FALSE,
  exam_password_hash TEXT,
  proctor_id TEXT NOT NULL,
  proctor_name TEXT NOT NULL,
  status TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_schedules_exam ON public.schedules(exam_id);

-- 10. ATTEMPTS
CREATE TABLE IF NOT EXISTS public.attempts (
  id TEXT PRIMARY KEY,
  schedule_id TEXT NOT NULL,
  exam_id TEXT NOT NULL,
  exam_title TEXT NOT NULL,
  student_id TEXT NOT NULL,
  student_name TEXT NOT NULL,
  student_school_id TEXT NOT NULL,
  student_class TEXT NOT NULL,
  started_at TIMESTAMPTZ NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  submitted_at TIMESTAMPTZ,
  status TEXT NOT NULL,
  question_order_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  option_orders_json JSONB,
  violations_count INTEGER NOT NULL DEFAULT 0,
  total_score DOUBLE PRECISION,
  max_score DOUBLE PRECISION,
  percentage DOUBLE PRECISION,
  is_passed BOOLEAN,
  client_ip TEXT NOT NULL,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(schedule_id, student_id)
);
CREATE INDEX IF NOT EXISTS idx_attempts_schedule ON public.attempts(schedule_id);
CREATE INDEX IF NOT EXISTS idx_attempts_student ON public.attempts(student_id);

-- 11. STUDENT ANSWERS
CREATE TABLE IF NOT EXISTS public.student_answers (
  attempt_id TEXT NOT NULL REFERENCES public.attempts(id) ON DELETE CASCADE,
  question_id TEXT NOT NULL,
  selected_option_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  essay_answer TEXT,
  is_doubtful BOOLEAN NOT NULL DEFAULT FALSE,
  saved_at TIMESTAMPTZ NOT NULL,
  client_updated_at TIMESTAMPTZ,
  PRIMARY KEY (attempt_id, question_id)
);

-- 12. RESULTS
CREATE TABLE IF NOT EXISTS public.results (
  id TEXT PRIMARY KEY,
  attempt_id TEXT NOT NULL UNIQUE,
  schedule_id TEXT NOT NULL,
  exam_id TEXT NOT NULL,
  student_id TEXT NOT NULL,
  student_name TEXT NOT NULL,
  student_school_id TEXT NOT NULL,
  student_class TEXT NOT NULL,
  subject_name TEXT NOT NULL,
  exam_title TEXT NOT NULL,
  session_name TEXT NOT NULL,
  started_at TIMESTAMPTZ NOT NULL,
  submitted_at TIMESTAMPTZ NOT NULL,
  total_points_earned DOUBLE PRECISION NOT NULL,
  total_points_max DOUBLE PRECISION NOT NULL,
  final_score DOUBLE PRECISION,
  percentage DOUBLE PRECISION,
  is_passed BOOLEAN,
  passing_score DOUBLE PRECISION NOT NULL,
  grading_status TEXT NOT NULL,
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  published_at TIMESTAMPTZ,
  published_by TEXT,
  has_essay BOOLEAN NOT NULL DEFAULT FALSE,
  unreviewed_essay_count INTEGER NOT NULL DEFAULT 0,
  correct_count INTEGER NOT NULL DEFAULT 0,
  wrong_count INTEGER NOT NULL DEFAULT 0,
  empty_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_results_student ON public.results(student_id);
CREATE INDEX IF NOT EXISTS idx_results_exam ON public.results(exam_id);

-- 13. QUESTION SCORES
CREATE TABLE IF NOT EXISTS public.question_scores (
  id TEXT PRIMARY KEY,
  exam_result_id TEXT NOT NULL,
  attempt_id TEXT NOT NULL,
  question_id TEXT NOT NULL,
  question_number INTEGER NOT NULL,
  question_text TEXT NOT NULL,
  question_type TEXT NOT NULL,
  weight DOUBLE PRECISION NOT NULL,
  points_earned DOUBLE PRECISION NOT NULL,
  is_correct BOOLEAN,
  selected_option_ids_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  essay_answer TEXT NOT NULL DEFAULT '',
  correct_option_ids_json JSONB,
  scoring_method TEXT NOT NULL,
  is_manually_graded BOOLEAN NOT NULL DEFAULT FALSE,
  teacher_notes TEXT,
  graded_by TEXT,
  graded_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_qscores_result ON public.question_scores(exam_result_id);
CREATE INDEX IF NOT EXISTS idx_qscores_attempt ON public.question_scores(attempt_id);

-- 14. ESSAY GRADES
CREATE TABLE IF NOT EXISTS public.essay_grades (
  id TEXT PRIMARY KEY,
  exam_result_id TEXT NOT NULL,
  attempt_id TEXT NOT NULL,
  question_id TEXT NOT NULL,
  student_id TEXT NOT NULL,
  student_name TEXT NOT NULL,
  student_school_id TEXT NOT NULL,
  student_class TEXT NOT NULL,
  exam_id TEXT NOT NULL,
  exam_title TEXT NOT NULL,
  subject_name TEXT NOT NULL,
  question_number INTEGER NOT NULL,
  question_text TEXT NOT NULL,
  student_answer TEXT NOT NULL DEFAULT '',
  max_score DOUBLE PRECISION NOT NULL,
  score_given DOUBLE PRECISION,
  feedback TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL,
  graded_by TEXT,
  graded_by_name TEXT,
  graded_at TIMESTAMPTZ,
  rubric TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_essay_attempt ON public.essay_grades(attempt_id);

-- 15. GRADE PUBLICATIONS
CREATE TABLE IF NOT EXISTS public.grade_publications (
  id TEXT PRIMARY KEY,
  exam_id TEXT NOT NULL,
  schedule_id TEXT NOT NULL,
  exam_result_id TEXT,
  published_by TEXT NOT NULL,
  published_by_name TEXT NOT NULL,
  published_role TEXT NOT NULL,
  published_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL,
  notes TEXT
);

-- 16. GRADE CHANGE LOGS
CREATE TABLE IF NOT EXISTS public.grade_change_logs (
  id TEXT PRIMARY KEY,
  exam_result_id TEXT NOT NULL,
  attempt_id TEXT NOT NULL,
  student_id TEXT NOT NULL,
  student_name TEXT NOT NULL,
  exam_id TEXT NOT NULL,
  exam_title TEXT NOT NULL,
  previous_score DOUBLE PRECISION,
  new_score DOUBLE PRECISION NOT NULL,
  reason TEXT NOT NULL,
  changed_by TEXT NOT NULL,
  changed_by_name TEXT NOT NULL,
  changed_by_role TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 17. REFRESH TOKENS
CREATE TABLE IF NOT EXISTS public.refresh_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  token TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  user_agent TEXT,
  ip_address TEXT
);

-- 18. AUDIT LOGS
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  username TEXT NOT NULL,
  action TEXT NOT NULL,
  resource TEXT NOT NULL,
  resource_id TEXT,
  details TEXT NOT NULL,
  ip_address TEXT NOT NULL,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs(created_at DESC);

-- 19. EXAM RECORDS
CREATE TABLE IF NOT EXISTS public.exam_records (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  exam_id TEXT NOT NULL,
  exam_title TEXT NOT NULL,
  score DOUBLE PRECISION,
  submitted_at TIMESTAMPTZ,
  status TEXT NOT NULL
);

-- 20. SYSTEM SETTINGS
CREATE TABLE IF NOT EXISTS public.system_settings (
  id TEXT PRIMARY KEY,
  school_name TEXT NOT NULL,
  npsn TEXT NOT NULL,
  city TEXT NOT NULL,
  academic_year TEXT NOT NULL,
  semester TEXT NOT NULL,
  default_passing_score DOUBLE PRECISION NOT NULL,
  max_tab_switch_violations INTEGER NOT NULL,
  allow_student_score_preview BOOLEAN NOT NULL DEFAULT FALSE,
  updated_by TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 21. ANNOUNCEMENTS
CREATE TABLE IF NOT EXISTS public.announcements (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  category TEXT NOT NULL,
  target_audience TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by TEXT NOT NULL,
  created_by_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- SECURITY: Enable Row Level Security (RLS) on all tables.
-- Express backend uses SUPABASE_SERVICE_ROLE_KEY which safely enforces RBAC.
-- Direct anon/public client access is blocked by default when no public policies exist.
-- ============================================================================
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.answer_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.question_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.essay_grades ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grade_publications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grade_change_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.refresh_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exam_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
