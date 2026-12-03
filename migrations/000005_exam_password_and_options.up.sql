-- ====================================================================
-- CBT 46 - SMK NEGERI 46 JAKARTA
-- DATABASE MIGRATION: 000005_exam_password_and_options.up.sql
-- PostgreSQL Schema for Hashed Exam Passwords, Auto Publish, and Option Shuffling
-- ====================================================================

ALTER TABLE IF EXISTS exams
    ADD COLUMN IF NOT EXISTS exam_password_hash VARCHAR(255),
    ADD COLUMN IF NOT EXISTS auto_publish_results BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE IF EXISTS exam_schedules
    ADD COLUMN IF NOT EXISTS exam_password_hash VARCHAR(255);

ALTER TABLE IF EXISTS student_exam_attempts
    ADD COLUMN IF NOT EXISTS option_orders_json JSONB NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE IF EXISTS student_answers
    ADD COLUMN IF NOT EXISTS client_updated_at TIMESTAMP WITH TIME ZONE;
