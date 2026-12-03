-- ====================================================================
-- CBT 46 - SMK NEGERI 46 JAKARTA
-- DATABASE MIGRATION: 000005_exam_password_and_options.down.sql
-- ====================================================================

ALTER TABLE IF EXISTS student_answers
    DROP COLUMN IF EXISTS client_updated_at;

ALTER TABLE IF EXISTS student_exam_attempts
    DROP COLUMN IF EXISTS option_orders_json;

ALTER TABLE IF EXISTS exam_schedules
    DROP COLUMN IF EXISTS exam_password_hash;

ALTER TABLE IF EXISTS exams
    DROP COLUMN IF EXISTS auto_publish_results,
    DROP COLUMN IF EXISTS exam_password_hash;
