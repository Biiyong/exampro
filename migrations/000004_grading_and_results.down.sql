-- ====================================================================
-- CBT 46 - SMK NEGERI 46 JAKARTA
-- DATABASE MIGRATION: 000004_grading_and_results.down.sql
-- ====================================================================

DROP TABLE IF EXISTS grade_change_logs CASCADE;
DROP TABLE IF EXISTS grade_publications CASCADE;
DROP TABLE IF EXISTS essay_grades CASCADE;
DROP TABLE IF EXISTS question_scores CASCADE;
DROP TABLE IF EXISTS exam_results CASCADE;
DROP TYPE IF EXISTS essay_grading_status CASCADE;
DROP TYPE IF EXISTS grading_status CASCADE;
