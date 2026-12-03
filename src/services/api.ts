import { 
  User, 
  UserRole, 
  UserStatus, 
  AuditLog, 
  DashboardStats,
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
  StudentExamAttempt,
  ProctorStudentStatus,
  StudentAnswerRecord,
  SchoolClass,
  SchoolDepartment,
  ExamResultRecord,
  QuestionScoreRecord,
  ExamItemAnalysisResponse,
  GradeChangeLog,
  ExamMonitoringData,
  StudentExamSessionInfo,
  BackupMetadata,
  SystemSettings,
  SchoolAnnouncement,
  SetupStatusResponse
} from '../types/index.ts';

const ACCESS_TOKEN_KEY = 'cbt46_access_token';
const REFRESH_TOKEN_KEY = 'cbt46_refresh_token';

let inMemoryAccessToken: string | null = null;
let inMemoryRefreshToken: string | null = null;
let refreshInFlightPromise: Promise<boolean> | null = null;

function readBrowserStorage(key: string): string | null {
  try {
    return sessionStorage.getItem(key) || localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeBrowserStorage(key: string, value: string): void {
  try {
    sessionStorage.setItem(key, value);
    localStorage.setItem(key, value);
  } catch {
    // ignore storage access issues
  }
}

export const tokenStorage = {
  getAccessToken: (): string | null => {
    if (!inMemoryAccessToken) {
      inMemoryAccessToken = readBrowserStorage(ACCESS_TOKEN_KEY);
    }
    return inMemoryAccessToken;
  },
  setAccessToken: (token: string) => {
    inMemoryAccessToken = token;
    writeBrowserStorage(ACCESS_TOKEN_KEY, token);
  },
  getRefreshToken: (): string | null => {
    if (!inMemoryRefreshToken) {
      inMemoryRefreshToken = readBrowserStorage(REFRESH_TOKEN_KEY);
    }
    return inMemoryRefreshToken;
  },
  setRefreshToken: (token: string) => {
    inMemoryRefreshToken = token;
    writeBrowserStorage(REFRESH_TOKEN_KEY, token);
  },
  clear: () => {
    inMemoryAccessToken = null;
    inMemoryRefreshToken = null;
    try {
      sessionStorage.removeItem(ACCESS_TOKEN_KEY);
      sessionStorage.removeItem(REFRESH_TOKEN_KEY);
      localStorage.removeItem(ACCESS_TOKEN_KEY);
      localStorage.removeItem(REFRESH_TOKEN_KEY);
      localStorage.removeItem('cbt46_token');
      localStorage.removeItem('cbt46_refresh');
      localStorage.removeItem('exampro_token');
      localStorage.removeItem('exampro_refresh');
      localStorage.removeItem('auth_access_token');
    } catch {
      // ignore storage access issues
    }
  },
};

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  const token = tokenStorage.getAccessToken();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(endpoint, {
    ...options,
    headers,
    credentials: 'include',
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    if (response.status === 401 && !endpoint.includes('/api/auth/')) {
      const refreshed = await attemptTokenRefresh();
      if (refreshed) {
        headers.set('Authorization', `Bearer ${tokenStorage.getAccessToken()}`);
        const retryRes = await fetch(endpoint, { ...options, headers, credentials: 'include' });
        const retryData = await retryRes.json().catch(() => ({}));
        if (!retryRes.ok) {
          throw new Error(retryData.message || 'Terjadi kesalahan sistem');
        }
        return retryData as T;
      }
    }

    throw new Error(data.message || `Request failed with status ${response.status}`);
  }

  return data as T;
}

export async function attemptTokenRefresh(): Promise<boolean> {
  if (refreshInFlightPromise) {
    return refreshInFlightPromise;
  }

  refreshInFlightPromise = (async () => {
    try {
      const storedRefresh = tokenStorage.getRefreshToken();
      const res = await fetch('/api/auth/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(storedRefresh ? { refreshToken: storedRefresh } : {}),
      });
      if (!res.ok) {
        tokenStorage.clear();
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('cbt46-session-expired'));
        }
        return false;
      }
      const data = await res.json();
      if (data.accessToken) {
        tokenStorage.setAccessToken(data.accessToken);
        if (data.refreshToken) {
          tokenStorage.setRefreshToken(data.refreshToken);
        }
        return true;
      }
      return false;
    } catch {
      return false;
    } finally {
      refreshInFlightPromise = null;
    }
  })();

  return refreshInFlightPromise;
}

export const authApi = {
  getSetupStatus: async (): Promise<SetupStatusResponse> => {
    return request<SetupStatusResponse>('/api/auth/setup-status');
  },

  initialSetup: async (payload: {
    fullName: string;
    username: string;
    email: string;
    password: string;
    confirmPassword: string;
  }): Promise<{ success: boolean; message: string; user: User }> => {
    return request('/api/auth/initial-setup', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  login: async (identifier: string, password: string): Promise<{ success: boolean; user: User; accessToken: string; refreshToken: string; message: string }> => {
    const data = await request<{ success: boolean; user: User; accessToken: string; refreshToken: string; message: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    });
    if (data.accessToken) tokenStorage.setAccessToken(data.accessToken);
    if (data.refreshToken) tokenStorage.setRefreshToken(data.refreshToken);
    return data;
  },

  studentExamLogin: async (
    nis: string,
    examPassword: string
  ): Promise<{
    success: boolean;
    user: User;
    accessToken: string;
    refreshToken: string;
    message: string;
  }> => {
    const data = await request<{
      success: boolean;
      user: User;
      accessToken: string;
      refreshToken: string;
      message: string;
    }>('/api/auth/student-exam-login', {
      method: 'POST',
      body: JSON.stringify({ nis, examPassword }),
    });
    if (data.accessToken) tokenStorage.setAccessToken(data.accessToken);
    if (data.refreshToken) tokenStorage.setRefreshToken(data.refreshToken);
    return data;
  },

  refresh: async (): Promise<{ success: boolean; accessToken: string; refreshToken?: string; user: User }> => {
    const storedRefresh = tokenStorage.getRefreshToken();
    const data = await request<{ success: boolean; accessToken: string; refreshToken?: string; user: User }>('/api/auth/refresh', {
      method: 'POST',
      body: JSON.stringify(storedRefresh ? { refreshToken: storedRefresh } : {}),
    });
    if (data.accessToken) tokenStorage.setAccessToken(data.accessToken);
    if (data.refreshToken) tokenStorage.setRefreshToken(data.refreshToken);
    return data;
  },

  logout: async (): Promise<void> => {
    const storedRefresh = tokenStorage.getRefreshToken();
    try {
      await request('/api/auth/logout', {
        method: 'POST',
        body: JSON.stringify(storedRefresh ? { refreshToken: storedRefresh } : {}),
      });
    } finally {
      tokenStorage.clear();
    }
  },

  getMe: async (): Promise<{ success: boolean; user: User }> => {
    return request<{ success: boolean; user: User }>('/api/auth/me');
  },
};

export const usersApi = {
  getUsers: async (params?: { search?: string; role?: string; status?: string; className?: string; major?: string; page?: number; limit?: number }): Promise<{
    success: boolean;
    users: User[];
    total: number;
    page: number;
    limit: number;
  }> => {
    const searchParams = new URLSearchParams();
    if (params?.search) searchParams.set('search', params.search);
    if (params?.role) searchParams.set('role', params.role);
    if (params?.status) searchParams.set('status', params.status);
    if (params?.className && params.className !== 'all') searchParams.set('className', params.className);
    if (params?.major && params.major !== 'all') searchParams.set('major', params.major);
    if (params?.page) searchParams.set('page', String(params.page));
    if (params?.limit) searchParams.set('limit', String(params.limit));

    const qs = searchParams.toString();
    return request(`/api/users${qs ? `?${qs}` : ''}`);
  },

  importUsers: async (rows: Array<{
    username: string;
    email: string;
    fullName: string;
    role?: UserRole;
    schoolId?: string;
    className?: string;
    password?: string;
    status?: UserStatus;
  }>): Promise<{
    success: boolean;
    message: string;
    createdCount: number;
    skippedCount: number;
    errors: string[];
  }> => {
    return request('/api/users/import', {
      method: 'POST',
      body: JSON.stringify({ rows }),
    });
  },

  exportUsersCsvBlob: async (params?: { role?: string; className?: string }): Promise<Blob> => {
    const sp = new URLSearchParams();
    if (params?.role && params.role !== 'all') sp.set('role', params.role);
    if (params?.className && params.className !== 'all') sp.set('className', params.className);
    const qs = sp.toString();
    const res = await fetch(`/api/users/export${qs ? `?${qs}` : ''}`, {
      headers: { Authorization: `Bearer ${tokenStorage.getAccessToken() || ''}` },
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.message || 'Gagal mengekspor data pengguna');
    }
    return res.blob();
  },

  getUser: async (id: string): Promise<{ success: boolean; user: User }> => {
    return request(`/api/users/${id}`);
  },

  createUser: async (userData: {
    username: string;
    email: string;
    fullName: string;
    role: UserRole;
    status: UserStatus;
    schoolId?: string;
    className?: string;
    password: string;
  }): Promise<{ success: boolean; message: string; user: User }> => {
    return request('/api/users', {
      method: 'POST',
      body: JSON.stringify(userData),
    });
  },

  updateUser: async (
    id: string,
    userData: {
      fullName?: string;
      email?: string;
      role?: UserRole;
      schoolId?: string;
      className?: string;
      status?: UserStatus;
    }
  ): Promise<{ success: boolean; message: string; user: User }> => {
    return request(`/api/users/${id}`, {
      method: 'PUT',
      body: JSON.stringify(userData),
    });
  },

  updateStatus: async (id: string, status: UserStatus): Promise<{ success: boolean; message: string; user: User }> => {
    return request(`/api/users/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },

  resetPassword: async (id: string, newPassword: string): Promise<{ success: boolean; message: string }> => {
    return request(`/api/users/${id}/reset-password`, {
      method: 'POST',
      body: JSON.stringify({ newPassword }),
    });
  },

  deleteUser: async (id: string): Promise<{ success: boolean; message: string; hadExamRecords: boolean }> => {
    return request(`/api/users/${id}`, {
      method: 'DELETE',
    });
  },
};

export const auditApi = {
  getLogs: async (limit = 100): Promise<{ success: boolean; logs: AuditLog[] }> => {
    return request(`/api/audit-logs?limit=${limit}`);
  },
};

export const statsApi = {
  getStats: async (): Promise<{ success: boolean; stats: DashboardStats }> => {
    return request('/api/stats');
  },
};

export const profileApi = {
  updateProfile: async (data: {
    fullName?: string;
    email?: string;
    schoolId?: string;
    currentPassword?: string;
    newPassword?: string;
  }): Promise<{ success: boolean; message: string; user: User }> => {
    return request('/api/profile', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },
};

// ==========================================
// TAHAP 2 API SERVICES
// ==========================================

export const subjectsApi = {
  getSubjects: async (): Promise<{ success: boolean; subjects: Subject[] }> => {
    return request('/api/subjects');
  },

  createSubject: async (data: {
    code: string;
    name: string;
    department: string;
  }): Promise<{ success: boolean; message: string; subject: Subject }> => {
    return request('/api/subjects', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  updateSubject: async (
    id: string,
    data: { code?: string; name?: string; department?: string }
  ): Promise<{ success: boolean; message: string; subject: Subject }> => {
    return request(`/api/subjects/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  deleteSubject: async (id: string): Promise<{ success: boolean; message: string }> => {
    return request(`/api/subjects/${id}`, {
      method: 'DELETE',
    });
  },
};

export const questionsApi = {
  getQuestions: async (params?: {
    search?: string;
    subjectId?: string;
    gradeLevel?: string;
    type?: string;
    difficulty?: string;
    status?: string;
    authorId?: string;
    page?: number;
    limit?: number;
  }): Promise<{
    success: boolean;
    questions: Question[];
    total: number;
    page: number;
    limit: number;
  }> => {
    const sp = new URLSearchParams();
    if (params?.search) sp.set('search', params.search);
    if (params?.subjectId) sp.set('subjectId', params.subjectId);
    if (params?.gradeLevel) sp.set('gradeLevel', params.gradeLevel);
    if (params?.type) sp.set('type', params.type);
    if (params?.difficulty) sp.set('difficulty', params.difficulty);
    if (params?.status) sp.set('status', params.status);
    if (params?.authorId) sp.set('authorId', params.authorId);
    if (params?.page) sp.set('page', String(params.page));
    if (params?.limit) sp.set('limit', String(params.limit));

    const qs = sp.toString();
    return request(`/api/questions${qs ? `?${qs}` : ''}`);
  },

  getQuestion: async (id: string): Promise<{ success: boolean; question: Question; answerKey?: AnswerKeyData }> => {
    return request(`/api/questions/${id}`);
  },

  createQuestion: async (data: any): Promise<{ success: boolean; message: string; question: Question; answerKey: AnswerKeyData }> => {
    return request('/api/questions', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  updateQuestion: async (id: string, data: any): Promise<{ success: boolean; message: string; question: Question; answerKey?: AnswerKeyData }> => {
    return request(`/api/questions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  deleteQuestion: async (id: string): Promise<{ success: boolean; message: string; softDeleted: boolean; usedInExamsCount: number }> => {
    return request(`/api/questions/${id}`, {
      method: 'DELETE',
    });
  },

  duplicateQuestion: async (id: string): Promise<{ success: boolean; message: string; question: Question }> => {
    return request(`/api/questions/${id}/duplicate`, {
      method: 'POST',
    });
  },

  getPreview: async (id: string): Promise<{ success: boolean; preview: { question: Question; answerKey?: AnswerKeyData } }> => {
    return request(`/api/questions/${id}/preview`);
  },

  getAnswerKey: async (id: string): Promise<{ success: boolean; answerKey: AnswerKeyData }> => {
    return request(`/api/questions/${id}/answer-key`);
  },

  updateAnswerKey: async (id: string, data: Partial<AnswerKeyData>): Promise<{ success: boolean; message: string; answerKey: AnswerKeyData }> => {
    return request(`/api/questions/${id}/answer-key`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  importQuestions: async (rows: any[]): Promise<{
    success: boolean;
    message: string;
    createdCount: number;
    skippedCount: number;
    errors: string[];
  }> => {
    return request('/api/questions/import', {
      method: 'POST',
      body: JSON.stringify({ rows }),
    });
  },

  exportQuestionsCsvBlob: async (): Promise<Blob> => {
    const res = await fetch('/api/questions/export', {
      headers: { Authorization: `Bearer ${tokenStorage.getAccessToken() || ''}` },
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.message || 'Gagal mengekspor bank soal');
    }
    return res.blob();
  },

  uploadImage: async (payload: {
    dataUrl: string;
    fileName: string;
    mimeType: string;
  }): Promise<{ success: boolean; url: string; fileName: string }> => {
    return request('/api/uploads/question-image', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};

export const examsApi = {
  getExams: async (params?: { search?: string; subjectId?: string; status?: string }): Promise<{ success: boolean; exams: Exam[] }> => {
    const sp = new URLSearchParams();
    if (params?.search) sp.set('search', params.search);
    if (params?.subjectId) sp.set('subjectId', params.subjectId);
    if (params?.status) sp.set('status', params.status);
    const qs = sp.toString();
    return request(`/api/exams${qs ? `?${qs}` : ''}`);
  },

  getExam: async (id: string): Promise<{
    success: boolean;
    exam: Exam;
    questions: Question[];
    snapshots?: ExamQuestionSnapshot[];
  }> => {
    return request(`/api/exams/${id}`);
  },

  createExam: async (data: any): Promise<{ success: boolean; message: string; exam: Exam }> => {
    return request('/api/exams', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  updateExam: async (id: string, data: any): Promise<{ success: boolean; message: string; exam: Exam }> => {
    return request(`/api/exams/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  deleteExam: async (id: string): Promise<{ success: boolean; message: string }> => {
    return request(`/api/exams/${id}`, {
      method: 'DELETE',
    });
  },

  addQuestions: async (id: string, questionIds: string[]): Promise<{ success: boolean; message: string; exam: Exam }> => {
    return request(`/api/exams/${id}/questions`, {
      method: 'POST',
      body: JSON.stringify({ questionIds }),
    });
  },

  removeQuestion: async (id: string, questionId: string): Promise<{ success: boolean; message: string; exam: Exam }> => {
    return request(`/api/exams/${id}/questions/${questionId}`, {
      method: 'DELETE',
    });
  },

  validateExam: async (id: string): Promise<{ success: boolean; validation: { valid: boolean; errors: string[]; summary: any } }> => {
    return request(`/api/exams/${id}/validate`, {
      method: 'POST',
    });
  },

  lockExam: async (id: string): Promise<{ success: boolean; message: string; exam: Exam; snapshotCount: number }> => {
    return request(`/api/exams/${id}/lock`, {
      method: 'POST',
    });
  },

  duplicateExam: async (id: string): Promise<{ success: boolean; message: string; exam: Exam }> => {
    return request(`/api/exams/${id}/duplicate`, {
      method: 'POST',
    });
  },
};

// ==========================================
// TAHAP 3: JADWAL, SESI, TIMER & PENGERJAAN
// ==========================================

export const timeApi = {
  getServerTime: async (): Promise<{ success: boolean; serverTime: string; timestamp: number }> => {
    return request('/api/server-time');
  },
};

export const schedulesApi = {
  getSchedules: async (params?: {
    search?: string;
    subjectId?: string;
    status?: string;
  }): Promise<{ success: boolean; schedules: ExamSchedule[] }> => {
    const q = new URLSearchParams();
    if (params?.search) q.append('search', params.search);
    if (params?.subjectId && params.subjectId !== 'all') q.append('subjectId', params.subjectId);
    if (params?.status && params.status !== 'all') q.append('status', params.status);
    const queryString = q.toString() ? `?${q.toString()}` : '';
    return request(`/api/schedules${queryString}`);
  },

  getScheduleById: async (id: string): Promise<{ success: boolean; schedule: ExamSchedule }> => {
    return request(`/api/schedules/${id}`);
  },

  createSchedule: async (data: Partial<ExamSchedule> & { examPassword?: string }): Promise<{ success: boolean; message: string; schedule: ExamSchedule }> => {
    return request('/api/schedules', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  updateSchedule: async (id: string, data: Partial<ExamSchedule> & { examPassword?: string }): Promise<{ success: boolean; message: string; schedule: ExamSchedule }> => {
    return request(`/api/schedules/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  deleteSchedule: async (id: string): Promise<{ success: boolean; message: string }> => {
    return request(`/api/schedules/${id}`, {
      method: 'DELETE',
    });
  },

  getProctoring: async (scheduleId: string): Promise<{
    success: boolean;
    schedule: ExamSchedule;
    totalAssigned: number;
    inProgressCount: number;
    submittedCount: number;
    notStartedCount: number;
    students: ProctorStudentStatus[];
  }> => {
    return request(`/api/schedules/${scheduleId}/proctoring`);
  },
};

export const examRunnerApi = {
  getExamStatus: async (scheduleId: string): Promise<{
    success: boolean;
    sessionInfo: StudentExamSessionInfo;
  }> => {
    return request(`/api/student-exam/status/${scheduleId}`);
  },

  startExam: async (scheduleId: string, token?: string): Promise<{
    success: boolean;
    message: string;
    attempt: StudentExamAttempt;
    questions: Array<Omit<Question, 'deletedAt'> & { isSnapshot?: boolean }>;
    remainingSeconds: number;
    serverTime: string;
  }> => {
    return request(`/api/schedules/${scheduleId}/start`, {
      method: 'POST',
      body: JSON.stringify({ token }),
    });
  },

  saveAnswer: async (attemptId: string, data: {
    questionId: string;
    selectedOptionIds?: string[];
    essayAnswer?: string;
    isDoubtful?: boolean;
    clientUpdatedAt?: string;
  }): Promise<{
    success: boolean;
    savedAt: string;
    answeredCount: number;
    totalQuestions: number;
    staleIgnored?: boolean;
  }> => {
    return request(`/api/attempts/${attemptId}/answer`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  submitExam: async (
    attemptId: string,
    answers?: Record<string, StudentAnswerRecord>
  ): Promise<{
    success: boolean;
    message: string;
    attempt: StudentExamAttempt;
    totalScore: number | null;
    maxScore: number;
    percentage: number | null;
    isPassed: boolean | null;
    passingScore: number;
    reviewPolicy: string;
    canViewResults: boolean;
  }> => {
    return request(`/api/attempts/${attemptId}/submit`, {
      method: 'POST',
      body: JSON.stringify(answers ? { answers } : {}),
    });
  },

  recordViolation: async (attemptId: string, type: string): Promise<{ success: boolean; violationsCount: number }> => {
    return request(`/api/attempts/${attemptId}/violation`, {
      method: 'POST',
      body: JSON.stringify({ type }),
    });
  },

  getAttempt: async (attemptId: string): Promise<{ success: boolean; attempt: StudentExamAttempt }> => {
    return request(`/api/attempts/${attemptId}`);
  },
};

// ==========================================
// CLASSES MANAGEMENT API
// ==========================================

export const classesApi = {
  getClasses: async (): Promise<{ success: boolean; classes: SchoolClass[] }> => {
    return request('/api/classes');
  },

  createClass: async (data: {
    name: string;
    gradeLevel: string;
    major: string;
    homeroomTeacher?: string;
  }): Promise<{ success: boolean; message: string; schoolClass: SchoolClass }> => {
    return request('/api/classes', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  updateClass: async (
    id: string,
    data: {
      name?: string;
      gradeLevel?: string;
      major?: string;
      homeroomTeacher?: string;
    }
  ): Promise<{ success: boolean; message: string; schoolClass: SchoolClass }> => {
    return request(`/api/classes/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  deleteClass: async (id: string): Promise<{ success: boolean; message: string }> => {
    return request(`/api/classes/${id}`, {
      method: 'DELETE',
    });
  },
};

// ==========================================
// DEPARTMENTS (JURUSAN) MANAGEMENT API
// ==========================================

export const departmentsApi = {
  getDepartments: async (): Promise<{ success: boolean; departments: SchoolDepartment[] }> => {
    return request('/api/departments');
  },

  createDepartment: async (data: {
    code: string;
    name: string;
    description?: string;
  }): Promise<{ success: boolean; message: string; department: SchoolDepartment }> => {
    return request('/api/departments', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  updateDepartment: async (
    id: string,
    data: { code?: string; name?: string; description?: string }
  ): Promise<{ success: boolean; message: string; department: SchoolDepartment }> => {
    return request(`/api/departments/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  deleteDepartment: async (id: string): Promise<{ success: boolean; message: string }> => {
    return request(`/api/departments/${id}`, {
      method: 'DELETE',
    });
  },
};

// ==========================================
// RESULTS, ITEM ANALYSIS & MONITORING API
// ==========================================

export const resultsApi = {
  getResults: async (params?: {
    search?: string;
    studentClass?: string;
    examId?: string;
    status?: string;
    page?: number;
    limit?: number;
  }): Promise<{
    success: boolean;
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
  }> => {
    const sp = new URLSearchParams();
    if (params?.search) sp.set('search', params.search);
    if (params?.studentClass && params.studentClass !== 'all') sp.set('studentClass', params.studentClass);
    if (params?.examId && params.examId !== 'all') sp.set('examId', params.examId);
    if (params?.status && params.status !== 'all') sp.set('status', params.status);
    if (params?.page) sp.set('page', String(params.page));
    if (params?.limit) sp.set('limit', String(params.limit));
    const qs = sp.toString();
    return request(`/api/exam-results${qs ? `?${qs}` : ''}`);
  },

  getResultDetails: async (id: string): Promise<{
    success: boolean;
    message?: string;
    result: ExamResultRecord;
    questionScores: QuestionScoreRecord[];
    gradeChangeLogs: GradeChangeLog[];
  }> => {
    return request(`/api/exam-results/${id}/details`);
  },

  getItemAnalysis: async (examId: string): Promise<{ success: boolean } & ExamItemAnalysisResponse> => {
    return request(`/api/exams/${examId}/item-analysis`);
  },

  publishResult: async (id: string, notes?: string): Promise<{ success: boolean; message: string; result: ExamResultRecord }> => {
    return request(`/api/exam-results/${id}/publish`, {
      method: 'POST',
      body: JSON.stringify({ notes }),
    });
  },

  unpublishResult: async (id: string, reason: string): Promise<{ success: boolean; message: string; result: ExamResultRecord }> => {
    return request(`/api/exam-results/${id}/unpublish`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },

  regradeResult: async (id: string): Promise<{ success: boolean; message: string; result: ExamResultRecord }> => {
    return request(`/api/exam-results/${id}/regrade`, {
      method: 'POST',
    });
  },

  exportCsvBlob: async (params?: { examId?: string; studentClass?: string }): Promise<Blob> => {
    const sp = new URLSearchParams();
    if (params?.examId && params.examId !== 'all') sp.set('examId', params.examId);
    if (params?.studentClass && params.studentClass !== 'all') sp.set('studentClass', params.studentClass);
    const qs = sp.toString();

    const makeFetch = () =>
      fetch(`/api/reports/exam-results${qs ? `?${qs}` : ''}`, {
        headers: {
          Authorization: `Bearer ${tokenStorage.getAccessToken() || ''}`,
        },
      });

    let res = await makeFetch();
    if (res.status === 401) {
      const refreshed = await attemptTokenRefresh();
      if (refreshed) {
        res = await makeFetch();
      }
    }
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.message || 'Gagal mengekspor laporan CSV');
    }
    return res.blob();
  },
};

export const monitoringApi = {
  getMonitoring: async (scheduleId: string): Promise<{ success: boolean; message?: string; monitoring: ExamMonitoringData }> => {
    return request(`/api/exam-sessions/${scheduleId}/monitoring`);
  },
  allowRetake: async (
    scheduleId: string,
    studentId: string
  ): Promise<{ success: boolean; message: string; clearedAttemptsCount: number }> => {
    return request(`/api/exam-sessions/${scheduleId}/students/${studentId}/allow-retake`, {
      method: 'POST',
    });
  },
};

export const adminBackupApi = {
  listBackups: async (): Promise<{ success: boolean; backups: BackupMetadata[] }> => {
    return request('/api/admin/backups');
  },

  createBackup: async (label = 'manual'): Promise<{ success: boolean; message: string; backup: BackupMetadata }> => {
    return request('/api/admin/backups', {
      method: 'POST',
      body: JSON.stringify({ label }),
    });
  },

  downloadBackupBlob: async (filename: string): Promise<Blob> => {
    const makeFetch = () =>
      fetch(`/api/admin/backups/${encodeURIComponent(filename)}/download`, {
        headers: {
          Authorization: `Bearer ${tokenStorage.getAccessToken() || ''}`,
        },
      });

    let res = await makeFetch();
    if (res.status === 401) {
      const refreshed = await attemptTokenRefresh();
      if (refreshed) {
        res = await makeFetch();
      }
    }
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.message || 'Gagal mengunduh file backup');
    }
    return res.blob();
  },

  restoreFromFilename: async (filename: string): Promise<{ success: boolean; message: string; safetyBackup: string }> => {
    return request('/api/admin/restore', {
      method: 'POST',
      body: JSON.stringify({ filename }),
    });
  },

  restoreFromFileBase64: async (fileBase64: string): Promise<{ success: boolean; message: string; safetyBackup: string }> => {
    return request('/api/admin/restore', {
      method: 'POST',
      body: JSON.stringify({ fileBase64 }),
    });
  },
};

export const systemSettingsApi = {
  getSettings: async (): Promise<{ success: boolean; settings: SystemSettings }> => {
    return request('/api/system-settings');
  },

  updateSettings: async (
    data: Partial<Omit<SystemSettings, 'id' | 'updatedBy' | 'updatedAt'>>
  ): Promise<{ success: boolean; message: string; settings: SystemSettings }> => {
    return request('/api/system-settings', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },
};

export const announcementsApi = {
  getAnnouncements: async (): Promise<{ success: boolean; announcements: SchoolAnnouncement[] }> => {
    return request('/api/announcements');
  },

  createAnnouncement: async (data: {
    title: string;
    content: string;
    category: 'pengumuman' | 'instruksi' | 'jadwal';
    targetAudience: 'all' | 'student' | 'teacher';
    isActive?: boolean;
  }): Promise<{ success: boolean; message: string; announcement: SchoolAnnouncement }> => {
    return request('/api/announcements', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  updateAnnouncement: async (
    id: string,
    data: Partial<{
      title: string;
      content: string;
      category: 'pengumuman' | 'instruksi' | 'jadwal';
      targetAudience: 'all' | 'student' | 'teacher';
      isActive: boolean;
    }>
  ): Promise<{ success: boolean; message: string; announcement: SchoolAnnouncement }> => {
    return request(`/api/announcements/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  deleteAnnouncement: async (id: string): Promise<{ success: boolean; message: string }> => {
    return request(`/api/announcements/${id}`, {
      method: 'DELETE',
    });
  },
};


