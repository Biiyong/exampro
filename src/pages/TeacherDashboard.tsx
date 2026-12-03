import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext.tsx';
import { statsApi } from '../services/api.ts';
import { DashboardStats } from '../types/index.ts';
import {
  BookOpen,
  CalendarClock,
  Plus,
  School,
  ArrowRight,
  KeyRound,
  Activity,
  Award,
  CheckCircle2,
  ClipboardCheck
} from 'lucide-react';

interface TeacherDashboardProps {
  onOpenProfile: () => void;
  onShowToast: (message: string, type: 'success' | 'error' | 'info') => void;
  onNavigate?: (tab: string) => void;
}

export const TeacherDashboard: React.FC<TeacherDashboardProps> = ({
  onOpenProfile,
  onNavigate
}) => {
  const { user } = useAuth();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadStats = async () => {
      try {
        const res = await statsApi.getStats();
        if (res.success) {
          setStats(res.stats);
        }
      } catch (err) {
        console.error('Failed to load teacher stats:', err);
      } finally {
        setLoading(false);
      }
    };
    loadStats();
  }, []);

  const myQuestionsCount = stats?.myQuestionsCount ?? stats?.totalQuestions ?? 0;
  const myExamsCount = stats?.myExamsCount ?? stats?.totalExams ?? 0;
  const teacherExams = stats?.teacherExams || [];
  const totalResults = stats?.totalResults ?? 0;
  const publishedResultsCount = stats?.publishedResultsCount ?? 0;
  const averageScore = stats?.averageScore;

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="bg-slate-900 rounded-2xl p-6 sm:p-7 text-white border border-slate-800">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-purple-300 mb-1.5">
              <School className="w-3.5 h-3.5" />
              <span>CBT 46 · SMK Negeri 46 Jakarta</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight">
              {user?.fullName}
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 mt-1">
              NIP: <span className="font-mono">{user?.schoolId || '-'}</span> · Kelola Bank Soal, Ujian, dan Hasil Penilaian Otomatis
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            {onNavigate && (
              <>
                <button
                  onClick={() => onNavigate('exams')}
                  className="px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-semibold text-xs sm:text-sm transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>Kelola Ujian & Soal</span>
                </button>
                <button
                  onClick={() => onNavigate('results')}
                  className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-semibold text-xs sm:text-sm transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Award className="w-4 h-4 text-purple-700" />
                  <span>Hasil & Nilai</span>
                </button>
              </>
            )}
            <button
              onClick={onOpenProfile}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-semibold text-xs sm:text-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              Profil
            </button>
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between space-y-4">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Bank Soal Saya
              </p>
              {loading ? (
                <div className="h-8 w-14 bg-slate-200 dark:bg-slate-800 rounded animate-pulse mt-1.5" />
              ) : (
                <h2 className="text-3xl font-black text-slate-900 dark:text-slate-100 mt-1.5 tabular-nums">
                  {myQuestionsCount}
                </h2>
              )}
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Butir soal aktif milik Anda</p>
            </div>
            <div className="w-11 h-11 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
          </div>

          {onNavigate && (
            <button
              onClick={() => onNavigate('exams')}
              className="w-full py-2 px-3.5 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-purple-700 text-white text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer"
            >
              <span>Buka Bank Soal</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between space-y-4">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Ujian Milik Sendiri
              </p>
              {loading ? (
                <div className="h-8 w-14 bg-slate-200 dark:bg-slate-800 rounded animate-pulse mt-1.5" />
              ) : (
                <h2 className="text-3xl font-black text-slate-900 dark:text-slate-100 mt-1.5 tabular-nums">
                  {myExamsCount}
                </h2>
              )}
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {stats?.activeSchedules ?? 0} Aktif · {stats?.upcomingExams ?? 0} Mendatang
              </p>
            </div>
            <div className="w-11 h-11 rounded-xl bg-slate-900 dark:bg-slate-800 text-purple-300 flex items-center justify-center shrink-0">
              <CalendarClock className="w-5 h-5" />
            </div>
          </div>

          {onNavigate && (
            <button
              onClick={() => onNavigate('exams')}
              className="w-full py-2 px-3.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer"
            >
              <span>Kelola Ujian</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between space-y-4">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Peserta Mengerjakan
              </p>
              {loading ? (
                <div className="h-8 w-14 bg-slate-200 dark:bg-slate-800 rounded animate-pulse mt-1.5" />
              ) : (
                <h2 className="text-3xl font-black text-emerald-700 dark:text-emerald-400 mt-1.5 tabular-nums">
                  {stats?.inProgressParticipants ?? 0}
                </h2>
              )}
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Aktif pada sesi ujian Anda</p>
            </div>
            <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <Activity className="w-5 h-5" />
            </div>
          </div>

          {onNavigate && (
            <button
              onClick={() => onNavigate('exams')}
              className="w-full py-2 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer"
            >
              <span>Lihat Jadwal & Pantau</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between space-y-4">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Hasil Terkumpul
              </p>
              {loading ? (
                <div className="h-8 w-14 bg-slate-200 dark:bg-slate-800 rounded animate-pulse mt-1.5" />
              ) : (
                <h2 className="text-3xl font-black text-slate-900 dark:text-slate-100 mt-1.5 tabular-nums">
                  {totalResults}
                </h2>
              )}
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {publishedResultsCount} Dipublikasikan
              </p>
            </div>
            <div className="w-11 h-11 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 flex items-center justify-center shrink-0">
              <ClipboardCheck className="w-5 h-5" />
            </div>
          </div>

          {onNavigate && (
            <button
              onClick={() => onNavigate('results')}
              className="w-full py-2 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer"
            >
              <span>Buka Hasil & Analisis</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Daftar Ujian Milik Sendiri & Ringkasan Penilaian Otomatis */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100">Daftar Ujian Milik Sendiri</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">Paket ujian yang Anda kelola</p>
            </div>
            {onNavigate && (
              <button
                onClick={() => onNavigate('exams')}
                className="text-xs font-semibold text-purple-700 dark:text-purple-400 hover:text-purple-800 cursor-pointer"
              >
                Kelola Semua
              </button>
            )}
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {loading ? (
              <div className="p-6 text-center text-slate-400">Memuat daftar ujian...</div>
            ) : teacherExams.length === 0 ? (
              <div className="p-6 text-center text-slate-400">
                Belum ada ujian. Klik "Kelola Ujian & Soal" untuk membuat ujian baru.
              </div>
            ) : (
              teacherExams.map((ex) => (
                <div key={ex.id} className="p-4 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 dark:text-slate-100 truncate">{ex.title}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {ex.subjectName} · {ex.totalQuestions} Soal · {ex.durationMinutes} Menit
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {ex.hasExamPassword && (
                      <span
                        title="Password Ujian telah diatur"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 text-[10px] font-semibold"
                      >
                        <KeyRound className="w-3 h-3" /> Password
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold text-[11px] uppercase">
                      {ex.status === 'locked' ? 'Siap / Terkunci' : ex.status}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden flex flex-col justify-between">
          <div>
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100">Ringkasan Penilaian Otomatis</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Evaluasi otomatis PG, PG Kompleks, Benar/Salah, dan Isian Singkat
                </p>
              </div>
              {onNavigate && (
                <button
                  onClick={() => onNavigate('results')}
                  className="text-xs font-semibold text-purple-700 dark:text-purple-400 hover:text-purple-800 cursor-pointer"
                >
                  Lihat Nilai
                </button>
              )}
            </div>

            <div className="p-5 grid grid-cols-3 gap-3">
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Total Hasil</span>
                <p className="text-xl font-black text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                  {loading ? '—' : totalResults}
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Dipublikasikan</span>
                <p className="text-xl font-black text-emerald-700 dark:text-emerald-400 mt-1 tabular-nums">
                  {loading ? '—' : publishedResultsCount}
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Rata-rata Nilai</span>
                <p className="text-xl font-black text-purple-700 dark:text-purple-300 mt-1 tabular-nums">
                  {loading ? '—' : averageScore !== null && averageScore !== undefined ? averageScore : '-'}
                </p>
              </div>
            </div>
          </div>

          <div className="px-5 py-4 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>Seluruh jawaban dinilai otomatis; publikasi nilai dikelola Administrator.</span>
            </div>
            {onNavigate && (
              <button
                onClick={() => onNavigate('results')}
                className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold shrink-0 cursor-pointer"
              >
                Analisis Soal
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
