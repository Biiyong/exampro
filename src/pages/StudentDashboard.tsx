import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext.tsx';
import {
  ExamSchedule,
  StudentExamAttempt,
  Question,
  ExamResultRecord,
  SchoolAnnouncement,
  StudentScheduleStatus
} from '../types/index.ts';
import { ResultDetailModal } from '../components/ResultDetailModal.tsx';
import { HexHeaderBanner } from '../components/HexHeaderBanner.tsx';
import {
  Clock,
  CheckCircle2,
  AlertCircle,
  UserCircle,
  School,
  Play,
  Key,
  RefreshCw,
  Award,
  CalendarClock,
  Megaphone,
  BookOpen,
  User as UserIcon,
  FileText,
  ArrowLeft,
  ShieldCheck,
  Lock
} from 'lucide-react';
import { schedulesApi, examRunnerApi, resultsApi, announcementsApi } from '../services/api.ts';

interface StudentDashboardProps {
  onOpenProfile: () => void;
  onShowToast: (message: string, type: 'success' | 'error' | 'info') => void;
  onStartExam: (
    attempt: StudentExamAttempt,
    questions: Array<Omit<Question, 'deletedAt'> & { isSnapshot?: boolean }>,
    remainingSeconds: number,
    scheduleTitle: string
  ) => void;
}

function inferMajorLabel(className?: string): string {
  const upper = (className || '').toUpperCase();
  if (upper.includes('DKV')) return 'DKV · Desain Komunikasi Visual';
  if (upper.includes('MP')) return 'MP · Manajemen Perkantoran';
  if (upper.includes('RPL')) return 'RPL · Rekayasa Perangkat Lunak';
  if (upper.includes('BR')) return 'BR · Bisnis Retail';
  if (upper.includes('AKL')) return 'AKL · Akuntansi & Keuangan Lembaga';
  return 'Umum';
}

function resolveStudentScheduleStatus(sch: ExamSchedule): StudentScheduleStatus {
  if (sch.studentStatus) return sch.studentStatus;
  if (sch.isEligible === false) return 'Tidak Tersedia';
  const attemptStatus = sch.myAttemptStatus || 'not_started';
  if (
    attemptStatus === 'submitted' ||
    attemptStatus === 'timed_out' ||
    attemptStatus === 'force_submitted'
  ) {
    return 'Selesai';
  }
  const now = Date.now();
  const start = new Date(sch.startTime).getTime();
  const end = new Date(sch.endTime).getTime();
  if (sch.status === 'closed' || now > end) return 'Selesai';
  if (now < start) return 'Akan Datang';
  if (sch.status === 'scheduled') return 'Belum Dibuka';
  if (sch.status === 'active') return 'Sedang Berlangsung';
  return 'Tidak Tersedia';
}

export const StudentDashboard: React.FC<StudentDashboardProps> = ({
  onOpenProfile,
  onShowToast,
  onStartExam,
}) => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<'exams' | 'results'>('exams');
  const [schedules, setSchedules] = useState<ExamSchedule[]>([]);
  const [loadingSchedules, setLoadingSchedules] = useState(true);
  const [subjectFilter, setSubjectFilter] = useState<string>('all');

  // Confirmation screen state (before entering ExamTakingPage)
  const [confirmSchedule, setConfirmSchedule] = useState<ExamSchedule | null>(null);
  const [enteredToken, setEnteredToken] = useState('');
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [startingExam, setStartingExam] = useState(false);

  // Announcements state
  const [announcements, setAnnouncements] = useState<SchoolAnnouncement[]>([]);
  const [loadingAnnouncements, setLoadingAnnouncements] = useState(false);

  // Results state
  const [myResults, setMyResults] = useState<ExamResultRecord[]>([]);
  const [loadingResults, setLoadingResults] = useState(false);
  const [selectedResultId, setSelectedResultId] = useState<string | null>(null);

  useEffect(() => {
    loadAllData();
  }, []);

  const loadAllData = () => {
    loadSchedules();
    loadMyResults();
    loadAnnouncements();
  };

  const loadSchedules = async () => {
    setLoadingSchedules(true);
    try {
      const res = await schedulesApi.getSchedules();
      if (res.success) {
        setSchedules(res.schedules || []);
      }
    } catch (err: any) {
      console.error('Failed to load student schedules:', err);
    } finally {
      setLoadingSchedules(false);
    }
  };

  const loadMyResults = async () => {
    setLoadingResults(true);
    try {
      const data = await resultsApi.getResults();
      if (data.success) {
        setMyResults(data.results || []);
      }
    } catch (err: any) {
      console.error('Failed to load student results:', err);
    } finally {
      setLoadingResults(false);
    }
  };

  const loadAnnouncements = async () => {
    setLoadingAnnouncements(true);
    try {
      const res = await announcementsApi.getAnnouncements();
      if (res.success) {
        setAnnouncements(res.announcements || []);
      }
    } catch {
      // silent fallback
    } finally {
      setLoadingAnnouncements(false);
    }
  };

  const handleOpenConfirmation = (sch: ExamSchedule) => {
    setConfirmSchedule(sch);
    setEnteredToken('');
    setConfirmError(null);
  };

  const handleConfirmStartExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmSchedule) return;
    if (confirmSchedule.requireToken && !enteredToken.trim()) {
      setConfirmError('Token ujian wajib diisi sebelum memulai ujian.');
      return;
    }

    setStartingExam(true);
    setConfirmError(null);
    try {
      const tokenToSend = confirmSchedule.requireToken ? enteredToken.trim().toUpperCase() : undefined;
      const res = await examRunnerApi.startExam(confirmSchedule.id, tokenToSend);
      if (res.success) {
        onShowToast('Sesi ujian CBT 46 dimulai. Selamat mengerjakan!', 'success');
        const title = confirmSchedule.examTitle || confirmSchedule.sessionName;
        setConfirmSchedule(null);
        onStartExam(res.attempt, res.questions, res.remainingSeconds, title);
      }
    } catch (err: any) {
      const msg = err.message || 'Gagal memulai ujian';
      setConfirmError(msg);
      onShowToast(msg, 'error');
    } finally {
      setStartingExam(false);
    }
  };

  const subjectNames = Array.from(new Set(schedules.map((s) => s.subjectName).filter(Boolean)));
  const filteredSchedules = schedules.filter((s) =>
    subjectFilter === 'all' ? true : s.subjectName === subjectFilter
  );

  const activeCount = schedules.filter((s) => resolveStudentScheduleStatus(s) === 'Sedang Berlangsung').length;

  const getStatusMeta = (sch: ExamSchedule) => {
    const status = resolveStudentScheduleStatus(sch);
    const attemptStatus = sch.myAttemptStatus || 'not_started';

    switch (status) {
      case 'Sedang Berlangsung':
        return {
          status,
          badgeCls:
            'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700',
          cardCls:
            'border-blue-300 dark:border-blue-800 bg-blue-50/40 dark:bg-blue-950/30',
          canStart: true,
          buttonLabel: attemptStatus === 'in_progress' ? 'Lanjutkan Ujian' : 'Mulai Ujian',
        };
      case 'Belum Dibuka':
        return {
          status,
          badgeCls:
            'bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700',
          cardCls: 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950',
          canStart: false,
          buttonLabel: 'Menunggu Dibuka Admin',
        };
      case 'Akan Datang':
        return {
          status,
          badgeCls:
            'bg-blue-100 dark:bg-blue-900/40 text-blue-800 dark:text-blue-300 border-blue-200 dark:border-blue-800',
          cardCls: 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950',
          canStart: false,
          buttonLabel: 'Belum Dimulai',
        };
      case 'Selesai':
        return {
          status,
          badgeCls:
            'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700',
          cardCls: 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70',
          canStart: false,
          buttonLabel: 'Ujian Selesai',
        };
      case 'Tidak Tersedia':
      default:
        return {
          status: 'Tidak Tersedia' as StudentScheduleStatus,
          badgeCls:
            'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border-zinc-300 dark:border-zinc-700',
          cardCls: 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 opacity-80',
          canStart: false,
          buttonLabel: 'Tidak Tersedia',
        };
    }
  };

  // =========================================================================
  // CONFIRMATION VIEW (Dashboard Siswa -> Jadwal -> Konfirmasi -> Mulai Ujian)
  // =========================================================================
  if (confirmSchedule) {
    const startTime = new Date(confirmSchedule.startTime);
    const endTime = new Date(confirmSchedule.endTime);
    const isResuming = confirmSchedule.myAttemptStatus === 'in_progress';

    return (
      <div className="p-4 sm:p-6 lg:p-8 max-w-3xl mx-auto space-y-6">
        <button
          type="button"
          onClick={() => {
            setConfirmSchedule(null);
            setConfirmError(null);
          }}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Dashboard Siswa</span>
        </button>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="px-6 py-5 bg-slate-900 text-white border-b border-slate-800 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-700 text-white flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-blue-300">
                  Konfirmasi Peserta Ujian · CBT 46
                </p>
                <h1 className="text-base sm:text-lg font-extrabold leading-snug">
                  {confirmSchedule.examTitle}
                </h1>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-emerald-600/20 text-emerald-300 border border-emerald-500/40 shrink-0">
              Sedang Berlangsung
            </span>
          </div>

          <form onSubmit={handleConfirmStartExam} className="p-6 space-y-6">
            {/* Identitas Peserta & Informasi Ujian */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                <div className="font-bold text-slate-900 dark:text-slate-100 pb-1.5 border-b border-slate-200 dark:border-slate-800">
                  Identitas Peserta
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Nama Lengkap</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100 text-right">{user?.fullName}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Nomor Ujian / NIS</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-slate-100">{user?.schoolId || '-'}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Kelas</span>
                  <span className="font-bold text-blue-700 dark:text-blue-400">{user?.className || '-'}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Jurusan</span>
                  <span className="font-medium text-slate-800 dark:text-slate-200 text-right">
                    {inferMajorLabel(user?.className)}
                  </span>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                <div className="font-bold text-slate-900 dark:text-slate-100 pb-1.5 border-b border-slate-200 dark:border-slate-800">
                  Detail Mata Pelajaran & Sesi
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Mata Pelajaran</span>
                  <span className="font-bold text-blue-800 dark:text-blue-300 text-right">{confirmSchedule.subjectName}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Sesi Ujian</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200 text-right">{confirmSchedule.sessionName}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Tanggal & Jam</span>
                  <span className="font-mono font-medium text-slate-800 dark:text-slate-200 text-right">
                    {startTime.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })} ·{' '}
                    {startTime.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}–
                    {endTime.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400">Durasi & Soal</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                    {confirmSchedule.durationMinutes} Menit · {confirmSchedule.totalQuestions ?? 0} Soal
                  </span>
                </div>
              </div>
            </div>

            {/* Tata Tertib */}
            <div className="p-4 rounded-xl bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800 space-y-2">
              <h3 className="text-xs font-bold text-blue-950 dark:text-blue-200">
                Tata Tertib Pelaksanaan Ujian CBT 46
              </h3>
              <ol className="list-decimal list-inside space-y-1 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                <li>Pastikan perangkat memiliki baterai cukup dan koneksi jaringan sekolah stabil.</li>
                <li>Timer ujian dihitung berdasarkan waktu server dan otomatis berakhir saat batas waktu habis.</li>
                <li>Setiap jawaban tersimpan otomatis ke server saat dipilih atau diketik.</li>
                <li>Dilarang berpindah tab browser atau membuka aplikasi lain selama ujian berlangsung.</li>
              </ol>
            </div>

            {/* Optional Token */}
            {confirmSchedule.requireToken && (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-2">
                <label className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-slate-100">
                  <Key className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                  <span>Token Rilis Pengawas (Wajib Diisi)</span>
                </label>
                <input
                  type="text"
                  autoFocus
                  maxLength={12}
                  value={enteredToken}
                  onChange={(e) => setEnteredToken(e.target.value.toUpperCase())}
                  placeholder="Masukkan token ujian dari pengawas ruang"
                  className="w-full px-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl font-mono font-bold text-sm tracking-widest uppercase text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
            )}

            {confirmError && (
              <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{confirmError}</span>
              </div>
            )}

            <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                disabled={startingExam}
                onClick={() => {
                  setConfirmSchedule(null);
                  setConfirmError(null);
                }}
                className="px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs sm:text-sm hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={startingExam}
                className="px-6 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-bold text-xs sm:text-sm shadow-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>
                  {startingExam
                    ? 'Memuat Lembar Ujian...'
                    : isResuming
                    ? 'Ya, Lanjutkan Ujian Sekarang'
                    : 'Ya, Mulai Ujian Sekarang'}
                </span>
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-6xl mx-auto">
      {/* Blue Hexagonal School Header */}
      <HexHeaderBanner compact className="p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-white text-blue-900 border-2 border-blue-200 shadow-sm flex flex-col items-center justify-center shrink-0">
              <span className="text-[8px] font-extrabold uppercase tracking-wider text-blue-700 leading-none">
                SMKN
              </span>
              <span className="text-lg font-black text-blue-950 leading-none mt-0.5">
                46
              </span>
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-widest text-blue-100 mb-0.5">
                <School className="w-3.5 h-3.5" />
                <span>CBT 46 · SMK Negeri 46 Jakarta</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white">
                {user?.fullName}
              </h1>
              <p className="text-xs text-blue-100 mt-0.5">
                Nomor Ujian / NIS: <span className="font-mono font-semibold">{user?.schoolId || '-'}</span> · Kelas:{' '}
                <span className="font-semibold">{user?.className || '-'}</span> · Jurusan:{' '}
                <span className="font-semibold">{inferMajorLabel(user?.className)}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onOpenProfile}
              className="px-3.5 py-2 rounded-xl bg-blue-900/70 hover:bg-blue-900 text-white border border-blue-600/60 font-semibold text-xs transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <UserCircle className="w-4 h-4" />
              <span>Profil</span>
            </button>
            <button
              type="button"
              onClick={loadAllData}
              className="px-3.5 py-2 rounded-xl bg-white hover:bg-blue-50 text-blue-900 font-bold text-xs transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs whitespace-nowrap"
            >
              <RefreshCw className={`w-4 h-4 ${loadingSchedules || loadingResults ? 'animate-spin' : ''}`} />
              <span>Segarkan</span>
            </button>
          </div>
        </div>
      </HexHeaderBanner>

      {/* Main Segmented Tabs: Jadwal Ujian vs Hasil Ujian */}
      <div className="bg-white dark:bg-slate-900 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-800 inline-flex gap-1.5 shadow-xs">
        <button
          type="button"
          onClick={() => setActiveTab('exams')}
          className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
            activeTab === 'exams'
              ? 'bg-blue-700 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>Jadwal Ujian</span>
          <span
            className={`px-1.5 py-0.5 rounded text-[11px] font-mono tabular-nums ${
              activeTab === 'exams'
                ? 'bg-blue-800 text-blue-100'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            {activeCount > 0 ? activeCount : schedules.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('results')}
          className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
            activeTab === 'results'
              ? 'bg-blue-700 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Award className="w-4 h-4" />
          <span>Hasil Ujian</span>
          <span
            className={`px-1.5 py-0.5 rounded text-[11px] font-mono tabular-nums ${
              activeTab === 'results'
                ? 'bg-blue-800 text-blue-100'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            {myResults.length}
          </span>
        </button>
      </div>

      {/* TAB 1: DASHBOARD SISWA (IDENTITAS, PENGUMUMAN, DAFTAR JADWAL UJIAN) */}
      {activeTab === 'exams' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          {/* Left Column: Identitas Peserta & Pengumuman Sekolah */}
          <div className="space-y-6">
            {/* Identitas Peserta */}
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-blue-800 text-white font-bold text-base flex items-center justify-center shrink-0">
                  {user?.fullName.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm leading-tight truncate">
                    {user?.fullName}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                    Identitas Peserta Ujian
                  </p>
                </div>
              </div>

              <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3 text-xs">
                <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
                  <span className="text-slate-500 dark:text-slate-400">Nama</span>
                  <span className="font-bold text-slate-900 dark:text-slate-100 text-right">{user?.fullName}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
                  <span className="text-slate-500 dark:text-slate-400">Nomor Ujian / NIS</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-slate-100">{user?.schoolId || '-'}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800/60">
                  <span className="text-slate-500 dark:text-slate-400">Kelas</span>
                  <span className="font-bold text-blue-700 dark:text-blue-400">{user?.className || '-'}</span>
                </div>
                <div className="flex justify-between gap-2 py-1">
                  <span className="text-slate-500 dark:text-slate-400 shrink-0">Jurusan</span>
                  <span className="font-medium text-slate-800 dark:text-slate-200 text-right">
                    {inferMajorLabel(user?.className)}
                  </span>
                </div>
              </div>
            </div>

            {/* Pengumuman & Informasi Sekolah */}
            <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3.5">
              <div className="flex items-center gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800">
                <div className="p-1.5 rounded-lg bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                  <Megaphone className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Informasi & Pengumuman</h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Informasi Resmi SMK Negeri 46 Jakarta</p>
                </div>
              </div>

              {loadingAnnouncements ? (
                <div className="py-4 text-center text-xs text-slate-400">Memuat pengumuman...</div>
              ) : announcements.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-2 leading-relaxed">
                  Pastikan koneksi internet stabil, jangan berpindah tab browser selama ujian berlangsung, dan tekan <strong>Mulai Ujian</strong> saat status ujian sudah <strong>Sedang Berlangsung</strong>.
                </p>
              ) : (
                <div className="space-y-3">
                  {announcements.map((ann) => (
                    <div
                      key={ann.id}
                      className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                            ann.category === 'instruksi'
                              ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300'
                              : ann.category === 'jadwal'
                              ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300'
                              : 'bg-blue-100 dark:bg-blue-900/50 text-blue-800 dark:text-blue-300'
                          }`}
                        >
                          {ann.category}
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono">
                          {new Date(ann.updatedAt).toLocaleDateString('id-ID', {
                            day: 'numeric',
                            month: 'short',
                          })}
                        </span>
                      </div>
                      <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100">{ann.title}</h4>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">{ann.content}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Daftar Jadwal Ujian */}
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    Daftar Jadwal Ujian
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Pilih mata pelajaran dan jadwal ujian yang berstatus <strong>Sedang Berlangsung</strong> untuk memulai
                  </p>
                </div>

                {subjectNames.length > 0 && (
                  <select
                    value={subjectFilter}
                    onChange={(e) => setSubjectFilter(e.target.value)}
                    aria-label="Filter mata pelajaran"
                    className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="all">Semua Mata Pelajaran ({schedules.length})</option>
                    {subjectNames.map((subj) => (
                      <option key={subj} value={subj}>
                        {subj}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="space-y-3.5">
                {loadingSchedules ? (
                  <div className="py-10 text-center text-slate-400 text-xs flex flex-col items-center justify-center gap-2">
                    <div className="w-6 h-6 border-2 border-blue-700 border-t-transparent rounded-full animate-spin" />
                    <span>Memuat daftar jadwal ujian...</span>
                  </div>
                ) : filteredSchedules.length === 0 ? (
                  <div className="py-10 px-4 text-center rounded-2xl bg-slate-50 dark:bg-slate-950 border border-dashed border-slate-300 dark:border-slate-800 space-y-3">
                    <CalendarClock className="w-10 h-10 text-blue-500 dark:text-blue-400 mx-auto" />
                    <div>
                      <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">
                        Belum Ada Jadwal Ujian
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto mt-1 leading-relaxed">
                        Saat ini belum ada jadwal ujian yang terdaftar. Tekan tombol <strong>Segarkan</strong> jika jadwal baru saja diterbitkan oleh Administrator.
                      </p>
                    </div>
                  </div>
                ) : (
                  filteredSchedules.map((sch) => {
                    const startTime = new Date(sch.startTime);
                    const endTime = new Date(sch.endTime);
                    const meta = getStatusMeta(sch);

                    return (
                      <div
                        key={sch.id}
                        className={`p-4 sm:p-5 rounded-xl border transition-all ${meta.cardCls} flex flex-col sm:flex-row sm:items-center justify-between gap-4`}
                      >
                        <div className="space-y-2 flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-blue-100 dark:bg-blue-900/60 text-blue-900 dark:text-blue-200">
                              {sch.subjectName}
                            </span>
                            <span className={`text-[11px] px-2 py-0.5 rounded-md font-bold border ${meta.badgeCls}`}>
                              {meta.status}
                            </span>
                          </div>

                          <div>
                            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 leading-snug">
                              {sch.examTitle}
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                              Sesi: {sch.sessionName}
                              {sch.teacherName ? (
                                <span className="inline-flex items-center gap-1 ml-2">
                                  · <UserIcon className="w-3 h-3 inline" /> {sch.teacherName}
                                </span>
                              ) : null}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600 dark:text-slate-400 font-mono tabular-nums pt-0.5">
                            <span className="inline-flex items-center gap-1">
                              <CalendarClock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                              {startTime.toLocaleDateString('id-ID', {
                                weekday: 'short',
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                              })}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                              {startTime.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} –{' '}
                              {endTime.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB ({sch.durationMinutes} Menit)
                            </span>
                            {typeof sch.totalQuestions === 'number' && (
                              <span className="inline-flex items-center gap-1">
                                <FileText className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                                {sch.totalQuestions} Soal
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="shrink-0">
                          {meta.canStart ? (
                            <button
                              type="button"
                              onClick={() => handleOpenConfirmation(sch)}
                              className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-bold text-xs sm:text-sm shadow-sm transition-colors flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                            >
                              <Play className="w-4 h-4 fill-current" />
                              <span>{meta.buttonLabel}</span>
                            </button>
                          ) : meta.status === 'Selesai' ? (
                            <button
                              type="button"
                              disabled
                              className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 font-semibold text-xs flex items-center justify-center gap-1.5 whitespace-nowrap cursor-not-allowed"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>{meta.buttonLabel}</span>
                            </button>
                          ) : meta.status === 'Tidak Tersedia' ? (
                            <button
                              type="button"
                              disabled
                              className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-zinc-200 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 font-semibold text-xs flex items-center justify-center gap-1.5 whitespace-nowrap cursor-not-allowed"
                            >
                              <Lock className="w-3.5 h-3.5" />
                              <span>{meta.buttonLabel}</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled
                              className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-semibold text-xs flex items-center justify-center gap-1.5 whitespace-nowrap cursor-not-allowed"
                            >
                              <Clock className="w-3.5 h-3.5" />
                              <span>{meta.buttonLabel}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: HASIL UJIAN DIPUBLIKASIKAN */}
      {activeTab === 'results' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 shadow-xs border border-slate-200 dark:border-slate-800 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300">
                <Award className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Hasil Ujian Dipublikasikan
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Daftar nilai resmi setelah ujian dikumpulkan dan dipublikasikan oleh Administrator
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={loadMyResults}
              className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-semibold flex items-center gap-1.5 self-start sm:self-auto transition cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingResults ? 'animate-spin text-blue-600' : ''}`} />
              <span>Perbarui Nilai</span>
            </button>
          </div>

          {loadingResults ? (
            <div className="py-10 text-center text-slate-400">
              <div className="w-6 h-6 border-2 border-blue-700 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
              <p className="text-xs font-medium">Memuat hasil ujian Anda...</p>
            </div>
          ) : myResults.length === 0 ? (
            <div className="p-8 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-center space-y-2.5">
              <Clock className="w-9 h-9 text-blue-400 dark:text-blue-700 mx-auto" />
              <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                Belum Ada Nilai yang Dipublikasikan
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
                Hasil nilai akan otomatis tampil di sini setelah Anda mengumpulkan ujian dan Administrator mempublikasikan hasil penilaian resmi.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {myResults.map((r) => (
                <div
                  key={r.id}
                  className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 hover:border-blue-400 dark:hover:border-blue-700 transition-all flex flex-col justify-between space-y-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-blue-100 dark:bg-blue-900/50 text-blue-800 dark:text-blue-300">
                        {r.subjectName}
                      </span>
                      {r.isPassed ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-bold bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> Lulus KKM
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-bold bg-red-100 dark:bg-red-900/50 text-red-800 dark:text-red-300">
                          <AlertCircle className="w-3.5 h-3.5 text-red-600 dark:text-red-400" /> Remedial
                        </span>
                      )}
                    </div>

                    <h4 className="font-bold text-slate-900 dark:text-slate-100 text-sm mt-2">{r.examTitle}</h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{r.sessionName}</p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <div>
                      <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">Nilai Akhir</span>
                      <div className="text-2xl font-black text-blue-800 dark:text-blue-300 font-mono mt-0.5 tabular-nums">
                        {r.finalScore}
                      </div>
                    </div>
                    <div className="text-right text-[11px] text-slate-600 dark:text-slate-400 font-medium tabular-nums">
                      <div>
                        Poin: {r.totalPointsEarned} / {r.totalPointsMax}
                      </div>
                      <div className="text-[10px] text-slate-500 mt-0.5">KKM: {r.passingScore}</div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                    <span className="text-slate-400 text-[11px]">
                      Dikumpulkan: {new Date(r.submittedAt).toLocaleDateString('id-ID')}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedResultId(r.id)}
                      className="px-3.5 py-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-semibold text-xs transition-colors cursor-pointer"
                    >
                      Lihat Rincian
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Result Detail Modal */}
      <ResultDetailModal
        isOpen={Boolean(selectedResultId)}
        resultId={selectedResultId}
        onClose={() => setSelectedResultId(null)}
        onShowToast={onShowToast}
        userRole="student"
      />
    </div>
  );
};
