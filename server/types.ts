export type UserRole = 'admin' | 'teacher' | 'student';
export type UserStatus = 'active' | 'inactive';

export interface SchoolClass {
  id: string;
  name: string; // e.g. 'XII RPL 1'
  gradeLevel: string; // 'X' | 'XI' | 'XII'
  major: string; // 'DKV' | 'MP' | 'RPL' | 'BR' | 'AKL' | 'Umum'
  homeroomTeacher?: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface SchoolDepartment {
  id: string;
  code: string; // e.g. 'DKV', 'MP', 'RPL', 'BR', 'AKL'
  name: string; // e.g. 'Rekayasa Perangkat Lunak'
  description: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  classCount?: number;
  studentCount?: number;
}

export interface User {
  id: string;
  username: string;
  email: string;
  fullName: string;
  role: UserRole;
  status: UserStatus;
  schoolId?: string; // NIP for teacher, NIS/NISN for student, ID for admin
  className?: string; // Student class e.g. 'XII RPL 1'
  passwordHash: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  lastLoginAt: string | null;
}

export interface UserSanitized {
  id: string;
  username: string;
  email: string;
  fullName: string;
  role: UserRole;
  status: UserStatus;
  schoolId?: string;
  className?: string;
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string | null;
}

export interface RefreshToken {
  id: string;
  userId: string;
  token: string;
  expiresAt: string;
  revoked: boolean;
  createdAt: string;
  userAgent?: string;
  ipAddress?: string;
}

export interface AuditLog {
  id: string;
  userId: string | null;
  username: string;
  action: string;
  resource: string;
  resourceId?: string;
  details: string;
  ipAddress: string;
  userAgent?: string;
  createdAt: string;
}

export interface ExamSessionRecord {
  id: string;
  userId: string;
  examId: string;
  examTitle: string;
  score?: number;
  submittedAt?: string;
  status: 'scheduled' | 'in_progress' | 'completed';
}

// ==========================================
// TAHAP 2 TYPES: BANK SOAL, KUNCI, UJIAN
// ==========================================

export type QuestionType = 'single_choice' | 'multiple_choice' | 'true_false' | 'short_answer';
export type QuestionDifficulty = 'easy' | 'medium' | 'hard';
export type QuestionStatus = 'draft' | 'active' | 'archived';
export type ScoringMethod = 'exact' | 'all_or_nothing' | 'partial_with_penalty' | 'partial_proportional';

export interface Subject {
  id: string;
  code: string;
  name: string;
  department: string;
}

export interface QuestionOption {
  id: string; // e.g. 'opt_a', 'opt_b'
  label: string; // 'A', 'B', 'C', 'D', 'E'
  text: string;
}

export interface Question {
  id: string;
  subjectId: string;
  subjectName: string;
  gradeLevel: string; // 'X' | 'XI' | 'XII'
  major: string; // 'DKV' | 'MP' | 'RPL' | 'BR' | 'AKL' | 'Semua'
  topic: string;
  type: QuestionType;
  questionText: string;
  imageUrl?: string;
  attachmentName?: string;
  options: QuestionOption[];
  weight: number; // point weight (> 0)
  difficulty: QuestionDifficulty;
  status: QuestionStatus;
  authorId: string;
  authorName: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

// Logically separated from questions for security
export interface AnswerKeyData {
  questionId: string;
  questionType: QuestionType;
  correctOptionIds: string[]; // For single_choice / multiple_choice / true_false
  acceptedAnswers?: string[]; // For short_answer
  caseSensitive?: boolean; // For short_answer
  essayRubric?: string; // For essay evaluation
  scoringMethod?: ScoringMethod;
  explanation?: string;
  updatedAt: string;
  updatedBy: string;
}

export type ExamStatus = 'draft' | 'ready' | 'locked' | 'completed' | 'archived';

export interface Exam {
  id: string;
  title: string;
  description: string;
  subjectId: string;
  subjectName: string;
  targetGrade: string; // e.g. 'XII RPL', 'Semua XII'
  targetClasses?: string[]; // Multi-class participant list
  startTime?: string; // Integrated schedule start ISO
  endTime?: string; // Integrated schedule end ISO
  teacherId: string;
  teacherName: string;
  questionIds: string[];
  totalQuestions: number;
  totalWeight: number;
  durationMinutes: number;
  passingScore: number; // KKM (e.g. 75.00)
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  reviewPolicy: 'after_exam' | 'after_schedule' | 'never';
  autoPublishResults?: boolean;
  examPasswordHash?: string;
  hasExamPassword?: boolean;
  status: ExamStatus;
  isLocked: boolean; // Snapshot is frozen
  lockedAt?: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface ExamQuestionSnapshot {
  id: string;
  examId: string;
  questionId: string;
  orderIndex: number;
  questionText: string;
  imageUrl?: string;
  attachmentName?: string;
  type: QuestionType;
  options: QuestionOption[];
  weight: number;
  correctOptionIds: string[];
  acceptedAnswers?: string[];
  caseSensitive?: boolean;
  essayRubric?: string;
  scoringMethod?: ScoringMethod;
  explanation?: string;
  createdAt: string;
}

// ==========================================
// TAHAP 3 TYPES: JADWAL, SESI, PENGERJAAN & TIMER
// ==========================================

export type ScheduleStatus = 'scheduled' | 'active' | 'closed' | 'archived';
export type AttemptStatus = 'in_progress' | 'submitted' | 'timed_out' | 'force_submitted';
export type ExamAccessState = 'waiting' | 'active' | 'ended' | 'submitted';
export type StudentScheduleStatus =
  | 'Akan Datang'
  | 'Belum Dibuka'
  | 'Sedang Berlangsung'
  | 'Selesai'
  | 'Tidak Tersedia';

export interface ExamSchedule {
  id: string;
  examId: string;
  examTitle: string;
  subjectName: string;
  sessionName: string; // e.g. "Sesi 1 - Pagi", "Sesi 2 - Siang"
  targetClasses: string[]; // e.g. ['XII RPL 1', 'XII RPL 2']
  assignedStudentIds: string[]; // specific student IDs or empty for all in targetClasses
  startTime: string; // ISO datetime
  endTime: string; // ISO datetime
  durationMinutes: number;
  token: string; // legacy field (masked/unused when password-based)
  requireToken: boolean;
  examPasswordHash?: string;
  hasExamPassword?: boolean;
  status: ScheduleStatus;
  proctorName: string;
  proctorId: string;
  teacherName?: string;
  totalQuestions?: number;
  passingScore?: number;
  myAttemptStatus?: AttemptStatus | 'not_started';
  isEligible?: boolean;
  studentStatus?: StudentScheduleStatus;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface StudentAnswerRecord {
  questionId: string;
  selectedOptionIds: string[]; // for single_choice, multiple_choice, true_false
  essayAnswer: string; // for essay
  isDoubtful: boolean; // Ragu-ragu checkbox
  savedAt: string;
  clientUpdatedAt?: string;
}

export interface StudentExamAttempt {
  id: string;
  scheduleId: string;
  examId: string;
  examTitle: string;
  studentId: string;
  studentName: string;
  studentSchoolId: string;
  studentClass: string;
  startedAt: string; // ISO server time
  expiresAt: string; // ISO server time (strict expiration)
  submittedAt: string | null;
  status: AttemptStatus;
  answers: Record<string, StudentAnswerRecord>; // questionId -> answer
  questionOrder: string[]; // assigned question IDs in specific sequence
  optionOrders?: Record<string, string[]>; // deterministic per-question option ID order
  violationsCount: number; // tab switches, exit fullscreen
  totalScore: number | null;
  maxScore: number | null;
  percentage: number | null;
  isPassed: boolean | null;
  clientIp: string;
  userAgent?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProctorStudentStatus {
  studentId: string;
  studentName: string;
  studentClass: string;
  schoolId: string;
  attemptId?: string;
  status: 'not_started' | 'in_progress' | 'submitted' | 'timed_out' | 'force_submitted';
  answeredCount: number;
  doubtfulCount: number;
  totalQuestions: number;
  startedAt?: string;
  submittedAt?: string;
  violationsCount: number;
  score?: number | null;
  percentage?: number | null;
}

// ==========================================
// TAHAP 4 TYPES: PENILAIAN, HASIL & MONITORING
// ==========================================

export type GradingStatus = 
  | 'not_graded'
  | 'grading_in_progress'
  | 'waiting_essay_grading'
  | 'ready_to_publish'
  | 'published';

export interface ExamResultRecord {
  id: string;
  attemptId: string;
  scheduleId: string;
  examId: string;
  studentId: string;
  studentName: string;
  studentSchoolId: string;
  studentClass: string;
  subjectName: string;
  examTitle: string;
  sessionName: string;
  startedAt: string;
  submittedAt: string;
  totalPointsEarned: number;
  totalPointsMax: number;
  finalScore: number | null; // (totalPointsEarned / totalPointsMax) * 100, null if waiting_essay_grading
  percentage: number | null;
  isPassed: boolean | null;
  passingScore: number;
  gradingStatus: GradingStatus;
  isPublished: boolean;
  publishedAt: string | null;
  publishedBy: string | null;
  hasEssay: boolean;
  unreviewedEssayCount: number;
  correctCount: number;
  wrongCount: number;
  emptyCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface QuestionScoreRecord {
  id: string;
  examResultId: string;
  attemptId: string;
  questionId: string;
  questionNumber: number;
  questionText: string;
  questionType: QuestionType;
  weight: number;
  pointsEarned: number;
  isCorrect: boolean | null; // null for unreviewed essay
  selectedOptionIds: string[];
  essayAnswer: string;
  correctOptionIds?: string[];
  scoringMethod: ScoringMethod;
  isManuallyGraded: boolean;
  teacherNotes?: string;
  gradedBy?: string;
  gradedAt?: string;
}

export interface EssayGradeRecord {
  id: string;
  examResultId: string;
  attemptId: string;
  questionId: string;
  studentId: string;
  studentName: string;
  studentSchoolId: string;
  studentClass: string;
  examId: string;
  examTitle: string;
  subjectName: string;
  questionNumber: number;
  questionText: string;
  studentAnswer: string;
  maxScore: number; // weight
  scoreGiven: number | null;
  feedback: string;
  status: 'pending' | 'draft' | 'graded';
  gradedBy: string | null;
  gradedByName: string | null;
  gradedAt: string | null;
  rubric?: string;
  createdAt: string;
  updatedAt: string;
}

export interface GradePublicationRecord {
  id: string;
  examId: string;
  scheduleId: string;
  examResultId?: string;
  publishedBy: string;
  publishedByName: string;
  publishedRole: string;
  publishedAt: string;
  status: 'published' | 'unpublished';
  notes?: string;
}

export interface GradeChangeLog {
  id: string;
  examResultId: string;
  attemptId: string;
  studentId: string;
  studentName: string;
  examId: string;
  examTitle: string;
  previousScore: number | null;
  newScore: number;
  reason: string;
  changedBy: string;
  changedByName: string;
  changedByRole: string;
  createdAt: string;
}

export interface ExamMonitoringData {
  scheduleId: string;
  examId: string;
  examTitle: string;
  sessionName: string;
  subjectName: string;
  proctorName: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  status: ScheduleStatus;
  totalParticipants: number;
  notStartedCount: number;
  inProgressCount: number;
  submittedCount: number;
  timedOutCount: number;
  waitingEssayCount: number;
  finalGradeCount: number;
  averageFinalScore: number | null;
  passingCount: number;
  participants: ProctorStudentStatus[];
}

export interface StudentExamSessionInfo {
  examAccessState: ExamAccessState;
  schedule: {
    id: string;
    examId: string;
    examTitle: string;
    subjectName: string;
    sessionName: string;
    startTime: string;
    endTime: string;
    durationMinutes: number;
    status: ScheduleStatus;
    targetClasses: string[];
  };
  student: {
    id: string;
    fullName: string;
    schoolId?: string;
    className?: string;
  };
  serverTime: string;
  remainingUntilStartSeconds?: number;
  attempt?: StudentExamAttempt;
  questions?: Array<Omit<Question, 'deletedAt'> & { isSnapshot?: boolean }>;
  remainingSeconds?: number;
  publishedResult?: ExamResultRecord | null;
  canRetake?: boolean;
}

export interface BackupMetadata {
  filename: string;
  sizeBytes: number;
  createdAt: string;
}

export interface SystemSettings {
  id: string;
  schoolName: string;
  npsn: string;
  city: string;
  academicYear: string;
  semester: 'Ganjil' | 'Genap';
  defaultPassingScore: number;
  maxTabSwitchViolations: number;
  allowStudentScorePreview: boolean;
  updatedBy: string;
  updatedAt: string;
}

export interface SchoolAnnouncement {
  id: string;
  title: string;
  content: string;
  category: 'pengumuman' | 'instruksi' | 'jadwal';
  targetAudience: 'all' | 'student' | 'teacher';
  isActive: boolean;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityChartPoint {
  date: string; // YYYY-MM-DD
  label: string; // e.g. 'Sen', 'Sel'
  logins: number;
  submissions: number;
  totalEvents: number;
}

export interface ExamItemAnalysisQuestion {
  questionId: string;
  questionNumber: number;
  questionText: string;
  questionType: QuestionType;
  weight: number;
  totalAttempts: number;
  correctCount: number;
  wrongCount: number;
  emptyCount: number;
  correctRate: number; // 0..100 percentage
  difficultyIndex: string; // 'Mudah' | 'Sedang' | 'Sukar'
  averagePointsEarned: number;
}

export interface ExamItemAnalysisResponse {
  exam: {
    id: string;
    title: string;
    subjectName: string;
    totalQuestions: number;
    passingScore: number;
  };
  totalSubmittedAttempts: number;
  averageScore: number | null;
  questions: ExamItemAnalysisQuestion[];
}

