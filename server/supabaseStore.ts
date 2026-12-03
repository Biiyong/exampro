import fs from 'fs';
import path from 'path';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { Pool } from 'pg';
import {
  User,
  SchoolClass,
  Subject,
  Question,
  AnswerKeyData,
  Exam,
  ExamQuestionSnapshot,
  ExamSchedule,
  StudentExamAttempt,
  StudentAnswerRecord,
  ExamResultRecord,
  QuestionScoreRecord,
  EssayGradeRecord,
  GradePublicationRecord,
  GradeChangeLog,
  RefreshToken,
  AuditLog,
  ExamSessionRecord,
  BackupMetadata,
  SystemSettings,
  SchoolAnnouncement,
  SchoolDepartment,
} from './types.ts';
import type { FullDatabaseState } from './sqliteStore.ts';

const DEFAULT_BACKUP_DIR = process.env.VERCEL
  ? path.join('/tmp', 'cbt46-backups')
  : path.resolve(process.cwd(), 'data', 'backups');

function parseJsonValue<T>(val: any, fallback: T): T {
  if (val === null || val === undefined) return fallback;
  if (typeof val === 'string') {
    try {
      return JSON.parse(val) as T;
    } catch {
      return fallback;
    }
  }
  return val as T;
}

function toIsoString(val: any): string {
  if (!val) return new Date().toISOString();
  if (val instanceof Date) return val.toISOString();
  const s = String(val);
  const parsed = Date.parse(s);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : s;
}

function toOptionalIso(val: any): string | null {
  if (val === null || val === undefined || val === '') return null;
  if (val instanceof Date) return val.toISOString();
  const s = String(val);
  const parsed = Date.parse(s);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : s;
}

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.SUPABASE_URL?.trim() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  );
}

export class SupabaseStore {
  private client: SupabaseClient;
  private backupDir: string;
  private writeQueue: Promise<void> = Promise.resolve();
  private lastWriteError: Error | null = null;
  private schemaEnsured = false;

  constructor() {
    const supabaseUrl = process.env.SUPABASE_URL?.trim();
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    if (!supabaseUrl || !serviceRoleKey) {
      throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required for SupabaseStore.');
    }

    this.client = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    this.backupDir = DEFAULT_BACKUP_DIR;
    if (!fs.existsSync(this.backupDir)) {
      fs.mkdirSync(this.backupDir, { recursive: true });
    }
  }

  private enqueue(op: () => Promise<void>): void {
    this.writeQueue = this.writeQueue
      .then(op)
      .catch((err) => {
        const errorObj = err instanceof Error ? err : new Error(String(err?.message || err));
        this.lastWriteError = errorObj;
        console.error('[SupabaseStore] Async persistence error:', errorObj.message);
      });
  }

  public async flush(): Promise<void> {
    await this.writeQueue;
    if (this.lastWriteError) {
      const err = this.lastWriteError;
      this.lastWriteError = null;
      throw err;
    }
  }

  public async ensureSchemaIfDatabaseUrl(): Promise<void> {
    if (this.schemaEnsured) return;
    this.schemaEnsured = true;

    const databaseUrl = process.env.DATABASE_URL?.trim();
    if (!databaseUrl) return;

    const schemaPath = path.resolve(process.cwd(), 'supabase', 'schema.sql');
    if (!fs.existsSync(schemaPath)) return;

    const sql = fs.readFileSync(schemaPath, 'utf-8');
    const pool = new Pool({
      connectionString: databaseUrl,
      ssl: databaseUrl.includes('localhost') || databaseUrl.includes('127.0.0.1')
        ? false
        : { rejectUnauthorized: false },
      max: 2,
      connectionTimeoutMillis: 15000,
    });

    try {
      await pool.query(sql);
      console.log('[SupabaseStore] Verified/applied supabase/schema.sql via DATABASE_URL.');
    } catch (err: any) {
      console.error('[SupabaseStore] Failed to apply schema via DATABASE_URL:', err?.message || err);
    } finally {
      await pool.end().catch(() => {});
    }
  }

  private async fetchAllRows<T = any>(
    table: string,
    orderCol?: string,
    ascending = true,
    maxLimit?: number
  ): Promise<T[]> {
    const pageSize = 1000;
    const rows: T[] = [];
    let from = 0;

    while (true) {
      let query = this.client.from(table).select('*');
      if (orderCol) {
        query = query.order(orderCol, { ascending });
      }
      const upper = maxLimit ? Math.min(from + pageSize - 1, maxLimit - 1) : from + pageSize - 1;
      const { data, error } = await query.range(from, upper);
      if (error) {
        throw new Error(`Supabase select failed on "${table}": ${error.message}`);
      }
      if (!data || data.length === 0) break;
      rows.push(...(data as T[]));
      if (data.length < pageSize || (maxLimit && rows.length >= maxLimit)) break;
      from += pageSize;
    }

    return rows;
  }

  public async isEmptyAsync(): Promise<boolean> {
    const { count, error } = await this.client
      .from('users')
      .select('id', { count: 'exact', head: true });
    if (error) {
      throw new Error(`Supabase count check failed on "users": ${error.message}`);
    }
    return (count || 0) === 0;
  }

  public async loadAllAsync(): Promise<FullDatabaseState> {
    const [
      userRows,
      classRows,
      departmentRows,
      subjectRows,
      questionRows,
      answerKeyRows,
      examRows,
      snapshotRows,
      scheduleRows,
      attemptRows,
      answerRows,
      resultRows,
      qScoreRows,
      essayRows,
      pubRows,
      changeRows,
      tokenRows,
      auditRows,
      recordRows,
      settingsRows,
      announcementRows,
    ] = await Promise.all([
      this.fetchAllRows('users'),
      this.fetchAllRows('classes'),
      this.fetchAllRows('departments'),
      this.fetchAllRows('subjects'),
      this.fetchAllRows('questions'),
      this.fetchAllRows('answer_keys'),
      this.fetchAllRows('exams'),
      this.fetchAllRows('exam_snapshots', 'order_index', true),
      this.fetchAllRows('schedules'),
      this.fetchAllRows('attempts'),
      this.fetchAllRows('student_answers'),
      this.fetchAllRows('results'),
      this.fetchAllRows('question_scores', 'question_number', true),
      this.fetchAllRows('essay_grades'),
      this.fetchAllRows('grade_publications'),
      this.fetchAllRows('grade_change_logs'),
      this.fetchAllRows('refresh_tokens'),
      this.fetchAllRows('audit_logs', 'created_at', false, 1000),
      this.fetchAllRows('exam_records'),
      this.fetchAllRows('system_settings'),
      this.fetchAllRows('announcements', 'updated_at', false),
    ]);

    const users: User[] = userRows.map((r) => ({
      id: r.id,
      username: r.username,
      email: r.email,
      fullName: r.full_name,
      role: r.role,
      status: r.status,
      schoolId: r.school_id ?? undefined,
      className: r.class_name ?? undefined,
      passwordHash: r.password_hash,
      createdAt: toIsoString(r.created_at),
      updatedAt: toIsoString(r.updated_at),
      deletedAt: toOptionalIso(r.deleted_at),
      lastLoginAt: toOptionalIso(r.last_login_at),
    }));

    const classes: SchoolClass[] = classRows.map((r) => ({
      id: r.id,
      name: r.name,
      gradeLevel: r.grade_level,
      major: r.major,
      homeroomTeacher: r.homeroom_teacher ?? undefined,
      createdAt: toIsoString(r.created_at),
      updatedAt: toIsoString(r.updated_at),
      deletedAt: toOptionalIso(r.deleted_at),
    }));

    const departments: SchoolDepartment[] = departmentRows.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      description: r.description ?? '',
      createdAt: toIsoString(r.created_at),
      updatedAt: toIsoString(r.updated_at),
      deletedAt: toOptionalIso(r.deleted_at),
    }));

    const subjects: Subject[] = subjectRows.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      department: r.department,
    }));

    const questions: Question[] = questionRows.map((r) => ({
      id: r.id,
      subjectId: r.subject_id,
      subjectName: r.subject_name,
      gradeLevel: r.grade_level,
      major: r.major,
      topic: r.topic,
      type: r.type,
      questionText: r.question_text,
      imageUrl: r.image_url ?? undefined,
      attachmentName: r.attachment_name ?? undefined,
      options: parseJsonValue(r.options_json, []),
      weight: Number(r.weight),
      difficulty: r.difficulty,
      status: r.status,
      authorId: r.author_id,
      authorName: r.author_name,
      createdAt: toIsoString(r.created_at),
      updatedAt: toIsoString(r.updated_at),
      deletedAt: toOptionalIso(r.deleted_at),
    }));

    const answerKeys: AnswerKeyData[] = answerKeyRows.map((r) => ({
      questionId: r.question_id,
      questionType: r.question_type,
      correctOptionIds: parseJsonValue(r.correct_option_ids_json, []),
      acceptedAnswers: r.accepted_answers_json ? parseJsonValue(r.accepted_answers_json, undefined) : undefined,
      caseSensitive: Boolean(r.case_sensitive),
      essayRubric: r.essay_rubric ?? undefined,
      scoringMethod: r.scoring_method ?? undefined,
      explanation: r.explanation ?? undefined,
      updatedAt: toIsoString(r.updated_at),
      updatedBy: r.updated_by || 'system',
    }));

    const exams: Exam[] = examRows.map((r) => ({
      id: r.id,
      title: r.title,
      description: r.description,
      subjectId: r.subject_id,
      subjectName: r.subject_name,
      targetGrade: r.target_grade,
      targetClasses: r.target_classes_json ? parseJsonValue(r.target_classes_json, undefined) : undefined,
      startTime: toOptionalIso(r.start_time) ?? undefined,
      endTime: toOptionalIso(r.end_time) ?? undefined,
      teacherId: r.teacher_id,
      teacherName: r.teacher_name,
      questionIds: parseJsonValue(r.question_ids_json, []),
      totalQuestions: Number(r.total_questions),
      totalWeight: Number(r.total_weight),
      durationMinutes: Number(r.duration_minutes),
      passingScore: Number(r.passing_score),
      shuffleQuestions: Boolean(r.shuffle_questions),
      shuffleOptions: Boolean(r.shuffle_options),
      reviewPolicy: r.review_policy,
      autoPublishResults: Boolean(r.auto_publish_results),
      examPasswordHash: r.exam_password_hash ?? undefined,
      status: r.status,
      isLocked: Boolean(r.is_locked),
      lockedAt: toOptionalIso(r.locked_at) ?? undefined,
      createdAt: toIsoString(r.created_at),
      updatedAt: toIsoString(r.updated_at),
      deletedAt: toOptionalIso(r.deleted_at),
    }));

    const examSnapshots: ExamQuestionSnapshot[] = snapshotRows.map((r) => ({
      id: r.id,
      examId: r.exam_id,
      questionId: r.question_id,
      orderIndex: Number(r.order_index),
      questionText: r.question_text,
      imageUrl: r.image_url ?? undefined,
      attachmentName: r.attachment_name ?? undefined,
      type: r.type,
      options: parseJsonValue(r.options_json, []),
      weight: Number(r.weight),
      correctOptionIds: parseJsonValue(r.correct_option_ids_json, []),
      acceptedAnswers: r.accepted_answers_json ? parseJsonValue(r.accepted_answers_json, undefined) : undefined,
      caseSensitive: Boolean(r.case_sensitive),
      essayRubric: r.essay_rubric ?? undefined,
      scoringMethod: r.scoring_method ?? undefined,
      explanation: r.explanation ?? undefined,
      createdAt: toIsoString(r.created_at),
    }));

    const schedules: ExamSchedule[] = scheduleRows.map((r) => ({
      id: r.id,
      examId: r.exam_id,
      examTitle: r.exam_title,
      subjectName: r.subject_name,
      sessionName: r.session_name,
      targetClasses: parseJsonValue(r.target_classes_json, []),
      assignedStudentIds: parseJsonValue(r.assigned_student_ids_json, []),
      startTime: toIsoString(r.start_time),
      endTime: toIsoString(r.end_time),
      durationMinutes: Number(r.duration_minutes),
      token: r.token,
      requireToken: Boolean(r.require_token),
      examPasswordHash: r.exam_password_hash ?? undefined,
      proctorId: r.proctor_id,
      proctorName: r.proctor_name,
      status: r.status,
      createdAt: toIsoString(r.created_at),
      updatedAt: toIsoString(r.updated_at),
      deletedAt: toOptionalIso(r.deleted_at),
    }));

    const answersByAttempt = new Map<string, Record<string, StudentAnswerRecord>>();
    for (const ar of answerRows) {
      let map = answersByAttempt.get(ar.attempt_id);
      if (!map) {
        map = {};
        answersByAttempt.set(ar.attempt_id, map);
      }
      map[ar.question_id] = {
        questionId: ar.question_id,
        selectedOptionIds: parseJsonValue(ar.selected_option_ids_json, []),
        essayAnswer: ar.essay_answer ?? '',
        isDoubtful: Boolean(ar.is_doubtful),
        savedAt: toIsoString(ar.saved_at),
        clientUpdatedAt: toOptionalIso(ar.client_updated_at) ?? undefined,
      };
    }

    const attempts: StudentExamAttempt[] = attemptRows.map((r) => ({
      id: r.id,
      scheduleId: r.schedule_id,
      examId: r.exam_id,
      examTitle: r.exam_title,
      studentId: r.student_id,
      studentName: r.student_name,
      studentSchoolId: r.student_school_id,
      studentClass: r.student_class,
      startedAt: toIsoString(r.started_at),
      expiresAt: toIsoString(r.expires_at),
      submittedAt: toOptionalIso(r.submitted_at),
      status: r.status,
      answers: answersByAttempt.get(r.id) || {},
      questionOrder: parseJsonValue(r.question_order_json, []),
      optionOrders: r.option_orders_json ? parseJsonValue(r.option_orders_json, undefined) : undefined,
      violationsCount: r.violations_count ?? 0,
      totalScore: r.total_score === null || r.total_score === undefined ? null : Number(r.total_score),
      maxScore: r.max_score === null || r.max_score === undefined ? null : Number(r.max_score),
      percentage: r.percentage === null || r.percentage === undefined ? null : Number(r.percentage),
      isPassed: r.is_passed === null || r.is_passed === undefined ? null : Boolean(r.is_passed),
      clientIp: r.client_ip,
      userAgent: r.user_agent ?? undefined,
      createdAt: toIsoString(r.created_at),
      updatedAt: toIsoString(r.updated_at),
    }));

    const results: ExamResultRecord[] = resultRows.map((r) => ({
      id: r.id,
      attemptId: r.attempt_id,
      scheduleId: r.schedule_id,
      examId: r.exam_id,
      studentId: r.student_id,
      studentName: r.student_name,
      studentSchoolId: r.student_school_id,
      studentClass: r.student_class,
      subjectName: r.subject_name,
      examTitle: r.exam_title,
      sessionName: r.session_name,
      startedAt: toIsoString(r.started_at),
      submittedAt: toIsoString(r.submitted_at),
      totalPointsEarned: Number(r.total_points_earned),
      totalPointsMax: Number(r.total_points_max),
      finalScore: r.final_score === null || r.final_score === undefined ? null : Number(r.final_score),
      percentage: r.percentage === null || r.percentage === undefined ? null : Number(r.percentage),
      isPassed: r.is_passed === null || r.is_passed === undefined ? null : Boolean(r.is_passed),
      passingScore: Number(r.passing_score),
      gradingStatus: r.grading_status,
      isPublished: Boolean(r.is_published),
      publishedAt: toOptionalIso(r.published_at),
      publishedBy: r.published_by ?? null,
      hasEssay: Boolean(r.has_essay),
      unreviewedEssayCount: Number(r.unreviewed_essay_count || 0),
      correctCount: Number(r.correct_count || 0),
      wrongCount: Number(r.wrong_count || 0),
      emptyCount: Number(r.empty_count || 0),
      createdAt: toIsoString(r.created_at),
      updatedAt: toIsoString(r.updated_at),
    }));

    const questionScores: QuestionScoreRecord[] = qScoreRows.map((r) => ({
      id: r.id,
      examResultId: r.exam_result_id,
      attemptId: r.attempt_id,
      questionId: r.question_id,
      questionNumber: Number(r.question_number),
      questionText: r.question_text,
      questionType: r.question_type,
      weight: Number(r.weight),
      pointsEarned: Number(r.points_earned),
      isCorrect: r.is_correct === null || r.is_correct === undefined ? null : Boolean(r.is_correct),
      selectedOptionIds: parseJsonValue(r.selected_option_ids_json, []),
      essayAnswer: r.essay_answer ?? '',
      correctOptionIds: r.correct_option_ids_json ? parseJsonValue(r.correct_option_ids_json, undefined) : undefined,
      scoringMethod: r.scoring_method || 'exact',
      isManuallyGraded: Boolean(r.is_manually_graded),
      teacherNotes: r.teacher_notes ?? undefined,
      gradedBy: r.graded_by ?? undefined,
      gradedAt: toOptionalIso(r.graded_at) ?? undefined,
    }));

    const essayGrades: EssayGradeRecord[] = essayRows.map((r) => ({
      id: r.id,
      examResultId: r.exam_result_id,
      attemptId: r.attempt_id,
      questionId: r.question_id,
      studentId: r.student_id,
      studentName: r.student_name,
      studentSchoolId: r.student_school_id,
      studentClass: r.student_class,
      examId: r.exam_id,
      examTitle: r.exam_title,
      subjectName: r.subject_name,
      questionNumber: Number(r.question_number),
      questionText: r.question_text,
      studentAnswer: r.student_answer,
      maxScore: Number(r.max_score),
      scoreGiven: r.score_given === null || r.score_given === undefined ? null : Number(r.score_given),
      feedback: r.feedback ?? '',
      status: r.status,
      gradedBy: r.graded_by ?? null,
      gradedByName: r.graded_by_name ?? null,
      gradedAt: toOptionalIso(r.graded_at),
      rubric: r.rubric ?? undefined,
      createdAt: toIsoString(r.created_at),
      updatedAt: toIsoString(r.updated_at),
    }));

    const gradePublications: GradePublicationRecord[] = pubRows.map((r) => ({
      id: r.id,
      examId: r.exam_id,
      scheduleId: r.schedule_id,
      examResultId: r.exam_result_id ?? undefined,
      publishedBy: r.published_by,
      publishedByName: r.published_by_name,
      publishedRole: r.published_role,
      publishedAt: toIsoString(r.published_at),
      status: r.status,
      notes: r.notes ?? undefined,
    }));

    const gradeChangeLogs: GradeChangeLog[] = changeRows.map((r) => ({
      id: r.id,
      examResultId: r.exam_result_id,
      attemptId: r.attempt_id,
      studentId: r.student_id,
      studentName: r.student_name,
      examId: r.exam_id,
      examTitle: r.exam_title,
      previousScore: r.previous_score === null || r.previous_score === undefined ? null : Number(r.previous_score),
      newScore: Number(r.new_score),
      reason: r.reason,
      changedBy: r.changed_by,
      changedByName: r.changed_by_name,
      changedByRole: r.changed_by_role,
      createdAt: toIsoString(r.created_at),
    }));

    const refreshTokens: RefreshToken[] = tokenRows.map((r) => ({
      id: r.id,
      userId: r.user_id,
      token: r.token,
      expiresAt: toIsoString(r.expires_at),
      revoked: Boolean(r.revoked),
      createdAt: toIsoString(r.created_at),
      userAgent: r.user_agent ?? undefined,
      ipAddress: r.ip_address ?? undefined,
    }));

    const auditLogs: AuditLog[] = auditRows.map((r) => ({
      id: r.id,
      userId: r.user_id ?? null,
      username: r.username,
      action: r.action,
      resource: r.resource,
      resourceId: r.resource_id ?? undefined,
      details: r.details,
      ipAddress: r.ip_address,
      userAgent: r.user_agent ?? undefined,
      createdAt: toIsoString(r.created_at),
    }));

    const examRecords: ExamSessionRecord[] = recordRows.map((r) => ({
      id: r.id,
      userId: r.user_id,
      examId: r.exam_id,
      examTitle: r.exam_title,
      score: r.score === null || r.score === undefined ? undefined : Number(r.score),
      submittedAt: toOptionalIso(r.submitted_at) ?? undefined,
      status: r.status,
    }));

    const settingsRow = settingsRows.find((s) => s.id === 'global');
    const systemSettings: SystemSettings | undefined = settingsRow
      ? {
          id: settingsRow.id,
          schoolName: settingsRow.school_name,
          npsn: settingsRow.npsn,
          city: settingsRow.city,
          academicYear: settingsRow.academic_year,
          semester: settingsRow.semester === 'Ganjil' ? 'Ganjil' : 'Genap',
          defaultPassingScore: Number(settingsRow.default_passing_score),
          maxTabSwitchViolations: Number(settingsRow.max_tab_switch_violations),
          allowStudentScorePreview: Boolean(settingsRow.allow_student_score_preview),
          updatedBy: settingsRow.updated_by,
          updatedAt: toIsoString(settingsRow.updated_at),
        }
      : undefined;

    const announcements: SchoolAnnouncement[] = announcementRows.map((r) => ({
      id: r.id,
      title: r.title,
      content: r.content,
      category: r.category,
      targetAudience: r.target_audience,
      isActive: Boolean(r.is_active),
      createdBy: r.created_by,
      createdByName: r.created_by_name,
      createdAt: toIsoString(r.created_at),
      updatedAt: toIsoString(r.updated_at),
    }));

    return {
      users,
      classes,
      departments,
      refreshTokens,
      auditLogs,
      examRecords,
      subjects,
      questions,
      answerKeys,
      exams,
      examSnapshots,
      schedules,
      attempts,
      results,
      questionScores,
      essayGrades,
      gradePublications,
      gradeChangeLogs,
      systemSettings,
      announcements,
    };
  }

  private async clearTable(table: string, pkColumn = 'id'): Promise<void> {
    const { error } = await this.client.from(table).delete().not(pkColumn, 'is', null);
    if (error) {
      throw new Error(`Failed clearing "${table}": ${error.message}`);
    }
  }

  private async batchUpsert(table: string, rows: any[], onConflict = 'id'): Promise<void> {
    if (!rows || rows.length === 0) return;
    const chunkSize = 250;
    for (let i = 0; i < rows.length; i += chunkSize) {
      const chunk = rows.slice(i, i + chunkSize);
      const { error } = await this.client.from(table).upsert(chunk, { onConflict });
      if (error) {
        throw new Error(`Failed upserting into "${table}": ${error.message}`);
      }
    }
  }

  public async syncAllAsync(state: FullDatabaseState, replaceAll = false): Promise<void> {
    if (replaceAll) {
      await this.clearTable('student_answers', 'attempt_id');
      await this.clearTable('question_scores');
      await this.clearTable('essay_grades');
      await this.clearTable('grade_publications');
      await this.clearTable('grade_change_logs');
      await this.clearTable('results');
      await this.clearTable('attempts');
      await this.clearTable('schedules');
      await this.clearTable('exam_snapshots');
      await this.clearTable('exams');
      await this.clearTable('answer_keys', 'question_id');
      await this.clearTable('questions');
      await this.clearTable('subjects');
      await this.clearTable('classes');
      await this.clearTable('departments');
      await this.clearTable('refresh_tokens');
      await this.clearTable('audit_logs');
      await this.clearTable('exam_records');
      await this.clearTable('users');
      await this.clearTable('announcements');
    }

    await this.batchUpsert('users', state.users.map(SupabaseStore.mapUser));
    await this.batchUpsert('classes', state.classes.map(SupabaseStore.mapClass));
    await this.batchUpsert('departments', (state.departments || []).map(SupabaseStore.mapDepartment));
    await this.batchUpsert('subjects', state.subjects.map(SupabaseStore.mapSubject));
    await this.batchUpsert('questions', state.questions.map(SupabaseStore.mapQuestion));
    await this.batchUpsert('answer_keys', state.answerKeys.map(SupabaseStore.mapAnswerKey), 'question_id');
    await this.batchUpsert('exams', state.exams.map(SupabaseStore.mapExam));
    await this.batchUpsert('exam_snapshots', state.examSnapshots.map(SupabaseStore.mapExamSnapshot));
    await this.batchUpsert('schedules', state.schedules.map(SupabaseStore.mapSchedule));
    await this.batchUpsert('attempts', state.attempts.map(SupabaseStore.mapAttempt));

    const allAnswers: any[] = [];
    for (const a of state.attempts) {
      if (a.answers) {
        for (const ans of Object.values(a.answers)) {
          allAnswers.push(SupabaseStore.mapStudentAnswer(a.id, ans));
        }
      }
    }
    await this.batchUpsert('student_answers', allAnswers, 'attempt_id,question_id');

    await this.batchUpsert('results', state.results.map(SupabaseStore.mapResult));
    await this.batchUpsert('question_scores', state.questionScores.map(SupabaseStore.mapQuestionScore));
    await this.batchUpsert('essay_grades', state.essayGrades.map(SupabaseStore.mapEssayGrade));
    await this.batchUpsert('grade_publications', state.gradePublications.map(SupabaseStore.mapGradePublication));
    await this.batchUpsert('grade_change_logs', state.gradeChangeLogs.map(SupabaseStore.mapGradeChangeLog));
    await this.batchUpsert('refresh_tokens', state.refreshTokens.map(SupabaseStore.mapRefreshToken));
    await this.batchUpsert('audit_logs', state.auditLogs.map(SupabaseStore.mapAuditLog));
    await this.batchUpsert('exam_records', state.examRecords.map(SupabaseStore.mapExamRecord));
    if (state.systemSettings) {
      await this.batchUpsert('system_settings', [SupabaseStore.mapSystemSettings(state.systemSettings)]);
    }
    await this.batchUpsert('announcements', (state.announcements || []).map(SupabaseStore.mapAnnouncement));
  }

  public syncAll(state: FullDatabaseState): void {
    this.enqueue(() => this.syncAllAsync(state, false));
  }

  // Row Mappers
  private static mapUser(u: User) {
    return {
      id: u.id,
      username: u.username,
      email: u.email,
      full_name: u.fullName,
      role: u.role,
      status: u.status,
      school_id: u.schoolId ?? null,
      class_name: u.className ?? null,
      password_hash: u.passwordHash,
      created_at: u.createdAt,
      updated_at: u.updatedAt,
      deleted_at: u.deletedAt ?? null,
      last_login_at: u.lastLoginAt ?? null,
    };
  }

  private static mapClass(c: SchoolClass) {
    return {
      id: c.id,
      name: c.name,
      grade_level: c.gradeLevel,
      major: c.major,
      homeroom_teacher: c.homeroomTeacher ?? null,
      created_at: c.createdAt,
      updated_at: c.updatedAt,
      deleted_at: c.deletedAt ?? null,
    };
  }

  private static mapDepartment(d: SchoolDepartment) {
    return {
      id: d.id,
      code: d.code,
      name: d.name,
      description: d.description ?? '',
      created_at: d.createdAt,
      updated_at: d.updatedAt,
      deleted_at: d.deletedAt ?? null,
    };
  }

  private static mapSubject(s: Subject) {
    return {
      id: s.id,
      code: s.code,
      name: s.name,
      department: s.department,
    };
  }

  private static mapAnnouncement(a: SchoolAnnouncement) {
    return {
      id: a.id,
      title: a.title,
      content: a.content,
      category: a.category,
      target_audience: a.targetAudience,
      is_active: Boolean(a.isActive),
      created_by: a.createdBy,
      created_by_name: a.createdByName,
      created_at: a.createdAt,
      updated_at: a.updatedAt,
    };
  }

  private static mapQuestion(q: Question) {
    return {
      id: q.id,
      subject_id: q.subjectId,
      subject_name: q.subjectName,
      grade_level: q.gradeLevel,
      major: q.major,
      topic: q.topic,
      type: q.type,
      question_text: q.questionText,
      image_url: q.imageUrl ?? null,
      attachment_name: q.attachmentName ?? null,
      options_json: q.options || [],
      weight: q.weight,
      difficulty: q.difficulty,
      status: q.status,
      author_id: q.authorId,
      author_name: q.authorName,
      created_at: q.createdAt,
      updated_at: q.updatedAt,
      deleted_at: q.deletedAt ?? null,
    };
  }

  private static mapAnswerKey(k: AnswerKeyData) {
    return {
      question_id: k.questionId,
      question_type: k.questionType,
      correct_option_ids_json: k.correctOptionIds || [],
      accepted_answers_json: k.acceptedAnswers ?? null,
      case_sensitive: Boolean(k.caseSensitive),
      essay_rubric: k.essayRubric ?? null,
      scoring_method: k.scoringMethod ?? null,
      explanation: k.explanation ?? null,
      updated_at: k.updatedAt,
      updated_by: k.updatedBy || 'system',
    };
  }

  private static mapExam(e: Exam) {
    return {
      id: e.id,
      title: e.title,
      description: e.description,
      subject_id: e.subjectId,
      subject_name: e.subjectName,
      target_grade: e.targetGrade,
      target_classes_json: e.targetClasses ?? null,
      start_time: e.startTime ?? null,
      end_time: e.endTime ?? null,
      teacher_id: e.teacherId,
      teacher_name: e.teacherName,
      question_ids_json: e.questionIds || [],
      total_questions: e.totalQuestions,
      total_weight: e.totalWeight,
      duration_minutes: e.durationMinutes,
      passing_score: e.passingScore,
      shuffle_questions: Boolean(e.shuffleQuestions),
      shuffle_options: Boolean(e.shuffleOptions),
      review_policy: e.reviewPolicy,
      auto_publish_results: Boolean(e.autoPublishResults),
      exam_password_hash: e.examPasswordHash ?? null,
      status: e.status,
      is_locked: Boolean(e.isLocked),
      locked_at: e.lockedAt ?? null,
      created_at: e.createdAt,
      updated_at: e.updatedAt,
      deleted_at: e.deletedAt ?? null,
    };
  }

  private static mapExamSnapshot(sn: ExamQuestionSnapshot) {
    return {
      id: sn.id,
      exam_id: sn.examId,
      question_id: sn.questionId,
      order_index: sn.orderIndex,
      question_text: sn.questionText,
      image_url: sn.imageUrl ?? null,
      attachment_name: sn.attachmentName ?? null,
      type: sn.type,
      options_json: sn.options || [],
      weight: sn.weight,
      correct_option_ids_json: sn.correctOptionIds || [],
      accepted_answers_json: sn.acceptedAnswers ?? null,
      case_sensitive: Boolean(sn.caseSensitive),
      essay_rubric: sn.essayRubric ?? null,
      scoring_method: sn.scoringMethod ?? null,
      explanation: sn.explanation ?? null,
      created_at: sn.createdAt,
    };
  }

  private static mapSchedule(s: ExamSchedule) {
    return {
      id: s.id,
      exam_id: s.examId,
      exam_title: s.examTitle,
      subject_name: s.subjectName,
      session_name: s.sessionName,
      target_classes_json: s.targetClasses || [],
      assigned_student_ids_json: s.assignedStudentIds || [],
      start_time: s.startTime,
      end_time: s.endTime,
      duration_minutes: s.durationMinutes,
      token: s.token,
      require_token: Boolean(s.requireToken),
      exam_password_hash: s.examPasswordHash ?? null,
      proctor_id: s.proctorId,
      proctor_name: s.proctorName,
      status: s.status,
      created_at: s.createdAt,
      updated_at: s.updatedAt,
      deleted_at: s.deletedAt ?? null,
    };
  }

  private static mapAttempt(a: StudentExamAttempt) {
    return {
      id: a.id,
      schedule_id: a.scheduleId,
      exam_id: a.examId,
      exam_title: a.examTitle,
      student_id: a.studentId,
      student_name: a.studentName,
      student_school_id: a.studentSchoolId,
      student_class: a.studentClass,
      started_at: a.startedAt,
      expires_at: a.expiresAt,
      submitted_at: a.submittedAt ?? null,
      status: a.status,
      question_order_json: a.questionOrder || [],
      option_orders_json: a.optionOrders ?? null,
      violations_count: a.violationsCount ?? 0,
      total_score: a.totalScore ?? null,
      max_score: a.maxScore ?? null,
      percentage: a.percentage ?? null,
      is_passed: a.isPassed === null || a.isPassed === undefined ? null : Boolean(a.isPassed),
      client_ip: a.clientIp,
      user_agent: a.userAgent ?? null,
      created_at: a.createdAt,
      updated_at: a.updatedAt,
    };
  }

  private static mapStudentAnswer(attemptId: string, ans: StudentAnswerRecord) {
    return {
      attempt_id: attemptId,
      question_id: ans.questionId,
      selected_option_ids_json: ans.selectedOptionIds || [],
      essay_answer: ans.essayAnswer ?? '',
      is_doubtful: Boolean(ans.isDoubtful),
      saved_at: ans.savedAt,
      client_updated_at: ans.clientUpdatedAt ?? null,
    };
  }

  private static mapResult(r: ExamResultRecord) {
    return {
      id: r.id,
      attempt_id: r.attemptId,
      schedule_id: r.scheduleId,
      exam_id: r.examId,
      student_id: r.studentId,
      student_name: r.studentName,
      student_school_id: r.studentSchoolId,
      student_class: r.studentClass,
      subject_name: r.subjectName,
      exam_title: r.examTitle,
      session_name: r.sessionName,
      started_at: r.startedAt,
      submitted_at: r.submittedAt,
      total_points_earned: r.totalPointsEarned,
      total_points_max: r.totalPointsMax,
      final_score: r.finalScore ?? null,
      percentage: r.percentage ?? null,
      is_passed: r.isPassed === null || r.isPassed === undefined ? null : Boolean(r.isPassed),
      passing_score: r.passingScore,
      grading_status: r.gradingStatus,
      is_published: Boolean(r.isPublished),
      published_at: r.publishedAt ?? null,
      published_by: r.publishedBy ?? null,
      has_essay: Boolean(r.hasEssay),
      unreviewed_essay_count: r.unreviewedEssayCount,
      correct_count: r.correctCount,
      wrong_count: r.wrongCount,
      empty_count: r.emptyCount,
      created_at: r.createdAt,
      updated_at: r.updatedAt,
    };
  }

  private static mapQuestionScore(qs: QuestionScoreRecord) {
    return {
      id: qs.id,
      exam_result_id: qs.examResultId,
      attempt_id: qs.attemptId,
      question_id: qs.questionId,
      question_number: qs.questionNumber,
      question_text: qs.questionText,
      question_type: qs.questionType,
      weight: qs.weight,
      points_earned: qs.pointsEarned,
      is_correct: qs.isCorrect === null || qs.isCorrect === undefined ? null : Boolean(qs.isCorrect),
      selected_option_ids_json: qs.selectedOptionIds || [],
      essay_answer: qs.essayAnswer ?? '',
      correct_option_ids_json: qs.correctOptionIds ?? null,
      scoring_method: qs.scoringMethod || 'exact',
      is_manually_graded: Boolean(qs.isManuallyGraded),
      teacher_notes: qs.teacherNotes ?? null,
      graded_by: qs.gradedBy ?? null,
      graded_at: qs.gradedAt ?? null,
    };
  }

  private static mapEssayGrade(eg: EssayGradeRecord) {
    return {
      id: eg.id,
      exam_result_id: eg.examResultId,
      attempt_id: eg.attemptId,
      question_id: eg.questionId,
      student_id: eg.studentId,
      student_name: eg.studentName,
      student_school_id: eg.studentSchoolId,
      student_class: eg.studentClass,
      exam_id: eg.examId,
      exam_title: eg.examTitle,
      subject_name: eg.subjectName,
      question_number: eg.questionNumber,
      question_text: eg.questionText,
      student_answer: eg.studentAnswer,
      max_score: eg.maxScore,
      score_given: eg.scoreGiven ?? null,
      feedback: eg.feedback ?? '',
      status: eg.status,
      graded_by: eg.gradedBy ?? null,
      graded_by_name: eg.gradedByName ?? null,
      graded_at: eg.gradedAt ?? null,
      rubric: eg.rubric ?? null,
      created_at: eg.createdAt,
      updated_at: eg.updatedAt,
    };
  }

  private static mapGradePublication(gp: GradePublicationRecord) {
    return {
      id: gp.id,
      exam_id: gp.examId,
      schedule_id: gp.scheduleId,
      exam_result_id: gp.examResultId ?? null,
      published_by: gp.publishedBy,
      published_by_name: gp.publishedByName,
      published_role: gp.publishedRole,
      published_at: gp.publishedAt,
      status: gp.status,
      notes: gp.notes ?? null,
    };
  }

  private static mapGradeChangeLog(gc: GradeChangeLog) {
    return {
      id: gc.id,
      exam_result_id: gc.examResultId,
      attempt_id: gc.attemptId,
      student_id: gc.studentId,
      student_name: gc.studentName,
      exam_id: gc.examId,
      exam_title: gc.examTitle,
      previous_score: gc.previousScore ?? null,
      new_score: gc.newScore,
      reason: gc.reason,
      changed_by: gc.changedBy,
      changed_by_name: gc.changedByName,
      changed_by_role: gc.changedByRole,
      created_at: gc.createdAt,
    };
  }

  private static mapRefreshToken(rt: RefreshToken) {
    return {
      id: rt.id,
      user_id: rt.userId,
      token: rt.token,
      expires_at: rt.expiresAt,
      revoked: Boolean(rt.revoked),
      created_at: rt.createdAt,
      user_agent: rt.userAgent ?? null,
      ip_address: rt.ipAddress ?? null,
    };
  }

  private static mapAuditLog(al: AuditLog) {
    return {
      id: al.id,
      user_id: al.userId ?? null,
      username: al.username,
      action: al.action,
      resource: al.resource,
      resource_id: al.resourceId ?? null,
      details: al.details,
      ip_address: al.ipAddress,
      user_agent: al.userAgent ?? null,
      created_at: al.createdAt,
    };
  }

  private static mapExamRecord(er: ExamSessionRecord) {
    return {
      id: er.id,
      user_id: er.userId,
      exam_id: er.examId,
      exam_title: er.examTitle,
      score: er.score ?? null,
      submitted_at: er.submittedAt ?? null,
      status: er.status,
    };
  }

  private static mapSystemSettings(s: SystemSettings) {
    return {
      id: s.id,
      school_name: s.schoolName,
      npsn: s.npsn,
      city: s.city,
      academic_year: s.academicYear,
      semester: s.semester,
      default_passing_score: s.defaultPassingScore,
      max_tab_switch_violations: s.maxTabSwitchViolations,
      allow_student_score_preview: Boolean(s.allowStudentScorePreview),
      updated_by: s.updatedBy,
      updated_at: s.updatedAt,
    };
  }

  // Incremental mutations
  public transaction<T>(fn: () => T): T {
    return fn();
  }

  public upsertUser(u: User) {
    this.enqueue(async () => {
      const { error } = await this.client.from('users').upsert(SupabaseStore.mapUser(u), { onConflict: 'id' });
      if (error) throw new Error(error.message);
    });
  }

  public upsertClass(c: SchoolClass) {
    this.enqueue(async () => {
      const { error } = await this.client.from('classes').upsert(SupabaseStore.mapClass(c), { onConflict: 'id' });
      if (error) throw new Error(error.message);
    });
  }

  public upsertDepartment(d: SchoolDepartment) {
    this.enqueue(async () => {
      const { error } = await this.client.from('departments').upsert(SupabaseStore.mapDepartment(d), { onConflict: 'id' });
      if (error) throw new Error(error.message);
    });
  }

  public upsertSubject(s: Subject) {
    this.enqueue(async () => {
      const { error } = await this.client.from('subjects').upsert(SupabaseStore.mapSubject(s), { onConflict: 'id' });
      if (error) throw new Error(error.message);
    });
  }

  public deleteSubjectById(id: string) {
    this.enqueue(async () => {
      const { error } = await this.client.from('subjects').delete().eq('id', id);
      if (error) throw new Error(error.message);
    });
  }

  public upsertAnnouncement(a: SchoolAnnouncement) {
    this.enqueue(async () => {
      const { error } = await this.client.from('announcements').upsert(SupabaseStore.mapAnnouncement(a), { onConflict: 'id' });
      if (error) throw new Error(error.message);
    });
  }

  public deleteAnnouncementById(id: string) {
    this.enqueue(async () => {
      const { error } = await this.client.from('announcements').delete().eq('id', id);
      if (error) throw new Error(error.message);
    });
  }

  public upsertQuestion(q: Question) {
    this.enqueue(async () => {
      const { error } = await this.client.from('questions').upsert(SupabaseStore.mapQuestion(q), { onConflict: 'id' });
      if (error) throw new Error(error.message);
    });
  }

  public upsertAnswerKey(k: AnswerKeyData) {
    this.enqueue(async () => {
      const { error } = await this.client.from('answer_keys').upsert(SupabaseStore.mapAnswerKey(k), { onConflict: 'question_id' });
      if (error) throw new Error(error.message);
    });
  }

  public upsertExam(e: Exam) {
    this.enqueue(async () => {
      const { error } = await this.client.from('exams').upsert(SupabaseStore.mapExam(e), { onConflict: 'id' });
      if (error) throw new Error(error.message);
    });
  }

  public upsertExamSnapshot(sn: ExamQuestionSnapshot) {
    this.enqueue(async () => {
      const { error } = await this.client.from('exam_snapshots').upsert(SupabaseStore.mapExamSnapshot(sn), { onConflict: 'id' });
      if (error) throw new Error(error.message);
    });
  }

  public replaceExamSnapshots(examId: string, snapshots: ExamQuestionSnapshot[]) {
    this.enqueue(async () => {
      const { error: delErr } = await this.client.from('exam_snapshots').delete().eq('exam_id', examId);
      if (delErr) throw new Error(delErr.message);
      if (snapshots.length > 0) {
        await this.batchUpsert('exam_snapshots', snapshots.map(SupabaseStore.mapExamSnapshot));
      }
    });
  }

  public upsertSchedule(s: ExamSchedule) {
    this.enqueue(async () => {
      const { error } = await this.client.from('schedules').upsert(SupabaseStore.mapSchedule(s), { onConflict: 'id' });
      if (error) throw new Error(error.message);
    });
  }

  public upsertAttempt(a: StudentExamAttempt, includeAnswers = false) {
    this.enqueue(async () => {
      const mapped = SupabaseStore.mapAttempt(a);
      let effectiveAttemptId = a.id;
      const { error } = await this.client.from('attempts').upsert(mapped, { onConflict: 'id' });
      if (error) {
        if (error.message?.includes('schedule_id') || error.message?.includes('duplicate key')) {
          const { id: _ignoreId, ...withoutId } = mapped;
          const { data: updatedRows, error: updErr } = await this.client
            .from('attempts')
            .update(withoutId)
            .eq('schedule_id', a.scheduleId)
            .eq('student_id', a.studentId)
            .select('id');
          if (updErr) throw new Error(updErr.message);
          if (updatedRows && updatedRows[0]?.id) {
            effectiveAttemptId = updatedRows[0].id;
          }
        } else {
          throw new Error(error.message);
        }
      }
      if (includeAnswers && a.answers) {
        const rows = Object.values(a.answers).map((ans) => SupabaseStore.mapStudentAnswer(effectiveAttemptId, ans));
        if (rows.length > 0) {
          await this.batchUpsert('student_answers', rows, 'attempt_id,question_id');
        }
      }
    });
  }

  public upsertStudentAnswer(attemptId: string, ans: StudentAnswerRecord) {
    this.enqueue(async () => {
      const { error } = await this.client
        .from('student_answers')
        .upsert(SupabaseStore.mapStudentAnswer(attemptId, ans), { onConflict: 'attempt_id,question_id' });
      if (error) throw new Error(error.message);
    });
  }

  public atomicMarkAttemptSubmitted(
    attemptId: string,
    status: 'submitted' | 'timed_out' | 'force_submitted',
    submittedAt: string
  ): boolean {
    this.enqueue(async () => {
      const { error } = await this.client
        .from('attempts')
        .update({ status, submitted_at: submittedAt, updated_at: submittedAt })
        .eq('id', attemptId)
        .eq('status', 'in_progress');
      if (error) throw new Error(error.message);
    });
    return true;
  }

  public async atomicMarkAttemptSubmittedAsync(
    attemptId: string,
    status: 'submitted' | 'timed_out' | 'force_submitted',
    submittedAt: string
  ): Promise<boolean> {
    await this.flush();
    const { data, error } = await this.client
      .from('attempts')
      .update({ status, submitted_at: submittedAt, updated_at: submittedAt })
      .eq('id', attemptId)
      .eq('status', 'in_progress')
      .select('id');
    if (error) {
      console.error('[SupabaseStore] atomicMarkAttemptSubmittedAsync error:', error.message);
      return false;
    }
    return Array.isArray(data) && data.length === 1;
  }

  public deleteAttemptsForRetake(scheduleId: string, studentId: string): number {
    this.enqueue(async () => {
      const { data: rows, error } = await this.client
        .from('attempts')
        .select('id')
        .eq('schedule_id', scheduleId)
        .eq('student_id', studentId);
      if (error) throw new Error(error.message);
      for (const row of rows || []) {
        await this.client.from('question_scores').delete().eq('attempt_id', row.id);
        await this.client.from('essay_grades').delete().eq('attempt_id', row.id);
        await this.client.from('results').delete().eq('attempt_id', row.id);
        await this.client.from('student_answers').delete().eq('attempt_id', row.id);
        await this.client.from('attempts').delete().eq('id', row.id);
      }
    });
    return 1;
  }

  public upsertResult(r: ExamResultRecord) {
    this.enqueue(async () => {
      const mapped = SupabaseStore.mapResult(r);
      const { error } = await this.client.from('results').upsert(mapped, { onConflict: 'id' });
      if (error) {
        if (error.message?.includes('attempt_id') || error.message?.includes('duplicate key')) {
          const { id: _ignoreId, ...withoutId } = mapped;
          const { error: updErr } = await this.client
            .from('results')
            .update(withoutId)
            .eq('attempt_id', r.attemptId);
          if (updErr) throw new Error(updErr.message);
          return;
        }
        throw new Error(error.message);
      }
    });
  }

  public upsertQuestionScore(qs: QuestionScoreRecord) {
    this.enqueue(async () => {
      const { error } = await this.client.from('question_scores').upsert(SupabaseStore.mapQuestionScore(qs), { onConflict: 'id' });
      if (error) throw new Error(error.message);
    });
  }

  public upsertEssayGrade(eg: EssayGradeRecord) {
    this.enqueue(async () => {
      const { error } = await this.client.from('essay_grades').upsert(SupabaseStore.mapEssayGrade(eg), { onConflict: 'id' });
      if (error) throw new Error(error.message);
    });
  }

  public insertGradePublication(gp: GradePublicationRecord) {
    this.enqueue(async () => {
      const { error } = await this.client.from('grade_publications').upsert(SupabaseStore.mapGradePublication(gp), { onConflict: 'id' });
      if (error) throw new Error(error.message);
    });
  }

  public insertGradeChangeLog(gc: GradeChangeLog) {
    this.enqueue(async () => {
      const { error } = await this.client.from('grade_change_logs').upsert(SupabaseStore.mapGradeChangeLog(gc), { onConflict: 'id' });
      if (error) throw new Error(error.message);
    });
  }

  public upsertRefreshToken(rt: RefreshToken) {
    this.enqueue(async () => {
      const { error } = await this.client.from('refresh_tokens').upsert(SupabaseStore.mapRefreshToken(rt), { onConflict: 'id' });
      if (error) throw new Error(error.message);
    });
  }

  public insertAuditLog(al: AuditLog) {
    this.enqueue(async () => {
      const { error } = await this.client.from('audit_logs').upsert(SupabaseStore.mapAuditLog(al), { onConflict: 'id' });
      if (error) throw new Error(error.message);
    });
  }

  public upsertExamRecord(er: ExamSessionRecord) {
    this.enqueue(async () => {
      const { error } = await this.client.from('exam_records').upsert(SupabaseStore.mapExamRecord(er), { onConflict: 'id' });
      if (error) throw new Error(error.message);
    });
  }

  public upsertSystemSettings(s: SystemSettings) {
    this.enqueue(async () => {
      const { error } = await this.client.from('system_settings').upsert(SupabaseStore.mapSystemSettings(s), { onConflict: 'id' });
      if (error) throw new Error(error.message);
    });
  }

  // ================= SUPABASE STORAGE FOR QUESTION IMAGES =================
  public async uploadQuestionImage(
    buffer: Buffer,
    fileName: string,
    mimeType: string
  ): Promise<string> {
    const bucket = process.env.SUPABASE_STORAGE_BUCKET?.trim() || 'question-images';
    const ext = path.extname(fileName) || (mimeType.includes('png') ? '.png' : mimeType.includes('webp') ? '.webp' : '.jpg');
    const safeName = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext}`;
    const objectPath = `questions/${safeName}`;

    // Attempt bucket creation idempotently if it doesn't exist
    const { data: buckets } = await this.client.storage.listBuckets();
    if (buckets && !buckets.some((b) => b.name === bucket)) {
      await this.client.storage.createBucket(bucket, {
        public: true,
        fileSizeLimit: 2 * 1024 * 1024,
        allowedMimeTypes: ['image/png', 'image/jpeg', 'image/gif', 'image/webp'],
      });
    }

    const { error: uploadErr } = await this.client.storage
      .from(bucket)
      .upload(objectPath, buffer, {
        contentType: mimeType,
        upsert: false,
      });

    if (uploadErr) {
      throw new Error(`Supabase Storage upload gagal: ${uploadErr.message}`);
    }

    const { data: publicUrlData } = this.client.storage.from(bucket).getPublicUrl(objectPath);
    return publicUrlData.publicUrl;
  }

  // ================= JSON SNAPSHOT BACKUP & RESTORE =================
  public resolveSafeBackupPath(filename: string): string {
    const cleanName = path.basename(filename);
    if (!cleanName.endsWith('.json')) {
      throw new Error('Nama file backup harus berakhiran .json');
    }
    const resolved = path.resolve(this.backupDir, cleanName);
    if (!resolved.startsWith(this.backupDir + path.sep)) {
      throw new Error('Akses file backup ditolak');
    }
    return resolved;
  }

  public async createHotBackup(customLabel?: string): Promise<BackupMetadata> {
    await this.flush();
    const state = await this.loadAllAsync();
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const safeLabel = customLabel ? `_${customLabel.replace(/[^a-zA-Z0-9_-]/g, '')}` : '';
    const filename = `cbt46_supabase_backup_${stamp}${safeLabel}.json`;
    const destPath = this.resolveSafeBackupPath(filename);

    const payload = JSON.stringify(
      {
        format: 'cbt46-supabase-snapshot-v1',
        exportedAt: new Date().toISOString(),
        state,
      },
      null,
      2
    );
    fs.writeFileSync(destPath, payload, 'utf-8');
    const stats = fs.statSync(destPath);
    return {
      filename,
      sizeBytes: stats.size,
      createdAt: new Date().toISOString(),
    };
  }

  public listBackups(): BackupMetadata[] {
    if (!fs.existsSync(this.backupDir)) return [];
    const files = fs
      .readdirSync(this.backupDir)
      .filter((f) => f.endsWith('.json'))
      .map((filename) => {
        const full = path.join(this.backupDir, filename);
        const st = fs.statSync(full);
        return {
          filename,
          sizeBytes: st.size,
          createdAt: st.mtime.toISOString(),
        };
      });
    files.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    return files;
  }

  public async restoreFromBackupBuffer(buffer: Buffer): Promise<{ safetyBackup: string }> {
    let parsed: any;
    try {
      parsed = JSON.parse(buffer.toString('utf-8'));
    } catch {
      throw new Error('File bukan format backup JSON yang valid');
    }
    const state: FullDatabaseState | undefined = parsed?.state || parsed;
    if (!state || !Array.isArray(state.users) || !Array.isArray(state.exams) || !Array.isArray(state.schedules)) {
      throw new Error('Struktur file backup JSON tidak valid');
    }
    const safety = await this.createHotBackup('pre_restore');
    await this.flush();
    await this.syncAllAsync(state, true);
    return { safetyBackup: safety.filename };
  }

  public async restoreFromBackupFilename(filename: string): Promise<{ safetyBackup: string }> {
    const sourcePath = this.resolveSafeBackupPath(filename);
    if (!fs.existsSync(sourcePath)) {
      throw new Error('File backup tidak ditemukan');
    }
    const buf = fs.readFileSync(sourcePath);
    return this.restoreFromBackupBuffer(buf);
  }
}
