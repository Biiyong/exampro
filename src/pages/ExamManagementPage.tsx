import React, { useState, useEffect } from 'react';
import { 
  Exam, 
  Question, 
  Subject, 
  User, 
  ExamStatus, 
  ExamQuestionSnapshot,
  SchoolClass,
  SchoolDepartment
} from '../types/index.ts';
import { examsApi, subjectsApi, questionsApi, usersApi, classesApi, departmentsApi } from '../services/api.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { ExamSchedulePage } from './ExamSchedulePage.tsx';
import { QuestionBankPage } from './QuestionBankPage.tsx';
import { ExamMonitoringPage } from './ExamMonitoringPage.tsx';
import { 
  CalendarClock, 
  Plus, 
  Search, 
  Edit, 
  Copy, 
  Eye, 
  Trash2, 
  Lock, 
  CheckCircle2, 
  AlertCircle, 
  Clock, 
  BookOpen,
  KeyRound,
  Activity,
  X,
  CheckSquare
} from 'lucide-react';

const OFFICIAL_MAJORS = ['DKV', 'MP', 'RPL', 'BR', 'AKL'] as const;

const toLocalDateTimeInput = (isoOrDate?: string | Date) => {
  if (!isoOrDate) return '';
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

interface ExamManagementPageProps {
  onShowToast: (message: string, type: 'success' | 'error' | 'info') => void;
  userRole?: 'admin' | 'teacher';
  onNavigate?: (tab: string) => void;
}

export const ExamManagementPage: React.FC<ExamManagementPageProps> = ({
  onShowToast,
  userRole,
  onNavigate,
}) => {
  const { user, isAdmin, isTeacher } = useAuth();
  const effectiveIsTeacher = userRole ? userRole === 'teacher' : isTeacher;
  const [teacherSubTab, setTeacherSubTab] = useState<'packages' | 'questions' | 'schedules' | 'monitoring'>('packages');
  const [exams, setExams] = useState<Exam[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [teachers, setTeachers] = useState<User[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [departments, setDepartments] = useState<SchoolDepartment[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters & Search
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  // Modals
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [questionPickerOpen, setQuestionPickerOpen] = useState(false);
  const [lockModalOpen, setLockModalOpen] = useState(false);
  const [previewExamModalOpen, setPreviewExamModalOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);

  // Selected Exam States
  const [selectedExam, setSelectedExam] = useState<Exam | null>(null);
  const [examQuestions, setExamQuestions] = useState<Question[]>([]);
  const [availableQuestions, setAvailableQuestions] = useState<Question[]>([]);
  const [selectedQuestionIds, setSelectedQuestionIds] = useState<string[]>([]);
  const [snapshots, setSnapshots] = useState<ExamQuestionSnapshot[]>([]);

  // Form State
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    subjectId: '',
    targetGrade: 'XII RPL 1',
    targetClasses: [] as string[],
    startTime: '',
    endTime: '',
    teacherId: '',
    durationMinutes: 90,
    passingScore: 75,
    shuffleQuestions: true,
    shuffleOptions: true,
    reviewPolicy: 'after_exam' as 'after_exam' | 'after_schedule' | 'never',
    autoPublishResults: false,
    examPassword: '',
    status: 'draft' as ExamStatus,
  });

  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [actionLoading, setActionLoading] = useState(false);

  useEffect(() => {
    loadSubjects();
    loadClasses();
    loadDepartments();
    if (isAdmin) loadTeachers();
  }, []);

  useEffect(() => {
    loadExams();
  }, [subjectFilter, statusFilter]);

  // Debounced search
  useEffect(() => {
    const t = setTimeout(() => {
      loadExams();
    }, 350);
    return () => clearTimeout(t);
  }, [search]);

  const loadSubjects = async () => {
    try {
      const res = await subjectsApi.getSubjects();
      if (res.success) {
        setSubjects(res.subjects);
        if (!formData.subjectId && res.subjects.length > 0) {
          setFormData((prev) => ({ ...prev, subjectId: res.subjects[0].id }));
        }
      }
    } catch (err) {
      console.error('Failed to load subjects:', err);
    }
  };

  const loadClasses = async () => {
    try {
      const res = await classesApi.getClasses();
      if (res.success) setClasses(res.classes || []);
    } catch {
      // ignore
    }
  };

  const loadDepartments = async () => {
    try {
      const res = await departmentsApi.getDepartments();
      if (res.success) setDepartments(res.departments || []);
    } catch {
      // ignore
    }
  };

  const loadTeachers = async () => {
    try {
      const res = await usersApi.getUsers({ role: 'teacher', limit: 100 });
      if (res.success) setTeachers(res.users);
    } catch (err) {
      console.error('Failed to load teachers:', err);
    }
  };

  const loadExams = async () => {
    setLoading(true);
    try {
      const res = await examsApi.getExams({
        search: search.trim() || undefined,
        subjectId: subjectFilter !== 'all' ? subjectFilter : undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
      });
      if (res.success) {
        setExams(res.exams);
      }
    } catch (err: any) {
      onShowToast(err.message || 'Gagal memuat daftar ujian', 'error');
    } finally {
      setLoading(false);
    }
  };

  // Open Create Modal
  const handleOpenCreate = () => {
    setSelectedExam(null);
    const defaultClass = classes[0]?.name ? [classes[0].name] : ['XII RPL 1'];
    setFormData({
      title: '',
      description: '',
      subjectId: subjects[0]?.id || '',
      targetGrade: defaultClass.join(', '),
      targetClasses: defaultClass,
      startTime: '',
      endTime: '',
      teacherId: user?.id || '',
      durationMinutes: 90,
      passingScore: 75,
      shuffleQuestions: true,
      shuffleOptions: true,
      reviewPolicy: 'after_exam',
      autoPublishResults: false,
      examPassword: '',
      status: 'draft',
    });
    setCreateModalOpen(true);
  };

  // Open Edit Modal
  const handleOpenEdit = (exam: Exam) => {
    setSelectedExam(exam);
    const initialTargetClasses =
      exam.targetClasses && exam.targetClasses.length > 0
        ? exam.targetClasses
        : classes.filter((c) => exam.targetGrade?.includes(c.name)).map((c) => c.name);
    setFormData({
      title: exam.title,
      description: exam.description,
      subjectId: exam.subjectId,
      targetGrade: exam.targetGrade,
      targetClasses: initialTargetClasses,
      startTime: toLocalDateTimeInput(exam.startTime),
      endTime: toLocalDateTimeInput(exam.endTime),
      teacherId: exam.teacherId,
      durationMinutes: exam.durationMinutes,
      passingScore: exam.passingScore,
      shuffleQuestions: exam.shuffleQuestions,
      shuffleOptions: exam.shuffleOptions,
      reviewPolicy: exam.reviewPolicy,
      autoPublishResults: Boolean(exam.autoPublishResults),
      examPassword: '',
      status: exam.status,
    });
    setCreateModalOpen(true);
  };

  const handleToggleTargetClass = (className: string) => {
    setFormData((prev) => {
      const exists = prev.targetClasses.includes(className);
      const next = exists
        ? prev.targetClasses.filter((c) => c !== className)
        : [...prev.targetClasses, className];
      return {
        ...prev,
        targetClasses: next,
        targetGrade: next.length > 0 ? next.join(', ') : prev.targetGrade,
      };
    });
  };

  const handleToggleMajorGroup = (majorClasses: string[]) => {
    setFormData((prev) => {
      const allSelected = majorClasses.every((name) => prev.targetClasses.includes(name));
      const next = allSelected
        ? prev.targetClasses.filter((name) => !majorClasses.includes(name))
        : Array.from(new Set([...prev.targetClasses, ...majorClasses]));
      return {
        ...prev,
        targetClasses: next,
        targetGrade: next.length > 0 ? next.join(', ') : prev.targetGrade,
      };
    });
  };

  // Submit Create or Edit Exam
  const handleSaveExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveIsTeacher) {
      if ((formData.startTime && !formData.endTime) || (!formData.startTime && formData.endTime)) {
        onShowToast('Lengkapi waktu mulai dan waktu selesai jadwal ujian, atau kosongkan keduanya.', 'error');
        return;
      }
      if (formData.startTime && formData.endTime && new Date(formData.startTime) >= new Date(formData.endTime)) {
        onShowToast('Waktu mulai ujian harus lebih awal daripada waktu selesai.', 'error');
        return;
      }
    }

    setActionLoading(true);
    try {
      const buildSchedulePayload = () => {
        if (!effectiveIsTeacher && formData.startTime && formData.endTime) {
          return {
            startTime: new Date(formData.startTime).toISOString(),
            endTime: new Date(formData.endTime).toISOString(),
          };
        }
        return {};
      };

      if (selectedExam) {
        if (selectedExam.isLocked) {
          const payload: Record<string, any> = {
            autoPublishResults: formData.autoPublishResults,
            ...(formData.targetClasses.length > 0 ? { targetClasses: formData.targetClasses } : {}),
            ...buildSchedulePayload(),
          };
          if (formData.examPassword.trim()) {
            payload.examPassword = formData.examPassword.trim();
          }
          await examsApi.updateExam(selectedExam.id, payload);
        } else {
          const payload: Record<string, any> = {
            ...formData,
            targetGrade:
              formData.targetClasses.length > 0
                ? formData.targetClasses.join(', ')
                : formData.targetGrade,
            ...buildSchedulePayload(),
          };
          if (effectiveIsTeacher || !formData.startTime || !formData.endTime) {
            delete payload.startTime;
            delete payload.endTime;
          }
          if (!formData.examPassword.trim()) {
            delete payload.examPassword;
          } else {
            payload.examPassword = formData.examPassword.trim();
          }
          await examsApi.updateExam(selectedExam.id, payload);
        }
        onShowToast('Paket ujian berhasil diperbarui!', 'success');
      } else {
        const payload: Record<string, any> = {
          ...formData,
          targetGrade:
            formData.targetClasses.length > 0
              ? formData.targetClasses.join(', ')
              : formData.targetGrade,
          ...buildSchedulePayload(),
        };
        if (effectiveIsTeacher || !formData.startTime || !formData.endTime) {
          delete payload.startTime;
          delete payload.endTime;
        }
        if (!formData.examPassword.trim()) {
          delete payload.examPassword;
        } else {
          payload.examPassword = formData.examPassword.trim();
        }
        await examsApi.createExam(payload);
        onShowToast('Paket ujian baru berhasil dibuat!', 'success');
      }
      setCreateModalOpen(false);
      loadExams();
    } catch (err: any) {
      onShowToast(err.message || 'Gagal menyimpan ujian', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  // Open Question Picker Modal
  const handleOpenQuestionPicker = async (exam: Exam) => {
    setSelectedExam(exam);
    setSelectedQuestionIds([...exam.questionIds]);
    setQuestionPickerOpen(true);

    try {
      // Fetch available questions matching subject
      const res = await questionsApi.getQuestions({
        subjectId: exam.subjectId,
        limit: 100,
      });
      if (res.success) {
        setAvailableQuestions(res.questions);
      }
    } catch (err) {
      console.error('Failed to load questions for picker:', err);
    }
  };

  // Save selected questions into exam
  const handleSaveQuestionsToExam = async () => {
    if (!selectedExam) return;
    setActionLoading(true);
    try {
      await examsApi.updateExam(selectedExam.id, {
        questionIds: selectedQuestionIds,
      });
      onShowToast(`Berhasil menyimpan ${selectedQuestionIds.length} butir soal ke dalam paket ujian!`, 'success');
      setQuestionPickerOpen(false);
      loadExams();
    } catch (err: any) {
      onShowToast(err.message || 'Gagal menyimpan soal ujian', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  // Open Lock Modal (Snapshot freezing)
  const handleOpenLock = async (exam: Exam) => {
    setSelectedExam(exam);
    setValidationErrors([]);
    setLockModalOpen(true);

    // Validate before lock
    try {
      const res = await examsApi.validateExam(exam.id);
      if (res.success && !res.validation.valid) {
        setValidationErrors(res.validation.errors);
      }
    } catch (err) {
      console.error('Validation error:', err);
    }
  };

  // Execute snapshot lock
  const handleExecuteLock = async () => {
    if (!selectedExam) return;
    setActionLoading(true);
    try {
      const res = await examsApi.lockExam(selectedExam.id);
      if (res.success) {
        onShowToast(res.message, 'success');
        setLockModalOpen(false);
        loadExams();
      }
    } catch (err: any) {
      onShowToast(err.message || 'Gagal mengunci ujian', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  // Open Full Exam Preview Modal
  const handleOpenPreviewExam = async (exam: Exam) => {
    setSelectedExam(exam);
    setExamQuestions([]);
    setSnapshots([]);
    setPreviewExamModalOpen(true);

    try {
      const res = await examsApi.getExam(exam.id);
      if (res.success) {
        setExamQuestions(res.questions);
        if (res.snapshots) setSnapshots(res.snapshots);
      }
    } catch (err) {
      console.error('Failed to preview exam:', err);
    }
  };

  // Duplicate Exam
  const handleDuplicateExam = async (exam: Exam) => {
    try {
      const res = await examsApi.duplicateExam(exam.id);
      if (res.success) {
        onShowToast(`Paket ujian "${exam.title}" berhasil diduplikasi sebagai draft baru!`, 'success');
        loadExams();
      }
    } catch (err: any) {
      onShowToast(err.message || 'Gagal menduplikasi ujian', 'error');
    }
  };

  // Delete Exam
  const handleOpenDelete = (exam: Exam) => {
    setSelectedExam(exam);
    setDeleteModalOpen(true);
  };

  const handleDeleteExam = async () => {
    if (!selectedExam) return;
    setActionLoading(true);
    try {
      await examsApi.deleteExam(selectedExam.id);
      onShowToast(`Paket ujian berhasil dihapus!`, 'success');
      setDeleteModalOpen(false);
      loadExams();
    } catch (err: any) {
      onShowToast(err.message || 'Gagal menghapus ujian', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const toggleSelectQuestion = (qid: string) => {
    if (selectedQuestionIds.includes(qid)) {
      setSelectedQuestionIds(selectedQuestionIds.filter((id) => id !== qid));
    } else {
      setSelectedQuestionIds([...selectedQuestionIds, qid]);
    }
  };

  const calculatePickerTotalWeight = () => {
    return availableQuestions
      .filter((q) => selectedQuestionIds.includes(q.id))
      .reduce((sum, q) => sum + Number(q.weight), 0);
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6">
      {/* Teacher Sub-tabs inside Kelola Ujian menu */}
      {effectiveIsTeacher && (
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
          <button
            onClick={() => setTeacherSubTab('packages')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              teacherSubTab === 'packages'
                ? 'bg-slate-900 dark:bg-purple-600 text-white shadow-sm'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <CalendarClock className="w-4 h-4 text-purple-400" />
            <span>Paket Ujian</span>
          </button>

          <button
            onClick={() => setTeacherSubTab('questions')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              teacherSubTab === 'questions'
                ? 'bg-slate-900 dark:bg-purple-600 text-white shadow-sm'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <BookOpen className="w-4 h-4 text-purple-400" />
            <span>Bank Soal</span>
          </button>

          <button
            onClick={() => setTeacherSubTab('schedules')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              teacherSubTab === 'schedules'
                ? 'bg-slate-900 dark:bg-purple-600 text-white shadow-sm'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <Clock className="w-4 h-4 text-purple-400" />
            <span>Jadwal Ujian</span>
          </button>

          <button
            onClick={() => setTeacherSubTab('monitoring')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              teacherSubTab === 'monitoring'
                ? 'bg-slate-900 dark:bg-purple-600 text-white shadow-sm'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <Activity className="w-4 h-4 text-purple-400" />
            <span>Monitoring Sesi</span>
          </button>
        </div>
      )}

      {effectiveIsTeacher && teacherSubTab === 'questions' ? (
        <QuestionBankPage onShowToast={onShowToast} embedded />
      ) : effectiveIsTeacher && teacherSubTab === 'schedules' ? (
        <ExamSchedulePage onShowToast={onShowToast} onNavigate={onNavigate} embedded />
      ) : effectiveIsTeacher && teacherSubTab === 'monitoring' ? (
        <ExamMonitoringPage onShowToast={onShowToast} userRole="teacher" onNavigate={onNavigate} embedded />
      ) : (
        <>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight">
              {effectiveIsTeacher ? 'Ujian Saya' : 'Manajemen Paket Ujian'}
            </h1>
            <span className="px-2.5 py-0.5 rounded-md text-xs font-bold bg-purple-100 dark:bg-purple-900/40 text-purple-800 dark:text-purple-300 border border-purple-200 dark:border-purple-800 tabular-nums">
              {exams.length} Paket Ujian
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            {effectiveIsTeacher
              ? 'Buat paket ujian, pilih butir soal dari Bank Soal, tentukan kelas peserta, durasi, dan kunci snapshot soal.'
              : 'Buat paket ujian, pilih butir soal, tentukan kelas peserta, durasi, jadwal, dan kunci snapshot soal.'}
          </p>
        </div>

        <button
          onClick={handleOpenCreate}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-semibold text-xs sm:text-sm shadow-sm transition-colors cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Buat Ujian Baru</span>
        </button>
      </div>

      {/* Toolbar Search & Filter */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row gap-3 items-center justify-between">
        <div className="relative flex-1 w-full">
          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
            <Search className="w-4 h-4" />
          </div>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari berdasarkan nama ujian, mata pelajaran, atau guru penanggung jawab..."
            className="w-full pl-10 pr-4 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:bg-white dark:focus:bg-slate-950 transition-all"
          />
        </div>

        <div className="flex flex-wrap sm:flex-nowrap gap-2 w-full sm:w-auto">
          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            aria-label="Filter Mata Pelajaran Ujian"
            className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">Semua Mata Pelajaran</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter Status Ujian"
            className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">Semua Status</option>
            <option value="draft">Draft</option>
            <option value="ready">Siap Dijadwalkan</option>
            <option value="locked">Terkunci (Snapshot Frozen)</option>
          </select>
        </div>
      </div>

      {/* Exams Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-900 dark:bg-slate-950 border-b border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-200">
                <th className="py-3.5 px-4 sm:px-6">Nama Ujian & Sasaran</th>
                <th className="py-3.5 px-4">Mata Pelajaran</th>
                <th className="py-3.5 px-4">Guru Penanggung Jawab</th>
                <th className="py-3.5 px-4 text-center">Soal / Bobot</th>
                <th className="py-3.5 px-4 text-center">Durasi & KKM</th>
                <th className="py-3.5 px-4 text-center">Status Snapshot</th>
                <th className="py-3.5 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs sm:text-sm">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <div className="w-6 h-6 border-2 border-purple-600 border-t-transparent rounded-full animate-spin" />
                      <span>Memuat paket ujian...</span>
                    </div>
                  </td>
                </tr>
              ) : exams.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center">
                    <div className="max-w-xs mx-auto text-center space-y-2">
                      <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mx-auto">
                        <CalendarClock className="w-6 h-6" />
                      </div>
                      <p className="text-sm font-bold text-slate-700 dark:text-slate-200">Belum ada paket ujian</p>
                      <p className="text-xs text-slate-400">
                        Klik tombol "Buat Paket Ujian Baru" untuk membuat paket ujian CBT.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                exams.map((ex) => (
                  <tr key={ex.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/50 transition-colors">
                    {/* Title & Target */}
                    <td className="py-3.5 px-4 sm:px-6 max-w-sm">
                      <div className="font-bold text-slate-900 dark:text-slate-100 leading-tight">
                        {ex.title}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                        Sasaran:{' '}
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                          {ex.targetClasses && ex.targetClasses.length > 0
                            ? ex.targetClasses.join(', ')
                            : ex.targetGrade}
                        </span>
                      </div>
                    </td>

                    {/* Subject */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span className="font-semibold text-slate-800 dark:text-slate-200 text-xs block">
                        {ex.subjectName}
                      </span>
                    </td>

                    {/* Teacher */}
                    <td className="py-3.5 px-4 whitespace-nowrap text-xs text-slate-700 dark:text-slate-300">
                      <span className="font-medium">{ex.teacherName}</span>
                    </td>

                    {/* Questions & Weight */}
                    <td className="py-3.5 px-4 text-center whitespace-nowrap tabular-nums">
                      <div className="font-bold text-slate-900 dark:text-slate-100 text-xs">
                        {ex.totalQuestions} Soal
                      </div>
                      <div className="text-[11px] text-purple-600 dark:text-purple-400 font-mono font-bold">
                        {ex.totalWeight} Poin
                      </div>
                    </td>

                    {/* Duration & KKM */}
                    <td className="py-3.5 px-4 text-center whitespace-nowrap text-xs text-slate-700 dark:text-slate-300 tabular-nums">
                      <div>{ex.durationMinutes} Menit</div>
                      <div className="text-[11px] text-slate-400 font-mono">KKM: {ex.passingScore}</div>
                    </td>

                    {/* Status & Snapshot */}
                    <td className="py-3.5 px-4 text-center whitespace-nowrap">
                      {ex.isLocked ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold bg-purple-50 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                          <Lock className="w-3 h-3 text-purple-600 dark:text-purple-400" />
                          Terkunci (Snapshot)
                        </span>
                      ) : ex.status === 'ready' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold bg-emerald-50 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                          Siap Dijadwalkan
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                          <Clock className="w-3 h-3 text-slate-400" />
                          Draft
                        </span>
                      )}
                    </td>

                    {/* Actions */}
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1">
                        {/* Preview */}
                        <button
                          onClick={() => handleOpenPreviewExam(ex)}
                          title="Pratinjau Seluruh Butir Soal Ujian"
                          className="p-1.5 rounded-lg text-slate-600 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/30 transition-colors"
                        >
                          <Eye className="w-4 h-4" />
                        </button>

                        {/* Manage Questions */}
                        {!ex.isLocked && (
                          <button
                            onClick={() => handleOpenQuestionPicker(ex)}
                            title="Pilih & Atur Butir Soal"
                            className="p-1.5 rounded-lg text-slate-600 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 transition-colors"
                          >
                            <BookOpen className="w-4 h-4" />
                          </button>
                        )}

                        {/* Lock / Freeze Snapshot */}
                        {!ex.isLocked ? (
                          <button
                            onClick={() => handleOpenLock(ex)}
                            title="Kunci Ujian (Bekukan Snapshot Soal)"
                            className="p-1.5 rounded-lg text-slate-600 dark:text-slate-400 hover:text-purple-600 dark:hover:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-900/30 transition-colors"
                          >
                            <Lock className="w-4 h-4" />
                          </button>
                        ) : (
                          <span
                            title="Ujian telah dikunci dan tidak dapat diubah"
                            className="p-1.5 text-purple-600 dark:text-purple-400 cursor-default"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                          </span>
                        )}

                        {/* Duplicate */}
                        <button
                          onClick={() => handleDuplicateExam(ex)}
                          title="Duplikat Paket Ujian"
                          className="p-1.5 rounded-lg text-slate-600 dark:text-slate-400 hover:text-teal-600 dark:hover:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-900/30 transition-colors"
                        >
                          <Copy className="w-4 h-4" />
                        </button>

                        {/* Edit Exam (including password/publication settings) */}
                        <button
                          onClick={() => handleOpenEdit(ex)}
                          title={ex.isLocked ? 'Pengaturan Password & Publikasi Ujian' : 'Edit Konfigurasi Ujian'}
                          className="p-1.5 rounded-lg text-slate-600 dark:text-slate-400 hover:text-purple-700 dark:hover:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-900/30 transition-colors cursor-pointer"
                        >
                          <Edit className="w-4 h-4" />
                        </button>

                        {/* Delete */}
                        <button
                          onClick={() => handleOpenDelete(ex)}
                          title="Hapus Ujian"
                          className="p-1.5 rounded-lg text-slate-600 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
        </>
      )}

      {/* ============================================================ */}
      {/* MODAL 1: CREATE / EDIT EXAM */}
      {/* ============================================================ */}
      {createModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-2xl w-full max-h-[92vh] overflow-y-auto p-6 shadow-xl border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300">
                  <CalendarClock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {selectedExam ? 'Edit Konfigurasi Ujian' : 'Buat Paket Ujian Baru'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">CBT 46 · SMK Negeri 46 Jakarta</p>
                </div>
              </div>
              <button
                onClick={() => setCreateModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {selectedExam?.isLocked && (
              <div className="mt-3 p-3 rounded-xl bg-purple-50 dark:bg-purple-900/30 border border-purple-200 dark:border-purple-800 text-xs text-purple-900 dark:text-purple-200">
                Paket soal sudah dikunci. Anda tetap dapat mengatur <strong>Password Ujian</strong> (sebelum jadwal dimulai) dan opsi publikasi hasil.
              </div>
            )}

            <form onSubmit={handleSaveExam} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Nama Paket Ujian <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  placeholder="Contoh: Penilaian Akhir Semester (PAS) Ganjil 2026/2027"
                  disabled={Boolean(selectedExam?.isLocked)}
                  required
                  className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-purple-600 disabled:opacity-60"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Deskripsi / Petunjuk Ujian
                </label>
                <textarea
                  rows={2}
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Petunjuk pengerjaan bagi siswa..."
                  disabled={Boolean(selectedExam?.isLocked)}
                  className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-purple-600 disabled:opacity-60"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Mata Pelajaran <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={formData.subjectId}
                    onChange={(e) => setFormData({ ...formData, subjectId: e.target.value })}
                    disabled={Boolean(selectedExam?.isLocked)}
                    required
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-purple-600 disabled:opacity-60"
                  >
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Label Sasaran / Tingkatan <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.targetGrade}
                    onChange={(e) => setFormData({ ...formData, targetGrade: e.target.value })}
                    placeholder="Otomatis terisi dari kelas terpilih"
                    disabled={Boolean(selectedExam?.isLocked)}
                    required
                    className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-purple-600 disabled:opacity-60"
                  />
                </div>
              </div>

              {/* Multi-Class Checkbox Picker Grouped by Official Majors */}
              <div className="p-3.5 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
                    <CheckSquare className="w-3.5 h-3.5 text-purple-700 dark:text-purple-400" />
                    <span>Pilih Kelas Peserta (Multi-Kelas & Lintas Jurusan)</span>
                  </label>
                  <span className="text-[11px] font-mono font-bold text-purple-700 dark:text-purple-400 tabular-nums">
                    {formData.targetClasses.length} Kelas Dipilih
                  </span>
                </div>

                {classes.length === 0 ? (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Daftar rombel belum tersedia.</p>
                ) : (
                  <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                    {Array.from(
                      new Set([
                        ...departments.map((d) => d.code),
                        ...OFFICIAL_MAJORS,
                        ...classes.map((c) => c.major).filter(Boolean),
                      ])
                    ).map((majorCode) => {
                      const majorClasses = classes.filter((c) => c.major === majorCode);
                      if (majorClasses.length === 0) return null;
                      const majorClassNames = majorClasses.map((c) => c.name);
                      const allMajorSelected = majorClassNames.every((n) =>
                        formData.targetClasses.includes(n)
                      );

                      return (
                        <div key={majorCode} className="bg-white dark:bg-slate-900 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wide">
                              Jurusan {majorCode}
                            </span>
                            {!selectedExam?.isLocked && (
                              <button
                                type="button"
                                onClick={() => handleToggleMajorGroup(majorClassNames)}
                                className="text-[11px] font-semibold text-purple-700 dark:text-purple-400 hover:text-purple-800 dark:hover:text-purple-300 cursor-pointer"
                              >
                                {allMajorSelected ? 'Batal Semua' : 'Pilih Semua'}
                              </button>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {majorClasses.map((cls) => {
                              const checked = formData.targetClasses.includes(cls.name);
                              return (
                                <label
                                  key={cls.id}
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-semibold cursor-pointer transition-colors ${
                                    checked
                                      ? 'bg-purple-600 text-white border-purple-600'
                                      : 'bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                                  } ${selectedExam?.isLocked ? 'opacity-60 cursor-not-allowed' : ''}`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    disabled={Boolean(selectedExam?.isLocked)}
                                    onChange={() => handleToggleTargetClass(cls.name)}
                                    className="sr-only"
                                  />
                                  <span>{cls.name}</span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Integrated Optional Exam Schedule (Admin Only) */}
              {!effectiveIsTeacher ? (
                <div className="p-3.5 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      Jadwal Pelaksanaan Langsung (Opsional)
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Isi jika ingin langsung menerbitkan sesi untuk kelas terpilih
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        Waktu Mulai
                      </label>
                      <input
                        type="datetime-local"
                        value={formData.startTime}
                        onChange={(e) => setFormData({ ...formData, startTime: e.target.value })}
                        disabled={Boolean(selectedExam?.isLocked)}
                        className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-purple-600 disabled:opacity-60"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        Waktu Selesai
                      </label>
                      <input
                        type="datetime-local"
                        value={formData.endTime}
                        onChange={(e) => setFormData({ ...formData, endTime: e.target.value })}
                        disabled={Boolean(selectedExam?.isLocked)}
                        className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-purple-600 disabled:opacity-60"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400">
                  Penjadwalan tanggal dan waktu pelaksanaan sesi ujian dikelola oleh Administrator setelah paket ujian dikunci.
                </div>
              )}

              {/* Admin can assign teacher */}
              {isAdmin && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Guru Penanggung Jawab Ujian
                  </label>
                  <select
                    value={formData.teacherId}
                    onChange={(e) => setFormData({ ...formData, teacherId: e.target.value })}
                    disabled={Boolean(selectedExam?.isLocked)}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-purple-600 disabled:opacity-60"
                  >
                    <option value={user?.id}>Saya Sendiri (Administrator)</option>
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.fullName} ({t.email})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Durasi Pengerjaan (Menit) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={360}
                    value={formData.durationMinutes}
                    onChange={(e) => setFormData({ ...formData, durationMinutes: Number(e.target.value) })}
                    disabled={Boolean(selectedExam?.isLocked)}
                    required
                    className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-purple-600 font-mono disabled:opacity-60"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Nilai Kelulusan Minimum (KKM) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={formData.passingScore}
                    onChange={(e) => setFormData({ ...formData, passingScore: Number(e.target.value) })}
                    disabled={Boolean(selectedExam?.isLocked)}
                    required
                    className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-purple-600 font-mono disabled:opacity-60"
                  />
                </div>
              </div>

              {/* Password Ujian */}
              <div className="p-3.5 bg-purple-50/70 dark:bg-purple-900/20 rounded-xl border border-purple-200 dark:border-purple-800/60 space-y-2">
                <label className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-slate-100">
                  <KeyRound className="w-3.5 h-3.5 text-purple-700 dark:text-purple-400" />
                  <span>Password Ujian Siswa (untuk Login NIS + Password Ujian)</span>
                </label>
                <input
                  type="text"
                  value={formData.examPassword}
                  onChange={(e) => setFormData({ ...formData, examPassword: e.target.value })}
                  placeholder={
                    selectedExam?.hasExamPassword
                      ? 'Sudah diatur (kosongkan jika tidak ingin mengubah)'
                      : 'Minimal 4 karakter'
                  }
                  className="w-full px-3.5 py-2 bg-white dark:bg-slate-950 border border-purple-200 dark:border-purple-800 rounded-xl text-xs font-mono font-bold text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-purple-600"
                />
                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                  Disimpan terenkripsi. Hanya dapat diubah sebelum jadwal ujian dimulai.
                </p>
              </div>

              {/* Shuffling & Publication Options */}
              <div className="p-3 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                <span className="font-bold text-slate-800 dark:text-slate-200 block">Pengaturan Ujian & Hasil:</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={formData.shuffleQuestions}
                      disabled={Boolean(selectedExam?.isLocked)}
                      onChange={(e) => setFormData({ ...formData, shuffleQuestions: e.target.checked })}
                      className="rounded text-purple-600"
                    />
                    <span>Acak Urutan Soal</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={formData.shuffleOptions}
                      disabled={Boolean(selectedExam?.isLocked)}
                      onChange={(e) => setFormData({ ...formData, shuffleOptions: e.target.checked })}
                      className="rounded text-purple-600"
                    />
                    <span>Acak Pilihan Jawaban</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300 sm:col-span-2">
                    <input
                      type="checkbox"
                      checked={formData.autoPublishResults}
                      onChange={(e) => setFormData({ ...formData, autoPublishResults: e.target.checked })}
                      className="rounded text-purple-600"
                    />
                    <span>Publikasikan hasil otomatis segera setelah siswa selesai mengerjakan</span>
                  </label>
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold disabled:opacity-50 flex items-center gap-2 cursor-pointer"
                >
                  {actionLoading ? 'Menyimpan...' : selectedExam ? 'Simpan Perubahan' : 'Buat Paket Ujian'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MODAL 2: QUESTION PICKER (Pilih Soal dari Bank Soal) */}
      {/* ============================================================ */}
      {questionPickerOpen && selectedExam && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col shadow-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-indigo-100 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Pilih Butir Soal untuk Ujian: {selectedExam.title}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Mata Pelajaran: {selectedExam.subjectName}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setQuestionPickerOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200/50 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Counter Bar */}
            <div className="px-5 py-3 bg-indigo-50/70 dark:bg-indigo-900/20 border-b border-indigo-100 dark:border-indigo-800/60 flex items-center justify-between text-xs text-indigo-950 dark:text-indigo-200 font-medium">
              <div className="flex items-center gap-4">
                <span>
                  Terpilih: <strong className="font-bold text-indigo-700 dark:text-indigo-300">{selectedQuestionIds.length}</strong> Butir Soal
                </span>
                <span>•</span>
                <span>
                  Total Bobot: <strong className="font-bold text-indigo-700 dark:text-indigo-300 font-mono">{calculatePickerTotalWeight()}</strong> Poin
                </span>
              </div>
              <span className="text-[11px] text-indigo-600 dark:text-indigo-300">
                Centang soal yang ingin dimasukkan ke dalam paket ujian
              </span>
            </div>

            {/* Question List */}
            <div className="p-4 sm:p-6 overflow-y-auto space-y-2.5 flex-1">
              {availableQuestions.length === 0 ? (
                <div className="py-8 text-center text-slate-400 text-xs">
                  Tidak ada butir soal pada mata pelajaran ini di bank soal. Silakan buat soal terlebih dahulu di menu Bank Soal.
                </div>
              ) : (
                availableQuestions.map((q) => {
                  const isChecked = selectedQuestionIds.includes(q.id);

                  return (
                    <div
                      key={q.id}
                      onClick={() => toggleSelectQuestion(q.id)}
                      className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-start gap-3 ${
                        isChecked
                          ? 'border-indigo-500 bg-indigo-50/60 dark:bg-indigo-900/20 shadow-xs'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => {}} // handled by parent div
                        className="mt-1 rounded text-indigo-600 cursor-pointer"
                      />
                      <div className="flex-1 text-xs">
                        <div className="font-medium text-slate-900 dark:text-slate-100 leading-relaxed">
                          {q.questionText}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 mt-2 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-semibold text-slate-700 dark:text-slate-300">
                            {q.type.replace('_', ' ').toUpperCase()}
                          </span>
                          <span className="font-mono font-bold text-indigo-700 dark:text-indigo-400">
                            Bobot: {q.weight} pt
                          </span>
                          <span>• Topik: {q.topic}</span>
                          <span>• Penulis: {q.authorName}</span>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Picker Footer */}
            <div className="p-4 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setQuestionPickerOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSaveQuestionsToExam}
                disabled={actionLoading}
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-md shadow-indigo-500/20 disabled:opacity-50"
              >
                {actionLoading ? 'Menyimpan...' : 'Terapkan Soal Terpilih'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MODAL 3: LOCK EXAM & FREEZE SNAPSHOTS */}
      {/* ============================================================ */}
      {lockModalOpen && selectedExam && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="p-2.5 rounded-2xl bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300">
                <Lock className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Kunci Ujian & Bekukan Snapshot Soal
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">Mekanisme Immutability CBT 46</p>
              </div>
            </div>

            <div className="mt-4 space-y-3.5 text-xs text-slate-700 dark:text-slate-300">
              <p className="leading-relaxed">
                Anda akan mengunci paket ujian: <strong className="text-slate-900 dark:text-slate-100">"{selectedExam.title}"</strong> ({selectedExam.totalQuestions} butir soal, total bobot {selectedExam.totalWeight} poin).
              </p>

              <div className="p-3.5 rounded-2xl bg-purple-50 dark:bg-purple-900/30 border border-purple-200 dark:border-purple-800 text-purple-950 dark:text-purple-200 space-y-2 text-xs">
                <p className="font-bold flex items-center gap-1.5 text-purple-900 dark:text-purple-200">
                  <Lock className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                  Mengapa Snapshot Dibekukan?
                </p>
                <ul className="list-disc pl-4 space-y-1 text-[11px] text-purple-900 dark:text-purple-300">
                  <li>Soal pada ujian ini tidak akan berubah jika guru mengedit bank soal di masa depan.</li>
                  <li>Kunci jawaban dan bobot penilaian tersimpan konsisten untuk audit nilai sekolah.</li>
                  <li>Ujian berstatus <strong>"Siap Dijadwalkan"</strong> untuk sesi pelaksanaan ujian.</li>
                </ul>
              </div>

              {/* Show validation errors if any */}
              {validationErrors.length > 0 && (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 text-red-800 dark:text-red-300 text-xs space-y-1">
                  <p className="font-bold flex items-center gap-1">
                    <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400" />
                    Peringatan Validasi:
                  </p>
                  <ul className="list-disc pl-4 text-[11px] space-y-0.5">
                    {validationErrors.map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setLockModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleExecuteLock}
                  disabled={actionLoading || validationErrors.length > 0 || selectedExam.totalQuestions === 0}
                  className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-md shadow-purple-500/20 disabled:opacity-50 flex items-center gap-2 cursor-pointer"
                >
                  <Lock className="w-4 h-4" />
                  <span>{actionLoading ? 'Membekukan Snapshot...' : 'Kunci Ujian Sekarang'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MODAL 4: FULL EXAM PREVIEW */}
      {/* ============================================================ */}
      {previewExamModalOpen && selectedExam && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-3xl w-full max-h-[92vh] flex flex-col shadow-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300">
                  <Eye className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Pratinjau Paket Ujian CBT: {selectedExam.title}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {selectedExam.subjectName} • Durasi: {selectedExam.durationMinutes} Menit • KKM: {selectedExam.passingScore}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setPreviewExamModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-200/50 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Questions View */}
            <div className="p-4 sm:p-6 overflow-y-auto space-y-6 flex-1 text-xs">
              {examQuestions.length === 0 ? (
                <div className="py-12 text-center text-slate-400">
                  Belum ada soal terdaftar pada paket ujian ini.
                </div>
              ) : (
                examQuestions.map((q, idx) => (
                  <div key={q.id} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950 space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800 pb-2">
                      <span className="font-bold text-blue-700 dark:text-blue-400 font-mono">
                        Nomor Soal {idx + 1}
                      </span>
                      <div className="flex items-center gap-2 text-[11px]">
                        <span className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-medium">
                          {q.type.replace('_', ' ').toUpperCase()}
                        </span>
                        <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                          Bobot: {q.weight} pt
                        </span>
                      </div>
                    </div>

                    <div className="text-sm font-medium text-slate-900 dark:text-slate-100 leading-relaxed whitespace-pre-line">
                      {q.questionText}
                    </div>

                    {q.options && q.options.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        {q.options.map((opt) => (
                          <div
                            key={opt.id}
                            className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center gap-2.5 text-xs text-slate-800 dark:text-slate-200"
                          >
                            <span className="w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center font-bold text-xs text-slate-600 dark:text-slate-300">
                              {opt.label}
                            </span>
                            <span>{opt.text}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="p-4 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex justify-end">
              <button
                type="button"
                onClick={() => setPreviewExamModalOpen(false)}
                className="px-5 py-2 rounded-xl bg-slate-900 dark:bg-slate-800 text-white font-semibold text-xs hover:bg-slate-800 dark:hover:bg-slate-700"
              >
                Tutup Pratinjau
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* MODAL 5: DELETE EXAM */}
      {/* ============================================================ */}
      {deleteModalOpen && selectedExam && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="p-2.5 rounded-xl bg-red-100 dark:bg-red-900/40 text-red-600 dark:text-red-400">
                <Trash2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Hapus Paket Ujian</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">ID: {selectedExam.id}</p>
              </div>
            </div>

            <div className="mt-4 space-y-3">
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                Apakah Anda yakin ingin menghapus paket ujian <strong className="text-slate-900 dark:text-slate-100">"{selectedExam.title}"</strong>?
              </p>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300">
                Tindakan ini akan mengarsipkan paket ujian. Soal-soal di Bank Soal tidak akan terhapus.
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setDeleteModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleDeleteExam}
                  disabled={actionLoading}
                  className="px-5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-md shadow-red-500/20 disabled:opacity-50"
                >
                  {actionLoading ? 'Menghapus...' : 'Ya, Hapus Ujian'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
