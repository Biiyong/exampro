import fs from 'fs';
import path from 'path';
import { DatabaseSync, backup as sqliteBackup } from 'node:sqlite';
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

export interface FullDatabaseState {
  users: User[];
  classes: SchoolClass[];
  departments?: SchoolDepartment[];
  refreshTokens: RefreshToken[];
  auditLogs: AuditLog[];
  examRecords: ExamSessionRecord[];
  subjects: Subject[];
  questions: Question[];
  answerKeys: AnswerKeyData[];
  exams: Exam[];
  examSnapshots: ExamQuestionSnapshot[];
  schedules: ExamSchedule[];
  attempts: StudentExamAttempt[];
  results: ExamResultRecord[];
  questionScores: QuestionScoreRecord[];
  essayGrades: EssayGradeRecord[];
  gradePublications: GradePublicationRecord[];
  gradeChangeLogs: GradeChangeLog[];
  systemSettings?: SystemSettings;
  announcements?: SchoolAnnouncement[];
}

const DEFAULT_DATA_DIR = process.env.VERCEL
  ? path.join('/tmp', 'cbt46-data')
  : path.resolve(process.cwd(), 'data');

export class SqliteStore {
  private dbPath: string;
  private backupDir: string;
  private db: DatabaseSync;
  private txDepth = 0;

  constructor(dbPath?: string) {
    this.dbPath = dbPath
      ? path.resolve(dbPath)
      : process.env.DB_PATH
      ? path.resolve(process.env.DB_PATH)
      : path.join(DEFAULT_DATA_DIR, 'cbt46.db');

    const dataDir = path.dirname(this.dbPath);
    this.backupDir = path.join(dataDir, 'backups');

    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    if (!fs.existsSync(this.backupDir)) {
      fs.mkdirSync(this.backupDir, { recursive: true });
    }

    this.db = this.openDatabase(this.dbPath);
    this.initSchema();
  }

  private openDatabase(filePath: string): DatabaseSync {
    const conn = new DatabaseSync(filePath);
    conn.exec('PRAGMA journal_mode = WAL;');
    conn.exec('PRAGMA synchronous = NORMAL;');
    conn.exec('PRAGMA busy_timeout = 10000;');
    conn.exec('PRAGMA foreign_keys = ON;');
    return conn;
  }

  private initSchema() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        username TEXT NOT NULL UNIQUE,
        email TEXT NOT NULL UNIQUE,
        full_name TEXT NOT NULL,
        role TEXT NOT NULL,
        status TEXT NOT NULL,
        school_id TEXT,
        class_name TEXT,
        password_hash TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT,
        last_login_at TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_users_role_status ON users(role, status);
      CREATE INDEX IF NOT EXISTS idx_users_school_id ON users(school_id);

      CREATE TABLE IF NOT EXISTS classes (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        grade_level TEXT NOT NULL,
        major TEXT NOT NULL,
        homeroom_teacher TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );

      CREATE TABLE IF NOT EXISTS departments (
        id TEXT PRIMARY KEY,
        code TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );

      CREATE TABLE IF NOT EXISTS subjects (
        id TEXT PRIMARY KEY,
        code TEXT NOT NULL,
        name TEXT NOT NULL,
        department TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS questions (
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
        options_json TEXT NOT NULL,
        weight REAL NOT NULL,
        difficulty TEXT NOT NULL,
        status TEXT NOT NULL,
        author_id TEXT NOT NULL,
        author_name TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_questions_author ON questions(author_id);

      CREATE TABLE IF NOT EXISTS answer_keys (
        question_id TEXT PRIMARY KEY,
        question_type TEXT NOT NULL,
        correct_option_ids_json TEXT NOT NULL,
        accepted_answers_json TEXT,
        case_sensitive INTEGER NOT NULL DEFAULT 0,
        essay_rubric TEXT,
        scoring_method TEXT,
        explanation TEXT,
        updated_at TEXT NOT NULL,
        updated_by TEXT NOT NULL DEFAULT 'system'
      );

      CREATE TABLE IF NOT EXISTS exams (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        subject_id TEXT NOT NULL,
        subject_name TEXT NOT NULL,
        target_grade TEXT NOT NULL,
        target_classes_json TEXT,
        start_time TEXT,
        end_time TEXT,
        teacher_id TEXT NOT NULL,
        teacher_name TEXT NOT NULL,
        question_ids_json TEXT NOT NULL,
        total_questions INTEGER NOT NULL,
        total_weight REAL NOT NULL,
        duration_minutes INTEGER NOT NULL,
        passing_score REAL NOT NULL,
        shuffle_questions INTEGER NOT NULL,
        shuffle_options INTEGER NOT NULL,
        review_policy TEXT NOT NULL,
        auto_publish_results INTEGER NOT NULL DEFAULT 0,
        exam_password_hash TEXT,
        status TEXT NOT NULL,
        is_locked INTEGER NOT NULL,
        locked_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_exams_teacher ON exams(teacher_id);

      CREATE TABLE IF NOT EXISTS exam_snapshots (
        id TEXT PRIMARY KEY,
        exam_id TEXT NOT NULL,
        question_id TEXT NOT NULL,
        order_index INTEGER NOT NULL,
        question_text TEXT NOT NULL,
        image_url TEXT,
        attachment_name TEXT,
        type TEXT NOT NULL,
        options_json TEXT NOT NULL,
        weight REAL NOT NULL,
        correct_option_ids_json TEXT NOT NULL,
        accepted_answers_json TEXT,
        case_sensitive INTEGER NOT NULL DEFAULT 0,
        essay_rubric TEXT,
        scoring_method TEXT,
        explanation TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_snapshots_exam ON exam_snapshots(exam_id);

      CREATE TABLE IF NOT EXISTS schedules (
        id TEXT PRIMARY KEY,
        exam_id TEXT NOT NULL,
        exam_title TEXT NOT NULL,
        subject_name TEXT NOT NULL,
        session_name TEXT NOT NULL,
        target_classes_json TEXT NOT NULL,
        assigned_student_ids_json TEXT NOT NULL,
        start_time TEXT NOT NULL,
        end_time TEXT NOT NULL,
        duration_minutes INTEGER NOT NULL,
        token TEXT NOT NULL,
        require_token INTEGER NOT NULL,
        exam_password_hash TEXT,
        proctor_id TEXT NOT NULL,
        proctor_name TEXT NOT NULL,
        status TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        deleted_at TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_schedules_exam ON schedules(exam_id);

      CREATE TABLE IF NOT EXISTS attempts (
        id TEXT PRIMARY KEY,
        schedule_id TEXT NOT NULL,
        exam_id TEXT NOT NULL,
        exam_title TEXT NOT NULL,
        student_id TEXT NOT NULL,
        student_name TEXT NOT NULL,
        student_school_id TEXT NOT NULL,
        student_class TEXT NOT NULL,
        started_at TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        submitted_at TEXT,
        status TEXT NOT NULL,
        question_order_json TEXT NOT NULL,
        option_orders_json TEXT,
        violations_count INTEGER NOT NULL DEFAULT 0,
        total_score REAL,
        max_score REAL,
        percentage REAL,
        is_passed INTEGER,
        client_ip TEXT NOT NULL,
        user_agent TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(schedule_id, student_id)
      );
      CREATE INDEX IF NOT EXISTS idx_attempts_schedule ON attempts(schedule_id);
      CREATE INDEX IF NOT EXISTS idx_attempts_student ON attempts(student_id);

      CREATE TABLE IF NOT EXISTS student_answers (
        attempt_id TEXT NOT NULL,
        question_id TEXT NOT NULL,
        selected_option_ids_json TEXT NOT NULL,
        essay_answer TEXT,
        is_doubtful INTEGER NOT NULL DEFAULT 0,
        saved_at TEXT NOT NULL,
        client_updated_at TEXT,
        PRIMARY KEY (attempt_id, question_id),
        FOREIGN KEY (attempt_id) REFERENCES attempts(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS results (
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
        started_at TEXT NOT NULL,
        submitted_at TEXT NOT NULL,
        total_points_earned REAL NOT NULL,
        total_points_max REAL NOT NULL,
        final_score REAL,
        percentage REAL,
        is_passed INTEGER,
        passing_score REAL NOT NULL,
        grading_status TEXT NOT NULL,
        is_published INTEGER NOT NULL DEFAULT 0,
        published_at TEXT,
        published_by TEXT,
        has_essay INTEGER NOT NULL DEFAULT 0,
        unreviewed_essay_count INTEGER NOT NULL DEFAULT 0,
        correct_count INTEGER NOT NULL DEFAULT 0,
        wrong_count INTEGER NOT NULL DEFAULT 0,
        empty_count INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_results_student ON results(student_id);
      CREATE INDEX IF NOT EXISTS idx_results_exam ON results(exam_id);

      CREATE TABLE IF NOT EXISTS question_scores (
        id TEXT PRIMARY KEY,
        exam_result_id TEXT NOT NULL,
        attempt_id TEXT NOT NULL,
        question_id TEXT NOT NULL,
        question_number INTEGER NOT NULL,
        question_text TEXT NOT NULL,
        question_type TEXT NOT NULL,
        weight REAL NOT NULL,
        points_earned REAL NOT NULL,
        is_correct INTEGER,
        selected_option_ids_json TEXT NOT NULL,
        essay_answer TEXT NOT NULL,
        correct_option_ids_json TEXT,
        scoring_method TEXT NOT NULL,
        is_manually_graded INTEGER NOT NULL DEFAULT 0,
        teacher_notes TEXT,
        graded_by TEXT,
        graded_at TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_qscores_result ON question_scores(exam_result_id);
      CREATE INDEX IF NOT EXISTS idx_qscores_attempt ON question_scores(attempt_id);

      CREATE TABLE IF NOT EXISTS essay_grades (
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
        student_answer TEXT NOT NULL,
        max_score REAL NOT NULL,
        score_given REAL,
        feedback TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL,
        graded_by TEXT,
        graded_by_name TEXT,
        graded_at TEXT,
        rubric TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_essay_attempt ON essay_grades(attempt_id);

      CREATE TABLE IF NOT EXISTS grade_publications (
        id TEXT PRIMARY KEY,
        exam_id TEXT NOT NULL,
        schedule_id TEXT NOT NULL,
        exam_result_id TEXT,
        published_by TEXT NOT NULL,
        published_by_name TEXT NOT NULL,
        published_role TEXT NOT NULL,
        published_at TEXT NOT NULL,
        status TEXT NOT NULL,
        notes TEXT
      );

      CREATE TABLE IF NOT EXISTS grade_change_logs (
        id TEXT PRIMARY KEY,
        exam_result_id TEXT NOT NULL,
        attempt_id TEXT NOT NULL,
        student_id TEXT NOT NULL,
        student_name TEXT NOT NULL,
        exam_id TEXT NOT NULL,
        exam_title TEXT NOT NULL,
        previous_score REAL,
        new_score REAL NOT NULL,
        reason TEXT NOT NULL,
        changed_by TEXT NOT NULL,
        changed_by_name TEXT NOT NULL,
        changed_by_role TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS refresh_tokens (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        token TEXT NOT NULL UNIQUE,
        expires_at TEXT NOT NULL,
        revoked INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        user_agent TEXT,
        ip_address TEXT
      );

      CREATE TABLE IF NOT EXISTS audit_logs (
        id TEXT PRIMARY KEY,
        user_id TEXT,
        username TEXT NOT NULL,
        action TEXT NOT NULL,
        resource TEXT NOT NULL,
        resource_id TEXT,
        details TEXT NOT NULL,
        ip_address TEXT NOT NULL,
        user_agent TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS exam_records (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        exam_id TEXT NOT NULL,
        exam_title TEXT NOT NULL,
        score REAL,
        submitted_at TEXT,
        status TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS system_settings (
        id TEXT PRIMARY KEY,
        school_name TEXT NOT NULL,
        npsn TEXT NOT NULL,
        city TEXT NOT NULL,
        academic_year TEXT NOT NULL,
        semester TEXT NOT NULL,
        default_passing_score REAL NOT NULL,
        max_tab_switch_violations INTEGER NOT NULL,
        allow_student_score_preview INTEGER NOT NULL DEFAULT 0,
        updated_by TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS announcements (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        content TEXT NOT NULL,
        category TEXT NOT NULL,
        target_audience TEXT NOT NULL,
        is_active INTEGER NOT NULL DEFAULT 1,
        created_by TEXT NOT NULL,
        created_by_name TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);

    // Forward column migrations in case an older DB exists on disk
    const examCols = this.db.prepare(`PRAGMA table_info(exams)`).all() as Array<{ name: string }>;
    if (!examCols.some((c) => c.name === 'target_classes_json')) {
      this.db.exec(`ALTER TABLE exams ADD COLUMN target_classes_json TEXT;`);
    }
    if (!examCols.some((c) => c.name === 'start_time')) {
      this.db.exec(`ALTER TABLE exams ADD COLUMN start_time TEXT;`);
    }
    if (!examCols.some((c) => c.name === 'end_time')) {
      this.db.exec(`ALTER TABLE exams ADD COLUMN end_time TEXT;`);
    }

    const qCols = this.db.prepare(`PRAGMA table_info(questions)`).all() as Array<{ name: string }>;
    if (!qCols.some((c) => c.name === 'image_url')) {
      this.db.exec(`ALTER TABLE questions ADD COLUMN image_url TEXT;`);
    }
    if (!qCols.some((c) => c.name === 'attachment_name')) {
      this.db.exec(`ALTER TABLE questions ADD COLUMN attachment_name TEXT;`);
    }

    const akCols = this.db.prepare(`PRAGMA table_info(answer_keys)`).all() as Array<{ name: string }>;
    if (!akCols.some((c) => c.name === 'accepted_answers_json')) {
      this.db.exec(`ALTER TABLE answer_keys ADD COLUMN accepted_answers_json TEXT;`);
    }
    if (!akCols.some((c) => c.name === 'case_sensitive')) {
      this.db.exec(`ALTER TABLE answer_keys ADD COLUMN case_sensitive INTEGER NOT NULL DEFAULT 0;`);
    }

    const snCols = this.db.prepare(`PRAGMA table_info(exam_snapshots)`).all() as Array<{ name: string }>;
    if (!snCols.some((c) => c.name === 'image_url')) {
      this.db.exec(`ALTER TABLE exam_snapshots ADD COLUMN image_url TEXT;`);
    }
    if (!snCols.some((c) => c.name === 'attachment_name')) {
      this.db.exec(`ALTER TABLE exam_snapshots ADD COLUMN attachment_name TEXT;`);
    }
    if (!snCols.some((c) => c.name === 'accepted_answers_json')) {
      this.db.exec(`ALTER TABLE exam_snapshots ADD COLUMN accepted_answers_json TEXT;`);
    }
    if (!snCols.some((c) => c.name === 'case_sensitive')) {
      this.db.exec(`ALTER TABLE exam_snapshots ADD COLUMN case_sensitive INTEGER NOT NULL DEFAULT 0;`);
    }
  }

  public isEmpty(): boolean {
    const row = this.db.prepare('SELECT COUNT(*) AS cnt FROM users').get() as { cnt: number };
    return (row?.cnt || 0) === 0;
  }

  public transaction<T>(fn: () => T): T {
    if (this.txDepth > 0) {
      this.txDepth++;
      try {
        return fn();
      } finally {
        this.txDepth--;
      }
    }

    this.db.exec('BEGIN IMMEDIATE;');
    this.txDepth = 1;
    try {
      const result = fn();
      this.txDepth = 0;
      this.db.exec('COMMIT;');
      return result;
    } catch (err) {
      this.txDepth = 0;
      try {
        this.db.exec('ROLLBACK;');
      } catch {
        // ignore rollback error
      }
      throw err;
    }
  }

  public loadAll(): FullDatabaseState {
    const users: User[] = (this.db.prepare('SELECT * FROM users').all() as any[]).map((r) => ({
      id: r.id,
      username: r.username,
      email: r.email,
      fullName: r.full_name,
      role: r.role,
      status: r.status,
      schoolId: r.school_id ?? undefined,
      className: r.class_name ?? undefined,
      passwordHash: r.password_hash,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      deletedAt: r.deleted_at ?? null,
      lastLoginAt: r.last_login_at ?? null,
    }));

    const classes: SchoolClass[] = (this.db.prepare('SELECT * FROM classes').all() as any[]).map((r) => ({
      id: r.id,
      name: r.name,
      gradeLevel: r.grade_level,
      major: r.major,
      homeroomTeacher: r.homeroom_teacher ?? undefined,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      deletedAt: r.deleted_at ?? null,
    }));

    const departments: SchoolDepartment[] = (this.db.prepare('SELECT * FROM departments').all() as any[]).map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      description: r.description ?? '',
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      deletedAt: r.deleted_at ?? null,
    }));

    const subjects: Subject[] = (this.db.prepare('SELECT * FROM subjects').all() as any[]).map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      department: r.department,
    }));

    const questions: Question[] = (this.db.prepare('SELECT * FROM questions').all() as any[]).map((r) => ({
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
      options: JSON.parse(r.options_json || '[]'),
      weight: r.weight,
      difficulty: r.difficulty,
      status: r.status,
      authorId: r.author_id,
      authorName: r.author_name,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      deletedAt: r.deleted_at ?? null,
    }));

    const answerKeys: AnswerKeyData[] = (this.db.prepare('SELECT * FROM answer_keys').all() as any[]).map((r) => ({
      questionId: r.question_id,
      questionType: r.question_type,
      correctOptionIds: JSON.parse(r.correct_option_ids_json || '[]'),
      acceptedAnswers: r.accepted_answers_json ? JSON.parse(r.accepted_answers_json) : undefined,
      caseSensitive: Boolean(r.case_sensitive),
      essayRubric: r.essay_rubric ?? undefined,
      scoringMethod: r.scoring_method ?? undefined,
      explanation: r.explanation ?? undefined,
      updatedAt: r.updated_at,
      updatedBy: r.updated_by || 'system',
    }));

    const exams: Exam[] = (this.db.prepare('SELECT * FROM exams').all() as any[]).map((r) => ({
      id: r.id,
      title: r.title,
      description: r.description,
      subjectId: r.subject_id,
      subjectName: r.subject_name,
      targetGrade: r.target_grade,
      targetClasses: r.target_classes_json ? JSON.parse(r.target_classes_json) : undefined,
      startTime: r.start_time ?? undefined,
      endTime: r.end_time ?? undefined,
      teacherId: r.teacher_id,
      teacherName: r.teacher_name,
      questionIds: JSON.parse(r.question_ids_json || '[]'),
      totalQuestions: r.total_questions,
      totalWeight: r.total_weight,
      durationMinutes: r.duration_minutes,
      passingScore: r.passing_score,
      shuffleQuestions: Boolean(r.shuffle_questions),
      shuffleOptions: Boolean(r.shuffle_options),
      reviewPolicy: r.review_policy,
      autoPublishResults: Boolean(r.auto_publish_results),
      examPasswordHash: r.exam_password_hash ?? undefined,
      status: r.status,
      isLocked: Boolean(r.is_locked),
      lockedAt: r.locked_at ?? undefined,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      deletedAt: r.deleted_at ?? null,
    }));

    const examSnapshots: ExamQuestionSnapshot[] = (
      this.db.prepare('SELECT * FROM exam_snapshots ORDER BY order_index ASC').all() as any[]
    ).map((r) => ({
      id: r.id,
      examId: r.exam_id,
      questionId: r.question_id,
      orderIndex: r.order_index,
      questionText: r.question_text,
      imageUrl: r.image_url ?? undefined,
      attachmentName: r.attachment_name ?? undefined,
      type: r.type,
      options: JSON.parse(r.options_json || '[]'),
      weight: r.weight,
      correctOptionIds: JSON.parse(r.correct_option_ids_json || '[]'),
      acceptedAnswers: r.accepted_answers_json ? JSON.parse(r.accepted_answers_json) : undefined,
      caseSensitive: Boolean(r.case_sensitive),
      essayRubric: r.essay_rubric ?? undefined,
      scoringMethod: r.scoring_method ?? undefined,
      explanation: r.explanation ?? undefined,
      createdAt: r.created_at,
    }));

    const schedules: ExamSchedule[] = (this.db.prepare('SELECT * FROM schedules').all() as any[]).map((r) => ({
      id: r.id,
      examId: r.exam_id,
      examTitle: r.exam_title,
      subjectName: r.subject_name,
      sessionName: r.session_name,
      targetClasses: JSON.parse(r.target_classes_json || '[]'),
      assignedStudentIds: JSON.parse(r.assigned_student_ids_json || '[]'),
      startTime: r.start_time,
      endTime: r.end_time,
      durationMinutes: r.duration_minutes,
      token: r.token,
      requireToken: Boolean(r.require_token),
      examPasswordHash: r.exam_password_hash ?? undefined,
      proctorId: r.proctor_id,
      proctorName: r.proctor_name,
      status: r.status,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
      deletedAt: r.deleted_at ?? null,
    }));

    const answerRows = this.db.prepare('SELECT * FROM student_answers').all() as any[];
    const answersByAttempt = new Map<string, Record<string, StudentAnswerRecord>>();
    for (const ar of answerRows) {
      let map = answersByAttempt.get(ar.attempt_id);
      if (!map) {
        map = {};
        answersByAttempt.set(ar.attempt_id, map);
      }
      map[ar.question_id] = {
        questionId: ar.question_id,
        selectedOptionIds: JSON.parse(ar.selected_option_ids_json || '[]'),
        essayAnswer: ar.essay_answer ?? '',
        isDoubtful: Boolean(ar.is_doubtful),
        savedAt: ar.saved_at,
        clientUpdatedAt: ar.client_updated_at ?? undefined,
      };
    }

    const attempts: StudentExamAttempt[] = (this.db.prepare('SELECT * FROM attempts').all() as any[]).map((r) => ({
      id: r.id,
      scheduleId: r.schedule_id,
      examId: r.exam_id,
      examTitle: r.exam_title,
      studentId: r.student_id,
      studentName: r.student_name,
      studentSchoolId: r.student_school_id,
      studentClass: r.student_class,
      startedAt: r.started_at,
      expiresAt: r.expires_at,
      submittedAt: r.submitted_at ?? null,
      status: r.status,
      answers: answersByAttempt.get(r.id) || {},
      questionOrder: JSON.parse(r.question_order_json || '[]'),
      optionOrders: r.option_orders_json ? JSON.parse(r.option_orders_json) : undefined,
      violationsCount: r.violations_count ?? 0,
      totalScore: r.total_score ?? null,
      maxScore: r.max_score ?? null,
      percentage: r.percentage ?? null,
      isPassed: r.is_passed === null || r.is_passed === undefined ? null : Boolean(r.is_passed),
      clientIp: r.client_ip,
      userAgent: r.user_agent ?? undefined,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));

    const results: ExamResultRecord[] = (this.db.prepare('SELECT * FROM results').all() as any[]).map((r) => ({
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
      startedAt: r.started_at,
      submittedAt: r.submitted_at,
      totalPointsEarned: r.total_points_earned,
      totalPointsMax: r.total_points_max,
      finalScore: r.final_score ?? null,
      percentage: r.percentage ?? null,
      isPassed: r.is_passed === null || r.is_passed === undefined ? null : Boolean(r.is_passed),
      passingScore: r.passing_score,
      gradingStatus: r.grading_status,
      isPublished: Boolean(r.is_published),
      publishedAt: r.published_at ?? null,
      publishedBy: r.published_by ?? null,
      hasEssay: Boolean(r.has_essay),
      unreviewedEssayCount: r.unreviewed_essay_count,
      correctCount: r.correct_count,
      wrongCount: r.wrong_count,
      emptyCount: r.empty_count,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));

    const questionScores: QuestionScoreRecord[] = (
      this.db.prepare('SELECT * FROM question_scores ORDER BY question_number ASC').all() as any[]
    ).map((r) => ({
      id: r.id,
      examResultId: r.exam_result_id,
      attemptId: r.attempt_id,
      questionId: r.question_id,
      questionNumber: r.question_number,
      questionText: r.question_text,
      questionType: r.question_type,
      weight: r.weight,
      pointsEarned: r.points_earned,
      isCorrect: r.is_correct === null || r.is_correct === undefined ? null : Boolean(r.is_correct),
      selectedOptionIds: JSON.parse(r.selected_option_ids_json || '[]'),
      essayAnswer: r.essay_answer ?? '',
      correctOptionIds: r.correct_option_ids_json ? JSON.parse(r.correct_option_ids_json) : undefined,
      scoringMethod: r.scoring_method || 'exact',
      isManuallyGraded: Boolean(r.is_manually_graded),
      teacherNotes: r.teacher_notes ?? undefined,
      gradedBy: r.graded_by ?? undefined,
      gradedAt: r.graded_at ?? undefined,
    }));

    const essayGrades: EssayGradeRecord[] = (this.db.prepare('SELECT * FROM essay_grades').all() as any[]).map((r) => ({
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
      questionNumber: r.question_number,
      questionText: r.question_text,
      studentAnswer: r.student_answer,
      maxScore: r.max_score,
      scoreGiven: r.score_given ?? null,
      feedback: r.feedback ?? '',
      status: r.status,
      gradedBy: r.graded_by ?? null,
      gradedByName: r.graded_by_name ?? null,
      gradedAt: r.graded_at ?? null,
      rubric: r.rubric ?? undefined,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));

    const gradePublications: GradePublicationRecord[] = (
      this.db.prepare('SELECT * FROM grade_publications').all() as any[]
    ).map((r) => ({
      id: r.id,
      examId: r.exam_id,
      scheduleId: r.schedule_id,
      examResultId: r.exam_result_id ?? undefined,
      publishedBy: r.published_by,
      publishedByName: r.published_by_name,
      publishedRole: r.published_role,
      publishedAt: r.published_at,
      status: r.status,
      notes: r.notes ?? undefined,
    }));

    const gradeChangeLogs: GradeChangeLog[] = (
      this.db.prepare('SELECT * FROM grade_change_logs').all() as any[]
    ).map((r) => ({
      id: r.id,
      examResultId: r.exam_result_id,
      attemptId: r.attempt_id,
      studentId: r.student_id,
      studentName: r.student_name,
      examId: r.exam_id,
      examTitle: r.exam_title,
      previousScore: r.previous_score ?? null,
      newScore: r.new_score,
      reason: r.reason,
      changedBy: r.changed_by,
      changedByName: r.changed_by_name,
      changedByRole: r.changed_by_role,
      createdAt: r.created_at,
    }));

    const refreshTokens: RefreshToken[] = (this.db.prepare('SELECT * FROM refresh_tokens').all() as any[]).map((r) => ({
      id: r.id,
      userId: r.user_id,
      token: r.token,
      expiresAt: r.expires_at,
      revoked: Boolean(r.revoked),
      createdAt: r.created_at,
      userAgent: r.user_agent ?? undefined,
      ipAddress: r.ip_address ?? undefined,
    }));

    const auditLogs: AuditLog[] = (
      this.db.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 1000').all() as any[]
    ).map((r) => ({
      id: r.id,
      userId: r.user_id ?? null,
      username: r.username,
      action: r.action,
      resource: r.resource,
      resourceId: r.resource_id ?? undefined,
      details: r.details,
      ipAddress: r.ip_address,
      userAgent: r.user_agent ?? undefined,
      createdAt: r.created_at,
    }));

    const examRecords: ExamSessionRecord[] = (this.db.prepare('SELECT * FROM exam_records').all() as any[]).map((r) => ({
      id: r.id,
      userId: r.user_id,
      examId: r.exam_id,
      examTitle: r.exam_title,
      score: r.score ?? undefined,
      submittedAt: r.submitted_at ?? undefined,
      status: r.status,
    }));

    const settingsRow = this.db.prepare("SELECT * FROM system_settings WHERE id = 'global'").get() as any;
    const systemSettings: SystemSettings | undefined = settingsRow
      ? {
          id: settingsRow.id,
          schoolName: settingsRow.school_name,
          npsn: settingsRow.npsn,
          city: settingsRow.city,
          academicYear: settingsRow.academic_year,
          semester: settingsRow.semester === 'Ganjil' ? 'Ganjil' : 'Genap',
          defaultPassingScore: settingsRow.default_passing_score,
          maxTabSwitchViolations: settingsRow.max_tab_switch_violations,
          allowStudentScorePreview: Boolean(settingsRow.allow_student_score_preview),
          updatedBy: settingsRow.updated_by,
          updatedAt: settingsRow.updated_at,
        }
      : undefined;

    const announcements: SchoolAnnouncement[] = (
      this.db.prepare('SELECT * FROM announcements ORDER BY updated_at DESC').all() as any[]
    ).map((r) => ({
      id: r.id,
      title: r.title,
      content: r.content,
      category: r.category,
      targetAudience: r.target_audience,
      isActive: Boolean(r.is_active),
      createdBy: r.created_by,
      createdByName: r.created_by_name,
      createdAt: r.created_at,
      updatedAt: r.updated_at,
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

  public syncAll(state: FullDatabaseState): void {
    this.transaction(() => {
      this.db.exec(`
        DELETE FROM student_answers;
        DELETE FROM question_scores;
        DELETE FROM essay_grades;
        DELETE FROM grade_publications;
        DELETE FROM grade_change_logs;
        DELETE FROM results;
        DELETE FROM attempts;
        DELETE FROM schedules;
        DELETE FROM exam_snapshots;
        DELETE FROM exams;
        DELETE FROM answer_keys;
        DELETE FROM questions;
        DELETE FROM subjects;
        DELETE FROM classes;
        DELETE FROM departments;
        DELETE FROM refresh_tokens;
        DELETE FROM audit_logs;
        DELETE FROM exam_records;
        DELETE FROM users;
        DELETE FROM announcements;
      `);

      for (const u of state.users) this.upsertUser(u);
      for (const c of state.classes) this.upsertClass(c);
      for (const d of state.departments || []) this.upsertDepartment(d);
      for (const s of state.subjects) this.upsertSubject(s);
      for (const q of state.questions) this.upsertQuestion(q);
      for (const k of state.answerKeys) this.upsertAnswerKey(k);
      for (const e of state.exams) this.upsertExam(e);
      for (const sn of state.examSnapshots) this.upsertExamSnapshot(sn);
      for (const sch of state.schedules) this.upsertSchedule(sch);
      for (const a of state.attempts) this.upsertAttempt(a, true);
      for (const r of state.results) this.upsertResult(r);
      for (const qs of state.questionScores) this.upsertQuestionScore(qs);
      for (const eg of state.essayGrades) this.upsertEssayGrade(eg);
      for (const gp of state.gradePublications) this.insertGradePublication(gp);
      for (const gc of state.gradeChangeLogs) this.insertGradeChangeLog(gc);
      for (const rt of state.refreshTokens) this.upsertRefreshToken(rt);
      for (const al of state.auditLogs) this.insertAuditLog(al);
      for (const er of state.examRecords) this.upsertExamRecord(er);
      if (state.systemSettings) this.upsertSystemSettings(state.systemSettings);
      for (const ann of state.announcements || []) this.upsertAnnouncement(ann);
    });
  }

  public upsertUser(u: User) {
    this.db.prepare(`
      INSERT INTO users (id, username, email, full_name, role, status, school_id, class_name, password_hash, created_at, updated_at, deleted_at, last_login_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        username=excluded.username,
        email=excluded.email,
        full_name=excluded.full_name,
        role=excluded.role,
        status=excluded.status,
        school_id=excluded.school_id,
        class_name=excluded.class_name,
        password_hash=excluded.password_hash,
        updated_at=excluded.updated_at,
        deleted_at=excluded.deleted_at,
        last_login_at=excluded.last_login_at
    `).run(
      u.id, u.username, u.email, u.fullName, u.role, u.status,
      u.schoolId ?? null, u.className ?? null, u.passwordHash,
      u.createdAt, u.updatedAt, u.deletedAt ?? null, u.lastLoginAt ?? null
    );
  }

  public upsertClass(c: SchoolClass) {
    this.db.prepare(`
      INSERT INTO classes (id, name, grade_level, major, homeroom_teacher, created_at, updated_at, deleted_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name=excluded.name,
        grade_level=excluded.grade_level,
        major=excluded.major,
        homeroom_teacher=excluded.homeroom_teacher,
        updated_at=excluded.updated_at,
        deleted_at=excluded.deleted_at
    `).run(c.id, c.name, c.gradeLevel, c.major, c.homeroomTeacher ?? null, c.createdAt, c.updatedAt, c.deletedAt ?? null);
  }

  public upsertDepartment(d: SchoolDepartment) {
    this.db.prepare(`
      INSERT INTO departments (id, code, name, description, created_at, updated_at, deleted_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        code=excluded.code,
        name=excluded.name,
        description=excluded.description,
        updated_at=excluded.updated_at,
        deleted_at=excluded.deleted_at
    `).run(d.id, d.code, d.name, d.description ?? '', d.createdAt, d.updatedAt, d.deletedAt ?? null);
  }

  public upsertSubject(s: Subject) {
    this.db.prepare(`
      INSERT INTO subjects (id, code, name, department)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        code=excluded.code,
        name=excluded.name,
        department=excluded.department
    `).run(s.id, s.code, s.name, s.department);
  }

  public deleteSubjectById(id: string) {
    this.db.prepare(`DELETE FROM subjects WHERE id = ?`).run(id);
  }

  public upsertAnnouncement(a: SchoolAnnouncement) {
    this.db.prepare(`
      INSERT INTO announcements (id, title, content, category, target_audience, is_active, created_by, created_by_name, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        title=excluded.title,
        content=excluded.content,
        category=excluded.category,
        target_audience=excluded.target_audience,
        is_active=excluded.is_active,
        updated_at=excluded.updated_at
    `).run(
      a.id,
      a.title,
      a.content,
      a.category,
      a.targetAudience,
      a.isActive ? 1 : 0,
      a.createdBy,
      a.createdByName,
      a.createdAt,
      a.updatedAt
    );
  }

  public deleteAnnouncementById(id: string) {
    this.db.prepare(`DELETE FROM announcements WHERE id = ?`).run(id);
  }

  public upsertQuestion(q: Question) {
    this.db.prepare(`
      INSERT INTO questions (id, subject_id, subject_name, grade_level, major, topic, type, question_text, image_url, attachment_name, options_json, weight, difficulty, status, author_id, author_name, created_at, updated_at, deleted_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        subject_id=excluded.subject_id,
        subject_name=excluded.subject_name,
        grade_level=excluded.grade_level,
        major=excluded.major,
        topic=excluded.topic,
        type=excluded.type,
        question_text=excluded.question_text,
        image_url=excluded.image_url,
        attachment_name=excluded.attachment_name,
        options_json=excluded.options_json,
        weight=excluded.weight,
        difficulty=excluded.difficulty,
        status=excluded.status,
        author_id=excluded.author_id,
        author_name=excluded.author_name,
        updated_at=excluded.updated_at,
        deleted_at=excluded.deleted_at
    `).run(
      q.id, q.subjectId, q.subjectName, q.gradeLevel, q.major, q.topic, q.type,
      q.questionText, q.imageUrl ?? null, q.attachmentName ?? null,
      JSON.stringify(q.options || []), q.weight, q.difficulty, q.status,
      q.authorId, q.authorName, q.createdAt, q.updatedAt, q.deletedAt ?? null
    );
  }

  public upsertAnswerKey(k: AnswerKeyData) {
    this.db.prepare(`
      INSERT INTO answer_keys (question_id, question_type, correct_option_ids_json, accepted_answers_json, case_sensitive, essay_rubric, scoring_method, explanation, updated_at, updated_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(question_id) DO UPDATE SET
        question_type=excluded.question_type,
        correct_option_ids_json=excluded.correct_option_ids_json,
        accepted_answers_json=excluded.accepted_answers_json,
        case_sensitive=excluded.case_sensitive,
        essay_rubric=excluded.essay_rubric,
        scoring_method=excluded.scoring_method,
        explanation=excluded.explanation,
        updated_at=excluded.updated_at,
        updated_by=excluded.updated_by
    `).run(
      k.questionId, k.questionType, JSON.stringify(k.correctOptionIds || []),
      k.acceptedAnswers ? JSON.stringify(k.acceptedAnswers) : null,
      k.caseSensitive ? 1 : 0,
      k.essayRubric ?? null, k.scoringMethod ?? null, k.explanation ?? null, k.updatedAt, k.updatedBy || 'system'
    );
  }

  public upsertExam(e: Exam) {
    this.db.prepare(`
      INSERT INTO exams (
        id, title, description, subject_id, subject_name, target_grade, target_classes_json, start_time, end_time,
        teacher_id, teacher_name, question_ids_json, total_questions, total_weight,
        duration_minutes, passing_score, shuffle_questions, shuffle_options, review_policy,
        auto_publish_results, exam_password_hash, status, is_locked, locked_at, created_at, updated_at, deleted_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        title=excluded.title,
        description=excluded.description,
        subject_id=excluded.subject_id,
        subject_name=excluded.subject_name,
        target_grade=excluded.target_grade,
        target_classes_json=excluded.target_classes_json,
        start_time=excluded.start_time,
        end_time=excluded.end_time,
        teacher_id=excluded.teacher_id,
        teacher_name=excluded.teacher_name,
        question_ids_json=excluded.question_ids_json,
        total_questions=excluded.total_questions,
        total_weight=excluded.total_weight,
        duration_minutes=excluded.duration_minutes,
        passing_score=excluded.passing_score,
        shuffle_questions=excluded.shuffle_questions,
        shuffle_options=excluded.shuffle_options,
        review_policy=excluded.review_policy,
        auto_publish_results=excluded.auto_publish_results,
        exam_password_hash=excluded.exam_password_hash,
        status=excluded.status,
        is_locked=excluded.is_locked,
        locked_at=excluded.locked_at,
        updated_at=excluded.updated_at,
        deleted_at=excluded.deleted_at
    `).run(
      e.id, e.title, e.description, e.subjectId, e.subjectName, e.targetGrade,
      e.targetClasses ? JSON.stringify(e.targetClasses) : null,
      e.startTime ?? null, e.endTime ?? null,
      e.teacherId, e.teacherName, JSON.stringify(e.questionIds || []),
      e.totalQuestions, e.totalWeight, e.durationMinutes, e.passingScore,
      e.shuffleQuestions ? 1 : 0, e.shuffleOptions ? 1 : 0, e.reviewPolicy,
      e.autoPublishResults ? 1 : 0, e.examPasswordHash ?? null,
      e.status, e.isLocked ? 1 : 0, e.lockedAt ?? null, e.createdAt, e.updatedAt, e.deletedAt ?? null
    );
  }

  public upsertExamSnapshot(sn: ExamQuestionSnapshot) {
    this.db.prepare(`
      INSERT INTO exam_snapshots (id, exam_id, question_id, order_index, question_text, image_url, attachment_name, type, options_json, weight, correct_option_ids_json, accepted_answers_json, case_sensitive, essay_rubric, scoring_method, explanation, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        order_index=excluded.order_index,
        question_text=excluded.question_text,
        image_url=excluded.image_url,
        attachment_name=excluded.attachment_name,
        type=excluded.type,
        options_json=excluded.options_json,
        weight=excluded.weight,
        correct_option_ids_json=excluded.correct_option_ids_json,
        accepted_answers_json=excluded.accepted_answers_json,
        case_sensitive=excluded.case_sensitive,
        essay_rubric=excluded.essay_rubric,
        scoring_method=excluded.scoring_method,
        explanation=excluded.explanation,
        created_at=excluded.created_at
    `).run(
      sn.id, sn.examId, sn.questionId, sn.orderIndex, sn.questionText,
      sn.imageUrl ?? null, sn.attachmentName ?? null, sn.type,
      JSON.stringify(sn.options || []), sn.weight, JSON.stringify(sn.correctOptionIds || []),
      sn.acceptedAnswers ? JSON.stringify(sn.acceptedAnswers) : null,
      sn.caseSensitive ? 1 : 0,
      sn.essayRubric ?? null, sn.scoringMethod ?? null, sn.explanation ?? null, sn.createdAt
    );
  }

  public replaceExamSnapshots(examId: string, snapshots: ExamQuestionSnapshot[]) {
    this.db.prepare('DELETE FROM exam_snapshots WHERE exam_id = ?').run(examId);
    for (const sn of snapshots) {
      this.upsertExamSnapshot(sn);
    }
  }

  public upsertSchedule(s: ExamSchedule) {
    this.db.prepare(`
      INSERT INTO schedules (
        id, exam_id, exam_title, subject_name, session_name, target_classes_json, assigned_student_ids_json,
        start_time, end_time, duration_minutes, token, require_token, exam_password_hash,
        proctor_id, proctor_name, status, created_at, updated_at, deleted_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        exam_id=excluded.exam_id,
        exam_title=excluded.exam_title,
        subject_name=excluded.subject_name,
        session_name=excluded.session_name,
        target_classes_json=excluded.target_classes_json,
        assigned_student_ids_json=excluded.assigned_student_ids_json,
        start_time=excluded.start_time,
        end_time=excluded.end_time,
        duration_minutes=excluded.duration_minutes,
        token=excluded.token,
        require_token=excluded.require_token,
        exam_password_hash=excluded.exam_password_hash,
        proctor_id=excluded.proctor_id,
        proctor_name=excluded.proctor_name,
        status=excluded.status,
        updated_at=excluded.updated_at,
        deleted_at=excluded.deleted_at
    `).run(
      s.id, s.examId, s.examTitle, s.subjectName, s.sessionName,
      JSON.stringify(s.targetClasses || []), JSON.stringify(s.assignedStudentIds || []),
      s.startTime, s.endTime, s.durationMinutes, s.token, s.requireToken ? 1 : 0,
      s.examPasswordHash ?? null, s.proctorId, s.proctorName, s.status,
      s.createdAt, s.updatedAt, s.deletedAt ?? null
    );
  }

  public upsertAttempt(a: StudentExamAttempt, includeAnswers = false) {
    this.db.prepare(`
      INSERT INTO attempts (
        id, schedule_id, exam_id, exam_title, student_id, student_name, student_school_id, student_class,
        started_at, expires_at, submitted_at, status, question_order_json, option_orders_json,
        violations_count, total_score, max_score, percentage, is_passed, client_ip, user_agent, created_at, updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        submitted_at=excluded.submitted_at,
        status=excluded.status,
        question_order_json=excluded.question_order_json,
        option_orders_json=excluded.option_orders_json,
        violations_count=excluded.violations_count,
        total_score=excluded.total_score,
        max_score=excluded.max_score,
        percentage=excluded.percentage,
        is_passed=excluded.is_passed,
        updated_at=excluded.updated_at
    `).run(
      a.id, a.scheduleId, a.examId, a.examTitle, a.studentId, a.studentName,
      a.studentSchoolId, a.studentClass, a.startedAt, a.expiresAt, a.submittedAt ?? null,
      a.status, JSON.stringify(a.questionOrder || []),
      a.optionOrders ? JSON.stringify(a.optionOrders) : null,
      a.violationsCount ?? 0, a.totalScore ?? null, a.maxScore ?? null,
      a.percentage ?? null,
      a.isPassed === null || a.isPassed === undefined ? null : (a.isPassed ? 1 : 0),
      a.clientIp, a.userAgent ?? null, a.createdAt, a.updatedAt
    );

    if (includeAnswers && a.answers) {
      for (const ans of Object.values(a.answers)) {
        this.upsertStudentAnswer(a.id, ans);
      }
    }
  }

  public upsertStudentAnswer(attemptId: string, ans: StudentAnswerRecord) {
    this.db.prepare(`
      INSERT INTO student_answers (attempt_id, question_id, selected_option_ids_json, essay_answer, is_doubtful, saved_at, client_updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(attempt_id, question_id) DO UPDATE SET
        selected_option_ids_json=excluded.selected_option_ids_json,
        essay_answer=excluded.essay_answer,
        is_doubtful=excluded.is_doubtful,
        saved_at=excluded.saved_at,
        client_updated_at=excluded.client_updated_at
    `).run(
      attemptId,
      ans.questionId,
      JSON.stringify(ans.selectedOptionIds || []),
      ans.essayAnswer ?? '',
      ans.isDoubtful ? 1 : 0,
      ans.savedAt,
      ans.clientUpdatedAt ?? null
    );
  }

  /**
   * Atomically flips an in_progress attempt to submitted/timed_out in SQLite.
   * Returns true only for the single winning request when concurrent submits race.
   */
  public atomicMarkAttemptSubmitted(
    attemptId: string,
    status: 'submitted' | 'timed_out' | 'force_submitted',
    submittedAt: string
  ): boolean {
    const info = this.db.prepare(`
      UPDATE attempts
      SET status = ?, submitted_at = ?, updated_at = ?
      WHERE id = ? AND status = 'in_progress'
    `).run(status, submittedAt, submittedAt, attemptId);
    return Number(info.changes || 0) === 1;
  }

  public deleteAttemptsForRetake(scheduleId: string, studentId: string): number {
    const rows = this.db.prepare('SELECT id FROM attempts WHERE schedule_id = ? AND student_id = ?').all(scheduleId, studentId) as Array<{ id: string }>;
    for (const row of rows) {
      this.db.prepare('DELETE FROM question_scores WHERE attempt_id = ?').run(row.id);
      this.db.prepare('DELETE FROM essay_grades WHERE attempt_id = ?').run(row.id);
      this.db.prepare('DELETE FROM results WHERE attempt_id = ?').run(row.id);
      this.db.prepare('DELETE FROM student_answers WHERE attempt_id = ?').run(row.id);
      this.db.prepare('DELETE FROM attempts WHERE id = ?').run(row.id);
    }
    return rows.length;
  }

  public upsertResult(r: ExamResultRecord) {
    this.db.prepare(`
      INSERT INTO results (
        id, attempt_id, schedule_id, exam_id, student_id, student_name, student_school_id, student_class,
        subject_name, exam_title, session_name, started_at, submitted_at,
        total_points_earned, total_points_max, final_score, percentage, is_passed, passing_score,
        grading_status, is_published, published_at, published_by, has_essay, unreviewed_essay_count,
        correct_count, wrong_count, empty_count, created_at, updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        total_points_earned=excluded.total_points_earned,
        total_points_max=excluded.total_points_max,
        final_score=excluded.final_score,
        percentage=excluded.percentage,
        is_passed=excluded.is_passed,
        grading_status=excluded.grading_status,
        is_published=excluded.is_published,
        published_at=excluded.published_at,
        published_by=excluded.published_by,
        has_essay=excluded.has_essay,
        unreviewed_essay_count=excluded.unreviewed_essay_count,
        correct_count=excluded.correct_count,
        wrong_count=excluded.wrong_count,
        empty_count=excluded.empty_count,
        updated_at=excluded.updated_at
    `).run(
      r.id, r.attemptId, r.scheduleId, r.examId, r.studentId, r.studentName, r.studentSchoolId, r.studentClass,
      r.subjectName, r.examTitle, r.sessionName, r.startedAt, r.submittedAt,
      r.totalPointsEarned, r.totalPointsMax, r.finalScore ?? null, r.percentage ?? null,
      r.isPassed === null || r.isPassed === undefined ? null : (r.isPassed ? 1 : 0),
      r.passingScore, r.gradingStatus,
      r.isPublished ? 1 : 0, r.publishedAt ?? null, r.publishedBy ?? null,
      r.hasEssay ? 1 : 0, r.unreviewedEssayCount,
      r.correctCount, r.wrongCount, r.emptyCount, r.createdAt, r.updatedAt
    );
  }

  public upsertQuestionScore(qs: QuestionScoreRecord) {
    this.db.prepare(`
      INSERT INTO question_scores (
        id, exam_result_id, attempt_id, question_id, question_number, question_text, question_type,
        weight, points_earned, is_correct, selected_option_ids_json, essay_answer, correct_option_ids_json,
        scoring_method, is_manually_graded, teacher_notes, graded_by, graded_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        points_earned=excluded.points_earned,
        is_correct=excluded.is_correct,
        selected_option_ids_json=excluded.selected_option_ids_json,
        essay_answer=excluded.essay_answer,
        correct_option_ids_json=excluded.correct_option_ids_json,
        scoring_method=excluded.scoring_method,
        is_manually_graded=excluded.is_manually_graded,
        teacher_notes=excluded.teacher_notes,
        graded_by=excluded.graded_by,
        graded_at=excluded.graded_at
    `).run(
      qs.id, qs.examResultId, qs.attemptId, qs.questionId, qs.questionNumber, qs.questionText, qs.questionType,
      qs.weight, qs.pointsEarned,
      qs.isCorrect === null || qs.isCorrect === undefined ? null : (qs.isCorrect ? 1 : 0),
      JSON.stringify(qs.selectedOptionIds || []),
      qs.essayAnswer ?? '',
      qs.correctOptionIds ? JSON.stringify(qs.correctOptionIds) : null,
      qs.scoringMethod || 'exact',
      qs.isManuallyGraded ? 1 : 0,
      qs.teacherNotes ?? null,
      qs.gradedBy ?? null,
      qs.gradedAt ?? null
    );
  }

  public upsertEssayGrade(eg: EssayGradeRecord) {
    this.db.prepare(`
      INSERT INTO essay_grades (
        id, exam_result_id, attempt_id, question_id, student_id, student_name, student_school_id, student_class,
        exam_id, exam_title, subject_name, question_number, question_text, student_answer,
        max_score, score_given, feedback, status, graded_by, graded_by_name, graded_at, rubric, created_at, updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        student_answer=excluded.student_answer,
        score_given=excluded.score_given,
        feedback=excluded.feedback,
        status=excluded.status,
        graded_by=excluded.graded_by,
        graded_by_name=excluded.graded_by_name,
        graded_at=excluded.graded_at,
        updated_at=excluded.updated_at
    `).run(
      eg.id, eg.examResultId, eg.attemptId, eg.questionId, eg.studentId, eg.studentName, eg.studentSchoolId, eg.studentClass,
      eg.examId, eg.examTitle, eg.subjectName, eg.questionNumber, eg.questionText, eg.studentAnswer,
      eg.maxScore, eg.scoreGiven ?? null, eg.feedback ?? '', eg.status,
      eg.gradedBy ?? null, eg.gradedByName ?? null, eg.gradedAt ?? null, eg.rubric ?? null,
      eg.createdAt, eg.updatedAt
    );
  }

  public insertGradePublication(gp: GradePublicationRecord) {
    this.db.prepare(`
      INSERT OR REPLACE INTO grade_publications (id, exam_id, schedule_id, exam_result_id, published_by, published_by_name, published_role, published_at, status, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      gp.id, gp.examId, gp.scheduleId, gp.examResultId ?? null,
      gp.publishedBy, gp.publishedByName, gp.publishedRole, gp.publishedAt, gp.status, gp.notes ?? null
    );
  }

  public insertGradeChangeLog(gc: GradeChangeLog) {
    this.db.prepare(`
      INSERT OR REPLACE INTO grade_change_logs (id, exam_result_id, attempt_id, student_id, student_name, exam_id, exam_title, previous_score, new_score, reason, changed_by, changed_by_name, changed_by_role, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      gc.id, gc.examResultId, gc.attemptId, gc.studentId, gc.studentName, gc.examId, gc.examTitle,
      gc.previousScore ?? null, gc.newScore, gc.reason,
      gc.changedBy, gc.changedByName, gc.changedByRole, gc.createdAt
    );
  }

  public upsertRefreshToken(rt: RefreshToken) {
    this.db.prepare(`
      INSERT OR REPLACE INTO refresh_tokens (id, user_id, token, expires_at, revoked, created_at, user_agent, ip_address)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(rt.id, rt.userId, rt.token, rt.expiresAt, rt.revoked ? 1 : 0, rt.createdAt, rt.userAgent ?? null, rt.ipAddress ?? null);
  }

  public insertAuditLog(al: AuditLog) {
    this.db.prepare(`
      INSERT OR REPLACE INTO audit_logs (id, user_id, username, action, resource, resource_id, details, ip_address, user_agent, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(al.id, al.userId ?? null, al.username, al.action, al.resource, al.resourceId ?? null, al.details, al.ipAddress, al.userAgent ?? null, al.createdAt);
  }

  public upsertExamRecord(er: ExamSessionRecord) {
    this.db.prepare(`
      INSERT OR REPLACE INTO exam_records (id, user_id, exam_id, exam_title, score, submitted_at, status)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(er.id, er.userId, er.examId, er.examTitle, er.score ?? null, er.submittedAt ?? null, er.status);
  }

  public upsertSystemSettings(s: SystemSettings) {
    this.db.prepare(`
      INSERT INTO system_settings (
        id, school_name, npsn, city, academic_year, semester,
        default_passing_score, max_tab_switch_violations, allow_student_score_preview,
        updated_by, updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        school_name=excluded.school_name,
        npsn=excluded.npsn,
        city=excluded.city,
        academic_year=excluded.academic_year,
        semester=excluded.semester,
        default_passing_score=excluded.default_passing_score,
        max_tab_switch_violations=excluded.max_tab_switch_violations,
        allow_student_score_preview=excluded.allow_student_score_preview,
        updated_by=excluded.updated_by,
        updated_at=excluded.updated_at
    `).run(
      s.id, s.schoolName, s.npsn, s.city, s.academicYear, s.semester,
      s.defaultPassingScore, s.maxTabSwitchViolations, s.allowStudentScorePreview ? 1 : 0,
      s.updatedBy, s.updatedAt
    );
  }

  // ================= BACKUP & RESTORE =================
  public getBackupDir(): string {
    return this.backupDir;
  }

  public resolveSafeBackupPath(filename: string): string {
    const cleanName = path.basename(filename);
    if (!cleanName.endsWith('.db') && !cleanName.endsWith('.json')) {
      throw new Error('Nama file backup tidak valid (harus berakhiran .json atau .db)');
    }
    const resolved = path.resolve(this.backupDir, cleanName);
    if (!resolved.startsWith(this.backupDir + path.sep)) {
      throw new Error('Akses file backup ditolak');
    }
    return resolved;
  }

  public async createHotBackup(customLabel?: string): Promise<BackupMetadata> {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const safeLabel = customLabel ? `_${customLabel.replace(/[^a-zA-Z0-9_-]/g, '')}` : '';
    const filename = `cbt46_backup_${stamp}${safeLabel}.json`;
    const destPath = this.resolveSafeBackupPath(filename);

    const state = this.loadAll();
    const payload = JSON.stringify(
      {
        format: 'cbt46-snapshot-v1',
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
      .filter((f) => (f.endsWith('.json') || f.endsWith('.db')) && !f.startsWith('_restore_candidate_'))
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
    const magic = buffer.subarray(0, 16).toString('utf8');
    if (magic === 'SQLite format 3\0') {
      const tempFile = path.join(this.backupDir, `_restore_candidate_${Date.now()}.db`);
      fs.writeFileSync(tempFile, buffer);
      try {
        return await this.restoreFromFilePath(tempFile);
      } finally {
        if (fs.existsSync(tempFile)) {
          fs.unlinkSync(tempFile);
        }
      }
    }

    let parsed: any;
    try {
      parsed = JSON.parse(buffer.toString('utf-8'));
    } catch {
      throw new Error('File bukan format backup JSON (.json) atau SQLite (.db) yang valid');
    }
    const state: FullDatabaseState | undefined = parsed?.state || parsed;
    if (!state || !Array.isArray(state.users) || !Array.isArray(state.exams) || !Array.isArray(state.schedules)) {
      throw new Error('Struktur file backup JSON tidak valid');
    }
    const safety = await this.createHotBackup('pre_restore');
    this.syncAll(state);
    return { safetyBackup: safety.filename };
  }

  public async restoreFromBackupFilename(filename: string): Promise<{ safetyBackup: string }> {
    const sourcePath = this.resolveSafeBackupPath(filename);
    if (!fs.existsSync(sourcePath)) {
      throw new Error('File backup tidak ditemukan');
    }
    if (sourcePath.endsWith('.json')) {
      const buf = fs.readFileSync(sourcePath);
      return this.restoreFromBackupBuffer(buf);
    }
    return this.restoreFromFilePath(sourcePath);
  }

  private async restoreFromFilePath(sourcePath: string): Promise<{ safetyBackup: string }> {
    const checkConn = new DatabaseSync(sourcePath, { readOnly: true });
    try {
      const check = checkConn.prepare('PRAGMA integrity_check;').get() as { integrity_check: string };
      if (!check || check.integrity_check !== 'ok') {
        throw new Error('File backup rusak (gagal pemeriksaan integritas SQLite)');
      }
      const tables = (
        checkConn.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as Array<{ name: string }>
      ).map((t) => t.name);
      for (const reqTable of ['users', 'classes', 'questions', 'exams', 'schedules', 'attempts']) {
        if (!tables.includes(reqTable)) {
          throw new Error(`File backup tidak valid: tabel "${reqTable}" tidak ditemukan`);
        }
      }
    } finally {
      checkConn.close();
    }

    // Automatic safety snapshot before overwriting
    const safety = await this.createHotBackup('pre_restore');

    this.db.close();
    try {
      for (const suffix of ['', '-wal', '-shm']) {
        const target = `${this.dbPath}${suffix}`;
        if (suffix && fs.existsSync(target)) {
          fs.unlinkSync(target);
        }
      }
      fs.copyFileSync(sourcePath, this.dbPath);
      this.db = this.openDatabase(this.dbPath);
      this.initSchema();
    } catch (err) {
      if (!this.db.isOpen) {
        const safetyPath = this.resolveSafeBackupPath(safety.filename);
        fs.copyFileSync(safetyPath, this.dbPath);
        this.db = this.openDatabase(this.dbPath);
      }
      throw err;
    }

    return { safetyBackup: safety.filename };
  }
}
