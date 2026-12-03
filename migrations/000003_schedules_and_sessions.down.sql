-- ====================================================================
-- CBT 46 - SMK NEGERI 46 JAKARTA
-- DATABASE MIGRATION ROLLBACK: 000003_schedules_and_sessions.down.sql
-- ====================================================================

DROP TABLE IF EXISTS exam_attempt_violations CASCADE;
DROP TABLE IF EXISTS student_exam_attempts CASCADE;
DROP TABLE IF EXISTS exam_schedules CASCADE;
DROP TYPE IF EXISTS attempt_status CASCADE;
DROP TYPE IF EXISTS schedule_status CASCADE;
