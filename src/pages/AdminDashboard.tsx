import React, { useState, useEffect } from 'react';
import { DashboardStats } from '../types/index.ts';
import { statsApi } from '../services/api.ts';
import {
  Users,
  GraduationCap,
  BookOpen,
  CalendarClock,
  Building2,
  Clock,
  Award,
  Activity,
  ArrowUpRight,
  Database,
  Sliders,
  CheckCircle2,
  BarChart3,
} from 'lucide-react';

interface AdminDashboardProps {
  onNavigate: (tab: string) => void;
  onOpenAddUser: () => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ onNavigate }) => {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    fetchStats();
  }, []);

  const fetchStats = async () => {
    try {
      const res = await statsApi.getStats();
      if (res.success) {
        setStats(res.stats);
      }
    } catch (err) {
      console.error('Failed to fetch admin stats:', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Header Banner */}
      <div className="bg-slate-900 dark:bg-slate-900/90 rounded-2xl p-6 sm:p-8 text-white border border-slate-800">
        <div className="max-w-2xl">
          <div className="text-xs font-bold uppercase tracking-widest text-purple-300 mb-2">
            CBT 46 · Computer Based Test · SMK Negeri 46 Jakarta
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            Dashboard Administrator
          </h1>
          <p className="text-sm text-slate-300 mt-2 leading-relaxed">
            Kelola akun guru dan siswa, rombongan belajar, bank soal, paket ujian, jadwal pelaksanaan, serta pantau hasil ujian seluruh siswa.
          </p>

          <div className="mt-5 flex flex-wrap gap-2.5">
            <button
              onClick={() => onNavigate('users')}
              className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-semibold text-xs sm:text-sm transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Users className="w-4 h-4" />
              <span>Kelola Pengguna</span>
            </button>
            <button
              onClick={() => onNavigate('classes')}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 font-semibold text-xs sm:text-sm transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Building2 className="w-4 h-4 text-purple-400" />
              <span>Kelola Kelas</span>
            </button>
            <button
              onClick={() => onNavigate('schedules')}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 font-semibold text-xs sm:text-sm transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Clock className="w-4 h-4 text-purple-400" />
              <span>Jadwal Ujian</span>
            </button>
            <button
              onClick={() => onNavigate('settings')}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 font-semibold text-xs sm:text-sm transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Sliders className="w-4 h-4 text-purple-400" />
              <span>Pengaturan Sistem</span>
            </button>
          </div>
        </div>
      </div>

      {/* 4 Core KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('users')}
          className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between text-left hover:border-purple-400 transition-colors cursor-pointer"
        >
          <div>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Total Siswa</p>
            {loading ? (
              <div className="h-8 w-16 bg-slate-200 dark:bg-slate-800 rounded animate-pulse mt-1.5" />
            ) : (
              <h3 className="text-3xl font-black text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                {stats?.totalStudents ?? 0}
              </h3>
            )}
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Peserta ujian terdaftar</p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 flex items-center justify-center shrink-0">
            <GraduationCap className="w-6 h-6" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('users')}
          className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between text-left hover:border-purple-400 transition-colors cursor-pointer"
        >
          <div>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Total Guru</p>
            {loading ? (
              <div className="h-8 w-16 bg-slate-200 dark:bg-slate-800 rounded animate-pulse mt-1.5" />
            ) : (
              <h3 className="text-3xl font-black text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                {stats?.totalTeachers ?? 0}
              </h3>
            )}
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Pengampu mata pelajaran</p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-slate-900 dark:bg-slate-800 text-purple-300 flex items-center justify-center shrink-0">
            <Users className="w-6 h-6" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('exams')}
          className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between text-left hover:border-purple-400 transition-colors cursor-pointer"
        >
          <div>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Total Ujian</p>
            {loading ? (
              <div className="h-8 w-16 bg-slate-200 dark:bg-slate-800 rounded animate-pulse mt-1.5" />
            ) : (
              <h3 className="text-3xl font-black text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                {stats?.totalExams ?? 0}
              </h3>
            )}
            <p className="mt-1 text-xs text-purple-700 dark:text-purple-400 font-medium tabular-nums">
              {stats?.activeSchedules ?? 0} Sesi aktif
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 flex items-center justify-center shrink-0">
            <CalendarClock className="w-6 h-6" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('questions')}
          className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex items-center justify-between text-left hover:border-purple-400 transition-colors cursor-pointer"
        >
          <div>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Total Soal</p>
            {loading ? (
              <div className="h-8 w-16 bg-slate-200 dark:bg-slate-800 rounded animate-pulse mt-1.5" />
            ) : (
              <h3 className="text-3xl font-black text-slate-900 dark:text-slate-100 mt-1 tabular-nums">
                {stats?.totalQuestions ?? 0}
              </h3>
            )}
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Butir soal tersimpan</p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-slate-900 dark:bg-slate-800 text-purple-300 flex items-center justify-center shrink-0">
            <BookOpen className="w-6 h-6" />
          </div>
        </button>
      </div>

      {/* Execution & Session Status Summary Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('monitoring')}
          className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex items-center justify-between text-left hover:border-purple-400 transition-colors cursor-pointer"
        >
          <div>
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Ujian Aktif</span>
            <div className="text-2xl font-black text-emerald-700 dark:text-emerald-400 font-mono tabular-nums mt-0.5">
              {loading ? '-' : stats?.activeSchedules ?? 0}
            </div>
          </div>
          <Activity className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('schedules')}
          className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex items-center justify-between text-left hover:border-purple-400 transition-colors cursor-pointer"
        >
          <div>
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Ujian Mendatang</span>
            <div className="text-2xl font-black text-blue-700 dark:text-blue-400 font-mono tabular-nums mt-0.5">
              {loading ? '-' : stats?.upcomingExams ?? 0}
            </div>
          </div>
          <Clock className="w-5 h-5 text-blue-600 dark:text-blue-400" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('results')}
          className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex items-center justify-between text-left hover:border-purple-400 transition-colors cursor-pointer"
        >
          <div>
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Ujian Selesai</span>
            <div className="text-2xl font-black text-slate-900 dark:text-slate-100 font-mono tabular-nums mt-0.5">
              {loading ? '-' : stats?.completedExams ?? 0}
            </div>
          </div>
          <CheckCircle2 className="w-5 h-5 text-slate-500 dark:text-slate-400" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('monitoring')}
          className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex items-center justify-between text-left hover:border-purple-400 transition-colors cursor-pointer"
        >
          <div>
            <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Peserta Mengerjakan</span>
            <div className="text-2xl font-black text-purple-700 dark:text-purple-400 font-mono tabular-nums mt-0.5">
              {loading ? '-' : stats?.inProgressParticipants ?? 0}
            </div>
          </div>
          <Users className="w-5 h-5 text-purple-600 dark:text-purple-400" />
        </button>
      </div>

      {/* Quick Modules & Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Quick Navigation */}
        <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-6 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Akses Cepat Modul</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">Manajemen sekolah, soal, ujian, jadwal, dan hasil nilai</p>
            </div>
            <span className="text-xs font-semibold text-purple-700 dark:text-purple-400 tabular-nums">
              {stats?.totalClasses ?? 0} Kelas Aktif
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {[
              { id: 'users', title: 'Akun Guru & Siswa', desc: 'Tambah, ubah, impor CSV & kelola akun', icon: Users },
              { id: 'classes', title: 'Kelola Kelas', desc: 'Atur rombel, jurusan, dan wali kelas', icon: Building2 },
              { id: 'questions', title: 'Bank Soal', desc: 'Kelola 4 tipe soal otomatis & media gambar', icon: BookOpen },
              { id: 'exams', title: 'Paket Ujian', desc: 'Susun ujian dan kunci soal ujian', icon: CalendarClock },
              { id: 'schedules', title: 'Jadwal Ujian', desc: 'Atur jadwal sesi dan token peserta', icon: Clock },
              { id: 'results', title: 'Hasil & Nilai', desc: 'Pantau nilai dan publikasi hasil siswa', icon: Award },
              { id: 'settings', title: 'Pengaturan Sistem', desc: 'Identitas sekolah, tahun ajaran & KKM', icon: Sliders },
              { id: 'backup', title: 'Backup & Restore', desc: 'Cadangkan & pulihkan arsip data CBT 46', icon: Database },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => onNavigate(item.id)}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 hover:bg-purple-50/50 dark:hover:bg-purple-950/30 hover:border-purple-300 dark:hover:border-purple-700 text-left transition-all group cursor-pointer"
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="p-2 rounded-lg bg-slate-900 dark:bg-slate-800 text-purple-300 group-hover:bg-purple-600 group-hover:text-white transition-colors">
                      <Icon className="w-4 h-4" />
                    </div>
                    <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-purple-600 dark:group-hover:text-purple-400" />
                  </div>
                  <div className="text-xs font-bold text-slate-900 dark:text-slate-100">{item.title}</div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">{item.desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Recent Activity */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">Aktivitas Terkini</h2>
              </div>
              <button
                onClick={() => onNavigate('audit')}
                className="text-xs font-semibold text-purple-700 dark:text-purple-400 hover:text-purple-800 cursor-pointer"
              >
                Lihat Semua
              </button>
            </div>

            <div className="mt-3 space-y-2.5">
              {stats?.recentAuditLogs && stats.recentAuditLogs.length > 0 ? (
                stats.recentAuditLogs.slice(0, 5).map((log) => (
                  <div key={log.id} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-100 dark:border-slate-700 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-800 dark:text-slate-200 font-mono text-[11px]">@{log.username}</span>
                      <span className="text-[10px] text-slate-400 font-mono tabular-nums">
                        {new Date(log.createdAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300 text-[11px] truncate">{log.details}</p>
                  </div>
                ))
              ) : (
                <p className="text-xs text-slate-400 py-6 text-center">Belum ada aktivitas tercatat</p>
              )}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-center text-[11px] text-slate-400">
            CBT 46 · SMK Negeri 46 Jakarta
          </div>
        </div>
      </div>

      {/* 7-Day Daily Activity Chart */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-purple-600 dark:text-purple-400" />
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Grafik Aktivitas Harian (7 Hari Terakhir)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tren pengumpulan ujian selesai dan aktivitas login pengguna CBT 46
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 text-[11px] font-semibold">
            <span className="inline-flex items-center gap-1.5 text-purple-700 dark:text-purple-300">
              <span className="w-2.5 h-2.5 rounded-xs bg-purple-600 inline-block" />
              Ujian Dikumpulkan
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <span className="w-2.5 h-2.5 rounded-xs bg-slate-800 dark:bg-slate-400 inline-block" />
              Login Pengguna
            </span>
          </div>
        </div>

        {loading ? (
          <div className="h-44 bg-slate-100 dark:bg-slate-800/50 rounded-xl animate-pulse" />
        ) : stats?.activityChart && stats.activityChart.length > 0 ? (
          (() => {
            const maxVal = Math.max(1, ...stats.activityChart.flatMap((d) => [d.submissions, d.logins]));
            return (
              <div className="grid grid-cols-7 gap-2 sm:gap-4 pt-2 items-end h-48">
                {stats.activityChart.map((day) => {
                  const subPct = Math.round((day.submissions / maxVal) * 100);
                  const loginPct = Math.round((day.logins / maxVal) * 100);
                  return (
                    <div key={day.date} className="flex flex-col items-center h-full justify-end gap-2">
                      <div className="w-full flex items-end justify-center gap-1.5 flex-1 px-1">
                        <div className="flex flex-col items-center justify-end h-full w-4 sm:w-5">
                          <span className="text-[10px] font-mono font-bold text-purple-700 dark:text-purple-400 mb-1 tabular-nums">
                            {day.submissions}
                          </span>
                          <div
                            className="w-full rounded-t-md bg-purple-600 transition-all"
                            style={{ height: `${Math.max(day.submissions > 0 ? 10 : 3, subPct)}%` }}
                          />
                        </div>
                        <div className="flex flex-col items-center justify-end h-full w-4 sm:w-5">
                          <span className="text-[10px] font-mono font-bold text-slate-600 dark:text-slate-300 mb-1 tabular-nums">
                            {day.logins}
                          </span>
                          <div
                            className="w-full rounded-t-md bg-slate-800 dark:bg-slate-400 transition-all"
                            style={{ height: `${Math.max(day.logins > 0 ? 10 : 3, loginPct)}%` }}
                          />
                        </div>
                      </div>
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 text-center whitespace-nowrap">
                        {day.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            );
          })()
        ) : (
          <p className="text-xs text-slate-400 py-8 text-center">Belum ada data aktivitas harian</p>
        )}
      </div>
    </div>
  );
};
