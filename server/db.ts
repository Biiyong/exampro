import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';
import { 
  User, 
  RefreshToken, 
  AuditLog, 
  ExamSessionRecord, 
  UserSanitized,
  Subject,
  Question,
  AnswerKeyData,
  Exam,
  ExamQuestionSnapshot,
  QuestionType,
  QuestionDifficulty,
  QuestionStatus,
  ExamStatus,
  ScoringMethod,
  ExamSchedule,
  StudentAnswerRecord,
  StudentExamAttempt,
  ProctorStudentStatus,
  ScheduleStatus,
  AttemptStatus,
  GradingStatus,
  ExamResultRecord,
  QuestionScoreRecord,
  EssayGradeRecord,
  GradePublicationRecord,
  GradeChangeLog,
  ExamMonitoringData,
  SchoolClass,
  SchoolDepartment,
  ExamAccessState,
  StudentExamSessionInfo,
  StudentScheduleStatus,
  QuestionOption,
  BackupMetadata,
  SystemSettings,
  SchoolAnnouncement,
  ActivityChartPoint,
  ExamItemAnalysisQuestion,
  ExamItemAnalysisResponse
} from './types.ts';
import { SqliteStore, FullDatabaseState } from './sqliteStore.ts';
import { SupabaseStore, isSupabaseConfigured } from './supabaseStore.ts';

const DATA_DIR = process.env.VERCEL
  ? path.join('/tmp', 'cbt46-data')
  : path.resolve(process.cwd(), 'data');

type DatabaseSchema = FullDatabaseState;
type PersistenceStore = SqliteStore | SupabaseStore;

const DEFAULT_SYSTEM_SETTINGS: SystemSettings = {
  id: 'global',
  schoolName: 'SMK Negeri 46 Jakarta',
  npsn: '20103786',
  city: 'Kota Jakarta Timur',
  academicYear: '2025/2026',
  semester: 'Genap',
  defaultPassingScore: 75,
  maxTabSwitchViolations: 5,
  allowStudentScorePreview: false,
  updatedBy: 'system',
  updatedAt: new Date().toISOString(),
};

export class Database {
  private static instance: Database;
  private store: PersistenceStore;
  private supabaseStore: SupabaseStore | null = null;
  private readyPromise: Promise<void> | null = null;
  private lastSupabaseSyncAt = 0;
  private refreshingPromise: Promise<void> | null = null;
  private data: DatabaseSchema = {
    users: [],
    classes: [],
    departments: [],
    refreshTokens: [],
    auditLogs: [],
    examRecords: [],
    subjects: [],
    questions: [],
    answerKeys: [],
    exams: [],
    examSnapshots: [],
    schedules: [],
    attempts: [],
    results: [],
    questionScores: [],
    essayGrades: [],
    gradePublications: [],
    gradeChangeLogs: [],
    systemSettings: { ...DEFAULT_SYSTEM_SETTINGS },
    announcements: [],
  };

  private constructor() {
    if (isSupabaseConfigured()) {
      this.supabaseStore = new SupabaseStore();
      this.store = this.supabaseStore;
    } else {
      this.store = new SqliteStore();
      this.initLocalSync();
    }
  }

  public static getInstance(): Database {
    if (!Database.instance) {
      Database.instance = new Database();
    }
    return Database.instance;
  }

  public async ensureReady(forceRefresh = false): Promise<void> {
    if (!this.supabaseStore) return;
    if (!this.readyPromise) {
      this.readyPromise = this.initSupabaseAsync().catch((err) => {
        this.readyPromise = null;
        console.error('[Database] Supabase initialization failed:', err?.message || err);
        throw err;
      });
    }
    await this.readyPromise;

    // On Vercel serverless, refresh warm-instance cache frequently so multiple lambda instances stay consistent
    const staleThresholdMs = forceRefresh ? 0 : 250;
    if ((process.env.VERCEL || forceRefresh) && Date.now() - this.lastSupabaseSyncAt >= staleThresholdMs) {
      if (!this.refreshingPromise) {
        this.refreshingPromise = (async () => {
          try {
            await this.supabaseStore!.flush().catch(() => {});
            const fresh = await this.supabaseStore!.loadAllAsync();
            if (fresh && fresh.users && fresh.users.length > 0) {
              this.data = fresh;
            }
            this.lastSupabaseSyncAt = Date.now();
          } finally {
            this.refreshingPromise = null;
          }
        })();
      }
      await this.refreshingPromise;
    }
  }

  public async forceRefreshFromSupabase(): Promise<void> {
    await this.ensureReady(true);
  }

  public async flush(): Promise<void> {
    if (this.supabaseStore) {
      await this.supabaseStore.flush();
    }
  }

  public isUsingSupabase(): boolean {
    return Boolean(this.supabaseStore);
  }

  public async uploadQuestionImage(buffer: Buffer, fileName: string, mimeType: string): Promise<string> {
    if (this.supabaseStore) {
      return this.supabaseStore.uploadQuestionImage(buffer, fileName, mimeType);
    }
    const base64 = buffer.toString('base64');
    return `data:${mimeType};base64,${base64}`;
  }

  private normalizeAndSeedData(seedSync: () => void) {
    if (!this.data.systemSettings) {
      this.data.systemSettings = { ...DEFAULT_SYSTEM_SETTINGS };
    }
    if (!this.data.announcements) {
      this.data.announcements = [];
    }
    if (!this.data.departments) {
      this.data.departments = [];
    }

    this.ensureDepartmentsData();
    this.ensureClassesData();
    this.ensureSubjectsData();
    this.ensureSeedDemoData();
    this.ensureOfficialMajorsMigration();
    this.ensureAutoGradedOnlyMigration();
    seedSync();
  }

  private initLocalSync() {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const localStore = this.store as SqliteStore;
    if (!localStore.isEmpty()) {
      this.data = localStore.loadAll();
    }
    this.normalizeAndSeedData(() => {
      localStore.syncAll(this.data);
    });
  }

  private async initSupabaseAsync() {
    if (!this.supabaseStore) return;
    await this.supabaseStore.ensureSchemaIfDatabaseUrl();
    const empty = await this.supabaseStore.isEmptyAsync();
    if (!empty) {
      this.data = await this.supabaseStore.loadAllAsync();
    }
    this.normalizeAndSeedData(() => {});
    await this.supabaseStore.syncAllAsync(this.data, false);
    this.lastSupabaseSyncAt = Date.now();
  }

  private ensureSeedDemoData() {
    if ((this.data.users || []).length > 0) {
      return;
    }

    const now = Date.now();
    const nowISO = new Date(now).toISOString();
    const oneHourAgoISO = new Date(now - 60 * 60 * 1000).toISOString();
    const thirtyMinsAgoISO = new Date(now - 30 * 60 * 1000).toISOString();
    const fourHoursLaterISO = new Date(now + 4 * 60 * 60 * 1000).toISOString();
    const sixHoursLaterISO = new Date(now + 6 * 60 * 60 * 1000).toISOString();
    const tomorrowStartISO = new Date(now + 24 * 60 * 60 * 1000).toISOString();
    const tomorrowEndISO = new Date(now + 27 * 60 * 60 * 1000).toISOString();

    const adminHash = bcrypt.hashSync('Admin46!2026', 10);
    const teacherHash = bcrypt.hashSync('Guru46!2026', 10);
    const studentHash = bcrypt.hashSync('Siswa46!2026', 10);
    const examPwdHash = bcrypt.hashSync('UJIAN46', 10);

    // 1. Seed Demo Users (Admin, Bootstrapped Google Admin, Teachers, Students)
    this.data.users = [
      {
        id: 'usr_admin_01',
        username: 'admin',
        email: 'admin@smkn46jkt.sch.id',
        fullName: 'Administrator CBT 46',
        role: 'admin',
        status: 'active',
        schoolId: 'ADM-001',
        passwordHash: adminHash,
        createdAt: nowISO,
        updatedAt: nowISO,
        deletedAt: null,
        lastLoginAt: null,
      },
      {
        id: 'usr_admin_02',
        username: 'mhmmdhabibi',
        email: 'mhmmdhabibi100@gmail.com',
        fullName: 'Muhammad Habibi',
        role: 'admin',
        status: 'active',
        schoolId: 'ADM-002',
        passwordHash: adminHash,
        createdAt: nowISO,
        updatedAt: nowISO,
        deletedAt: null,
        lastLoginAt: null,
      },
      {
        id: 'usr_teacher_01',
        username: 'guru.budi',
        email: 'budi.santoso@smkn46jkt.sch.id',
        fullName: 'Budi Santoso, S.Kom',
        role: 'teacher',
        status: 'active',
        schoolId: 'NIP-19850101',
        passwordHash: teacherHash,
        createdAt: nowISO,
        updatedAt: nowISO,
        deletedAt: null,
        lastLoginAt: null,
      },
      {
        id: 'usr_teacher_02',
        username: 'guru.dewi',
        email: 'dewi.lestari@smkn46jkt.sch.id',
        fullName: 'Dewi Lestari, S.Pd',
        role: 'teacher',
        status: 'active',
        schoolId: 'NIP-19880315',
        passwordHash: teacherHash,
        createdAt: nowISO,
        updatedAt: nowISO,
        deletedAt: null,
        lastLoginAt: null,
      },
      {
        id: 'usr_student_01',
        username: 'siswa.ahmad',
        email: 'ahmad.fauzi@siswa.smkn46jkt.sch.id',
        fullName: 'Ahmad Fauzi',
        role: 'student',
        status: 'active',
        schoolId: '54201',
        className: 'XII RPL 1',
        passwordHash: studentHash,
        createdAt: nowISO,
        updatedAt: nowISO,
        deletedAt: null,
        lastLoginAt: null,
      },
      {
        id: 'usr_student_02',
        username: 'siswa.siti',
        email: 'siti.rahma@siswa.smkn46jkt.sch.id',
        fullName: 'Siti Rahmawati',
        role: 'student',
        status: 'active',
        schoolId: '54202',
        className: 'XII DKV 1',
        passwordHash: studentHash,
        createdAt: nowISO,
        updatedAt: nowISO,
        deletedAt: null,
        lastLoginAt: null,
      },
    ];

    // 2. Seed School Announcements
    if ((this.data.announcements || []).length === 0) {
      this.data.announcements = [
        {
          id: 'ann_smkn46_01',
          title: 'Tata Tertib Pelaksanaan Ujian Sekolah CBT 46',
          content:
            'Peserta wajib memeriksa kesesuaian identitas serta jadwal ujian sebelum menekan tombol Mulai Ujian. Dilarang membuka tab lain atau aplikasi catatan selama ujian berlangsung.',
          category: 'instruksi',
          targetAudience: 'all',
          isActive: true,
          createdBy: 'usr_admin_01',
          createdByName: 'Administrator CBT 46',
          createdAt: nowISO,
          updatedAt: nowISO,
        },
        {
          id: 'ann_smkn46_02',
          title: 'Informasi Penilaian Otomatis & Publikasi Nilai',
          content:
            'Seluruh soal (Pilihan Ganda, PG Kompleks, Benar/Salah, dan Isian Singkat) dinilai otomatis oleh server CBT 46. Hasil resmi dapat dilihat siswa setelah dipublikasikan oleh Administrator sekolah.',
          category: 'pengumuman',
          targetAudience: 'student',
          isActive: true,
          createdBy: 'usr_admin_01',
          createdByName: 'Administrator CBT 46',
          createdAt: nowISO,
          updatedAt: nowISO,
        },
      ];
    }

    // 3. Seed Demo Questions (4 Auto-Graded Types) & Answer Keys if empty
    if ((this.data.questions || []).length === 0) {
      this.data.questions = [
        {
          id: 'qst_rpl_001',
          subjectId: 'sbj_rpl_01',
          subjectName: 'Pemrograman Web & Perangkat Bergerak',
          gradeLevel: 'XII',
          major: 'RPL',
          topic: 'HTTP & REST API',
          type: 'single_choice',
          questionText:
            'Kode status HTTP manakah yang menandakan permintaan klien ditolak karena belum terautentikasi dengan token yang valid?',
          options: [
            { id: 'opt_a', label: 'A', text: '200 OK' },
            { id: 'opt_b', label: 'B', text: '401 Unauthorized' },
            { id: 'opt_c', label: 'C', text: '404 Not Found' },
            { id: 'opt_d', label: 'D', text: '500 Internal Server Error' },
          ],
          weight: 25,
          difficulty: 'easy',
          status: 'active',
          authorId: 'usr_teacher_01',
          authorName: 'Budi Santoso, S.Kom',
          createdAt: nowISO,
          updatedAt: nowISO,
          deletedAt: null,
        },
        {
          id: 'qst_rpl_002',
          subjectId: 'sbj_rpl_01',
          subjectName: 'Pemrograman Web & Perangkat Bergerak',
          gradeLevel: 'XII',
          major: 'RPL',
          topic: 'Keamanan Web',
          type: 'multiple_choice',
          questionText:
            'Pilih dua praktik terbaik untuk melindungi aplikasi ujian berbasis web dari serangan pencurian sesi dan injeksi skrip:',
          options: [
            { id: 'opt_a', label: 'A', text: 'Menyimpan refresh token di cookie HttpOnly' },
            { id: 'opt_b', label: 'B', text: 'Menampilkan kunci jawaban di state frontend' },
            { id: 'opt_c', label: 'C', text: 'Melakukan validasi dan sanitasi input di server' },
            { id: 'opt_d', label: 'D', text: 'Menonaktifkan pemeriksaan role pada endpoint API' },
          ],
          weight: 25,
          difficulty: 'medium',
          status: 'active',
          authorId: 'usr_teacher_01',
          authorName: 'Budi Santoso, S.Kom',
          createdAt: nowISO,
          updatedAt: nowISO,
          deletedAt: null,
        },
        {
          id: 'qst_rpl_003',
          subjectId: 'sbj_rpl_01',
          subjectName: 'Pemrograman Web & Perangkat Bergerak',
          gradeLevel: 'XII',
          major: 'RPL',
          topic: 'Database Transaksional',
          type: 'true_false',
          questionText:
            'Mode WAL (Write-Ahead Logging) pada SQLite memungkinkan operasi pembacaan berjalan bersamaan dengan penulisan transaksi.',
          options: [
            { id: 'opt_true', label: 'Benar', text: 'Benar' },
            { id: 'opt_false', label: 'Salah', text: 'Salah' },
          ],
          weight: 25,
          difficulty: 'easy',
          status: 'active',
          authorId: 'usr_teacher_01',
          authorName: 'Budi Santoso, S.Kom',
          createdAt: nowISO,
          updatedAt: nowISO,
          deletedAt: null,
        },
        {
          id: 'qst_rpl_004',
          subjectId: 'sbj_rpl_01',
          subjectName: 'Pemrograman Web & Perangkat Bergerak',
          gradeLevel: 'XII',
          major: 'RPL',
          topic: 'Kriptografi Password',
          type: 'short_answer',
          questionText:
            'Sebutkan algoritma adaptive password hashing yang menyisipkan salt acak otomatis dan direkomendasikan menggantikan MD5/SHA-1 pada sistem CBT 46!',
          options: [],
          weight: 25,
          difficulty: 'medium',
          status: 'active',
          authorId: 'usr_teacher_01',
          authorName: 'Budi Santoso, S.Kom',
          createdAt: nowISO,
          updatedAt: nowISO,
          deletedAt: null,
        },
        {
          id: 'qst_dkv_001',
          subjectId: 'sbj_dkv_01',
          subjectName: 'Desain Grafis & Multimedia Kreatif',
          gradeLevel: 'XII',
          major: 'DKV',
          topic: 'Model Warna',
          type: 'single_choice',
          questionText:
            'Model warna standar yang digunakan untuk kebutuhan cetak offset dan percetakan brosur adalah...',
          options: [
            { id: 'opt_a', label: 'A', text: 'RGB' },
            { id: 'opt_b', label: 'B', text: 'CMYK' },
            { id: 'opt_c', label: 'C', text: 'HEX' },
            { id: 'opt_d', label: 'D', text: 'HSL' },
          ],
          weight: 50,
          difficulty: 'easy',
          status: 'active',
          authorId: 'usr_teacher_02',
          authorName: 'Dewi Lestari, S.Pd',
          createdAt: nowISO,
          updatedAt: nowISO,
          deletedAt: null,
        },
        {
          id: 'qst_dkv_002',
          subjectId: 'sbj_dkv_01',
          subjectName: 'Desain Grafis & Multimedia Kreatif',
          gradeLevel: 'XII',
          major: 'DKV',
          topic: 'Tipografi',
          type: 'true_false',
          questionText:
            'Grafik vektor tetap tajam meskipun diperbesar ke ukuran baliho tanpa mengalami pecah piksel.',
          options: [
            { id: 'opt_true', label: 'Benar', text: 'Benar' },
            { id: 'opt_false', label: 'Salah', text: 'Salah' },
          ],
          weight: 50,
          difficulty: 'easy',
          status: 'active',
          authorId: 'usr_teacher_02',
          authorName: 'Dewi Lestari, S.Pd',
          createdAt: nowISO,
          updatedAt: nowISO,
          deletedAt: null,
        },
      ];

      this.data.answerKeys = [
        {
          questionId: 'qst_rpl_001',
          questionType: 'single_choice',
          correctOptionIds: ['opt_b'],
          scoringMethod: 'exact',
          explanation: 'Status 401 Unauthorized menandakan klien belum terautentikasi dengan kredensial atau token valid.',
          updatedAt: nowISO,
          updatedBy: 'usr_teacher_01',
        },
        {
          questionId: 'qst_rpl_002',
          questionType: 'multiple_choice',
          correctOptionIds: ['opt_a', 'opt_c'],
          scoringMethod: 'partial_proportional',
          explanation: 'HttpOnly cookie mencegah pembacaan token via XSS, dan validasi server mencegah manipulasi payload.',
          updatedAt: nowISO,
          updatedBy: 'usr_teacher_01',
        },
        {
          questionId: 'qst_rpl_003',
          questionType: 'true_false',
          correctOptionIds: ['opt_true'],
          scoringMethod: 'exact',
          explanation: 'SQLite WAL memisahkan penulisan ke file -wal sehingga pembacaan tetap berjalan bersamaan.',
          updatedAt: nowISO,
          updatedBy: 'usr_teacher_01',
        },
        {
          questionId: 'qst_rpl_004',
          questionType: 'short_answer',
          correctOptionIds: [],
          acceptedAnswers: ['bcrypt', 'bcrypt hashing'],
          caseSensitive: false,
          scoringMethod: 'exact',
          explanation: 'Bcrypt menyisipkan salt acak otomatis dan memiliki cost factor yang tahan terhadap brute force.',
          updatedAt: nowISO,
          updatedBy: 'usr_teacher_01',
        },
        {
          questionId: 'qst_dkv_001',
          questionType: 'single_choice',
          correctOptionIds: ['opt_b'],
          scoringMethod: 'exact',
          explanation: 'CMYK (Cyan, Magenta, Yellow, Key/Black) merupakan standar warna subtraktif untuk percetakan.',
          updatedAt: nowISO,
          updatedBy: 'usr_teacher_02',
        },
        {
          questionId: 'qst_dkv_002',
          questionType: 'true_false',
          correctOptionIds: ['opt_true'],
          scoringMethod: 'exact',
          explanation: 'Grafik vektor berbasis persamaan matematis sehingga resolusi tetap tajam pada skala apa pun.',
          updatedAt: nowISO,
          updatedBy: 'usr_teacher_02',
        },
      ];
    }

    // 4. Seed Demo Locked Exams & Question Snapshots if empty
    if ((this.data.exams || []).length === 0) {
      this.data.exams = [
        {
          id: 'exm_demo_rpl_01',
          title: 'Simulasi Ujian Sekolah — Pemrograman Web & Perangkat Bergerak',
          description: 'Ujian simulasi resmi jurusan RPL SMK Negeri 46 Jakarta (4 tipe soal penilaian otomatis).',
          subjectId: 'sbj_rpl_01',
          subjectName: 'Pemrograman Web & Perangkat Bergerak',
          targetGrade: 'XII RPL',
          targetClasses: ['XII RPL 1', 'XII RPL 2'],
          teacherId: 'usr_teacher_01',
          teacherName: 'Budi Santoso, S.Kom',
          questionIds: ['qst_rpl_001', 'qst_rpl_002', 'qst_rpl_003', 'qst_rpl_004'],
          totalQuestions: 4,
          totalWeight: 100,
          durationMinutes: 90,
          passingScore: 75,
          shuffleQuestions: false,
          shuffleOptions: false,
          reviewPolicy: 'after_schedule',
          autoPublishResults: true,
          examPasswordHash: examPwdHash,
          hasExamPassword: true,
          status: 'locked',
          isLocked: true,
          lockedAt: nowISO,
          createdAt: nowISO,
          updatedAt: nowISO,
          deletedAt: null,
        },
        {
          id: 'exm_demo_dkv_01',
          title: 'Simulasi Ujian Sekolah — Desain Grafis & Multimedia Kreatif',
          description: 'Ujian simulasi resmi jurusan DKV SMK Negeri 46 Jakarta.',
          subjectId: 'sbj_dkv_01',
          subjectName: 'Desain Grafis & Multimedia Kreatif',
          targetGrade: 'XII DKV',
          targetClasses: ['XII DKV 1'],
          teacherId: 'usr_teacher_02',
          teacherName: 'Dewi Lestari, S.Pd',
          questionIds: ['qst_dkv_001', 'qst_dkv_002'],
          totalQuestions: 2,
          totalWeight: 100,
          durationMinutes: 60,
          passingScore: 75,
          shuffleQuestions: false,
          shuffleOptions: false,
          reviewPolicy: 'after_schedule',
          autoPublishResults: true,
          examPasswordHash: examPwdHash,
          hasExamPassword: true,
          status: 'locked',
          isLocked: true,
          lockedAt: nowISO,
          createdAt: nowISO,
          updatedAt: nowISO,
          deletedAt: null,
        },
      ];

      this.data.examSnapshots = [
        {
          id: 'snp_rpl_001',
          examId: 'exm_demo_rpl_01',
          questionId: 'qst_rpl_001',
          orderIndex: 1,
          questionText: this.data.questions[0].questionText,
          type: 'single_choice',
          options: this.data.questions[0].options,
          weight: 25,
          correctOptionIds: ['opt_b'],
          scoringMethod: 'exact',
          explanation: this.data.answerKeys[0].explanation,
          createdAt: nowISO,
        },
        {
          id: 'snp_rpl_002',
          examId: 'exm_demo_rpl_01',
          questionId: 'qst_rpl_002',
          orderIndex: 2,
          questionText: this.data.questions[1].questionText,
          type: 'multiple_choice',
          options: this.data.questions[1].options,
          weight: 25,
          correctOptionIds: ['opt_a', 'opt_c'],
          scoringMethod: 'partial_proportional',
          explanation: this.data.answerKeys[1].explanation,
          createdAt: nowISO,
        },
        {
          id: 'snp_rpl_003',
          examId: 'exm_demo_rpl_01',
          questionId: 'qst_rpl_003',
          orderIndex: 3,
          questionText: this.data.questions[2].questionText,
          type: 'true_false',
          options: this.data.questions[2].options,
          weight: 25,
          correctOptionIds: ['opt_true'],
          scoringMethod: 'exact',
          explanation: this.data.answerKeys[2].explanation,
          createdAt: nowISO,
        },
        {
          id: 'snp_rpl_004',
          examId: 'exm_demo_rpl_01',
          questionId: 'qst_rpl_004',
          orderIndex: 4,
          questionText: this.data.questions[3].questionText,
          type: 'short_answer',
          options: [],
          weight: 25,
          correctOptionIds: [],
          acceptedAnswers: ['bcrypt', 'bcrypt hashing'],
          caseSensitive: false,
          scoringMethod: 'exact',
          explanation: this.data.answerKeys[3].explanation,
          createdAt: nowISO,
        },
        {
          id: 'snp_dkv_001',
          examId: 'exm_demo_dkv_01',
          questionId: 'qst_dkv_001',
          orderIndex: 1,
          questionText: this.data.questions[4].questionText,
          type: 'single_choice',
          options: this.data.questions[4].options,
          weight: 50,
          correctOptionIds: ['opt_b'],
          scoringMethod: 'exact',
          explanation: this.data.answerKeys[4].explanation,
          createdAt: nowISO,
        },
        {
          id: 'snp_dkv_002',
          examId: 'exm_demo_dkv_01',
          questionId: 'qst_dkv_002',
          orderIndex: 2,
          questionText: this.data.questions[5].questionText,
          type: 'true_false',
          options: this.data.questions[5].options,
          weight: 50,
          correctOptionIds: ['opt_true'],
          scoringMethod: 'exact',
          explanation: this.data.answerKeys[5].explanation,
          createdAt: nowISO,
        },
      ];
    }

    // 5. Seed Demo Schedules covering Sedang Berlangsung, Belum Dibuka, Akan Datang, Tidak Tersedia
    if ((this.data.schedules || []).length === 0) {
      this.data.schedules = [
        {
          id: 'sch_demo_rpl_active',
          examId: 'exm_demo_rpl_01',
          examTitle: 'Simulasi Ujian Sekolah — Pemrograman Web & Perangkat Bergerak',
          subjectName: 'Pemrograman Web & Perangkat Bergerak',
          sessionName: 'Sesi 1 — Lab RPL',
          targetClasses: ['XII RPL 1', 'XII RPL 2'],
          assignedStudentIds: [],
          startTime: oneHourAgoISO,
          endTime: sixHoursLaterISO,
          durationMinutes: 90,
          token: 'SMK46A',
          requireToken: false,
          examPasswordHash: examPwdHash,
          hasExamPassword: true,
          status: 'active',
          proctorName: 'Budi Santoso, S.Kom',
          proctorId: 'usr_teacher_01',
          createdAt: nowISO,
          updatedAt: nowISO,
          deletedAt: null,
        },
        {
          id: 'sch_demo_rpl_unopened',
          examId: 'exm_demo_rpl_01',
          examTitle: 'Simulasi Ujian Sekolah — Pemrograman Web & Perangkat Bergerak',
          subjectName: 'Pemrograman Web & Perangkat Bergerak',
          sessionName: 'Sesi 2 — Menunggu Aktivasi Pengawas',
          targetClasses: ['XII RPL 1'],
          assignedStudentIds: [],
          startTime: thirtyMinsAgoISO,
          endTime: fourHoursLaterISO,
          durationMinutes: 90,
          token: 'SMK46B',
          requireToken: false,
          examPasswordHash: examPwdHash,
          hasExamPassword: true,
          status: 'scheduled',
          proctorName: 'Administrator CBT 46',
          proctorId: 'usr_admin_01',
          createdAt: nowISO,
          updatedAt: nowISO,
          deletedAt: null,
        },
        {
          id: 'sch_demo_rpl_upcoming',
          examId: 'exm_demo_rpl_01',
          examTitle: 'Simulasi Ujian Sekolah — Pemrograman Web & Perangkat Bergerak',
          subjectName: 'Pemrograman Web & Perangkat Bergerak',
          sessionName: 'Sesi Susulan — Besok',
          targetClasses: ['XII RPL 1'],
          assignedStudentIds: [],
          startTime: tomorrowStartISO,
          endTime: tomorrowEndISO,
          durationMinutes: 90,
          token: 'SMK46C',
          requireToken: false,
          examPasswordHash: examPwdHash,
          hasExamPassword: true,
          status: 'scheduled',
          proctorName: 'Administrator CBT 46',
          proctorId: 'usr_admin_01',
          createdAt: nowISO,
          updatedAt: nowISO,
          deletedAt: null,
        },
        {
          id: 'sch_demo_dkv_active',
          examId: 'exm_demo_dkv_01',
          examTitle: 'Simulasi Ujian Sekolah — Desain Grafis & Multimedia Kreatif',
          subjectName: 'Desain Grafis & Multimedia Kreatif',
          sessionName: 'Sesi 1 — Lab DKV',
          targetClasses: ['XII DKV 1'],
          assignedStudentIds: [],
          startTime: oneHourAgoISO,
          endTime: sixHoursLaterISO,
          durationMinutes: 60,
          token: 'SMK46D',
          requireToken: false,
          examPasswordHash: examPwdHash,
          hasExamPassword: true,
          status: 'active',
          proctorName: 'Dewi Lestari, S.Pd',
          proctorId: 'usr_teacher_02',
          createdAt: nowISO,
          updatedAt: nowISO,
          deletedAt: null,
        },
      ];
    }
  }

  private ensureDepartmentsData() {
    if (!this.data.departments) {
      this.data.departments = [];
    }
    if (this.data.departments.length === 0) {
      const now = new Date().toISOString();
      const defaults: Array<{ id: string; code: string; name: string; description: string }> = [
        {
          id: 'dept_dkv',
          code: 'DKV',
          name: 'Desain Komunikasi Visual',
          description: 'Kompetensi keahlian desain grafis, ilustrasi, fotografi, dan produksi multimedia kreatif.',
        },
        {
          id: 'dept_mp',
          code: 'MP',
          name: 'Manajemen Perkantoran',
          description: 'Kompetensi keahlian administrasi perkantoran digital, korespondensi, dan kearsipan modern.',
        },
        {
          id: 'dept_rpl',
          code: 'RPL',
          name: 'Rekayasa Perangkat Lunak',
          description: 'Kompetensi keahlian pemrograman web, aplikasi mobile, basis data, dan rekayasa perangkat lunak.',
        },
        {
          id: 'dept_br',
          code: 'BR',
          name: 'Bisnis Retail',
          description: 'Kompetensi keahlian manajemen ritel, pemasaran digital, dan pelayanan pelanggan.',
        },
        {
          id: 'dept_akl',
          code: 'AKL',
          name: 'Akuntansi dan Keuangan Lembaga',
          description: 'Kompetensi keahlian akuntansi keuangan, perpajakan, dan pengelolaan administrasi lembaga.',
        },
      ];
      this.data.departments = defaults.map((d) => ({
        ...d,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      }));
    }
  }

  private ensureAutoGradedOnlyMigration() {
    const nowISO = new Date().toISOString();

    // 1. Convert any legacy essay questions -> short_answer
    for (const q of this.data.questions) {
      if ((q.type as string) === 'essay') {
        q.type = 'short_answer';
        if (q.id === 'qst_rpl_004') {
          q.questionText =
            'Sebutkan algoritma adaptive password hashing yang menyisipkan salt acak otomatis dan direkomendasikan menggantikan MD5/SHA-1 pada sistem CBT 46!';
        }
        q.updatedAt = nowISO;
      }
    }

    // 2. Convert any legacy essay answer keys -> short_answer
    for (const key of this.data.answerKeys) {
      if ((key.questionType as string) === 'essay') {
        key.questionType = 'short_answer';
        key.scoringMethod = 'exact';
        key.caseSensitive = false;
        key.essayRubric = undefined;
        if (!key.acceptedAnswers || key.acceptedAnswers.length === 0) {
          key.acceptedAnswers = key.questionId === 'qst_rpl_004' ? ['bcrypt', 'bcrypt hashing'] : ['jawaban'];
        }
        key.updatedAt = nowISO;
      }
    }

    // 3. Convert any legacy essay exam snapshots -> short_answer
    for (const sn of this.data.examSnapshots) {
      if ((sn.type as string) === 'essay') {
        sn.type = 'short_answer';
        sn.scoringMethod = 'exact';
        sn.caseSensitive = false;
        sn.essayRubric = undefined;
        if (!sn.acceptedAnswers || sn.acceptedAnswers.length === 0) {
          sn.acceptedAnswers = sn.questionId === 'qst_rpl_004' ? ['bcrypt', 'bcrypt hashing'] : ['jawaban'];
        }
      }
    }

    // 4. Purge legacy essayGrades & recompute previously waiting_essay_grading results as auto-graded
    if (this.data.essayGrades.length > 0) {
      this.data.essayGrades = [];
    }
    for (const qs of this.data.questionScores) {
      if ((qs.questionType as string) === 'essay') {
        qs.questionType = 'short_answer';
        qs.isManuallyGraded = false;
        qs.scoringMethod = 'exact';
      }
    }

    const legacyResults = this.data.results.filter(
      (r) => r.gradingStatus === 'waiting_essay_grading' || r.hasEssay
    );
    for (const res of legacyResults) {
      const att = this.data.attempts.find((a) => a.id === res.attemptId);
      if (att && att.answers['qst_rpl_004'] && (att.id === 'att_seed_001' || att.id === 'att_seed_002' || att.id === 'att_seed_003')) {
        att.answers['qst_rpl_004'].essayAnswer = att.id === 'att_seed_003' ? 'sha256' : 'bcrypt';
      }
      if (att) {
        this.gradeExamAttempt(att.id, { recompute: true });
      }
    }

    // 5. Update legacy announcement ann_smkn46_02 copy if it still mentions essay grading
    const ann2 = (this.data.announcements || []).find((a) => a.id === 'ann_smkn46_02');
    if (ann2 && /esai/i.test(ann2.title + ' ' + ann2.content)) {
      ann2.title = 'Informasi Penilaian Otomatis & Publikasi Nilai';
      ann2.content =
        'Seluruh soal (Pilihan Ganda, PG Kompleks, Benar/Salah, dan Isian Singkat) dinilai otomatis oleh server CBT 46. Hasil resmi dapat dilihat siswa setelah dipublikasikan oleh Administrator sekolah.';
      ann2.updatedAt = nowISO;
    }
  }

  // Demo announcement and demo student/exam seeding removed to keep initial database strictly clean.

  private ensureOfficialMajorsMigration() {
    const now = new Date().toISOString();

    // 1. Upgrade legacy classes TKJ / BDP / OTKP / MPLB to official SMKN 46 majors: DKV, MP, RPL, BR, AKL
    const legacyClassMap: Record<string, { name: string; major: string }> = {
      'XII TKJ 1': { name: 'XII DKV 1', major: 'DKV' },
      'XII TKJ 2': { name: 'XII MP 1', major: 'MP' },
      'XII BDP 1': { name: 'XII BR 1', major: 'BR' },
    };

    for (const c of this.data.classes) {
      const mapped = legacyClassMap[c.name];
      if (mapped) {
        c.name = mapped.name;
        c.major = mapped.major;
        c.updatedAt = now;
      } else if (c.major === 'TKJ') {
        c.major = 'DKV';
        c.name = c.name.replace(/TKJ/g, 'DKV');
        c.updatedAt = now;
      } else if (c.major === 'BDP') {
        c.major = 'BR';
        c.name = c.name.replace(/BDP/g, 'BR');
        c.updatedAt = now;
      } else if (c.major === 'OTKP' || c.major === 'MPLB') {
        c.major = 'MP';
        c.name = c.name.replace(/OTKP|MPLB/g, 'MP');
        c.updatedAt = now;
      }
    }

    // Ensure classes exist for all 5 official majors (DKV, MP, RPL, BR, AKL) without demo teacher names
    const requiredClasses = [
      { id: 'cls_001', name: 'XII RPL 1', gradeLevel: 'XII', major: 'RPL', homeroomTeacher: '' },
      { id: 'cls_002', name: 'XII RPL 2', gradeLevel: 'XII', major: 'RPL', homeroomTeacher: '' },
      { id: 'cls_003', name: 'XI RPL 1', gradeLevel: 'XI', major: 'RPL', homeroomTeacher: '' },
      { id: 'cls_004', name: 'XII DKV 1', gradeLevel: 'XII', major: 'DKV', homeroomTeacher: '' },
      { id: 'cls_005', name: 'XII MP 1', gradeLevel: 'XII', major: 'MP', homeroomTeacher: '' },
      { id: 'cls_006', name: 'XI AKL 1', gradeLevel: 'XI', major: 'AKL', homeroomTeacher: '' },
      { id: 'cls_007', name: 'XII BR 1', gradeLevel: 'XII', major: 'BR', homeroomTeacher: '' },
    ];
    for (const rc of requiredClasses) {
      if (!this.data.classes.some((c) => c.deletedAt === null && c.name.toLowerCase() === rc.name.toLowerCase())) {
        this.data.classes.push({ ...rc, createdAt: now, updatedAt: now, deletedAt: null });
      }
    }

    // 2. Upgrade student className references if any still hold TKJ/BDP/OTKP/MPLB
    for (const u of this.data.users) {
      if (u.role === 'student' && u.className) {
        if (legacyClassMap[u.className]) {
          u.className = legacyClassMap[u.className].name;
          u.updatedAt = now;
        } else if (/\bTKJ\b/i.test(u.className)) {
          u.className = u.className.replace(/\bTKJ\b/gi, 'DKV');
          u.updatedAt = now;
        } else if (/\bBDP\b/i.test(u.className)) {
          u.className = u.className.replace(/\bBDP\b/gi, 'BR');
          u.updatedAt = now;
        } else if (/\b(OTKP|MPLB)\b/i.test(u.className)) {
          u.className = u.className.replace(/\b(OTKP|MPLB)\b/gi, 'MP');
          u.updatedAt = now;
        }
      }
    }

    // 3. Upgrade legacy subjects (sbj_tkj_01, sbj_tkj_02, sbj_bdp_01) -> DKV, MP, BR
    for (const s of this.data.subjects) {
      if (s.department === 'TKJ' && s.id === 'sbj_tkj_01') {
        s.code = 'DKV-DG';
        s.name = 'Desain Grafis & Multimedia Kreatif';
        s.department = 'DKV';
      } else if (s.department === 'TKJ') {
        s.code = 'MP-KP';
        s.name = 'Korespondensi & Manajemen Perkantoran';
        s.department = 'MP';
      } else if (s.department === 'BDP') {
        s.code = 'BR-BD';
        s.name = 'Bisnis Retail & Pemasaran Digital';
        s.department = 'BR';
      } else if (s.department === 'OTKP' || s.department === 'MPLB') {
        s.department = 'MP';
      }
    }

    // Ensure subjects cover all 5 official majors + Umum
    const officialSubjects: Subject[] = [
      { id: 'sbj_rpl_01', code: 'RPL-PWPB', name: 'Pemrograman Web & Perangkat Bergerak', department: 'RPL' },
      { id: 'sbj_rpl_02', code: 'RPL-BD', name: 'Basis Data & Pemodelan Relasional', department: 'RPL' },
      { id: 'sbj_rpl_03', code: 'RPL-PBO', name: 'Pemrograman Berorientasi Objek', department: 'RPL' },
      { id: 'sbj_dkv_01', code: 'DKV-DG', name: 'Desain Grafis & Multimedia Kreatif', department: 'DKV' },
      { id: 'sbj_mp_01', code: 'MP-KP', name: 'Korespondensi & Manajemen Perkantoran', department: 'MP' },
      { id: 'sbj_akl_01', code: 'AKL-AK', name: 'Akuntansi Keuangan & Perbankan', department: 'AKL' },
      { id: 'sbj_br_01', code: 'BR-BD', name: 'Bisnis Retail & Pemasaran Digital', department: 'BR' },
      { id: 'sbj_gen_01', code: 'UMUM-IND', name: 'Bahasa Indonesia Kejuruan', department: 'Umum' },
      { id: 'sbj_gen_02', code: 'UMUM-MAT', name: 'Matematika Terapan', department: 'Umum' },
    ];
    for (const os of officialSubjects) {
      if (!this.data.subjects.some((s) => s.department === os.department)) {
        this.data.subjects.push(os);
      }
    }

    // 4. Upgrade legacy question majors
    for (const q of this.data.questions) {
      if (q.major === 'TKJ') {
        q.major = 'DKV';
        if (q.subjectId === 'sbj_tkj_01') {
          q.subjectName = 'Desain Grafis & Multimedia Kreatif';
        }
      } else if (q.major === 'BDP') {
        q.major = 'BR';
      } else if (q.major === 'OTKP' || q.major === 'MPLB') {
        q.major = 'MP';
      }
    }

    // 5. Upgrade legacy targetClasses on schedules & exams
    for (const sch of this.data.schedules) {
      sch.targetClasses = sch.targetClasses.map((tc) => {
        if (legacyClassMap[tc]) return legacyClassMap[tc].name;
        return tc.replace(/\bTKJ\b/gi, 'DKV').replace(/\bBDP\b/gi, 'BR').replace(/\b(OTKP|MPLB)\b/gi, 'MP');
      });
    }
    for (const ex of this.data.exams) {
      if (ex.targetClasses) {
        ex.targetClasses = ex.targetClasses.map((tc) => {
          if (legacyClassMap[tc]) return legacyClassMap[tc].name;
          return tc.replace(/\bTKJ\b/gi, 'DKV').replace(/\bBDP\b/gi, 'BR').replace(/\b(OTKP|MPLB)\b/gi, 'MP');
        });
      }
    }
  }

  private persist() {
    // Fallback full-state sync only used when bulk seed data mutates multiple tables
    this.store.syncAll(this.data);
  }

  public async createDatabaseBackup(label?: string): Promise<BackupMetadata> {
    return this.store.createHotBackup(label);
  }

  public listDatabaseBackups(): BackupMetadata[] {
    return this.store.listBackups();
  }

  public resolveBackupDownloadPath(filename: string): string {
    return this.store.resolveSafeBackupPath(filename);
  }

  public async restoreDatabaseFromBuffer(buffer: Buffer): Promise<{ safetyBackup: string }> {
    const res = await this.store.restoreFromBackupBuffer(buffer);
    if (this.supabaseStore) {
      this.data = await this.supabaseStore.loadAllAsync();
    } else {
      this.data = (this.store as SqliteStore).loadAll();
    }
    return res;
  }

  public async restoreDatabaseFromFilename(filename: string): Promise<{ safetyBackup: string }> {
    const res = await this.store.restoreFromBackupFilename(filename);
    if (this.supabaseStore) {
      this.data = await this.supabaseStore.loadAllAsync();
    } else {
      this.data = (this.store as SqliteStore).loadAll();
    }
    return res;
  }

  private ensureClassesData() {
    const now = new Date().toISOString();

    if (!this.data.classes || this.data.classes.length === 0) {
      this.data.classes = [
        { id: 'cls_001', name: 'XII RPL 1', gradeLevel: 'XII', major: 'RPL', homeroomTeacher: '', createdAt: now, updatedAt: now, deletedAt: null },
        { id: 'cls_002', name: 'XII RPL 2', gradeLevel: 'XII', major: 'RPL', homeroomTeacher: '', createdAt: now, updatedAt: now, deletedAt: null },
        { id: 'cls_003', name: 'XI RPL 1', gradeLevel: 'XI', major: 'RPL', homeroomTeacher: '', createdAt: now, updatedAt: now, deletedAt: null },
        { id: 'cls_004', name: 'XII DKV 1', gradeLevel: 'XII', major: 'DKV', homeroomTeacher: '', createdAt: now, updatedAt: now, deletedAt: null },
        { id: 'cls_005', name: 'XII MP 1', gradeLevel: 'XII', major: 'MP', homeroomTeacher: '', createdAt: now, updatedAt: now, deletedAt: null },
        { id: 'cls_006', name: 'XI AKL 1', gradeLevel: 'XI', major: 'AKL', homeroomTeacher: '', createdAt: now, updatedAt: now, deletedAt: null },
        { id: 'cls_007', name: 'XII BR 1', gradeLevel: 'XII', major: 'BR', homeroomTeacher: '', createdAt: now, updatedAt: now, deletedAt: null },
      ];
    }
  }

  private ensureSubjectsData() {
    if (!this.data.subjects || this.data.subjects.length === 0) {
      this.data.subjects = [
        { id: 'sbj_rpl_01', code: 'RPL-PWPB', name: 'Pemrograman Web & Perangkat Bergerak', department: 'RPL' },
        { id: 'sbj_rpl_02', code: 'RPL-BD', name: 'Basis Data & Pemodelan Relasional', department: 'RPL' },
        { id: 'sbj_rpl_03', code: 'RPL-PBO', name: 'Pemrograman Berorientasi Objek', department: 'RPL' },
        { id: 'sbj_dkv_01', code: 'DKV-DG', name: 'Desain Grafis & Multimedia Kreatif', department: 'DKV' },
        { id: 'sbj_mp_01', code: 'MP-KP', name: 'Korespondensi & Manajemen Perkantoran', department: 'MP' },
        { id: 'sbj_akl_01', code: 'AKL-AK', name: 'Akuntansi Keuangan & Perbankan', department: 'AKL' },
        { id: 'sbj_br_01', code: 'BR-BD', name: 'Bisnis Retail & Pemasaran Digital', department: 'BR' },
        { id: 'sbj_gen_01', code: 'UMUM-IND', name: 'Bahasa Indonesia Kejuruan', department: 'Umum' },
        { id: 'sbj_gen_02', code: 'UMUM-MAT', name: 'Matematika Terapan', department: 'Umum' },
      ];
    }
  }

  // ==========================================
  // USERS OPERATIONS (From Tahap 1)
  // ==========================================
  public getUsers(options?: {
    search?: string;
    role?: string;
    status?: string;
    className?: string;
    major?: string;
    includeDeleted?: boolean;
    page?: number;
    limit?: number;
  }): { users: UserSanitized[]; total: number; page: number; limit: number } {
    let list = this.data.users.filter((u) => (options?.includeDeleted ? true : u.deletedAt === null));

    if (options?.role && options.role !== 'all') {
      list = list.filter((u) => u.role === options.role);
    }

    if (options?.status && options.status !== 'all') {
      list = list.filter((u) => u.status === options.status);
    }

    if (options?.className && options.className !== 'all') {
      const targetClass = options.className.trim().toLowerCase();
      list = list.filter((u) => (u.className || '').trim().toLowerCase() === targetClass);
    }

    if (options?.major && options.major !== 'all') {
      const targetMajor = options.major.trim().toUpperCase();
      const majorClassNames = new Set(
        (this.data.classes || [])
          .filter((c) => c.deletedAt === null && c.major.toUpperCase() === targetMajor)
          .map((c) => c.name.toLowerCase())
      );
      list = list.filter(
        (u) =>
          (u.className && majorClassNames.has(u.className.toLowerCase())) ||
          (u.className || '').toUpperCase().includes(targetMajor)
      );
    }

    if (options?.search && options.search.trim()) {
      const q = options.search.trim().toLowerCase();
      list = list.filter(
        (u) =>
          u.fullName.toLowerCase().includes(q) ||
          u.username.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          (u.className && u.className.toLowerCase().includes(q)) ||
          (u.schoolId && u.schoolId.toLowerCase().includes(q))
      );
    }

    const total = list.length;
    const page = Math.max(1, options?.page || 1);
    const limit = Math.max(1, options?.limit || 10);
    const startIndex = (page - 1) * limit;
    const paginated = list.slice(startIndex, startIndex + limit);

    const sanitized: UserSanitized[] = paginated.map((u) => this.sanitizeUser(u));
    return { users: sanitized, total, page, limit };
  }

  public findUserById(id: string, includeDeleted = false): User | undefined {
    return this.data.users.find((u) => u.id === id && (includeDeleted ? true : u.deletedAt === null));
  }

  public hasAnyAdmin(): boolean {
    return (this.data.users || []).some((u) => u.deletedAt === null && u.role === 'admin');
  }

  public createInitialAdmin(data: {
    username: string;
    email: string;
    fullName: string;
    passwordPlain: string;
  }): UserSanitized {
    const cleanFullName = (data.fullName || '').trim();
    const cleanUsername = (data.username || '').trim();
    const cleanEmail = (data.email || '').trim().toLowerCase();
    const cleanPassword = data.passwordPlain || '';

    if (cleanFullName.length < 2) {
      throw new Error('Nama lengkap minimal 2 karakter');
    }
    if (!/^[a-zA-Z0-9._-]{3,40}$/.test(cleanUsername)) {
      throw new Error('Username harus 3–40 karakter (huruf, angka, titik, garis bawah, atau hubung)');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new Error('Format email tidak valid');
    }
    if (cleanPassword.length < 8) {
      throw new Error('Kata sandi Administrator minimal 8 karakter');
    }

    return this.store.transaction(() => {
      if (this.hasAnyAdmin()) {
        throw Object.assign(
          new Error('Setup awal sudah selesai dan terkunci. Akun Administrator sudah terdaftar.'),
          { statusCode: 403 }
        );
      }

      return this.createUser({
        username: cleanUsername,
        email: cleanEmail,
        fullName: cleanFullName,
        role: 'admin',
        status: 'active',
        schoolId: 'ADM-01',
        passwordPlain: cleanPassword,
      });
    });
  }

  public findUserByUsernameOrEmail(identifier: string): User | undefined {
    const q = identifier.trim().toLowerCase();
    return this.data.users.find(
      (u) =>
        u.deletedAt === null &&
        (u.username.toLowerCase() === q || u.email.toLowerCase() === q)
    );
  }

  public findUserByLoginIdentifier(identifier: string): User | undefined {
    const q = identifier.trim().toLowerCase();
    if (!q) return undefined;
    return this.data.users.find(
      (u) =>
        u.deletedAt === null &&
        (u.username.toLowerCase() === q ||
          u.email.toLowerCase() === q ||
          (u.role === 'student' && (u.schoolId || '').trim().toLowerCase() === q))
    );
  }

  public findStudentByNis(nis: string): User | undefined {
    const q = nis.trim().toLowerCase();
    if (!q) return undefined;
    return this.data.users.find(
      (u) =>
        u.deletedAt === null &&
        u.role === 'student' &&
        (u.schoolId || '').trim().toLowerCase() === q
    );
  }

  public createUser(userData: {
    username: string;
    email: string;
    fullName: string;
    role: 'admin' | 'teacher' | 'student';
    status: 'active' | 'inactive';
    schoolId?: string;
    className?: string;
    passwordPlain: string;
  }): UserSanitized {
    const existing = this.data.users.find(
      (u) =>
        u.deletedAt === null &&
        (u.username.toLowerCase() === userData.username.trim().toLowerCase() ||
          u.email.toLowerCase() === userData.email.trim().toLowerCase())
    );
    if (existing) {
      if (existing.username.toLowerCase() === userData.username.trim().toLowerCase()) {
        throw new Error('Username sudah digunakan oleh akun lain');
      }
      throw new Error('Email sudah digunakan oleh akun lain');
    }

    const trimmedSchoolId = userData.schoolId?.trim() || '';
    if (userData.role === 'student' && trimmedSchoolId) {
      const nisConflict = this.data.users.find(
        (u) =>
          u.deletedAt === null &&
          u.role === 'student' &&
          (u.schoolId || '').trim().toLowerCase() === trimmedSchoolId.toLowerCase()
      );
      if (nisConflict) {
        throw new Error(`NIS "${trimmedSchoolId}" sudah terdaftar pada akun siswa lain`);
      }
    }

    const salt = bcrypt.genSaltSync(10);
    const passwordHash = bcrypt.hashSync(userData.passwordPlain, salt);
    const now = new Date().toISOString();
    const newUser: User = {
      id: `usr_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      username: userData.username.trim(),
      email: userData.email.trim().toLowerCase(),
      fullName: userData.fullName.trim(),
      role: userData.role,
      status: userData.status,
      schoolId: trimmedSchoolId || undefined,
      className: userData.role === 'student' ? (userData.className?.trim() || 'XII RPL 1') : undefined,
      passwordHash,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      lastLoginAt: null,
    };

    this.store.transaction(() => {
      this.data.users.push(newUser);
      this.store.upsertUser(newUser);
    });
    return this.sanitizeUser(newUser);
  }

  public updateUser(
    id: string,
    updates: Partial<{
      fullName: string;
      email: string;
      role: 'admin' | 'teacher' | 'student';
      schoolId: string;
      className: string;
      status: 'active' | 'inactive';
    }>
  ): UserSanitized {
    const user = this.findUserById(id);
    if (!user) {
      throw new Error('Pengguna tidak ditemukan');
    }

    if (updates.email && updates.email.toLowerCase() !== user.email.toLowerCase()) {
      const emailConflict = this.data.users.find(
        (u) => u.id !== id && u.deletedAt === null && u.email.toLowerCase() === updates.email!.toLowerCase()
      );
      if (emailConflict) {
        throw new Error('Email sudah digunakan oleh akun lain');
      }
      user.email = updates.email.trim().toLowerCase();
    }

    if (updates.role && updates.role !== user.role && user.role === 'admin') {
      const activeAdmins = this.data.users.filter((u) => u.role === 'admin' && u.status === 'active' && u.deletedAt === null);
      if (activeAdmins.length <= 1 && user.id === activeAdmins[0]?.id) {
        throw new Error('Tidak dapat mengubah role administrator aktif terakhir');
      }
      user.role = updates.role;
    } else if (updates.role) {
      user.role = updates.role;
    }

    if (updates.fullName !== undefined) user.fullName = updates.fullName.trim();
    if (updates.schoolId !== undefined) {
      const nextSchoolId = updates.schoolId.trim();
      if ((updates.role || user.role) === 'student' && nextSchoolId) {
        const nisConflict = this.data.users.find(
          (u) =>
            u.id !== id &&
            u.deletedAt === null &&
            u.role === 'student' &&
            (u.schoolId || '').trim().toLowerCase() === nextSchoolId.toLowerCase()
        );
        if (nisConflict) {
          throw new Error(`NIS "${nextSchoolId}" sudah terdaftar pada akun siswa lain`);
        }
      }
      user.schoolId = nextSchoolId;
    }
    if (updates.className !== undefined) {
      user.className = user.role === 'student' ? (updates.className.trim() || undefined) : undefined;
    }
    if (updates.status !== undefined) {
      if (user.role === 'admin' && updates.status === 'inactive') {
        const activeAdmins = this.data.users.filter((u) => u.role === 'admin' && u.status === 'active' && u.deletedAt === null);
        if (activeAdmins.length <= 1 && user.id === activeAdmins[0]?.id) {
          throw new Error('Tidak dapat menonaktifkan administrator aktif terakhir');
        }
      }
      user.status = updates.status;
    }

    user.updatedAt = new Date().toISOString();
    this.store.upsertUser(user);
    return this.sanitizeUser(user);
  }

  public updateUserStatus(id: string, status: 'active' | 'inactive'): UserSanitized {
    return this.updateUser(id, { status });
  }

  public resetPassword(id: string, newPasswordPlain: string): void {
    const user = this.findUserById(id);
    if (!user) {
      throw new Error('Pengguna tidak ditemukan');
    }
    const salt = bcrypt.genSaltSync(10);
    user.passwordHash = bcrypt.hashSync(newPasswordPlain, salt);
    user.updatedAt = new Date().toISOString();
    this.store.transaction(() => {
      this.store.upsertUser(user);
      this.revokeAllUserTokens(id);
    });
  }

  public softDeleteUser(id: string, currentAdminId: string): { softDeleted: boolean; hadExamRecords: boolean } {
    const user = this.findUserById(id);
    if (!user) {
      throw new Error('Pengguna tidak ditemukan');
    }

    if (user.id === currentAdminId) {
      throw new Error('Anda tidak dapat menghapus akun Anda sendiri');
    }

    if (user.role === 'admin') {
      const activeAdmins = this.data.users.filter((u) => u.role === 'admin' && u.status === 'active' && u.deletedAt === null);
      if (activeAdmins.length <= 1 && activeAdmins.some((a) => a.id === user.id)) {
        throw new Error('Tidak dapat menghapus administrator aktif terakhir');
      }
    }

    const userExams = this.data.examRecords.filter((r) => r.userId === user.id);
    const hadExamRecords = userExams.length > 0;

    user.deletedAt = new Date().toISOString();
    user.status = 'inactive';
    user.updatedAt = new Date().toISOString();

    this.store.transaction(() => {
      this.store.upsertUser(user);
      this.revokeAllUserTokens(id);
    });

    return { softDeleted: true, hadExamRecords };
  }

  public recordLoginSuccess(userId: string) {
    const user = this.findUserById(userId);
    if (user) {
      user.lastLoginAt = new Date().toISOString();
      this.store.upsertUser(user);
    }
  }

  // ==========================================
  // REFRESH TOKENS & AUDIT LOGS
  // ==========================================
  public saveRefreshToken(tokenData: {
    userId: string;
    token: string;
    expiresAt: string;
    userAgent?: string;
    ipAddress?: string;
  }): RefreshToken {
    const record: RefreshToken = {
      id: `rtk_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      userId: tokenData.userId,
      token: tokenData.token,
      expiresAt: tokenData.expiresAt,
      revoked: false,
      createdAt: new Date().toISOString(),
      userAgent: tokenData.userAgent,
      ipAddress: tokenData.ipAddress,
    };
    this.data.refreshTokens.push(record);
    this.store.upsertRefreshToken(record);
    return record;
  }

  public findRefreshToken(token: string): RefreshToken | undefined {
    return this.data.refreshTokens.find((r) => r.token === token && !r.revoked);
  }

  public revokeRefreshToken(token: string): boolean {
    const record = this.data.refreshTokens.find((r) => r.token === token);
    if (record) {
      record.revoked = true;
      this.store.upsertRefreshToken(record);
      return true;
    }
    return false;
  }

  public revokeAllUserTokens(userId: string): void {
    this.store.transaction(() => {
      this.data.refreshTokens.forEach((r) => {
        if (r.userId === userId && !r.revoked) {
          r.revoked = true;
          this.store.upsertRefreshToken(r);
        }
      });
    });
  }

  public addAuditLog(entry: {
    userId: string | null;
    username: string;
    action: string;
    resource: string;
    resourceId?: string;
    details: string;
    ipAddress: string;
    userAgent?: string;
  }): AuditLog {
    const log: AuditLog = {
      id: `aud_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      userId: entry.userId,
      username: entry.username,
      action: entry.action,
      resource: entry.resource,
      resourceId: entry.resourceId,
      details: entry.details,
      ipAddress: entry.ipAddress,
      userAgent: entry.userAgent,
      createdAt: new Date().toISOString(),
    };
    this.data.auditLogs.unshift(log);
    if (this.data.auditLogs.length > 1000) {
      this.data.auditLogs = this.data.auditLogs.slice(0, 1000);
    }
    this.store.insertAuditLog(log);
    return log;
  }

  public getAuditLogs(limit = 100): AuditLog[] {
    return this.data.auditLogs.slice(0, limit);
  }

  // ==========================================
  // CLASSES MANAGEMENT OPERATIONS
  // ==========================================
  public getClasses(): Array<SchoolClass & { studentCount: number }> {
    const activeClasses = (this.data.classes || []).filter((c) => c.deletedAt === null);
    const activeStudents = (this.data.users || []).filter((u) => u.role === 'student' && u.deletedAt === null);

    return activeClasses.map((cls) => ({
      ...cls,
      studentCount: activeStudents.filter((s) => (s.className || '').toLowerCase() === cls.name.toLowerCase()).length,
    }));
  }

  public findClassById(id: string): SchoolClass | undefined {
    return (this.data.classes || []).find((c) => c.id === id && c.deletedAt === null);
  }

  public createClass(data: {
    name: string;
    gradeLevel: string;
    major: string;
    homeroomTeacher?: string;
  }): SchoolClass & { studentCount: number } {
    const name = (data.name || '').trim();
    if (!name) {
      throw new Error('Nama kelas wajib diisi');
    }
    const duplicate = (this.data.classes || []).find(
      (c) => c.deletedAt === null && c.name.toLowerCase() === name.toLowerCase()
    );
    if (duplicate) {
      throw new Error(`Kelas "${name}" sudah terdaftar`);
    }

    const now = new Date().toISOString();
    const newClass: SchoolClass = {
      id: `cls_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      name,
      gradeLevel: (data.gradeLevel || 'XII').trim(),
      major: (data.major || 'Umum').trim(),
      homeroomTeacher: data.homeroomTeacher?.trim() || undefined,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };

    this.data.classes.push(newClass);
    this.store.upsertClass(newClass);
    const studentCount = this.data.users.filter(
      (u) => u.role === 'student' && u.deletedAt === null && (u.className || '').toLowerCase() === name.toLowerCase()
    ).length;
    return { ...newClass, studentCount };
  }

  public updateClass(
    id: string,
    updates: {
      name?: string;
      gradeLevel?: string;
      major?: string;
      homeroomTeacher?: string;
    }
  ): SchoolClass & { studentCount: number } {
    const cls = this.findClassById(id);
    if (!cls) {
      throw new Error('Kelas tidak ditemukan');
    }

    const oldName = cls.name;
    this.store.transaction(() => {
      if (updates.name !== undefined) {
        const newName = updates.name.trim();
        if (!newName) throw new Error('Nama kelas tidak boleh kosong');
        const duplicate = (this.data.classes || []).find(
          (c) => c.id !== id && c.deletedAt === null && c.name.toLowerCase() === newName.toLowerCase()
        );
        if (duplicate) {
          throw new Error(`Kelas "${newName}" sudah terdaftar`);
        }
        cls.name = newName;
        if (oldName !== newName) {
          this.data.users.forEach((u) => {
            if (u.role === 'student' && u.className === oldName) {
              u.className = newName;
              this.store.upsertUser(u);
            }
          });
        }
      }

      if (updates.gradeLevel !== undefined) cls.gradeLevel = updates.gradeLevel.trim();
      if (updates.major !== undefined) cls.major = updates.major.trim();
      if (updates.homeroomTeacher !== undefined) cls.homeroomTeacher = updates.homeroomTeacher.trim() || undefined;
      cls.updatedAt = new Date().toISOString();
      this.store.upsertClass(cls);
    });

    const studentCount = this.data.users.filter(
      (u) => u.role === 'student' && u.deletedAt === null && (u.className || '').toLowerCase() === cls.name.toLowerCase()
    ).length;
    return { ...cls, studentCount };
  }

  public deleteClass(id: string): boolean {
    const cls = this.findClassById(id);
    if (!cls) {
      throw new Error('Kelas tidak ditemukan');
    }
    cls.deletedAt = new Date().toISOString();
    cls.updatedAt = new Date().toISOString();
    this.store.upsertClass(cls);
    return true;
  }

  // ==========================================
  // DEPARTMENTS (JURUSAN) CRUD OPERATIONS
  // ==========================================
  public getDepartments(): Array<SchoolDepartment & { classCount: number; studentCount: number }> {
    const activeDepts = (this.data.departments || []).filter((d) => d.deletedAt === null);
    const activeClasses = (this.data.classes || []).filter((c) => c.deletedAt === null);
    const activeStudents = (this.data.users || []).filter((u) => u.role === 'student' && u.deletedAt === null);

    return activeDepts.map((dept) => {
      const deptClasses = activeClasses.filter((c) => c.major.toUpperCase() === dept.code.toUpperCase());
      const deptClassNames = new Set(deptClasses.map((c) => c.name.toLowerCase()));
      const studentCount = activeStudents.filter(
        (s) =>
          (s.className && deptClassNames.has(s.className.toLowerCase())) ||
          (s.className || '').toUpperCase().includes(dept.code.toUpperCase())
      ).length;
      return {
        ...dept,
        classCount: deptClasses.length,
        studentCount,
      };
    });
  }

  public findDepartmentById(id: string): SchoolDepartment | undefined {
    return (this.data.departments || []).find((d) => d.id === id && d.deletedAt === null);
  }

  public createDepartment(data: {
    code: string;
    name: string;
    description?: string;
  }): SchoolDepartment & { classCount: number; studentCount: number } {
    const code = (data.code || '').trim().toUpperCase();
    const name = (data.name || '').trim();
    const description = (data.description || '').trim();

    if (code.length < 2 || code.length > 16 || !/^[A-Z0-9_-]+$/.test(code)) {
      throw new Error('Kode jurusan wajib 2-16 karakter huruf/angka tanpa spasi');
    }
    if (name.length < 2 || name.length > 120) {
      throw new Error('Nama jurusan harus antara 2 hingga 120 karakter');
    }

    const duplicate = (this.data.departments || []).find(
      (d) =>
        d.deletedAt === null &&
        (d.code.toUpperCase() === code || d.name.toLowerCase() === name.toLowerCase())
    );
    if (duplicate) {
      throw new Error(`Jurusan dengan kode "${code}" atau nama "${name}" sudah terdaftar`);
    }

    const now = new Date().toISOString();
    const created: SchoolDepartment = {
      id: `dept_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      code,
      name,
      description,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };

    if (!this.data.departments) this.data.departments = [];
    this.data.departments.push(created);
    this.store.upsertDepartment(created);
    return { ...created, classCount: 0, studentCount: 0 };
  }

  public updateDepartment(
    id: string,
    updates: { code?: string; name?: string; description?: string }
  ): SchoolDepartment & { classCount: number; studentCount: number } {
    const dept = this.findDepartmentById(id);
    if (!dept) {
      throw new Error('Jurusan tidak ditemukan');
    }

    const oldCode = dept.code;
    const nextCode = updates.code !== undefined ? updates.code.trim().toUpperCase() : dept.code;
    const nextName = updates.name !== undefined ? updates.name.trim() : dept.name;
    const nextDesc = updates.description !== undefined ? updates.description.trim() : dept.description;

    if (nextCode.length < 2 || nextCode.length > 16 || !/^[A-Z0-9_-]+$/.test(nextCode)) {
      throw new Error('Kode jurusan wajib 2-16 karakter huruf/angka tanpa spasi');
    }
    if (nextName.length < 2 || nextName.length > 120) {
      throw new Error('Nama jurusan harus antara 2 hingga 120 karakter');
    }

    const duplicate = (this.data.departments || []).find(
      (d) =>
        d.id !== id &&
        d.deletedAt === null &&
        (d.code.toUpperCase() === nextCode || d.name.toLowerCase() === nextName.toLowerCase())
    );
    if (duplicate) {
      throw new Error(`Kode "${nextCode}" atau nama "${nextName}" sudah digunakan jurusan lain`);
    }

    const now = new Date().toISOString();
    this.store.transaction(() => {
      dept.code = nextCode;
      dept.name = nextName;
      dept.description = nextDesc;
      dept.updatedAt = now;
      this.store.upsertDepartment(dept);

      if (oldCode !== nextCode) {
        for (const c of this.data.classes) {
          if (c.deletedAt === null && c.major.toUpperCase() === oldCode.toUpperCase()) {
            c.major = nextCode;
            c.updatedAt = now;
            this.store.upsertClass(c);
          }
        }
        for (const s of this.data.subjects) {
          if (s.department.toUpperCase() === oldCode.toUpperCase()) {
            s.department = nextCode;
            this.store.upsertSubject(s);
          }
        }
      }
    });

    const summary = this.getDepartments().find((d) => d.id === id);
    return summary || { ...dept, classCount: 0, studentCount: 0 };
  }

  public deleteDepartment(id: string): boolean {
    const dept = this.findDepartmentById(id);
    if (!dept) {
      throw new Error('Jurusan tidak ditemukan');
    }
    const usedInClass = (this.data.classes || []).some(
      (c) => c.deletedAt === null && c.major.toUpperCase() === dept.code.toUpperCase()
    );
    const usedInSubject = (this.data.subjects || []).some(
      (s) => s.department.toUpperCase() === dept.code.toUpperCase()
    );
    if (usedInClass || usedInSubject) {
      throw new Error(`Jurusan "${dept.code}" masih digunakan oleh kelas atau mata pelajaran aktif`);
    }
    dept.deletedAt = new Date().toISOString();
    dept.updatedAt = dept.deletedAt;
    this.store.upsertDepartment(dept);
    return true;
  }

  // ==========================================
  // TAHAP 2: SUBJECTS OPERATIONS
  // ==========================================
  public getSubjects(): Subject[] {
    return this.data.subjects || [];
  }

  public findSubjectById(id: string): Subject | undefined {
    return this.data.subjects.find((s) => s.id === id);
  }

  public createSubject(data: { code: string; name: string; department: string }): Subject {
    const code = (data.code || '').trim().toUpperCase();
    const name = (data.name || '').trim();
    const department = (data.department || 'Umum').trim();
    if (code.length < 2 || code.length > 32) {
      throw new Error('Kode mata pelajaran harus antara 2 hingga 32 karakter');
    }
    if (name.length < 2 || name.length > 120) {
      throw new Error('Nama mata pelajaran harus antara 2 hingga 120 karakter');
    }
    const duplicate = this.data.subjects.find(
      (s) => s.code.toLowerCase() === code.toLowerCase() || s.name.toLowerCase() === name.toLowerCase()
    );
    if (duplicate) {
      throw new Error('Kode atau nama mata pelajaran sudah terdaftar');
    }
    const created: Subject = {
      id: `sub_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      code,
      name,
      department,
    };
    this.data.subjects.push(created);
    this.store.upsertSubject(created);
    return created;
  }

  public updateSubject(
    id: string,
    updates: { code?: string; name?: string; department?: string }
  ): Subject | null {
    const idx = this.data.subjects.findIndex((s) => s.id === id);
    if (idx === -1) return null;
    const current = this.data.subjects[idx];
    const nextCode = updates.code !== undefined ? updates.code.trim().toUpperCase() : current.code;
    const nextName = updates.name !== undefined ? updates.name.trim() : current.name;
    const nextDept = updates.department !== undefined ? updates.department.trim() : current.department;

    if (nextCode.length < 2 || nextCode.length > 32) {
      throw new Error('Kode mata pelajaran harus antara 2 hingga 32 karakter');
    }
    if (nextName.length < 2 || nextName.length > 120) {
      throw new Error('Nama mata pelajaran harus antara 2 hingga 120 karakter');
    }
    const duplicate = this.data.subjects.find(
      (s) =>
        s.id !== id &&
        (s.code.toLowerCase() === nextCode.toLowerCase() || s.name.toLowerCase() === nextName.toLowerCase())
    );
    if (duplicate) {
      throw new Error('Kode atau nama mata pelajaran sudah digunakan mata pelajaran lain');
    }

    const updated: Subject = {
      ...current,
      code: nextCode,
      name: nextName,
      department: nextDept || 'Umum',
    };
    this.data.subjects[idx] = updated;
    this.store.upsertSubject(updated);
    return updated;
  }

  public deleteSubject(id: string): boolean {
    const idx = this.data.subjects.findIndex((s) => s.id === id);
    if (idx === -1) return false;
    const hasQuestions = this.data.questions.some((q) => q.deletedAt === null && q.subjectId === id);
    const hasExams = this.data.exams.some((e) => e.deletedAt === null && e.subjectId === id);
    if (hasQuestions || hasExams) {
      throw new Error('Mata pelajaran masih digunakan pada Bank Soal atau Paket Ujian aktif');
    }
    this.data.subjects.splice(idx, 1);
    this.store.deleteSubjectById(id);
    return true;
  }

  // ==========================================
  // TAHAP 2: QUESTIONS OPERATIONS
  // ==========================================
  public getQuestions(options?: {
    search?: string;
    subjectId?: string;
    gradeLevel?: string;
    type?: string;
    difficulty?: string;
    status?: string;
    authorId?: string;
    requesterRole?: 'admin' | 'teacher' | 'student';
    requesterId?: string;
    page?: number;
    limit?: number;
  }): { questions: Question[]; total: number; page: number; limit: number } {
    let list = (this.data.questions || []).filter((q) => q.deletedAt === null);

    // Role-based visibility:
    // Teachers only see their own questions unless Admin
    if (options?.requesterRole === 'teacher' && options.requesterId) {
      list = list.filter((q) => q.authorId === options.requesterId);
    }

    if (options?.subjectId && options.subjectId !== 'all') {
      list = list.filter((q) => q.subjectId === options.subjectId);
    }

    if (options?.gradeLevel && options.gradeLevel !== 'all') {
      list = list.filter((q) => q.gradeLevel === options.gradeLevel);
    }

    if (options?.type && options.type !== 'all') {
      list = list.filter((q) => q.type === options.type);
    }

    if (options?.difficulty && options.difficulty !== 'all') {
      list = list.filter((q) => q.difficulty === options.difficulty);
    }

    if (options?.status && options.status !== 'all') {
      list = list.filter((q) => q.status === options.status);
    }

    if (options?.authorId && options.authorId !== 'all') {
      list = list.filter((q) => q.authorId === options.authorId);
    }

    if (options?.search && options.search.trim()) {
      const s = options.search.trim().toLowerCase();
      list = list.filter(
        (q) =>
          q.questionText.toLowerCase().includes(s) ||
          q.topic.toLowerCase().includes(s) ||
          q.subjectName.toLowerCase().includes(s) ||
          q.authorName.toLowerCase().includes(s)
      );
    }

    const total = list.length;
    const page = Math.max(1, options?.page || 1);
    const limit = Math.max(1, options?.limit || 10);
    const startIndex = (page - 1) * limit;
    const paginated = list.slice(startIndex, startIndex + limit);

    return { questions: paginated, total, page, limit };
  }

  public findQuestionById(id: string): Question | undefined {
    return this.data.questions.find((q) => q.id === id && q.deletedAt === null);
  }

  public createQuestion(
    questionData: Omit<Question, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'>,
    answerKeyData: {
      correctOptionIds: string[];
      acceptedAnswers?: string[];
      caseSensitive?: boolean;
      essayRubric?: string;
      scoringMethod?: ScoringMethod;
      explanation?: string;
    },
    authorUser: { id: string; fullName: string }
  ): { question: Question; answerKey: AnswerKeyData } {
    const allowedTypes: QuestionType[] = ['single_choice', 'multiple_choice', 'true_false', 'short_answer'];
    if (!allowedTypes.includes(questionData.type)) {
      throw new Error('Tipe soal tidak didukung. CBT 46 mendukung Pilihan Ganda, PG Kompleks, Benar/Salah, dan Isian Singkat.');
    }

    // Validations
    if (!questionData.questionText || !questionData.questionText.trim()) {
      throw new Error('Teks soal wajib diisi');
    }
    if (!questionData.subjectId) {
      throw new Error('Mata pelajaran wajib dipilih');
    }
    if (!questionData.weight || questionData.weight <= 0) {
      throw new Error('Bobot nilai harus berupa angka positif lebih dari 0');
    }

    const normalizedAccepted = (answerKeyData.acceptedAnswers || [])
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    // Type-specific validations
    if (questionData.type === 'single_choice') {
      if (!questionData.options || questionData.options.length < 2) {
        throw new Error('Soal pilihan ganda minimal harus memiliki 2 pilihan jawaban');
      }
      if (!answerKeyData.correctOptionIds || answerKeyData.correctOptionIds.length !== 1) {
        throw new Error('Pilihan ganda harus memiliki tepat satu jawaban benar');
      }
    } else if (questionData.type === 'multiple_choice') {
      if (!questionData.options || questionData.options.length < 2) {
        throw new Error('Soal pilihan ganda kompleks minimal harus memiliki 2 pilihan');
      }
      if (!answerKeyData.correctOptionIds || answerKeyData.correctOptionIds.length < 1) {
        throw new Error('Pilihan ganda kompleks harus memiliki minimal 1 jawaban benar');
      }
    } else if (questionData.type === 'true_false') {
      if (!answerKeyData.correctOptionIds || answerKeyData.correctOptionIds.length !== 1) {
        throw new Error('Soal Benar/Salah harus memiliki satu kunci jawaban');
      }
    } else if (questionData.type === 'short_answer') {
      if (normalizedAccepted.length === 0) {
        throw new Error('Soal Isian Singkat wajib memiliki minimal 1 kunci jawaban singkat');
      }
    }

    const now = new Date().toISOString();
    const newId = `qst_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

    const newQuestion: Question = {
      ...questionData,
      id: newId,
      imageUrl: questionData.imageUrl?.trim() || undefined,
      attachmentName: questionData.attachmentName?.trim() || undefined,
      authorId: authorUser.id,
      authorName: authorUser.fullName,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };

    const newKey: AnswerKeyData = {
      questionId: newId,
      questionType: questionData.type,
      correctOptionIds: answerKeyData.correctOptionIds || [],
      acceptedAnswers: questionData.type === 'short_answer' ? normalizedAccepted : undefined,
      caseSensitive: questionData.type === 'short_answer' ? Boolean(answerKeyData.caseSensitive) : false,
      scoringMethod: answerKeyData.scoringMethod || (questionData.type === 'short_answer' ? 'exact' : 'all_or_nothing'),
      explanation: answerKeyData.explanation,
      updatedAt: now,
      updatedBy: authorUser.id,
    };

    this.store.transaction(() => {
      this.data.questions.unshift(newQuestion);
      this.data.answerKeys.push(newKey);
      this.store.upsertQuestion(newQuestion);
      this.store.upsertAnswerKey(newKey);
    });

    return { question: newQuestion, answerKey: newKey };
  }

  public updateQuestion(
    id: string,
    updates: Partial<Question>,
    answerKeyUpdates?: {
      correctOptionIds?: string[];
      acceptedAnswers?: string[];
      caseSensitive?: boolean;
      essayRubric?: string;
      scoringMethod?: ScoringMethod;
      explanation?: string;
    },
    editorUser?: { id: string; role: 'admin' | 'teacher' }
  ): { question: Question; answerKey?: AnswerKeyData } {
    const question = this.findQuestionById(id);
    if (!question) {
      throw new Error('Soal tidak ditemukan');
    }

    // Role ownership check: Teacher can only update their own question
    if (editorUser && editorUser.role === 'teacher' && question.authorId !== editorUser.id) {
      throw new Error('Akses ditolak: Anda hanya dapat mengubah soal milik Anda sendiri');
    }

    if (
      updates.type !== undefined &&
      !['single_choice', 'multiple_choice', 'true_false', 'short_answer'].includes(updates.type)
    ) {
      throw new Error('Tipe soal tidak didukung. CBT 46 hanya mendukung 4 tipe soal otomatis.');
    }

    // Check if question is used in a locked/active exam
    const lockedExamsUsingQuestion = this.data.exams.filter(
      (e) => e.deletedAt === null && e.isLocked && e.questionIds.includes(id)
    );
    if (lockedExamsUsingQuestion.length > 0) {
      throw new Error(
        `Soal ini telah dikunci pada ujian aktif (${lockedExamsUsingQuestion[0].title}). Modifikasi bank soal dicegah untuk mempertahankan integritas ujian.`
      );
    }

    const now = new Date().toISOString();

    if (updates.questionText !== undefined) question.questionText = updates.questionText;
    if (updates.imageUrl !== undefined) question.imageUrl = updates.imageUrl?.trim() || undefined;
    if (updates.attachmentName !== undefined) question.attachmentName = updates.attachmentName?.trim() || undefined;
    if (updates.subjectId !== undefined) question.subjectId = updates.subjectId;
    if (updates.subjectName !== undefined) question.subjectName = updates.subjectName;
    if (updates.gradeLevel !== undefined) question.gradeLevel = updates.gradeLevel;
    if (updates.major !== undefined) question.major = updates.major;
    if (updates.topic !== undefined) question.topic = updates.topic;
    if (updates.options !== undefined) question.options = updates.options;
    if (updates.weight !== undefined) {
      if (updates.weight <= 0) throw new Error('Bobot nilai harus lebih dari 0');
      question.weight = updates.weight;
    }
    if (updates.difficulty !== undefined) question.difficulty = updates.difficulty;
    if (updates.status !== undefined) question.status = updates.status;

    question.updatedAt = now;

    // Update answer key if provided
    let updatedKey: AnswerKeyData | undefined;
    if (answerKeyUpdates) {
      let keyRecord = this.data.answerKeys.find((k) => k.questionId === id);
      if (!keyRecord) {
        keyRecord = {
          questionId: id,
          questionType: question.type,
          correctOptionIds: [],
          updatedAt: now,
          updatedBy: editorUser?.id || question.authorId,
        };
        this.data.answerKeys.push(keyRecord);
      }

      if (answerKeyUpdates.correctOptionIds !== undefined) {
        keyRecord.correctOptionIds = answerKeyUpdates.correctOptionIds;
      }
      if (answerKeyUpdates.acceptedAnswers !== undefined) {
        keyRecord.acceptedAnswers = answerKeyUpdates.acceptedAnswers
          .map((s) => s.trim())
          .filter((s) => s.length > 0);
      }
      if (answerKeyUpdates.caseSensitive !== undefined) {
        keyRecord.caseSensitive = Boolean(answerKeyUpdates.caseSensitive);
      }
      if (answerKeyUpdates.scoringMethod !== undefined) {
        keyRecord.scoringMethod = answerKeyUpdates.scoringMethod;
      }
      if (answerKeyUpdates.explanation !== undefined) {
        keyRecord.explanation = answerKeyUpdates.explanation;
      }
      keyRecord.updatedAt = now;
      if (editorUser) keyRecord.updatedBy = editorUser.id;
      updatedKey = keyRecord;
    }

    this.store.transaction(() => {
      this.store.upsertQuestion(question);
      if (updatedKey) {
        this.store.upsertAnswerKey(updatedKey);
      }
    });
    return { question, answerKey: updatedKey };
  }

  public deleteQuestion(
    id: string,
    editorUser?: { id: string; role: 'admin' | 'teacher' }
  ): { softDeleted: boolean; usedInExamsCount: number } {
    const question = this.findQuestionById(id);
    if (!question) {
      throw new Error('Soal tidak ditemukan');
    }

    if (editorUser && editorUser.role === 'teacher' && question.authorId !== editorUser.id) {
      throw new Error('Akses ditolak: Anda tidak memiliki izin menghapus soal milik guru lain');
    }

    // Check if used in any exam
    const examsUsingQuestion = this.data.exams.filter(
      (e) => e.deletedAt === null && e.questionIds.includes(id)
    );

    // If used in active/locked exam, block hard delete, enforce soft-delete/protection
    const isUsedInLocked = examsUsingQuestion.some((e) => e.isLocked);
    if (isUsedInLocked) {
      throw new Error(
        'Soal ini tidak dapat dihapus karena telah digunakan dalam ujian yang terkunci atau aktif'
      );
    }

    // Soft delete to protect data history
    question.deletedAt = new Date().toISOString();
    question.status = 'archived';
    question.updatedAt = new Date().toISOString();

    this.store.transaction(() => {
      this.store.upsertQuestion(question);
      // Remove from draft exams if any
      this.data.exams.forEach((ex) => {
        if (!ex.isLocked && ex.questionIds.includes(id)) {
          ex.questionIds = ex.questionIds.filter((qid) => qid !== id);
          ex.totalQuestions = ex.questionIds.length;
          this.recalculateExamTotals(ex.id);
          this.store.upsertExam(ex);
        }
      });
    });

    return { softDeleted: true, usedInExamsCount: examsUsingQuestion.length };
  }

  public duplicateQuestion(
    id: string,
    currentUser: { id: string; fullName: string; role?: 'admin' | 'teacher' }
  ): Question {
    const original = this.findQuestionById(id);
    if (!original) {
      throw new Error('Soal asal tidak ditemukan');
    }
    if (currentUser.role === 'teacher' && original.authorId !== currentUser.id) {
      throw new Error('Akses ditolak: Anda hanya dapat menduplikasi soal milik Anda sendiri');
    }

    const originalKey = this.getAnswerKey(id);
    const now = new Date().toISOString();
    const newId = `qst_${Date.now()}_dup_${Math.random().toString(36).substring(2, 5)}`;

    const duplicatedQuestion: Question = {
      ...JSON.parse(JSON.stringify(original)),
      id: newId,
      questionText: `[Salinan] ${original.questionText}`,
      status: 'draft',
      authorId: currentUser.id,
      authorName: currentUser.fullName,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };

    this.store.transaction(() => {
      if (originalKey) {
        const duplicatedKey: AnswerKeyData = {
          ...JSON.parse(JSON.stringify(originalKey)),
          questionId: newId,
          updatedAt: now,
          updatedBy: currentUser.id,
        };
        this.data.answerKeys.push(duplicatedKey);
        this.store.upsertAnswerKey(duplicatedKey);
      }

      this.data.questions.unshift(duplicatedQuestion);
      this.store.upsertQuestion(duplicatedQuestion);
    });
    return duplicatedQuestion;
  }

  // Answer Key retrieval - STRICTLY for Author or Admin
  public getAnswerKey(questionId: string): AnswerKeyData | undefined {
    return this.data.answerKeys.find((k) => k.questionId === questionId);
  }

  // ==========================================
  // TAHAP 2: EXAMS OPERATIONS
  // ==========================================
  public sanitizeExam(exam: Exam): Exam {
    const { examPasswordHash, ...rest } = exam;
    return {
      ...rest,
      hasExamPassword: Boolean(examPasswordHash),
    };
  }

  public getExams(options?: {
    search?: string;
    subjectId?: string;
    status?: string;
    teacherId?: string;
    requesterRole?: 'admin' | 'teacher' | 'student';
    requesterId?: string;
  }): Exam[] {
    let list = (this.data.exams || []).filter((e) => e.deletedAt === null);

    // If teacher, only list their exams or all exams if requested
    if (options?.requesterRole === 'teacher' && options.requesterId) {
      list = list.filter((e) => e.teacherId === options.requesterId);
    }

    // If student, only return exams that are ready or locked (NO DRAFT!)
    if (options?.requesterRole === 'student') {
      list = list.filter((e) => e.status === 'ready' || e.status === 'locked');
    }

    if (options?.subjectId && options.subjectId !== 'all') {
      list = list.filter((e) => e.subjectId === options.subjectId);
    }

    if (options?.status && options.status !== 'all') {
      list = list.filter((e) => e.status === options.status);
    }

    if (options?.search && options.search.trim()) {
      const s = options.search.trim().toLowerCase();
      list = list.filter(
        (e) =>
          e.title.toLowerCase().includes(s) ||
          e.subjectName.toLowerCase().includes(s) ||
          e.teacherName.toLowerCase().includes(s) ||
          e.targetGrade.toLowerCase().includes(s)
      );
    }

    return list.map((e) => this.sanitizeExam(e));
  }

  public findExamById(id: string): Exam | undefined {
    return this.data.exams.find((e) => e.id === id && e.deletedAt === null);
  }

  private hasExamStarted(examId: string): boolean {
    const now = Date.now();
    const linkedSchedules = (this.data.schedules || []).filter(
      (s) => s.examId === examId && s.deletedAt === null && s.status !== 'archived'
    );
    const hasStartedSchedule = linkedSchedules.some(
      (s) => s.status === 'active' || s.status === 'closed' || now >= new Date(s.startTime).getTime()
    );
    const hasAttempts = (this.data.attempts || []).some((a) => a.examId === examId);
    return hasStartedSchedule || hasAttempts;
  }

  private hasScheduleStarted(schedule: ExamSchedule): boolean {
    const now = Date.now();
    if (schedule.status === 'active' || schedule.status === 'closed') return true;
    if (now >= new Date(schedule.startTime).getTime()) return true;
    return (this.data.attempts || []).some((a) => a.scheduleId === schedule.id);
  }

  public createExam(
    examData: {
      title: string;
      description: string;
      subjectId: string;
      targetGrade: string;
      targetClasses?: string[];
      startTime?: string;
      endTime?: string;
      teacherId?: string;
      durationMinutes?: number;
      passingScore?: number;
      shuffleQuestions?: boolean;
      shuffleOptions?: boolean;
      reviewPolicy?: 'after_exam' | 'after_schedule' | 'never';
      autoPublishResults?: boolean;
      examPassword?: string;
      questionIds?: string[];
      status?: ExamStatus;
    },
    creatorUser: { id: string; fullName: string; role: 'admin' | 'teacher' }
  ): Exam {
    if (!examData.title || !examData.title.trim()) {
      throw new Error('Nama ujian wajib diisi');
    }
    if (!examData.subjectId) {
      throw new Error('Mata pelajaran ujian wajib dipilih');
    }

    const subject = this.findSubjectById(examData.subjectId);
    if (!subject) {
      throw new Error('Mata pelajaran tidak valid');
    }

    let teacherId = creatorUser.id;
    let teacherName = creatorUser.fullName;

    // Admin can assign another teacher
    if (creatorUser.role === 'admin' && examData.teacherId) {
      const assignedTeacher = this.findUserById(examData.teacherId);
      if (assignedTeacher) {
        teacherId = assignedTeacher.id;
        teacherName = assignedTeacher.fullName;
      }
    }

    const qIds = examData.questionIds || [];
    if (creatorUser.role === 'teacher' && qIds.length > 0) {
      for (const qid of qIds) {
        const q = this.findQuestionById(qid);
        if (!q || q.authorId !== creatorUser.id) {
          throw new Error('Akses ditolak: Guru hanya boleh memilih soal milik sendiri ke dalam ujian');
        }
      }
    }

    let examPasswordHash: string | undefined;
    if (examData.examPassword && examData.examPassword.trim()) {
      if (examData.examPassword.trim().length < 4) {
        throw new Error('Password ujian minimal 4 karakter');
      }
      examPasswordHash = bcrypt.hashSync(examData.examPassword.trim(), 10);
    }

    // Scheduling is strictly Admin-only
    if (creatorUser.role === 'teacher' && (examData.startTime !== undefined || examData.endTime !== undefined)) {
      throw new Error('Akses ditolak: Jadwal pelaksanaan ujian hanya dapat diatur oleh Administrator');
    }

    // Validate optional integrated schedule window (Admin only)
    let validStartISO: string | undefined;
    let validEndISO: string | undefined;
    if (creatorUser.role === 'admin' && examData.startTime && examData.endTime) {
      const st = new Date(examData.startTime);
      const en = new Date(examData.endTime);
      if (isNaN(st.getTime()) || isNaN(en.getTime())) {
        throw new Error('Format tanggal & waktu jadwal ujian tidak valid');
      }
      if (st >= en) {
        throw new Error('Waktu mulai ujian harus lebih awal daripada waktu selesai');
      }
      validStartISO = st.toISOString();
      validEndISO = en.toISOString();
    }

    const normalizedClasses = Array.isArray(examData.targetClasses)
      ? Array.from(new Set(examData.targetClasses.map((c) => c.trim()).filter(Boolean)))
      : undefined;

    const now = new Date().toISOString();
    const newId = `exm_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

    const newExam: Exam = {
      id: newId,
      title: examData.title.trim(),
      description: examData.description?.trim() || '',
      subjectId: subject.id,
      subjectName: subject.name,
      targetGrade: examData.targetGrade?.trim() || (normalizedClasses?.length ? normalizedClasses.join(', ') : 'XII'),
      targetClasses: normalizedClasses,
      startTime: validStartISO,
      endTime: validEndISO,
      teacherId,
      teacherName,
      questionIds: qIds,
      totalQuestions: qIds.length,
      totalWeight: 0,
      durationMinutes: examData.durationMinutes || 90,
      passingScore: examData.passingScore || 75,
      shuffleQuestions: examData.shuffleQuestions !== undefined ? examData.shuffleQuestions : true,
      shuffleOptions: examData.shuffleOptions !== undefined ? examData.shuffleOptions : true,
      reviewPolicy: examData.reviewPolicy || 'after_exam',
      autoPublishResults: Boolean(examData.autoPublishResults),
      examPasswordHash,
      status: examData.status || 'draft',
      isLocked: false,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };

    this.store.transaction(() => {
      this.data.exams.unshift(newExam);
      this.recalculateExamTotals(newExam.id);
      this.store.upsertExam(newExam);

      // Admin integrated schedule window auto-creation
      if (creatorUser.role === 'admin' && validStartISO && validEndISO) {
        const classesForSchedule =
          normalizedClasses && normalizedClasses.length > 0 ? normalizedClasses : ['Semua'];
        this.createSchedule(
          {
            examId: newExam.id,
            sessionName: `Sesi Utama - ${newExam.title}`,
            targetClasses: classesForSchedule,
            startTime: validStartISO,
            endTime: validEndISO,
            durationMinutes: newExam.durationMinutes,
            requireToken: false,
          },
          creatorUser
        );
      }
    });

    return this.sanitizeExam(newExam);
  }

  public updateExam(
    id: string,
    updates: Partial<Exam> & { examPassword?: string },
    editorUser: { id: string; role: 'admin' | 'teacher'; fullName?: string }
  ): Exam {
    const exam = this.findExamById(id);
    if (!exam) {
      throw new Error('Ujian tidak ditemukan');
    }

    if (editorUser.role === 'teacher' && exam.teacherId !== editorUser.id) {
      throw new Error('Akses ditolak: Anda tidak memiliki izin mengedit ujian guru lain');
    }

    if (editorUser.role === 'teacher' && (updates.startTime !== undefined || updates.endTime !== undefined)) {
      throw new Error('Akses ditolak: Jadwal pelaksanaan ujian hanya dapat diatur oleh Administrator');
    }

    this.store.transaction(() => {
      // Handle exam password update (ONLY allowed before exam starts!)
      if (updates.examPassword !== undefined && updates.examPassword.trim().length > 0) {
        if (this.hasExamStarted(exam.id)) {
          throw new Error('Password ujian hanya dapat diubah sebelum jadwal ujian dimulai');
        }
        if (updates.examPassword.trim().length < 4) {
          throw new Error('Password ujian minimal 4 karakter');
        }
        const nextHash = bcrypt.hashSync(updates.examPassword.trim(), 10);
        exam.examPasswordHash = nextHash;
        this.data.schedules.forEach((s) => {
          if (s.examId === exam.id && s.deletedAt === null && !this.hasScheduleStarted(s)) {
            s.examPasswordHash = nextHash;
            s.updatedAt = new Date().toISOString();
            this.store.upsertSchedule(s);
          }
        });
      }

      const structuralKeys = ['title', 'description', 'subjectId', 'targetGrade', 'durationMinutes', 'passingScore', 'shuffleQuestions', 'shuffleOptions', 'questionIds', 'status'];
      const touchesStructural = structuralKeys.some((k) => (updates as any)[k] !== undefined);

      if (exam.isLocked && touchesStructural) {
        throw new Error('Ujian telah dikunci untuk sesi pelaksanaan dan tidak dapat diedit secara langsung');
      }

      if (updates.title !== undefined) exam.title = updates.title.trim();
      if (updates.description !== undefined) exam.description = updates.description.trim();
      if (updates.subjectId !== undefined) {
        const sbj = this.findSubjectById(updates.subjectId);
        if (sbj) {
          exam.subjectId = sbj.id;
          exam.subjectName = sbj.name;
        }
      }
      if (updates.targetGrade !== undefined) exam.targetGrade = updates.targetGrade.trim();
      if (updates.targetClasses !== undefined) {
        exam.targetClasses = Array.isArray(updates.targetClasses)
          ? Array.from(new Set(updates.targetClasses.map((c) => c.trim()).filter(Boolean)))
          : undefined;
      }
      if (editorUser.role === 'admin' && updates.startTime !== undefined && updates.endTime !== undefined) {
        const st = new Date(updates.startTime);
        const en = new Date(updates.endTime);
        if (isNaN(st.getTime()) || isNaN(en.getTime()) || st >= en) {
          throw new Error('Rentang waktu mulai & selesai ujian tidak valid');
        }
        exam.startTime = st.toISOString();
        exam.endTime = en.toISOString();
      }
      if (updates.durationMinutes !== undefined) exam.durationMinutes = Math.max(1, updates.durationMinutes);
      if (updates.passingScore !== undefined) exam.passingScore = Math.max(0, updates.passingScore);
      if (updates.shuffleQuestions !== undefined) exam.shuffleQuestions = updates.shuffleQuestions;
      if (updates.shuffleOptions !== undefined) exam.shuffleOptions = updates.shuffleOptions;
      if (updates.reviewPolicy !== undefined) exam.reviewPolicy = updates.reviewPolicy;
      if (updates.autoPublishResults !== undefined) exam.autoPublishResults = Boolean(updates.autoPublishResults);
      if (updates.status !== undefined) exam.status = updates.status;

      if (updates.questionIds !== undefined) {
        if (editorUser.role === 'teacher') {
          for (const qid of updates.questionIds) {
            const q = this.findQuestionById(qid);
            if (!q || q.authorId !== editorUser.id) {
              throw new Error('Akses ditolak: Guru hanya boleh memilih soal milik sendiri ke dalam ujian');
            }
          }
        }
        exam.questionIds = updates.questionIds;
        exam.totalQuestions = updates.questionIds.length;
      }

      exam.updatedAt = new Date().toISOString();
      this.recalculateExamTotals(exam.id);
      this.store.upsertExam(exam);

      // Sync targetClasses / duration / schedule window to primary unstarted schedule (Admin only for schedules)
      if (
        editorUser.role === 'admin' &&
        (updates.targetClasses !== undefined || updates.startTime !== undefined || updates.endTime !== undefined) &&
        !this.hasExamStarted(exam.id)
      ) {
        const existingSchedule = this.data.schedules.find((s) => s.examId === exam.id && s.deletedAt === null);
        if (existingSchedule) {
          if (exam.targetClasses && exam.targetClasses.length > 0) {
            existingSchedule.targetClasses = exam.targetClasses;
          }
          if (exam.startTime && exam.endTime) {
            existingSchedule.startTime = exam.startTime;
            existingSchedule.endTime = exam.endTime;
          }
          existingSchedule.durationMinutes = exam.durationMinutes;
          existingSchedule.examTitle = exam.title;
          existingSchedule.updatedAt = exam.updatedAt;
          this.store.upsertSchedule(existingSchedule);
        } else if (exam.startTime && exam.endTime) {
          const owner = this.findUserById(exam.teacherId);
          this.createSchedule(
            {
              examId: exam.id,
              sessionName: `Sesi Utama - ${exam.title}`,
              targetClasses: exam.targetClasses && exam.targetClasses.length > 0 ? exam.targetClasses : ['Semua'],
              startTime: exam.startTime,
              endTime: exam.endTime,
              durationMinutes: exam.durationMinutes,
              requireToken: false,
            },
            {
              id: editorUser.id,
              fullName: editorUser.fullName || owner?.fullName || exam.teacherName,
              role: editorUser.role,
            }
          );
        }
      }
    });

    return this.sanitizeExam(exam);
  }

  public recalculateExamTotals(examId: string) {
    const exam = this.findExamById(examId);
    if (!exam) return;

    let sum = 0;
    for (const qid of exam.questionIds) {
      const q = this.findQuestionById(qid);
      if (q) sum += Number(q.weight) || 0;
    }
    exam.totalWeight = sum;
    exam.totalQuestions = exam.questionIds.length;
  }

  public addQuestionsToExam(examId: string, questionIds: string[], editorUser: { id: string; role: 'admin' | 'teacher' }): Exam {
    const exam = this.findExamById(examId);
    if (!exam) throw new Error('Ujian tidak ditemukan');

    if (editorUser.role === 'teacher' && exam.teacherId !== editorUser.id) {
      throw new Error('Akses ditolak');
    }
    if (exam.isLocked) throw new Error('Ujian terkunci');

    if (editorUser.role === 'teacher') {
      for (const qid of questionIds) {
        const q = this.findQuestionById(qid);
        if (!q || q.authorId !== editorUser.id) {
          throw new Error('Akses ditolak: Guru hanya dapat menambahkan soal miliknya sendiri');
        }
      }
    }

    const set = new Set(exam.questionIds);
    questionIds.forEach((id) => set.add(id));
    exam.questionIds = Array.from(set);
    this.recalculateExamTotals(exam.id);
    exam.updatedAt = new Date().toISOString();
    this.store.upsertExam(exam);
    return exam;
  }

  public removeQuestionFromExam(examId: string, questionId: string, editorUser: { id: string; role: 'admin' | 'teacher' }): Exam {
    const exam = this.findExamById(examId);
    if (!exam) throw new Error('Ujian tidak ditemukan');

    if (editorUser.role === 'teacher' && exam.teacherId !== editorUser.id) {
      throw new Error('Akses ditolak');
    }
    if (exam.isLocked) throw new Error('Ujian terkunci');

    exam.questionIds = exam.questionIds.filter((id) => id !== questionId);
    this.recalculateExamTotals(exam.id);
    exam.updatedAt = new Date().toISOString();
    this.store.upsertExam(exam);
    return exam;
  }

  // Snapshot Lock: Freezes question bank snapshot for this exam
  public lockExam(examId: string, editorUser: { id: string; role: 'admin' | 'teacher' }): { exam: Exam; snapshotCount: number } {
    const exam = this.findExamById(examId);
    if (!exam) throw new Error('Ujian tidak ditemukan');

    if (editorUser.role === 'teacher' && exam.teacherId !== editorUser.id) {
      throw new Error('Akses ditolak');
    }

    if (exam.questionIds.length === 0) {
      throw new Error('Ujian belum memiliki butir soal. Tambahkan soal sebelum mengunci ujian');
    }

    const now = new Date().toISOString();
    const newSnapshots: ExamQuestionSnapshot[] = [];

    exam.questionIds.forEach((qid, index) => {
      const q = this.findQuestionById(qid);
      if (q) {
        const key = this.getAnswerKey(qid);
        newSnapshots.push({
          id: `snp_${Date.now()}_${index}`,
          examId,
          questionId: q.id,
          orderIndex: index + 1,
          questionText: q.questionText,
          imageUrl: q.imageUrl,
          attachmentName: q.attachmentName,
          type: q.type,
          options: JSON.parse(JSON.stringify(q.options)),
          weight: q.weight,
          correctOptionIds: key?.correctOptionIds || [],
          acceptedAnswers: key?.acceptedAnswers ? [...key.acceptedAnswers] : undefined,
          caseSensitive: Boolean(key?.caseSensitive),
          essayRubric: key?.essayRubric,
          scoringMethod: key?.scoringMethod || 'all_or_nothing',
          explanation: key?.explanation,
          createdAt: now,
        });
      }
    });

    this.store.transaction(() => {
      this.data.examSnapshots = this.data.examSnapshots.filter((s) => s.examId !== examId);
      this.data.examSnapshots.push(...newSnapshots);
      this.store.replaceExamSnapshots(examId, newSnapshots);

      exam.isLocked = true;
      exam.lockedAt = now;
      exam.status = 'ready';
      exam.updatedAt = now;
      this.store.upsertExam(exam);
    });

    return { exam, snapshotCount: exam.questionIds.length };
  }

  public getExamSnapshots(examId: string): ExamQuestionSnapshot[] {
    return this.data.examSnapshots.filter((s) => s.examId === examId);
  }

  public duplicateExam(examId: string, currentUser: { id: string; fullName: string; role: 'admin' | 'teacher' }): Exam {
    const original = this.findExamById(examId);
    if (!original) throw new Error('Ujian asal tidak ditemukan');
    if (currentUser.role === 'teacher' && original.teacherId !== currentUser.id) {
      throw new Error('Akses ditolak: Anda tidak memiliki izin menduplikasi ujian guru lain');
    }

    const now = new Date().toISOString();
    const newId = `exm_${Date.now()}_copy_${Math.random().toString(36).substring(2, 5)}`;

    const copy: Exam = {
      ...JSON.parse(JSON.stringify(original)),
      id: newId,
      title: `[Salinan] ${original.title}`,
      status: 'draft',
      isLocked: false,
      lockedAt: undefined,
      teacherId: currentUser.id,
      teacherName: currentUser.fullName,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };

    this.data.exams.unshift(copy);
    this.store.upsertExam(copy);
    return copy;
  }

  public deleteExam(examId: string, editorUser: { id: string; role: 'admin' | 'teacher' }): boolean {
    const exam = this.findExamById(examId);
    if (!exam) throw new Error('Ujian tidak ditemukan');

    if (editorUser.role === 'teacher' && exam.teacherId !== editorUser.id) {
      throw new Error('Akses ditolak: Anda tidak memiliki izin menghapus ujian guru lain');
    }

    exam.deletedAt = new Date().toISOString();
    exam.status = 'archived';
    exam.updatedAt = new Date().toISOString();
    this.store.upsertExam(exam);
    return true;
  }

  public validateExam(examId: string, requester?: { id: string; role: 'admin' | 'teacher' }): { valid: boolean; errors: string[]; summary: any } {
    const exam = this.findExamById(examId);
    if (!exam) throw new Error('Ujian tidak ditemukan');
    if (requester?.role === 'teacher' && exam.teacherId !== requester.id) {
      throw new Error('Akses ditolak: Anda tidak memiliki izin memvalidasi ujian guru lain');
    }

    const errors: string[] = [];
    if (!exam.title || exam.title.trim().length < 5) {
      errors.push('Judul ujian minimal 5 karakter');
    }
    if (exam.questionIds.length === 0) {
      errors.push('Ujian belum memiliki soal terdaftar');
    }
    if (exam.durationMinutes < 10) {
      errors.push('Durasi pengerjaan minimal 10 menit');
    }
    if (exam.passingScore <= 0 || exam.passingScore > 100) {
      errors.push('KKM harus berada di antara 1 dan 100');
    }

    // Verify all questions exist and have valid keys
    let totalWeight = 0;
    for (const qid of exam.questionIds) {
      const q = this.findQuestionById(qid);
      if (!q) {
        errors.push(`Soal ID ${qid} tidak ditemukan atau telah dihapus`);
      } else {
        totalWeight += Number(q.weight) || 0;
        const key = this.getAnswerKey(qid);
        if (q.type === 'short_answer') {
          if (!key || !key.acceptedAnswers || key.acceptedAnswers.length === 0) {
            errors.push(`Soal Isian Singkat "${q.questionText.substring(0, 30)}..." belum memiliki kunci jawaban`);
          }
        } else if (!key || key.correctOptionIds.length === 0) {
          errors.push(`Soal "${q.questionText.substring(0, 30)}..." belum memiliki kunci jawaban`);
        }
      }
    }

    return {
      valid: errors.length === 0,
      errors,
      summary: {
        totalQuestions: exam.questionIds.length,
        totalWeight,
        durationMinutes: exam.durationMinutes,
        passingScore: exam.passingScore,
        isLocked: exam.isLocked,
      },
    };
  }

  // ==========================================
  // TAHAP 3: JADWAL & SESI OPERASI
  // ==========================================

  public computeStudentScheduleStatus(
    schedule: ExamSchedule,
    studentUser: { id: string; className?: string },
    now = new Date()
  ): 'Akan Datang' | 'Belum Dibuka' | 'Sedang Berlangsung' | 'Selesai' | 'Tidak Tersedia' {
    if (!this.isStudentEligibleForSchedule(schedule, studentUser as User)) {
      return 'Tidak Tersedia';
    }

    const attempt = this.data.attempts.find(
      (a) => a.scheduleId === schedule.id && a.studentId === studentUser.id
    );
    if (
      attempt &&
      (attempt.status === 'submitted' ||
        attempt.status === 'timed_out' ||
        attempt.status === 'force_submitted')
    ) {
      return 'Selesai';
    }

    const nowMs = now.getTime();
    const startMs = new Date(schedule.startTime).getTime();
    const endMs = new Date(schedule.endTime).getTime();

    if (schedule.status === 'closed' || nowMs > endMs) {
      return 'Selesai';
    }
    if (nowMs < startMs) {
      return 'Akan Datang';
    }
    if (schedule.status === 'scheduled') {
      return 'Belum Dibuka';
    }
    if (schedule.status === 'active') {
      return 'Sedang Berlangsung';
    }
    return 'Tidak Tersedia';
  }

  public sanitizeSchedule(
    schedule: ExamSchedule,
    role?: 'admin' | 'teacher' | 'student',
    requesterId?: string,
    studentClass?: string
  ): ExamSchedule {
    const { examPasswordHash, ...rest } = schedule;
    const exam = this.findExamById(schedule.examId);
    let myAttemptStatus: AttemptStatus | 'not_started' | undefined = undefined;
    let isEligible: boolean | undefined = undefined;
    let studentStatus: ExamSchedule['studentStatus'] = undefined;

    if (role === 'student' && requesterId) {
      const attempt = this.data.attempts.find(
        (a) => a.scheduleId === schedule.id && a.studentId === requesterId
      );
      myAttemptStatus = attempt ? attempt.status : 'not_started';
      const studentObj = this.findUserById(requesterId) || { id: requesterId, className: studentClass };
      isEligible = this.isStudentEligibleForSchedule(schedule, studentObj as User);
      studentStatus = this.computeStudentScheduleStatus(schedule, {
        id: requesterId,
        className: (studentObj as User).className ?? studentClass,
      });
    }

    return {
      ...rest,
      token: role === 'student' ? '' : rest.token,
      hasExamPassword: Boolean(examPasswordHash || exam?.examPasswordHash),
      teacherName: exam?.teacherName || rest.proctorName,
      totalQuestions: exam?.totalQuestions ?? 0,
      passingScore: exam?.passingScore ?? 75,
      ...(myAttemptStatus ? { myAttemptStatus } : {}),
      ...(isEligible !== undefined ? { isEligible } : {}),
      ...(studentStatus ? { studentStatus } : {}),
    };
  }

  private syncSingleScheduleStatus(s: ExamSchedule, now = new Date()): ScheduleStatus {
    const end = new Date(s.endTime);
    const start = new Date(s.startTime);
    if (s.status !== 'archived') {
      if (now > end) {
        s.status = 'closed';
      } else if (now < start && s.status === 'active') {
        s.status = 'scheduled';
      }
    }
    return s.status;
  }

  public getSchedules(options?: {
    search?: string;
    subjectId?: string;
    status?: string;
    requesterRole?: 'admin' | 'teacher' | 'student';
    requesterId?: string;
    studentClass?: string;
  }): ExamSchedule[] {
    let list = (this.data.schedules || []).filter((s) => s.deletedAt === null);

    const now = new Date();

    // Dynamically synchronize expiration/pre-start bounds (Admin explicitly opens 'scheduled' -> 'active')
    list.forEach((s) => {
      this.syncSingleScheduleStatus(s, now);
    });

    // Role-based visibility
    if (options?.requesterRole === 'student') {
      // Siswa melihat seluruh jadwal aktif/terjadwal/selesai termasuk yang Tidak Tersedia agar status jelas
      list = list.filter((s) => s.status !== 'archived');
    } else if (options?.requesterRole === 'teacher' && options.requesterId) {
      // Guru hanya melihat jadwal untuk ujian miliknya sendiri atau sesi yang dia proctori
      const teacherExamIds = (this.data.exams || [])
        .filter((e) => e.deletedAt === null && e.teacherId === options.requesterId)
        .map((e) => e.id);
      list = list.filter((s) => teacherExamIds.includes(s.examId) || s.proctorId === options.requesterId);
    }

    if (options?.status && options.status !== 'all') {
      list = list.filter((s) => s.status === options.status);
    }

    if (options?.search && options.search.trim()) {
      const q = options.search.trim().toLowerCase();
      list = list.filter(
        (s) =>
          s.sessionName.toLowerCase().includes(q) ||
          s.examTitle.toLowerCase().includes(q) ||
          s.subjectName.toLowerCase().includes(q) ||
          s.proctorName.toLowerCase().includes(q)
      );
    }

    const sanitized = list.map((s) =>
      this.sanitizeSchedule(s, options?.requesterRole, options?.requesterId, options?.studentClass)
    );

    if (options?.requesterRole === 'student') {
      const order: Record<string, number> = {
        'Sedang Berlangsung': 0,
        'Belum Dibuka': 1,
        'Akan Datang': 2,
        Selesai: 3,
        'Tidak Tersedia': 4,
      };
      sanitized.sort((a, b) => {
        const oa = order[a.studentStatus || 'Tidak Tersedia'] ?? 5;
        const ob = order[b.studentStatus || 'Tidak Tersedia'] ?? 5;
        if (oa !== ob) return oa - ob;
        return new Date(a.startTime).getTime() - new Date(b.startTime).getTime();
      });
    }

    return sanitized;
  }

  public findScheduleById(id: string): ExamSchedule | undefined {
    return this.data.schedules.find((s) => s.id === id && s.deletedAt === null);
  }

  public createSchedule(
    data: {
      examId: string;
      sessionName: string;
      targetClasses: string[];
      assignedStudentIds?: string[];
      startTime: string;
      endTime: string;
      durationMinutes: number;
      token?: string;
      requireToken?: boolean;
      examPassword?: string;
      status?: ScheduleStatus;
    },
    creatorUser: { id: string; fullName: string; role: 'admin' | 'teacher' }
  ): ExamSchedule {
    if (creatorUser.role !== 'admin') {
      throw new Error('Akses ditolak: Hanya Administrator yang dapat mengatur jadwal ujian');
    }
    const exam = this.findExamById(data.examId);
    if (!exam) {
      throw new Error('Ujian tidak ditemukan');
    }
    if (!data.sessionName || !data.sessionName.trim()) {
      throw new Error('Nama sesi ujian wajib diisi');
    }
    if (!data.startTime || !data.endTime) {
      throw new Error('Waktu mulai dan selesai sesi wajib ditentukan');
    }

    const start = new Date(data.startTime);
    const end = new Date(data.endTime);
    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      throw new Error('Format tanggal dan waktu tidak valid');
    }
    if (start >= end) {
      throw new Error('Waktu mulai harus lebih awal daripada waktu selesai');
    }

    // Auto-lock exam snapshot if ready & has questions so questions are preserved safely
    if (!exam.isLocked && exam.questionIds.length > 0) {
      this.lockExam(exam.id, creatorUser);
    }

    let examPasswordHash = exam.examPasswordHash;
    if (data.examPassword && data.examPassword.trim()) {
      if (data.examPassword.trim().length < 4) {
        throw new Error('Password ujian minimal 4 karakter');
      }
      examPasswordHash = bcrypt.hashSync(data.examPassword.trim(), 10);
      if (!exam.examPasswordHash) {
        exam.examPasswordHash = examPasswordHash;
      }
    }

    const duration = data.durationMinutes > 0 ? data.durationMinutes : exam.durationMinutes || 90;
    const now = new Date();
    const nowISO = now.toISOString();
    const newId = `sch_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

    const token = data.token?.trim().toUpperCase() || Math.random().toString(36).substring(2, 8).toUpperCase();
    const computedStatus: ScheduleStatus = data.status || (now > end ? 'closed' : 'scheduled');

    const targetClassesList =
      data.targetClasses && data.targetClasses.length > 0
        ? data.targetClasses
        : exam.targetClasses && exam.targetClasses.length > 0
        ? exam.targetClasses
        : ['XII RPL 1'];

    const schedule: ExamSchedule = {
      id: newId,
      examId: exam.id,
      examTitle: exam.title,
      subjectName: exam.subjectName,
      sessionName: data.sessionName.trim(),
      targetClasses: targetClassesList,
      assignedStudentIds: data.assignedStudentIds || [],
      startTime: start.toISOString(),
      endTime: end.toISOString(),
      durationMinutes: duration,
      token,
      requireToken: data.requireToken !== undefined ? data.requireToken : false,
      examPasswordHash,
      status: computedStatus,
      proctorName: creatorUser.fullName,
      proctorId: creatorUser.id,
      createdAt: nowISO,
      updatedAt: nowISO,
      deletedAt: null,
    };

    this.store.transaction(() => {
      this.data.schedules.unshift(schedule);
      this.store.upsertSchedule(schedule);
      this.store.upsertExam(exam);
    });
    return this.sanitizeSchedule(schedule, creatorUser.role);
  }

  public updateSchedule(
    id: string,
    updates: Partial<ExamSchedule> & { examPassword?: string },
    editorUser: { id: string; role: 'admin' | 'teacher' }
  ): ExamSchedule {
    if (editorUser.role !== 'admin') {
      throw new Error('Akses ditolak: Hanya Administrator yang dapat mengubah jadwal ujian');
    }
    const schedule = this.findScheduleById(id);
    if (!schedule) {
      throw new Error('Jadwal sesi tidak ditemukan');
    }

    // Strict protection: Exam password can ONLY be changed before exam starts
    if (updates.examPassword !== undefined && updates.examPassword.trim().length > 0) {
      if (this.hasScheduleStarted(schedule)) {
        throw new Error('Password ujian hanya dapat diubah sebelum jadwal ujian dimulai');
      }
      if (updates.examPassword.trim().length < 4) {
        throw new Error('Password ujian minimal 4 karakter');
      }
      schedule.examPasswordHash = bcrypt.hashSync(updates.examPassword.trim(), 10);
    }

    // If session has active student attempts, warn / prevent changing examId
    const attempts = this.data.attempts.filter((a) => a.scheduleId === id && a.status === 'in_progress');
    if (attempts.length > 0 && updates.examId && updates.examId !== schedule.examId) {
      throw new Error('Tidak dapat mengganti paket ujian pada sesi yang sedang dikerjakan siswa aktif');
    }

    if (updates.sessionName !== undefined) schedule.sessionName = updates.sessionName.trim();
    if (updates.targetClasses !== undefined) schedule.targetClasses = updates.targetClasses;
    if (updates.assignedStudentIds !== undefined) schedule.assignedStudentIds = updates.assignedStudentIds;
    if (updates.startTime !== undefined) schedule.startTime = new Date(updates.startTime).toISOString();
    if (updates.endTime !== undefined) schedule.endTime = new Date(updates.endTime).toISOString();
    if (updates.durationMinutes !== undefined) schedule.durationMinutes = Math.max(1, updates.durationMinutes);
    if (updates.token !== undefined) schedule.token = updates.token.trim().toUpperCase();
    if (updates.requireToken !== undefined) schedule.requireToken = updates.requireToken;
    if (updates.status !== undefined) schedule.status = updates.status;

    schedule.updatedAt = new Date().toISOString();
    this.store.upsertSchedule(schedule);
    return this.sanitizeSchedule(schedule, editorUser.role);
  }

  public deleteSchedule(id: string, editorUser: { id: string; role: 'admin' | 'teacher' }): boolean {
    if (editorUser.role !== 'admin') {
      throw new Error('Akses ditolak: Hanya Administrator yang dapat menghapus jadwal ujian');
    }
    const schedule = this.findScheduleById(id);
    if (!schedule) throw new Error('Jadwal sesi tidak ditemukan');

    // Soft delete to protect student attempt history
    schedule.deletedAt = new Date().toISOString();
    schedule.status = 'archived';
    schedule.updatedAt = new Date().toISOString();
    this.store.upsertSchedule(schedule);
    return true;
  }

  public getScheduleProctoring(
    scheduleId: string,
    editorUser: { id: string; role: 'admin' | 'teacher' }
  ): {
    schedule: ExamSchedule;
    totalAssigned: number;
    inProgressCount: number;
    submittedCount: number;
    notStartedCount: number;
    students: ProctorStudentStatus[];
  } {
    const schedule = this.findScheduleById(scheduleId);
    if (!schedule) throw new Error('Jadwal sesi tidak ditemukan');

    const exam = this.findExamById(schedule.examId);
    if (editorUser.role === 'teacher' && schedule.proctorId !== editorUser.id && exam?.teacherId !== editorUser.id) {
      throw new Error('Akses ditolak: Anda tidak memiliki izin memantau sesi guru lain');
    }
    const totalQuestions = exam ? exam.questionIds.length : 0;

    // Get candidate students matching targetClasses or assignedStudentIds
    let candidateStudents = this.data.users.filter(
      (u) => u.role === 'student' && u.deletedAt === null && u.status === 'active'
    );

    if (schedule.assignedStudentIds && schedule.assignedStudentIds.length > 0) {
      candidateStudents = candidateStudents.filter((s) => schedule.assignedStudentIds.includes(s.id));
    } else if (schedule.targetClasses && schedule.targetClasses.length > 0 && !schedule.targetClasses.some((c) => c.toLowerCase() === 'semua')) {
      candidateStudents = candidateStudents.filter((s) =>
        schedule.targetClasses.some((c) => c.toLowerCase() === (s.className || '').toLowerCase())
      );
    }

    const attemptsForSchedule = this.data.attempts.filter((a) => a.scheduleId === scheduleId);

    const studentStatuses: ProctorStudentStatus[] = candidateStudents.map((st) => {
      const att = attemptsForSchedule.find((a) => a.studentId === st.id);
      const studentClass = st.className || schedule.targetClasses[0] || 'XII RPL 1';

      if (!att) {
        return {
          studentId: st.id,
          studentName: st.fullName,
          studentClass,
          schoolId: st.schoolId || 'NISN',
          status: 'not_started',
          answeredCount: 0,
          doubtfulCount: 0,
          totalQuestions,
          violationsCount: 0,
          score: null,
          percentage: null,
        };
      }

      const answersList = Object.values(att.answers || {});
      const answeredCount = answersList.filter(
        (a) => (a.selectedOptionIds && a.selectedOptionIds.length > 0) || (a.essayAnswer && a.essayAnswer.trim().length > 0)
      ).length;
      const doubtfulCount = answersList.filter((a) => a.isDoubtful).length;

      return {
        studentId: st.id,
        studentName: st.fullName,
        studentClass,
        schoolId: st.schoolId || 'NISN',
        attemptId: att.id,
        status: att.status,
        answeredCount,
        doubtfulCount,
        totalQuestions: att.questionOrder.length || totalQuestions,
        startedAt: att.startedAt,
        submittedAt: att.submittedAt || undefined,
        violationsCount: att.violationsCount || 0,
        score: att.totalScore,
        percentage: att.percentage,
      };
    });

    const inProgressCount = studentStatuses.filter((s) => s.status === 'in_progress').length;
    const submittedCount = studentStatuses.filter((s) => s.status === 'submitted' || s.status === 'timed_out').length;
    const notStartedCount = studentStatuses.filter((s) => s.status === 'not_started').length;

    return {
      schedule,
      totalAssigned: studentStatuses.length,
      inProgressCount,
      submittedCount,
      notStartedCount,
      students: studentStatuses,
    };
  }

  // ==========================================
  // TAHAP 3: STUDENT EXAM RUNNER & TIMER ENGINE
  // ==========================================

  private buildScheduleSummary(schedule: ExamSchedule) {
    return {
      id: schedule.id,
      examId: schedule.examId,
      examTitle: schedule.examTitle,
      subjectName: schedule.subjectName,
      sessionName: schedule.sessionName,
      startTime: schedule.startTime,
      endTime: schedule.endTime,
      durationMinutes: schedule.durationMinutes,
      status: schedule.status,
      targetClasses: schedule.targetClasses,
    };
  }

  public isStudentEligibleForSchedulePublic(schedule: ExamSchedule, studentUser: User | UserSanitized): boolean {
    return this.isStudentEligibleForSchedule(schedule, studentUser);
  }

  private isStudentEligibleForSchedule(schedule: ExamSchedule, studentUser: User | UserSanitized): boolean {
    const studentClass = (studentUser.className || '').trim().toLowerCase();
    const isClassEligible =
      studentClass.length > 0 &&
      schedule.targetClasses.some(
        (c) => c.toLowerCase() === 'semua' || studentClass === c.toLowerCase()
      );
    const isIdEligible = schedule.assignedStudentIds.includes(studentUser.id);
    return isClassEligible || isIdEligible;
  }

  public authenticateStudentForExam(
    nis: string,
    examPassword: string
  ): { user: User; matchedScheduleId: string } {
    const student = this.findStudentByNis(nis);
    if (!student) {
      throw Object.assign(new Error('NIS tidak terdaftar atau Password Ujian salah'), { statusCode: 401 });
    }
    if (student.status !== 'active') {
      throw Object.assign(
        new Error('Akun siswa Anda sedang dinonaktifkan. Hubungi Administrator SMK Negeri 46 Jakarta.'),
        { statusCode: 403 }
      );
    }

    const pw = examPassword.trim();
    const now = new Date();

    const candidateSchedules = (this.data.schedules || []).filter(
      (s) => s.deletedAt === null && s.status !== 'archived'
    );
    candidateSchedules.forEach((s) => this.syncSingleScheduleStatus(s, now));

    const eligibleCandidates = candidateSchedules.filter((s) => this.isStudentEligibleForSchedule(s, student));
    const passwordMatches = (s: ExamSchedule) => {
      const exam = this.findExamById(s.examId);
      const hash = s.examPasswordHash || exam?.examPasswordHash;
      return Boolean(hash && bcrypt.compareSync(pw, hash));
    };

    const eligibleSchedules = eligibleCandidates.filter(passwordMatches);
    if (eligibleSchedules.length === 0) {
      const ineligibleMatches = candidateSchedules
        .filter((s) => !this.isStudentEligibleForSchedule(s, student))
        .some(passwordMatches);

      if (ineligibleMatches) {
        throw Object.assign(
          new Error(`Anda (${student.className || 'Tanpa Kelas'}) tidak terdaftar sebagai peserta pada jadwal ujian ini`),
          { statusCode: 403 }
        );
      }

      throw Object.assign(new Error('NIS tidak terdaftar atau Password Ujian salah'), { statusCode: 401 });
    }

    const priority: Record<ScheduleStatus, number> = { active: 0, scheduled: 1, closed: 2, archived: 3 };
    eligibleSchedules.sort((a, b) => priority[a.status] - priority[b.status]);

    return {
      user: student,
      matchedScheduleId: eligibleSchedules[0].id,
    };
  }

  public getStudentExamStatus(scheduleId: string, studentUser: UserSanitized): StudentExamSessionInfo {
    const schedule = this.findScheduleById(scheduleId);
    if (!schedule) {
      throw Object.assign(new Error('Jadwal ujian tidak ditemukan'), { statusCode: 404 });
    }
    if (!this.isStudentEligibleForSchedule(schedule, studentUser)) {
      throw Object.assign(new Error('Akses ditolak: Anda tidak terdaftar pada sesi ujian ini'), { statusCode: 403 });
    }

    const now = new Date();
    const nowISO = now.toISOString();
    this.syncSingleScheduleStatus(schedule, now);

    const existingAttempt = this.data.attempts.find(
      (a) => a.scheduleId === schedule.id && a.studentId === studentUser.id
    );

    if (existingAttempt) {
      if (
        existingAttempt.status === 'submitted' ||
        existingAttempt.status === 'timed_out' ||
        existingAttempt.status === 'force_submitted'
      ) {
        const resRecord = this.data.results.find((r) => r.attemptId === existingAttempt.id && r.isPublished);
        return {
          examAccessState: 'submitted',
          schedule: this.buildScheduleSummary(schedule),
          student: {
            id: studentUser.id,
            fullName: studentUser.fullName,
            schoolId: studentUser.schoolId,
            className: studentUser.className,
          },
          serverTime: nowISO,
          publishedResult: resRecord || null,
          canRetake: false,
        };
      }

      const remainingMs = new Date(existingAttempt.expiresAt).getTime() - now.getTime();
      if (remainingMs <= 0) {
        this.submitStudentExam(existingAttempt.id, studentUser.id, true);
        const resRecord = this.data.results.find((r) => r.attemptId === existingAttempt.id && r.isPublished);
        return {
          examAccessState: 'submitted',
          schedule: this.buildScheduleSummary(schedule),
          student: {
            id: studentUser.id,
            fullName: studentUser.fullName,
            schoolId: studentUser.schoolId,
            className: studentUser.className,
          },
          serverTime: nowISO,
          publishedResult: resRecord || null,
          canRetake: false,
        };
      }

      return {
        examAccessState: 'active',
        schedule: this.buildScheduleSummary(schedule),
        student: {
          id: studentUser.id,
          fullName: studentUser.fullName,
          schoolId: studentUser.schoolId,
          className: studentUser.className,
        },
        serverTime: nowISO,
        remainingSeconds: Math.max(0, Math.floor(remainingMs / 1000)),
      };
    }

    const startMs = new Date(schedule.startTime).getTime();
    const endMs = new Date(schedule.endTime).getTime();

    if (now.getTime() < startMs || schedule.status === 'scheduled') {
      return {
        examAccessState: 'waiting',
        schedule: this.buildScheduleSummary(schedule),
        student: {
          id: studentUser.id,
          fullName: studentUser.fullName,
          schoolId: studentUser.schoolId,
          className: studentUser.className,
        },
        serverTime: nowISO,
        remainingUntilStartSeconds: Math.max(0, Math.ceil((startMs - now.getTime()) / 1000)),
      };
    }

    if (now.getTime() > endMs || schedule.status === 'closed') {
      return {
        examAccessState: 'ended',
        schedule: this.buildScheduleSummary(schedule),
        student: {
          id: studentUser.id,
          fullName: studentUser.fullName,
          schoolId: studentUser.schoolId,
          className: studentUser.className,
        },
        serverTime: nowISO,
      };
    }

    return {
      examAccessState: 'active',
      schedule: this.buildScheduleSummary(schedule),
      student: {
        id: studentUser.id,
        fullName: studentUser.fullName,
        schoolId: studentUser.schoolId,
        className: studentUser.className,
      },
      serverTime: nowISO,
      remainingSeconds: schedule.durationMinutes * 60,
    };
  }

  public allowStudentRetake(
    scheduleId: string,
    studentId: string,
    adminUser: { id: string; fullName: string; role: string }
  ): { clearedAttemptsCount: number; studentName: string; examTitle: string } {
    if (adminUser.role !== 'admin') {
      throw new Error('Akses ditolak: Hanya Administrator yang dapat mengizinkan ujian ulang');
    }

    const schedule = this.findScheduleById(scheduleId);
    if (!schedule) {
      throw new Error('Jadwal ujian tidak ditemukan');
    }

    const student = this.findUserById(studentId);
    if (!student || student.role !== 'student') {
      throw new Error('Data siswa tidak ditemukan');
    }

    const matchingAttempts = this.data.attempts.filter(
      (a) => a.scheduleId === scheduleId && a.studentId === studentId
    );
    const attemptIds = new Set(matchingAttempts.map((a) => a.id));

    this.store.transaction(() => {
      this.store.deleteAttemptsForRetake(scheduleId, studentId);
      this.data.attempts = this.data.attempts.filter((a) => !attemptIds.has(a.id));
      this.data.results = this.data.results.filter((r) => !attemptIds.has(r.attemptId));
      this.data.questionScores = this.data.questionScores.filter((qs) => !attemptIds.has(qs.attemptId));
      this.data.essayGrades = this.data.essayGrades.filter((eg) => !attemptIds.has(eg.attemptId));
    });

    return {
      clearedAttemptsCount: matchingAttempts.length,
      studentName: student.fullName,
      examTitle: schedule.examTitle,
    };
  }

  public startStudentExam(
    scheduleId: string,
    studentUser: UserSanitized,
    tokenInput?: string,
    clientIp = '127.0.0.1',
    userAgent = '',
    skipTokenCheck = false
  ): {
    attempt: StudentExamAttempt;
    questions: Array<Omit<Question, 'deletedAt'> & { isSnapshot?: boolean }>;
    remainingSeconds: number;
    serverTime: string;
  } {
    const schedule = this.findScheduleById(scheduleId);
    if (!schedule) {
      throw new Error('Sesi ujian tidak ditemukan');
    }

    const now = new Date();
    const nowISO = now.toISOString();
    this.syncSingleScheduleStatus(schedule, now);

    // 1. Verify student eligibility (class or individual ID)
    const studentClass = studentUser.className || 'XII RPL 1';
    if (!this.isStudentEligibleForSchedule(schedule, studentUser)) {
      throw new Error('Akses ditolak: Anda tidak terdaftar sebagai peserta pada sesi ujian ini');
    }

    // 2. Check if student already has an attempt
    const existingAttempt = this.data.attempts.find(
      (a) => a.scheduleId === scheduleId && a.studentId === studentUser.id
    );

    if (existingAttempt) {
      // If already submitted, prevent double submission unless Admin granted retake
      if (existingAttempt.status === 'submitted' || existingAttempt.status === 'timed_out' || existingAttempt.status === 'force_submitted') {
        throw new Error('Anda sudah menyelesaikan dan mengumpulkan ujian ini. Pengumpulan ganda tidak diizinkan.');
      }

      // Check if attempt time has strictly expired on the server
      const expiresAt = new Date(existingAttempt.expiresAt).getTime();
      const remainingMs = expiresAt - now.getTime();

      if (remainingMs <= 0) {
        this.submitStudentExam(existingAttempt.id, studentUser.id, true);
        throw new Error('Waktu ujian Anda telah habis dan jawaban otomatis dikumpulkan ke server.');
      }

      // Resume existing exam session preserving deterministic questionOrder & optionOrders!
      const questions = this.getSanitizedQuestionsForExam(
        existingAttempt.examId,
        existingAttempt.questionOrder,
        existingAttempt.optionOrders
      );

      return {
        attempt: existingAttempt,
        questions,
        remainingSeconds: Math.max(0, Math.floor(remainingMs / 1000)),
        serverTime: nowISO,
      };
    }

    // 3. New Attempt: Strict time window (NO early entry before startTime)
    const startTime = new Date(schedule.startTime).getTime();
    const endTime = new Date(schedule.endTime).getTime();

    if (now.getTime() < startTime) {
      throw new Error(`Ujian belum dimulai. Jadwal mulai resmi: ${new Date(schedule.startTime).toLocaleTimeString('id-ID')}`);
    }

    if (now.getTime() > endTime || schedule.status === 'closed') {
      throw new Error('Sesi ujian telah berakhir dan ditutup oleh sistem');
    }

    if (schedule.status !== 'active') {
      throw new Error('Ujian belum dibuka oleh Administrator. Tunggu hingga status sesi Sedang Berlangsung.');
    }

    // 4. Token/password validation if triggered via legacy /start endpoint directly
    if (!skipTokenCheck && schedule.requireToken) {
      const hash = schedule.examPasswordHash;
      const tokenMatches = tokenInput && schedule.token && tokenInput.trim().toUpperCase() === schedule.token.toUpperCase();
      const pwMatches = tokenInput && hash && bcrypt.compareSync(tokenInput.trim(), hash);
      if (!tokenMatches && !pwMatches) {
        throw new Error('Password/token ujian tidak valid.');
      }
    }

    // 5. Load Exam and build deterministic per-attempt Question & Option order
    const exam = this.findExamById(schedule.examId);
    if (!exam) {
      throw new Error('Paket soal ujian tidak ditemukan');
    }

    let questionOrder = [...exam.questionIds];
    if (exam.shuffleQuestions) {
      for (let i = questionOrder.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [questionOrder[i], questionOrder[j]] = [questionOrder[j], questionOrder[i]];
      }
    }

    const optionOrders: Record<string, string[]> = {};
    if (exam.shuffleOptions) {
      const snapshots = this.getExamSnapshots(exam.id);
      for (const qid of questionOrder) {
        const snap = snapshots.find((s) => s.questionId === qid);
        const q = this.findQuestionById(qid);
        const opts = snap ? snap.options : (q ? q.options : []);
        const qType = snap ? snap.type : q?.type;
        if (qType !== 'short_answer' && opts && opts.length > 1) {
          const ids = opts.map((o) => o.id);
          for (let i = ids.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [ids[i], ids[j]] = [ids[j], ids[i]];
          }
          optionOrders[qid] = ids;
        }
      }
    }

    // Calculate strict expiration (Math.min of duration and schedule.endTime)
    const durationMs = schedule.durationMinutes * 60 * 1000;
    const calculatedExpiry = Math.min(now.getTime() + durationMs, endTime);
    const expiresAt = new Date(calculatedExpiry).toISOString();

    const attemptId = `att_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

    const newAttempt: StudentExamAttempt = {
      id: attemptId,
      scheduleId,
      examId: exam.id,
      examTitle: exam.title,
      studentId: studentUser.id,
      studentName: studentUser.fullName,
      studentSchoolId: studentUser.schoolId || 'NIS',
      studentClass,
      startedAt: nowISO,
      expiresAt,
      submittedAt: null,
      status: 'in_progress',
      answers: {},
      questionOrder,
      optionOrders,
      violationsCount: 0,
      totalScore: null,
      maxScore: null,
      percentage: null,
      isPassed: null,
      clientIp,
      userAgent,
      createdAt: nowISO,
      updatedAt: nowISO,
    };

    try {
      this.store.transaction(() => {
        this.store.upsertAttempt(newAttempt, false);
        this.data.attempts.push(newAttempt);
      });
    } catch (err: any) {
      // Handle concurrent UNIQUE(schedule_id, student_id) race gracefully
      const raceAttempt = this.data.attempts.find(
        (a) => a.scheduleId === scheduleId && a.studentId === studentUser.id
      );
      if (raceAttempt) {
        const questions = this.getSanitizedQuestionsForExam(
          raceAttempt.examId,
          raceAttempt.questionOrder,
          raceAttempt.optionOrders
        );
        const remMs = Math.max(0, new Date(raceAttempt.expiresAt).getTime() - now.getTime());
        return {
          attempt: raceAttempt,
          questions,
          remainingSeconds: Math.floor(remMs / 1000),
          serverTime: nowISO,
        };
      }
      throw err;
    }

    const questions = this.getSanitizedQuestionsForExam(exam.id, questionOrder, optionOrders);
    const remainingSeconds = Math.max(0, Math.floor((calculatedExpiry - now.getTime()) / 1000));

    return {
      attempt: newAttempt,
      questions,
      remainingSeconds,
      serverTime: nowISO,
    };
  }

  public saveStudentAnswer(
    attemptId: string,
    studentId: string,
    answerData: {
      questionId: string;
      selectedOptionIds?: string[];
      essayAnswer?: string;
      isDoubtful?: boolean;
      clientUpdatedAt?: string;
    }
  ): { success: boolean; savedAt: string; answeredCount: number; totalQuestions: number; staleIgnored?: boolean } {
    const attempt = this.data.attempts.find((a) => a.id === attemptId);
    if (!attempt) {
      throw new Error('Sesi pengerjaan tidak ditemukan');
    }

    if (attempt.studentId !== studentId) {
      throw new Error('Akses ditolak: Percobaan memodifikasi lembar jawaban siswa lain');
    }

    if (attempt.status !== 'in_progress') {
      throw new Error('Jawaban tidak dapat diubah karena ujian telah selesai dikumpulkan');
    }

    // Strict Server-Side Time Check
    const now = new Date();
    const expiresAt = new Date(attempt.expiresAt);
    if (now > expiresAt) {
      this.submitStudentExam(attempt.id, studentId, true);
      throw new Error('Waktu pengerjaan telah habis. Jawaban otomatis dikunci dan dikumpulkan.');
    }

    const nowISO = now.toISOString();
    const prevRecord = attempt.answers[answerData.questionId];

    // Out-of-order protection: ignore stale retried payload older than server's last clientUpdatedAt
    if (prevRecord?.clientUpdatedAt && answerData.clientUpdatedAt) {
      const prevTs = new Date(prevRecord.clientUpdatedAt).getTime();
      const incomingTs = new Date(answerData.clientUpdatedAt).getTime();
      if (!isNaN(prevTs) && !isNaN(incomingTs) && incomingTs < prevTs) {
        const answeredCount = Object.values(attempt.answers).filter(
          (a) => (a.selectedOptionIds && a.selectedOptionIds.length > 0) || (a.essayAnswer && a.essayAnswer.trim().length > 0)
        ).length;
        return {
          success: true,
          savedAt: prevRecord.savedAt,
          answeredCount,
          totalQuestions: attempt.questionOrder.length,
          staleIgnored: true,
        };
      }
    }

    const existingRecord = prevRecord || {
      questionId: answerData.questionId,
      selectedOptionIds: [],
      essayAnswer: '',
      isDoubtful: false,
      savedAt: nowISO,
    };

    if (answerData.selectedOptionIds !== undefined) {
      existingRecord.selectedOptionIds = answerData.selectedOptionIds;
    }
    if (answerData.essayAnswer !== undefined) {
      existingRecord.essayAnswer = answerData.essayAnswer;
    }
    if (answerData.isDoubtful !== undefined) {
      existingRecord.isDoubtful = answerData.isDoubtful;
    }
    if (answerData.clientUpdatedAt) {
      existingRecord.clientUpdatedAt = answerData.clientUpdatedAt;
    }
    existingRecord.savedAt = nowISO;

    // O(1) ACID write — upsert attempt first to satisfy student_answers foreign key in PostgreSQL
    this.store.transaction(() => {
      attempt.answers[answerData.questionId] = existingRecord;
      attempt.updatedAt = nowISO;
      this.store.upsertAttempt(attempt, false);
      this.store.upsertStudentAnswer(attempt.id, existingRecord);
    });

    const answeredCount = Object.values(attempt.answers).filter(
      (a) => (a.selectedOptionIds && a.selectedOptionIds.length > 0) || (a.essayAnswer && a.essayAnswer.trim().length > 0)
    ).length;

    return {
      success: true,
      savedAt: nowISO,
      answeredCount,
      totalQuestions: attempt.questionOrder.length,
    };
  }

  public submitStudentExam(
    attemptId: string,
    actorId: string,
    isAutomatic = false,
    fallbackAnswers?: Record<string, StudentAnswerRecord>
  ): {
    attempt: StudentExamAttempt;
    result: ExamResultRecord;
    totalScore: number | null;
    maxScore: number;
    percentage: number | null;
    isPassed: boolean | null;
    passingScore: number;
    reviewPolicy: string;
    canViewResults: boolean;
  } {
    const attempt = this.data.attempts.find((a) => a.id === attemptId);
    if (!attempt) throw new Error('Sesi pengerjaan tidak ditemukan');

    const exam = this.findExamById(attempt.examId);
    const requester = this.findUserById(actorId);
    if (requester) {
      if (requester.role === 'student' && attempt.studentId !== actorId) {
        throw new Error('Akses ditolak: Anda tidak memiliki izin untuk mengumpulkan ujian siswa lain');
      }
      if (requester.role === 'teacher' && (!exam || exam.teacherId !== actorId)) {
        const schedule = this.findScheduleById(attempt.scheduleId);
        if (!schedule || schedule.proctorId !== actorId) {
          throw new Error('Akses ditolak: Anda tidak memiliki izin mengumpulkan lembar ujian kelas guru lain');
        }
      }
    }

    const now = new Date().toISOString();
    const targetStatus: 'submitted' | 'timed_out' = isAutomatic ? 'timed_out' : 'submitted';

    // Merge any unsynced client answers submitted alongside final submit while still in_progress
    if (attempt.status === 'in_progress' && fallbackAnswers && typeof fallbackAnswers === 'object') {
      for (const [qid, incoming] of Object.entries(fallbackAnswers)) {
        if (!incoming || typeof incoming !== 'object') continue;
        if (!attempt.questionOrder.includes(qid)) continue;
        const prev = attempt.answers[qid];
        const prevTs = prev?.clientUpdatedAt ? new Date(prev.clientUpdatedAt).getTime() : 0;
        const incTs = incoming.clientUpdatedAt
          ? new Date(incoming.clientUpdatedAt).getTime()
          : incoming.savedAt
          ? new Date(incoming.savedAt).getTime()
          : Date.now();
        if (!prev || (!isNaN(incTs) && incTs >= prevTs)) {
          const merged: StudentAnswerRecord = {
            questionId: qid,
            selectedOptionIds: Array.isArray(incoming.selectedOptionIds) ? incoming.selectedOptionIds : [],
            essayAnswer: typeof incoming.essayAnswer === 'string' ? incoming.essayAnswer : '',
            isDoubtful: Boolean(incoming.isDoubtful),
            savedAt: incoming.savedAt || now,
            clientUpdatedAt: incoming.clientUpdatedAt || incoming.savedAt || now,
          };
          attempt.answers[qid] = merged;
          this.store.upsertStudentAnswer(attempt.id, merged);
        }
      }
    }

    let finalResult: ExamResultRecord | undefined;

    // Transactional atomic lock on attempt row prevents double-grading races on simultaneous manual + auto submit
    this.store.transaction(() => {
      const wonLock = this.store.atomicMarkAttemptSubmitted(attempt.id, targetStatus, now);

      if (wonLock || attempt.status === 'in_progress') {
        attempt.submittedAt = now;
        attempt.status = targetStatus;
        attempt.updatedAt = now;

        const grading = this.gradeExamAttempt(attempt.id);
        if (
          exam?.autoPublishResults &&
          !grading.result.isPublished &&
          grading.result.gradingStatus === 'ready_to_publish'
        ) {
          this.publishExamResult(
            grading.result.id,
            { id: 'usr_admin_001', fullName: 'Sistem Otomatis CBT 46', role: 'admin' },
            'Publikasi otomatis sesuai pengaturan ujian'
          );
        }
        finalResult = grading.result;
      } else {
        // Already submitted & graded by winning concurrent call — return existing result idempotently
        const existingResult = this.data.results.find((r) => r.attemptId === attempt.id);
        finalResult = existingResult || this.gradeExamAttempt(attempt.id).result;
      }
    });

    const resultRecord = finalResult!;
    return {
      attempt,
      result: resultRecord,
      totalScore: resultRecord.finalScore,
      maxScore: resultRecord.totalPointsMax,
      percentage: resultRecord.percentage,
      isPassed: resultRecord.isPassed,
      passingScore: resultRecord.passingScore,
      reviewPolicy: exam ? exam.reviewPolicy : 'after_exam',
      canViewResults: resultRecord.isPublished,
    };
  }

  // ==========================================
  // TAHAP 4: PENILAIAN, HASIL, KOREKSI & MONITORING
  // ==========================================

  public gradeExamAttempt(
    attemptId: string,
    options?: { recompute?: boolean }
  ): {
    result: ExamResultRecord;
    questionScores: QuestionScoreRecord[];
    essayGrades: EssayGradeRecord[];
  } {
    const attempt = this.data.attempts.find((a) => a.id === attemptId);
    if (!attempt) throw new Error('Sesi pengerjaan tidak ditemukan');

    const schedule = this.findScheduleById(attempt.scheduleId);
    const exam = this.findExamById(attempt.examId);
    const snapshots = this.getExamSnapshots(attempt.examId);
    const nowISO = new Date().toISOString();

    let totalPointsEarned = 0;
    let totalPointsMax = 0;
    let correctCount = 0;
    let wrongCount = 0;
    let emptyCount = 0;
    let unreviewedEssayCount = 0;
    const hasEssay = false;

    // Check if result record already exists
    let existingResult = this.data.results.find((r) => r.attemptId === attempt.id);
    const resultId = existingResult ? existingResult.id : `res_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    const currentQuestionScores: QuestionScoreRecord[] = [];
    const currentEssayGrades: EssayGradeRecord[] = [];
    const normalizeShortAnswer = (raw: string, caseSensitive: boolean): string => {
      const collapsed = raw.trim().replace(/\s+/g, ' ');
      return caseSensitive ? collapsed : collapsed.toLowerCase();
    };

    attempt.questionOrder.forEach((qid, index) => {
      const snap = snapshots.find((s) => s.questionId === qid);
      const q = this.findQuestionById(qid);
      const key = this.getAnswerKey(qid);
      const userAns = attempt.answers[qid];

      const questionText = snap ? snap.questionText : (q ? q.questionText : 'Pertanyaan Ujian');
      const rawType = snap ? (snap.type as string) : (q ? (q.type as string) : 'single_choice');
      const questionType: QuestionType = rawType === 'essay' ? 'short_answer' : (rawType as QuestionType);
      const weight = snap ? Number(snap.weight) : (q ? Number(q.weight) : 10);
      const correctOptionIds = snap ? snap.correctOptionIds : (key ? key.correctOptionIds : []);
      const scoringMethod: ScoringMethod = snap ? (snap.scoringMethod || 'exact') : (key?.scoringMethod || 'exact');

      totalPointsMax += weight;

      const userOptionIds = userAns ? (userAns.selectedOptionIds || []) : [];
      const userEssay = userAns ? (userAns.essayAnswer || '') : '';
      const acceptedAnswers = snap ? (snap.acceptedAnswers || []) : (key?.acceptedAnswers || []);
      const caseSensitive = snap ? Boolean(snap.caseSensitive) : Boolean(key?.caseSensitive);
      const isEmpty = questionType === 'short_answer'
        ? userEssay.trim().length === 0
        : userOptionIds.length === 0;

      if (isEmpty) {
        emptyCount++;
      }

      let pointsEarned = 0;
      let isCorrect: boolean | null = false;
      const isManuallyGraded = false;

      if (questionType === 'single_choice' || questionType === 'true_false') {
        if (!isEmpty && userOptionIds.length === 1 && userOptionIds[0] === correctOptionIds[0]) {
          pointsEarned = weight;
          isCorrect = true;
          correctCount++;
        } else {
          pointsEarned = 0;
          isCorrect = false;
          if (!isEmpty) wrongCount++;
        }
      } else if (questionType === 'short_answer') {
        if (isEmpty) {
          pointsEarned = 0;
          isCorrect = false;
        } else {
          const normalizedUser = normalizeShortAnswer(userEssay, caseSensitive);
          const matched = acceptedAnswers.some((ans) => {
            const candidate = normalizeShortAnswer(ans, caseSensitive);
            return candidate.length > 0 && candidate === normalizedUser;
          });
          if (matched) {
            pointsEarned = weight;
            isCorrect = true;
            correctCount++;
          } else {
            pointsEarned = 0;
            isCorrect = false;
            wrongCount++;
          }
        }
      } else if (questionType === 'multiple_choice') {
        if (isEmpty) {
          pointsEarned = 0;
          isCorrect = false;
        } else {
          const correctSet = new Set(correctOptionIds);
          const userSet = new Set(userOptionIds);

          if (scoringMethod === 'partial_with_penalty') {
            let matchCount = 0;
            let extraCount = 0;
            userSet.forEach((id) => {
              if (correctSet.has(id)) matchCount++;
              else extraCount++;
            });
            const rawScore = correctSet.size > 0
              ? ((matchCount - extraCount) / correctSet.size) * weight
              : 0;
            pointsEarned = Math.max(0, Math.round(rawScore * 100) / 100);
            isCorrect = pointsEarned === weight;
            if (isCorrect) correctCount++;
            else wrongCount++;
          } else {
            // Default: exact match required
            let matchCount = 0;
            userSet.forEach((id) => {
              if (correctSet.has(id)) matchCount++;
            });
            if (matchCount === correctSet.size && userSet.size === correctSet.size) {
              pointsEarned = weight;
              isCorrect = true;
              correctCount++;
            } else {
              pointsEarned = 0;
              isCorrect = false;
              wrongCount++;
            }
          }
        }
      }

      totalPointsEarned += pointsEarned;

      let qScore = this.data.questionScores.find(
        (qs) => qs.examResultId === resultId && qs.questionId === qid
      );

      if (!qScore) {
        qScore = {
          id: `qs_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
          examResultId: resultId,
          attemptId: attempt.id,
          questionId: qid,
          questionNumber: index + 1,
          questionText,
          questionType,
          weight,
          pointsEarned,
          isCorrect,
          selectedOptionIds: userOptionIds,
          essayAnswer: userEssay,
          correctOptionIds,
          scoringMethod,
          isManuallyGraded,
        };
        this.data.questionScores.push(qScore);
      } else {
        qScore.questionType = questionType;
        qScore.pointsEarned = pointsEarned;
        qScore.isCorrect = isCorrect;
        qScore.selectedOptionIds = userOptionIds;
        qScore.essayAnswer = userEssay;
        qScore.scoringMethod = scoringMethod;
        qScore.isManuallyGraded = false;
      }

      currentQuestionScores.push(qScore);
    });

    const passingScore = exam ? exam.passingScore : 75;

    let finalScore = 0;
    let percentage = 0;
    let isPassed = false;
    if (totalPointsMax > 0) {
      const rawScore = (totalPointsEarned / totalPointsMax) * 100;
      finalScore = Math.round(rawScore * 100) / 100;
      percentage = finalScore;
      isPassed = finalScore >= passingScore;
    }

    const gradingStatus: GradingStatus =
      existingResult && existingResult.isPublished ? 'published' : 'ready_to_publish';

    if (!existingResult) {
      existingResult = {
        id: resultId,
        attemptId: attempt.id,
        scheduleId: attempt.scheduleId,
        examId: attempt.examId,
        studentId: attempt.studentId,
        studentName: attempt.studentName,
        studentSchoolId: attempt.studentSchoolId,
        studentClass: attempt.studentClass,
        subjectName: schedule ? schedule.subjectName : (exam ? exam.subjectName : 'Mata Pelajaran'),
        examTitle: attempt.examTitle,
        sessionName: schedule ? schedule.sessionName : 'Sesi Ujian CBT',
        startedAt: attempt.startedAt,
        submittedAt: attempt.submittedAt || nowISO,
        totalPointsEarned: Math.round(totalPointsEarned * 100) / 100,
        totalPointsMax,
        finalScore,
        percentage,
        isPassed,
        passingScore,
        gradingStatus,
        isPublished: false,
        publishedAt: null,
        publishedBy: null,
        hasEssay,
        unreviewedEssayCount,
        correctCount,
        wrongCount,
        emptyCount,
        createdAt: nowISO,
        updatedAt: nowISO,
      };
      this.data.results.push(existingResult);
    } else {
      existingResult.totalPointsEarned = Math.round(totalPointsEarned * 100) / 100;
      existingResult.totalPointsMax = totalPointsMax;
      existingResult.finalScore = finalScore;
      existingResult.percentage = percentage;
      existingResult.isPassed = isPassed;
      existingResult.gradingStatus = existingResult.isPublished ? 'published' : 'ready_to_publish';
      existingResult.hasEssay = false;
      existingResult.unreviewedEssayCount = 0;
      existingResult.correctCount = correctCount;
      existingResult.wrongCount = wrongCount;
      existingResult.emptyCount = emptyCount;
      existingResult.updatedAt = nowISO;
    }

    // Keep attempt summary updated and persist graded entities atomically
    this.store.transaction(() => {
      attempt.totalScore = finalScore;
      attempt.maxScore = totalPointsMax;
      attempt.percentage = percentage;
      attempt.isPassed = isPassed;

      this.store.upsertAttempt(attempt, false);
      this.store.upsertResult(existingResult!);
      for (const qs of currentQuestionScores) {
        this.store.upsertQuestionScore(qs);
      }
    });

    return {
      result: existingResult,
      questionScores: currentQuestionScores,
      essayGrades: currentEssayGrades,
    };
  }

  public getExamResults(options?: {
    search?: string;
    studentClass?: string;
    examId?: string;
    subjectId?: string;
    status?: string;
    studentId?: string;
    requesterRole?: string;
    requesterId?: string;
    page?: number;
    limit?: number;
  }): {
    results: ExamResultRecord[];
    stats: {
      totalParticipants: number;
      submittedCount: number;
      waitingEssayCount: number;
      finalGradeCount: number;
      averageFinalScore: number | null;
      publishedCount: number;
      passedCount: number;
    };
    total: number;
    page: number;
    limit: number;
  } {
    let list = [...this.data.results];

    // RBAC: Strict access enforcement
    if (options?.requesterRole === 'student') {
      // Students can only see their OWN results, and ONLY IF published!
      list = list.filter((r) => r.studentId === options.requesterId && r.isPublished === true);
    } else if (options?.requesterRole === 'teacher') {
      // Teachers can ONLY see results for exams they own
      const teacherExams = this.data.exams
        .filter((e) => e.deletedAt === null && e.teacherId === options.requesterId)
        .map((e) => e.id);
      list = list.filter((r) => teacherExams.includes(r.examId));
    }

    if (options?.studentId) {
      list = list.filter((r) => r.studentId === options.studentId);
    }

    if (options?.studentClass && options.studentClass !== 'all') {
      list = list.filter((r) => r.studentClass === options.studentClass);
    }

    if (options?.examId && options.examId !== 'all') {
      list = list.filter((r) => r.examId === options.examId);
    }

    if (options?.status && options.status !== 'all') {
      if (options.status === 'published') {
        list = list.filter((r) => r.isPublished === true);
      } else if (options.status === 'unpublished') {
        list = list.filter((r) => r.isPublished === false);
      } else {
        list = list.filter((r) => r.gradingStatus === options.status);
      }
    }

    if (options?.search && options.search.trim()) {
      const q = options.search.trim().toLowerCase();
      list = list.filter(
        (r) =>
          r.studentName.toLowerCase().includes(q) ||
          r.studentSchoolId.toLowerCase().includes(q) ||
          r.studentClass.toLowerCase().includes(q) ||
          r.examTitle.toLowerCase().includes(q) ||
          r.subjectName.toLowerCase().includes(q)
      );
    }

    // Compute stats BEFORE pagination
    const totalParticipants = list.length;
    const submittedCount = list.length;
    const waitingEssayCount = list.filter((r) => r.gradingStatus === 'waiting_essay_grading').length;
    const finalGradedResults = list.filter((r) => r.finalScore !== null);
    const finalGradeCount = finalGradedResults.length;
    const publishedCount = list.filter((r) => r.isPublished).length;
    const passedCount = list.filter((r) => r.isPassed === true).length;

    // Strict rule: Average final score only includes results with a final score!
    const averageFinalScore = finalGradedResults.length > 0
      ? Math.round(
          (finalGradedResults.reduce((acc, r) => acc + (r.finalScore || 0), 0) / finalGradedResults.length) * 100
        ) / 100
      : null;

    // Sort: newest first
    list.sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());

    const page = options?.page ? Math.max(1, options.page) : 1;
    const limit = options?.limit ? Math.max(1, options.limit) : 20;
    const startIndex = (page - 1) * limit;
    const paginated = list.slice(startIndex, startIndex + limit);

    return {
      results: paginated,
      stats: {
        totalParticipants,
        submittedCount,
        waitingEssayCount,
        finalGradeCount,
        averageFinalScore,
        publishedCount,
        passedCount,
      },
      total: totalParticipants,
      page,
      limit,
    };
  }

  public getExamResultById(id: string): ExamResultRecord | undefined {
    return this.data.results.find((r) => r.id === id || r.attemptId === id);
  }

  public getExamResultDetails(
    id: string,
    requester: { id: string; role: string }
  ): {
    result: ExamResultRecord;
    questionScores: QuestionScoreRecord[];
    essayGrades: EssayGradeRecord[];
    gradeChangeLogs: GradeChangeLog[];
  } {
    const result = this.getExamResultById(id);
    if (!result) throw new Error('Hasil ujian tidak ditemukan');

    // Strict Student & Teacher Access Protection
    const exam = this.findExamById(result.examId);
    if (requester.role === 'student') {
      if (result.studentId !== requester.id) {
        throw new Error('Akses ditolak: Anda tidak memiliki wewenang melihat hasil siswa lain');
      }
      if (!result.isPublished) {
        throw new Error('Hasil ujian ini belum dipublikasikan oleh pihak sekolah');
      }
    } else if (requester.role === 'teacher') {
      if (!exam || exam.teacherId !== requester.id) {
        throw new Error('Akses ditolak: Anda hanya dapat melihat hasil ujian milik Anda sendiri');
      }
    }

    let questionScores = this.data.questionScores.filter((qs) => qs.examResultId === result.id);
    const essayGrades = this.data.essayGrades.filter((eg) => eg.examResultId === result.id);
    const gradeChangeLogs = this.data.gradeChangeLogs.filter((cl) => cl.examResultId === result.id);

    // If requester is student and exam does not permit revealing correct answers, sanitize question scores!
    if (requester.role === 'student') {
      const allowReview = exam ? (exam.reviewPolicy === 'after_exam' || exam.reviewPolicy === 'after_schedule') : true;
      if (!allowReview) {
        questionScores = questionScores.map((qs) => ({
          ...qs,
          correctOptionIds: undefined,
          teacherNotes: undefined,
        }));
      }
    }

    return {
      result,
      questionScores,
      essayGrades,
      gradeChangeLogs,
    };
  }

  public getExamItemAnalysis(
    examId: string,
    requester: { id: string; role: string }
  ): ExamItemAnalysisResponse {
    const exam = this.findExamById(examId);
    if (!exam) throw new Error('Ujian tidak ditemukan');

    if (requester.role === 'teacher' && exam.teacherId !== requester.id) {
      throw new Error('Akses ditolak: Anda hanya dapat melihat analisis soal ujian milik Anda sendiri');
    }

    const examResults = this.data.results.filter((r) => r.examId === examId);
    const resultIds = new Set(examResults.map((r) => r.id));
    const examQuestionScores = this.data.questionScores.filter((qs) => resultIds.has(qs.examResultId));
    const snapshots = this.getExamSnapshots(examId);

    const gradedResults = examResults.filter((r) => r.finalScore !== null);
    const averageScore =
      gradedResults.length > 0
        ? Math.round(
            (gradedResults.reduce((acc, r) => acc + (r.finalScore || 0), 0) / gradedResults.length) * 100
          ) / 100
        : null;

    const questions: ExamItemAnalysisQuestion[] = exam.questionIds.map((qid, index) => {
      const snap = snapshots.find((s) => s.questionId === qid);
      const q = this.findQuestionById(qid);
      const qScores = examQuestionScores.filter((qs) => qs.questionId === qid);

      const totalAttempts = qScores.length;
      const correctCount = qScores.filter((qs) => qs.isCorrect === true).length;
      const emptyCount = qScores.filter((qs) => {
        const isShort = qs.questionType === 'short_answer';
        return isShort ? !qs.essayAnswer || !qs.essayAnswer.trim() : qs.selectedOptionIds.length === 0;
      }).length;
      const wrongCount = Math.max(0, totalAttempts - correctCount - emptyCount);

      const correctRate = totalAttempts > 0 ? Math.round((correctCount / totalAttempts) * 1000) / 10 : 0;
      const difficultyIndex =
        totalAttempts === 0
          ? 'Belum Ada Data'
          : correctRate >= 70
          ? 'Mudah'
          : correctRate >= 35
          ? 'Sedang'
          : 'Sukar';

      const avgPoints =
        totalAttempts > 0
          ? Math.round((qScores.reduce((acc, qs) => acc + (qs.pointsEarned || 0), 0) / totalAttempts) * 100) / 100
          : 0;

      return {
        questionId: qid,
        questionNumber: index + 1,
        questionText: snap?.questionText || q?.questionText || 'Butir Soal',
        questionType: ((snap?.type || q?.type || 'single_choice') as QuestionType),
        weight: Number(snap?.weight ?? q?.weight ?? 10),
        totalAttempts,
        correctCount,
        wrongCount,
        emptyCount,
        correctRate,
        difficultyIndex,
        averagePointsEarned: avgPoints,
      };
    });

    return {
      exam: {
        id: exam.id,
        title: exam.title,
        subjectName: exam.subjectName,
        totalQuestions: exam.totalQuestions,
        passingScore: exam.passingScore,
      },
      totalSubmittedAttempts: examResults.length,
      averageScore,
      questions,
    };
  }

  public getEssayGradingQueue(_options?: {
    examId?: string;
    scheduleId?: string;
    studentClass?: string;
    status?: 'all' | 'pending' | 'graded';
    requesterRole?: string;
    requesterId?: string;
  }): EssayGradeRecord[] {
    return [];
  }

  public updateEssayGrade(
    _essayGradeId: string,
    _gradeData: {
      scoreGiven: number;
      feedback?: string;
      status: 'draft' | 'graded';
    },
    _grader: { id: string; fullName: string; role: string }
  ): { essayGrade: EssayGradeRecord; result: ExamResultRecord } {
    throw new Error('CBT 46 menggunakan penilaian otomatis penuh; koreksi esai manual dinonaktifkan.');
  }

  public publishExamResult(
    resultId: string,
    publisher: { id: string; fullName: string; role: string },
    notes?: string
  ): ExamResultRecord {
    if (publisher.role !== 'admin') {
      throw new Error('Akses ditolak: Hanya Administrator yang dapat memublikasikan nilai ujian');
    }

    const result = this.getExamResultById(resultId);
    if (!result) throw new Error('Hasil ujian tidak ditemukan');

    const nowISO = new Date().toISOString();
    result.isPublished = true;
    result.publishedAt = nowISO;
    result.publishedBy = publisher.id;
    result.gradingStatus = 'published';
    result.updatedAt = nowISO;

    const pubRecord: GradePublicationRecord = {
      id: `pub_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      examId: result.examId,
      scheduleId: result.scheduleId,
      examResultId: result.id,
      publishedBy: publisher.id,
      publishedByName: publisher.fullName,
      publishedRole: publisher.role,
      publishedAt: nowISO,
      status: 'published',
      notes: notes || 'Publikasi nilai ujian',
    };

    this.store.transaction(() => {
      this.data.gradePublications.push(pubRecord);
      this.store.upsertResult(result);
      this.store.insertGradePublication(pubRecord);
    });
    return result;
  }

  public unpublishExamResult(
    resultId: string,
    user: { id: string; fullName: string; role: string },
    reason: string
  ): ExamResultRecord {
    if (user.role !== 'admin') {
      throw new Error('Akses ditolak: Hanya Administrator yang dapat menarik publikasi nilai ujian');
    }

    const result = this.getExamResultById(resultId);
    if (!result) throw new Error('Hasil ujian tidak ditemukan');

    if (!reason || !reason.trim()) {
      throw new Error('Alasan penarikan publikasi nilai wajib dicatat');
    }

    const nowISO = new Date().toISOString();
    result.isPublished = false;
    result.publishedAt = null;
    result.publishedBy = null;
    result.gradingStatus = 'ready_to_publish';
    result.updatedAt = nowISO;

    const pubRecord: GradePublicationRecord = {
      id: `pub_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      examId: result.examId,
      scheduleId: result.scheduleId,
      examResultId: result.id,
      publishedBy: user.id,
      publishedByName: user.fullName,
      publishedRole: user.role,
      publishedAt: nowISO,
      status: 'unpublished',
      notes: reason.trim(),
    };

    this.store.transaction(() => {
      this.data.gradePublications.push(pubRecord);
      this.store.upsertResult(result);
      this.store.insertGradePublication(pubRecord);
    });
    return result;
  }

  public adjustFinalScore(
    _resultId: string,
    _newScore: number,
    _reason: string,
    _adjuster: { id: string; fullName: string; role: string }
  ): { result: ExamResultRecord; changeLog: GradeChangeLog } {
    throw new Error('CBT 46 menggunakan penilaian otomatis penuh; penyesuaian nilai manual dinonaktifkan.');
  }

  public getExamSessionMonitoring(
    scheduleId: string,
    requester: { id: string; role: string }
  ): ExamMonitoringData {
    const schedule = this.findScheduleById(scheduleId);
    if (!schedule) throw new Error('Jadwal sesi ujian tidak ditemukan');

    if (requester.role === 'teacher' && schedule.proctorId !== requester.id) {
      const exam = this.findExamById(schedule.examId);
      if (!exam || exam.teacherId !== requester.id) {
        throw new Error('Akses ditolak: Anda tidak ditugaskan sebagai pengawas untuk sesi ini');
      }
    }

    // Retrieve live proctoring statuses
    const proctoring = this.getScheduleProctoring(scheduleId, {
      id: requester.id,
      role: requester.role as 'admin' | 'teacher',
    });

    const participants = proctoring.students;
    const totalParticipants = participants.length;
    const notStartedCount = participants.filter((p) => p.status === 'not_started').length;
    const inProgressCount = participants.filter((p) => p.status === 'in_progress').length;
    const submittedCount = participants.filter((p) => p.status === 'submitted').length;
    const timedOutCount = participants.filter((p) => p.status === 'timed_out' || p.status === 'force_submitted').length;

    // Results in this schedule
    const scheduleResults = this.data.results.filter((r) => r.scheduleId === scheduleId);
    const waitingEssayCount = scheduleResults.filter((r) => r.gradingStatus === 'waiting_essay_grading').length;
    const finalGradedResults = scheduleResults.filter((r) => r.finalScore !== null);
    const finalGradeCount = finalGradedResults.length;
    const passingCount = scheduleResults.filter((r) => r.isPassed === true).length;

    const averageFinalScore = finalGradedResults.length > 0
      ? Math.round(
          (finalGradedResults.reduce((acc, r) => acc + (r.finalScore || 0), 0) / finalGradedResults.length) * 100
        ) / 100
      : null;

    return {
      scheduleId: schedule.id,
      examId: schedule.examId,
      examTitle: schedule.examTitle,
      sessionName: schedule.sessionName,
      subjectName: schedule.subjectName,
      proctorName: schedule.proctorName,
      startTime: schedule.startTime,
      endTime: schedule.endTime,
      durationMinutes: schedule.durationMinutes,
      status: schedule.status,
      totalParticipants,
      notStartedCount,
      inProgressCount,
      submittedCount,
      timedOutCount,
      waitingEssayCount,
      finalGradeCount,
      averageFinalScore,
      passingCount,
      participants,
    };
  }

  public getExamResultsReport(options?: {
    examId?: string;
    studentClass?: string;
    requesterRole?: string;
    requesterId?: string;
    format?: 'csv';
  }): string {
    const { results } = this.getExamResults({
      examId: options?.examId,
      studentClass: options?.studentClass,
      requesterRole: options?.requesterRole,
      requesterId: options?.requesterId,
      limit: 5000,
    });

    const headers = [
      'No',
      'NISN/ID',
      'Nama Siswa',
      'Kelas',
      'Mata Pelajaran',
      'Judul Ujian',
      'Sesi',
      'Waktu Mulai',
      'Waktu Kumpul',
      'Benar',
      'Salah',
      'Poin Diperoleh',
      'Poin Maksimal',
      'Nilai Akhir',
      'Kelulusan',
      'Status Penilaian',
      'Status Publikasi',
    ];

    const rows = results.map((r, index) => [
      index + 1,
      `"${r.studentSchoolId}"`,
      `"${r.studentName}"`,
      `"${r.studentClass}"`,
      `"${r.subjectName}"`,
      `"${r.examTitle}"`,
      `"${r.sessionName}"`,
      `"${new Date(r.startedAt).toLocaleString('id-ID')}"`,
      `"${new Date(r.submittedAt).toLocaleString('id-ID')}"`,
      r.correctCount,
      r.wrongCount,
      r.totalPointsEarned,
      r.totalPointsMax,
      r.finalScore !== null ? r.finalScore : '"Menunggu Koreksi"',
      r.isPassed === null ? '"-"' : (r.isPassed ? '"LULUS"' : '"TIDAK LULUS"'),
      `"${r.gradingStatus}"`,
      r.isPublished ? '"Dipublikasikan"' : '"Draf / Belum Publikasi"',
    ]);

    return [headers.join(','), ...rows.map((row) => row.join(','))].join('\n');
  }

  public recordViolation(attemptId: string, studentId: string, violationType: string): number {
    const attempt = this.data.attempts.find((a) => a.id === attemptId);
    if (!attempt || attempt.studentId !== studentId) return 0;

    attempt.violationsCount = (attempt.violationsCount || 0) + 1;
    attempt.updatedAt = new Date().toISOString();
    this.store.upsertAttempt(attempt, false);
    return attempt.violationsCount;
  }

  public getStudentAttempt(attemptId: string, requester: { id: string; role: 'admin' | 'teacher' | 'student' }): StudentExamAttempt | undefined {
    const attempt = this.data.attempts.find((a) => a.id === attemptId);
    if (!attempt) return undefined;

    if (requester.role === 'student' && attempt.studentId !== requester.id) {
      throw new Error('Akses ditolak: Anda tidak memiliki akses ke lembar ujian siswa lain');
    }

    return attempt;
  }

  private reorderAndRelabelOptions(
    options: QuestionOption[],
    optionOrderIds?: string[]
  ): QuestionOption[] {
    if (!options || options.length === 0) return [];
    let ordered = [...options];
    if (optionOrderIds && optionOrderIds.length > 0) {
      const map = new Map(options.map((o) => [o.id, o]));
      const fromOrder = optionOrderIds
        .map((id) => map.get(id))
        .filter((o): o is QuestionOption => Boolean(o));
      const extras = options.filter((o) => !optionOrderIds.includes(o.id));
      ordered = [...fromOrder, ...extras];
    }
    const labels = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
    return ordered.map((opt, idx) => ({
      ...opt,
      label: labels[idx] || opt.label,
    }));
  }

  private getSanitizedQuestionsForExam(
    examId: string,
    questionOrder: string[],
    optionOrders?: Record<string, string[]>
  ): Array<Omit<Question, 'deletedAt'> & { isSnapshot?: boolean }> {
    const snapshots = this.getExamSnapshots(examId);

    return questionOrder.map((qid) => {
      const optOrder = optionOrders?.[qid];
      const snap = snapshots.find((s) => s.questionId === qid);
      if (snap) {
        return {
          id: snap.questionId,
          subjectId: '',
          subjectName: '',
          gradeLevel: '',
          major: '',
          topic: '',
          type: snap.type,
          questionText: snap.questionText,
          imageUrl: snap.imageUrl,
          attachmentName: snap.attachmentName,
          options: this.reorderAndRelabelOptions(snap.options, optOrder),
          weight: snap.weight,
          difficulty: 'medium',
          status: 'active',
          authorId: '',
          authorName: '',
          createdAt: snap.createdAt,
          updatedAt: snap.createdAt,
          isSnapshot: true,
        };
      }

      const q = this.findQuestionById(qid);
      if (q) {
        const { deletedAt, ...rest } = q;
        return {
          ...rest,
          options: this.reorderAndRelabelOptions(rest.options, optOrder),
        };
      }

      return {
        id: qid,
        subjectId: '',
        subjectName: '',
        gradeLevel: '',
        major: '',
        topic: '',
        type: 'single_choice',
        questionText: 'Soal tidak ditemukan',
        options: [],
        weight: 10,
        difficulty: 'medium',
        status: 'active',
        authorId: '',
        authorName: '',
        createdAt: '',
        updatedAt: '',
      };
    });
  }

  // ==========================================
  // STATS (Role-aware for Admin & Teacher)
  // ==========================================
  public getStats(requester?: { id: string; role: 'admin' | 'teacher' | 'student' }) {
    const activeUsers = this.data.users.filter((u) => u.deletedAt === null);
    const total = activeUsers.length;
    const admins = activeUsers.filter((u) => u.role === 'admin').length;
    const teachers = activeUsers.filter((u) => u.role === 'teacher').length;
    const students = activeUsers.filter((u) => u.role === 'student').length;
    const totalClasses = (this.data.classes || []).filter((c) => c.deletedAt === null).length;
    const activeAccounts = activeUsers.filter((u) => u.status === 'active').length;
    const inactiveAccounts = activeUsers.filter((u) => u.status === 'inactive').length;
    const examSessionsCount = (this.data.schedules || []).filter((s) => s.deletedAt === null).length;

    const activeQuestions = (this.data.questions || []).filter((q) => q.deletedAt === null);
    const activeExamList = (this.data.exams || []).filter((e) => e.deletedAt === null);
    const teacherExamIds = new Set(
      requester?.role === 'teacher'
        ? activeExamList.filter((e) => e.teacherId === requester.id).map((e) => e.id)
        : activeExamList.map((e) => e.id)
    );

    const myQuestionsCount = requester?.role === 'teacher'
      ? activeQuestions.filter((q) => q.authorId === requester.id).length
      : activeQuestions.length;
    const myExamsList = requester?.role === 'teacher'
      ? activeExamList.filter((e) => e.teacherId === requester.id)
      : activeExamList;
    const myExamsCount = myExamsList.length;

    const totalQuestions = requester?.role === 'teacher' ? myQuestionsCount : activeQuestions.length;
    const totalExams = requester?.role === 'teacher' ? myExamsCount : activeExamList.length;
    const activeExams = myExamsList.filter((e) => e.status === 'ready' || e.status === 'locked').length;
    const allActiveSchedules = (this.data.schedules || []).filter((s) => s.deletedAt === null);
    const relevantSchedules = requester?.role === 'teacher'
      ? allActiveSchedules.filter((s) => teacherExamIds.has(s.examId) || s.proctorId === requester.id)
      : allActiveSchedules;

    const nowMs = Date.now();
    relevantSchedules.forEach((s) => this.syncSingleScheduleStatus(s, new Date(nowMs)));

    const totalSchedules = relevantSchedules.length;
    const activeSchedules = relevantSchedules.filter((s) => s.status === 'active').length;
    const upcomingExams = relevantSchedules.filter((s) => s.status === 'scheduled').length;
    const completedExams = relevantSchedules.filter((s) => s.status === 'closed').length;
    const relevantScheduleIds = new Set(relevantSchedules.map((s) => s.id));
    const inProgressParticipants = (this.data.attempts || []).filter(
      (a) => a.status === 'in_progress' && relevantScheduleIds.has(a.scheduleId)
    ).length;

    const totalAttempts = (this.data.attempts || []).filter((a) => teacherExamIds.has(a.examId)).length;
    const relevantResults = (this.data.results || []).filter((r) => teacherExamIds.has(r.examId));
    const totalResults = relevantResults.length;
    const waitingEssayCount = 0;
    const publishedResultsCount = relevantResults.filter((r) => r.isPublished).length;
    const gradedResults = relevantResults.filter((r) => r.finalScore !== null);
    const averageScore = gradedResults.length > 0
      ? Math.round((gradedResults.reduce((a, b) => a + (b.finalScore || 0), 0) / gradedResults.length) * 10) / 10
      : null;

    // 7-day DB-backed Activity Chart (logins + exam submissions + total audit events)
    const dayNames = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
    const activityChart: ActivityChartPoint[] = [];
    for (let offset = 6; offset >= 0; offset--) {
      const d = new Date(nowMs - offset * 24 * 60 * 60 * 1000);
      const dateStr = d.toISOString().slice(0, 10);
      const label = `${dayNames[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}`;
      const dayLogs = (this.data.auditLogs || []).filter((l) => (l.createdAt || '').slice(0, 10) === dateStr);
      const logins = dayLogs.filter((l) =>
        l.action === 'LOGIN_SUCCESS' || l.action === 'STUDENT_EXAM_LOGIN' || l.action === 'STUDENT_DASHBOARD_LOGIN'
      ).length;
      const submitLogsCount = dayLogs.filter((l) => l.action === 'SUBMIT_EXAM').length;
      const submittedResultsCount = relevantResults.filter((r) => (r.submittedAt || '').slice(0, 10) === dateStr).length;
      const submissions = Math.max(submitLogsCount, submittedResultsCount);
      activityChart.push({
        date: dateStr,
        label,
        logins,
        submissions,
        totalEvents: dayLogs.length + submittedResultsCount,
      });
    }

    const teacherExams = myExamsList.slice(0, 6).map((e) => ({
      id: e.id,
      title: e.title,
      subjectName: e.subjectName,
      totalQuestions: e.totalQuestions,
      durationMinutes: e.durationMinutes,
      status: e.status,
      hasExamPassword: Boolean(e.examPasswordHash),
    }));

    return {
      totalUsers: total,
      totalAdmins: admins,
      totalTeachers: teachers,
      totalStudents: students,
      totalClasses,
      activeAccounts,
      inactiveAccounts,
      examSessionsCount,
      totalQuestions,
      totalExams,
      activeExams,
      upcomingExams,
      completedExams,
      inProgressParticipants,
      myQuestionsCount,
      myExamsCount,
      totalSchedules,
      activeSchedules,
      totalAttempts,
      totalResults,
      waitingEssayCount,
      waitingEssayExams: [],
      teacherExams,
      publishedResultsCount,
      averageScore,
      activityChart,
      recentAuditLogs: requester?.role === 'admin' ? this.data.auditLogs.slice(0, 5) : [],
    };
  }

  // ==========================================
  // SYSTEM SETTINGS & CSV IMPORT/EXPORT
  // ==========================================
  public getSystemSettings(): SystemSettings {
    if (!this.data.systemSettings) {
      this.data.systemSettings = { ...DEFAULT_SYSTEM_SETTINGS };
      this.store.upsertSystemSettings(this.data.systemSettings);
    }
    return this.data.systemSettings;
  }

  public updateSystemSettings(
    updates: Partial<Omit<SystemSettings, 'id' | 'updatedBy' | 'updatedAt'>>,
    updaterId: string
  ): SystemSettings {
    const current = this.getSystemSettings();
    const passing = updates.defaultPassingScore !== undefined
      ? Number(updates.defaultPassingScore)
      : current.defaultPassingScore;
    const maxViol = updates.maxTabSwitchViolations !== undefined
      ? Number(updates.maxTabSwitchViolations)
      : current.maxTabSwitchViolations;

    if (isNaN(passing) || passing < 0 || passing > 100) {
      throw new Error('Nilai KKM default harus antara 0 hingga 100');
    }
    if (isNaN(maxViol) || maxViol < 1 || maxViol > 20) {
      throw new Error('Batas pelanggaran perpindahan tab harus antara 1 hingga 20');
    }

    const updated: SystemSettings = {
      ...current,
      schoolName: updates.schoolName !== undefined ? updates.schoolName.trim() || current.schoolName : current.schoolName,
      npsn: updates.npsn !== undefined ? updates.npsn.trim() || current.npsn : current.npsn,
      city: updates.city !== undefined ? updates.city.trim() || current.city : current.city,
      academicYear: updates.academicYear !== undefined ? updates.academicYear.trim() || current.academicYear : current.academicYear,
      semester: updates.semester === 'Ganjil' || updates.semester === 'Genap' ? updates.semester : current.semester,
      defaultPassingScore: passing,
      maxTabSwitchViolations: Math.round(maxViol),
      allowStudentScorePreview:
        updates.allowStudentScorePreview !== undefined
          ? Boolean(updates.allowStudentScorePreview)
          : current.allowStudentScorePreview,
      updatedBy: updaterId,
      updatedAt: new Date().toISOString(),
    };

    this.data.systemSettings = updated;
    this.store.upsertSystemSettings(updated);
    return updated;
  }

  // ==========================================
  // SCHOOL ANNOUNCEMENTS (PANEL INFORMASI)
  // ==========================================
  public getAnnouncements(requesterRole?: 'admin' | 'teacher' | 'student'): SchoolAnnouncement[] {
    const list = (this.data.announcements || []).slice().sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
    if (requesterRole === 'admin') return list;
    return list.filter(
      (a) =>
        a.isActive &&
        (a.targetAudience === 'all' || !requesterRole || a.targetAudience === requesterRole)
    );
  }

  public createAnnouncement(
    data: {
      title: string;
      content: string;
      category?: 'pengumuman' | 'instruksi' | 'jadwal';
      targetAudience?: 'all' | 'student' | 'teacher';
      isActive?: boolean;
    },
    creator: { id: string; fullName: string }
  ): SchoolAnnouncement {
    const title = (data.title || '').trim();
    const content = (data.content || '').trim();
    if (title.length < 3 || title.length > 150) {
      throw new Error('Judul pengumuman harus antara 3 hingga 150 karakter');
    }
    if (content.length < 5 || content.length > 1200) {
      throw new Error('Isi pengumuman harus antara 5 hingga 1200 karakter');
    }
    const nowISO = new Date().toISOString();
    const created: SchoolAnnouncement = {
      id: `ann_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      title,
      content,
      category:
        data.category && ['pengumuman', 'instruksi', 'jadwal'].includes(data.category)
          ? data.category
          : 'pengumuman',
      targetAudience:
        data.targetAudience && ['all', 'student', 'teacher'].includes(data.targetAudience)
          ? data.targetAudience
          : 'all',
      isActive: data.isActive !== undefined ? Boolean(data.isActive) : true,
      createdBy: creator.id,
      createdByName: creator.fullName,
      createdAt: nowISO,
      updatedAt: nowISO,
    };
    if (!this.data.announcements) this.data.announcements = [];
    this.data.announcements.unshift(created);
    this.store.upsertAnnouncement(created);
    return created;
  }

  public updateAnnouncement(
    id: string,
    updates: Partial<{
      title: string;
      content: string;
      category: 'pengumuman' | 'instruksi' | 'jadwal';
      targetAudience: 'all' | 'student' | 'teacher';
      isActive: boolean;
    }>
  ): SchoolAnnouncement | null {
    if (!this.data.announcements) return null;
    const idx = this.data.announcements.findIndex((a) => a.id === id);
    if (idx === -1) return null;
    const cur = this.data.announcements[idx];
    const nextTitle = updates.title !== undefined ? updates.title.trim() : cur.title;
    const nextContent = updates.content !== undefined ? updates.content.trim() : cur.content;
    if (nextTitle.length < 3 || nextTitle.length > 150) {
      throw new Error('Judul pengumuman harus antara 3 hingga 150 karakter');
    }
    if (nextContent.length < 5 || nextContent.length > 1200) {
      throw new Error('Isi pengumuman harus antara 5 hingga 1200 karakter');
    }
    const updated: SchoolAnnouncement = {
      ...cur,
      title: nextTitle,
      content: nextContent,
      category:
        updates.category && ['pengumuman', 'instruksi', 'jadwal'].includes(updates.category)
          ? updates.category
          : cur.category,
      targetAudience:
        updates.targetAudience && ['all', 'student', 'teacher'].includes(updates.targetAudience)
          ? updates.targetAudience
          : cur.targetAudience,
      isActive: updates.isActive !== undefined ? Boolean(updates.isActive) : cur.isActive,
      updatedAt: new Date().toISOString(),
    };
    this.data.announcements[idx] = updated;
    this.store.upsertAnnouncement(updated);
    return updated;
  }

  public deleteAnnouncement(id: string): boolean {
    if (!this.data.announcements) return false;
    const idx = this.data.announcements.findIndex((a) => a.id === id);
    if (idx === -1) return false;
    this.data.announcements.splice(idx, 1);
    this.store.deleteAnnouncementById(id);
    return true;
  }

  public importUsersBatch(
    rows: Array<{
      username: string;
      email: string;
      fullName: string;
      role?: 'admin' | 'teacher' | 'student';
      schoolId?: string;
      className?: string;
      password?: string;
      status?: 'active' | 'inactive';
    }>
  ): { createdCount: number; skippedCount: number; errors: string[]; createdUsers: UserSanitized[] } {
    const createdUsers: UserSanitized[] = [];
    const errors: string[] = [];
    let skippedCount = 0;

    rows.forEach((row, idx) => {
      const lineNum = idx + 1;
      try {
        const role = row.role && ['admin', 'teacher', 'student'].includes(row.role) ? row.role : 'student';
        const fullName = (row.fullName || '').trim();
        const username = (row.username || row.schoolId || '').trim();
        const email = (row.email || `${username}@smkn46jkt.sch.id`).trim().toLowerCase();
        const passwordPlain = (row.password || (role === 'student' ? 'Siswa46!' : 'Guru46!')).trim();

        if (!fullName || !username) {
          skippedCount++;
          errors.push(`Baris ${lineNum}: Nama lengkap dan username/NIS wajib diisi`);
          return;
        }
        if (passwordPlain.length < 6) {
          skippedCount++;
          errors.push(`Baris ${lineNum}: Password minimal 6 karakter`);
          return;
        }

        const created = this.createUser({
          username,
          email,
          fullName,
          role,
          status: row.status === 'inactive' ? 'inactive' : 'active',
          schoolId: row.schoolId?.trim() || undefined,
          className: role === 'student' ? (row.className?.trim() || 'XII RPL 1') : undefined,
          passwordPlain,
        });
        createdUsers.push(created);
      } catch (err: any) {
        skippedCount++;
        errors.push(`Baris ${lineNum}: ${err.message || 'Gagal mengimpor baris'}`);
      }
    });

    return {
      createdCount: createdUsers.length,
      skippedCount,
      errors,
      createdUsers,
    };
  }

  public exportUsersCsv(options?: { role?: string; className?: string }): string {
    const { users } = this.getUsers({
      role: options?.role,
      className: options?.className,
      limit: 5000,
    });

    const headers = ['Username', 'Email', 'Nama Lengkap', 'Role', 'NIS/NIP', 'Kelas', 'Status'];
    const escapeCell = (val: string | undefined) => `"${String(val || '').replace(/"/g, '""')}"`;
    const rows = users.map((u) => [
      escapeCell(u.username),
      escapeCell(u.email),
      escapeCell(u.fullName),
      escapeCell(u.role),
      escapeCell(u.schoolId),
      escapeCell(u.className),
      escapeCell(u.status),
    ]);

    return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  }

  public importQuestionsBatch(
    rows: Array<{
      subjectId?: string;
      subjectName?: string;
      gradeLevel?: string;
      major?: string;
      topic?: string;
      type?: QuestionType;
      questionText: string;
      optionA?: string;
      optionB?: string;
      optionC?: string;
      optionD?: string;
      optionE?: string;
      correctAnswer: string;
      weight?: number;
      difficulty?: QuestionDifficulty;
      explanation?: string;
    }>,
    authorUser: { id: string; fullName: string }
  ): { createdCount: number; skippedCount: number; errors: string[]; createdQuestions: Question[] } {
    const createdQuestions: Question[] = [];
    const errors: string[] = [];
    let skippedCount = 0;

    rows.forEach((row, idx) => {
      const lineNum = idx + 1;
      try {
        const subject =
          (row.subjectId && this.findSubjectById(row.subjectId)) ||
          this.data.subjects.find(
            (s) =>
              row.subjectName &&
              (s.name.toLowerCase().includes(row.subjectName.trim().toLowerCase()) ||
                s.code.toLowerCase() === row.subjectName.trim().toLowerCase())
          ) ||
          this.data.subjects[0];

        if (!subject) {
          skippedCount++;
          errors.push(`Baris ${lineNum}: Mata pelajaran tidak ditemukan`);
          return;
        }

        if (row.type && !['single_choice', 'multiple_choice', 'true_false', 'short_answer'].includes(row.type)) {
          skippedCount++;
          errors.push(`Baris ${lineNum}: Tipe soal "${row.type}" tidak didukung (hanya single_choice, multiple_choice, true_false, short_answer)`);
          return;
        }
        const qType: QuestionType =
          row.type && ['single_choice', 'multiple_choice', 'true_false', 'short_answer'].includes(row.type)
            ? (row.type as QuestionType)
            : 'single_choice';

        let options: QuestionOption[] = [];
        let correctOptionIds: string[] = [];
        let acceptedAnswers: string[] | undefined = undefined;

        if (qType === 'true_false') {
          options = [
            { id: 'opt_true', label: 'A', text: 'Benar' },
            { id: 'opt_false', label: 'B', text: 'Salah' },
          ];
          const ans = (row.correctAnswer || '').trim().toLowerCase();
          correctOptionIds = ans === 'salah' || ans === 'b' || ans === 'false' ? ['opt_false'] : ['opt_true'];
        } else if (qType === 'single_choice' || qType === 'multiple_choice') {
          const rawOpts = [
            { id: 'opt_a', label: 'A', text: row.optionA || '' },
            { id: 'opt_b', label: 'B', text: row.optionB || '' },
            { id: 'opt_c', label: 'C', text: row.optionC || '' },
            { id: 'opt_d', label: 'D', text: row.optionD || '' },
            { id: 'opt_e', label: 'E', text: row.optionE || '' },
          ].filter((o) => o.text.trim().length > 0);
          options = rawOpts;

          const tokens = (row.correctAnswer || '')
            .split(/[;|,]/)
            .map((t) => t.trim().toUpperCase())
            .filter(Boolean);
          correctOptionIds = rawOpts
            .filter((o) => tokens.includes(o.label.toUpperCase()) || tokens.includes(o.id.toUpperCase()))
            .map((o) => o.id);
        } else if (qType === 'short_answer') {
          acceptedAnswers = (row.correctAnswer || '')
            .split('|')
            .map((s) => s.trim())
            .filter(Boolean);
        }

        const { question } = this.createQuestion(
          {
            subjectId: subject.id,
            subjectName: subject.name,
            gradeLevel: row.gradeLevel?.trim() || 'XII',
            major: row.major?.trim() || 'Semua',
            topic: row.topic?.trim() || 'Umum',
            type: qType,
            questionText: row.questionText,
            options,
            weight: Number(row.weight) > 0 ? Number(row.weight) : 10,
            difficulty: row.difficulty || 'medium',
            status: 'active',
            authorId: authorUser.id,
            authorName: authorUser.fullName,
          },
          {
            correctOptionIds,
            acceptedAnswers,
            explanation: row.explanation,
          },
          authorUser
        );
        createdQuestions.push(question);
      } catch (err: any) {
        skippedCount++;
        errors.push(`Baris ${lineNum}: ${err.message || 'Gagal mengimpor soal'}`);
      }
    });

    return {
      createdCount: createdQuestions.length,
      skippedCount,
      errors,
      createdQuestions,
    };
  }

  public exportQuestionsCsv(requester: { id: string; role: 'admin' | 'teacher' }): string {
    const { questions } = this.getQuestions({
      requesterRole: requester.role,
      requesterId: requester.id,
      limit: 5000,
    });

    const headers = [
      'Mata Pelajaran',
      'Tingkat',
      'Jurusan',
      'Topik',
      'Tipe',
      'Pertanyaan',
      'Opsi A',
      'Opsi B',
      'Opsi C',
      'Opsi D',
      'Opsi E',
      'Kunci Jawaban',
      'Bobot',
      'Kesulitan',
      'Pembahasan',
    ];
    const esc = (v: string | number | undefined) => `"${String(v ?? '').replace(/"/g, '""')}"`;

    const rows = questions.map((q) => {
      const key = this.getAnswerKey(q.id);
      const optByLabel = (lbl: string) => q.options.find((o) => o.label === lbl)?.text || '';
      let keyStr = '';
      if (q.type === 'short_answer') {
        keyStr = (key?.acceptedAnswers || []).join(' | ');
      } else {
        const labelMap = new Map(q.options.map((o) => [o.id, o.label]));
        keyStr = (key?.correctOptionIds || []).map((id) => labelMap.get(id) || id).join(',');
      }
      return [
        esc(q.subjectName),
        esc(q.gradeLevel),
        esc(q.major),
        esc(q.topic),
        esc(q.type),
        esc(q.questionText),
        esc(optByLabel('A')),
        esc(optByLabel('B')),
        esc(optByLabel('C')),
        esc(optByLabel('D')),
        esc(optByLabel('E')),
        esc(keyStr),
        q.weight,
        esc(q.difficulty),
        esc(key?.explanation),
      ];
    });

    return [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  }

  public sanitizeUser(user: User): UserSanitized {
    return {
      id: user.id,
      username: user.username,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      status: user.status,
      schoolId: user.schoolId,
      className: user.className,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      lastLoginAt: user.lastLoginAt,
    };
  }
}

export const db = Database.getInstance();
