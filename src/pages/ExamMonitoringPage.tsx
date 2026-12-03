import React, { useState, useEffect } from 'react';
import {
  Activity,
  Clock,
  CheckCircle2,
  RefreshCw,
  ChevronRight,
  RotateCcw
} from 'lucide-react';
import { ExamSchedule, ExamMonitoringData, ProctorStudentStatus } from '../types/index.ts';
import { schedulesApi, monitoringApi } from '../services/api.ts';
import { useAuth } from '../context/AuthContext.tsx';

interface ExamMonitoringPageProps {
  onShowToast: (message: string, type: 'success' | 'error' | 'info') => void;
  userRole?: string;
  onNavigate?: (tab: string) => void;
  embedded?: boolean;
}

export const ExamMonitoringPage: React.FC<ExamMonitoringPageProps> = ({
  onShowToast,
  userRole,
  onNavigate,
  embedded = false,
}) => {
  const { isAdmin } = useAuth();
  const canAllowRetake = userRole ? userRole === 'admin' : isAdmin;

  const [schedules, setSchedules] = useState<ExamSchedule[]>([]);
  const [selectedScheduleId, setSelectedScheduleId] = useState<string>('');
  const [monitoringData, setMonitoringData] = useState<ExamMonitoringData | null>(null);
  const [loading, setLoading] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [lastRefreshed, setLastRefreshed] = useState<Date>(new Date());

  // Admin retake confirmation modal
  const [retakeTarget, setRetakeTarget] = useState<ProctorStudentStatus | null>(null);
  const [retakeLoading, setRetakeLoading] = useState(false);

  useEffect(() => {
    fetchSchedules();
  }, []);

  useEffect(() => {
    if (selectedScheduleId) {
      fetchMonitoring(selectedScheduleId);
    }
  }, [selectedScheduleId]);

  useEffect(() => {
    if (!autoRefresh || !selectedScheduleId) return;

    const interval = setInterval(() => {
      fetchMonitoring(selectedScheduleId, true);
    }, 5000);

    return () => clearInterval(interval);
  }, [autoRefresh, selectedScheduleId]);

  const fetchSchedules = async () => {
    try {
      const data = await schedulesApi.getSchedules();
      if (data.success) {
        const list: ExamSchedule[] = data.schedules || [];
        setSchedules(list);
        if (list.length > 0 && !selectedScheduleId) {
          const active = list.find((s) => s.status === 'active') || list[0];
          setSelectedScheduleId(active.id);
        }
      }
    } catch {
      // ignore
    }
  };

  const fetchMonitoring = async (scheduleId: string, isSilent = false) => {
    if (!isSilent) setLoading(true);
    try {
      const data = await monitoringApi.getMonitoring(scheduleId);
      if (data.success) {
        setMonitoringData(data.monitoring);
        setLastRefreshed(new Date());
      } else if (!isSilent) {
        onShowToast(data.message || 'Gagal memuat data monitoring', 'error');
      }
    } catch (err: any) {
      if (!isSilent) onShowToast(err.message || 'Gagal menghubungi server monitoring', 'error');
    } finally {
      if (!isSilent) setLoading(false);
    }
  };

  const handleConfirmRetake = async () => {
    if (!selectedScheduleId || !retakeTarget) return;
    setRetakeLoading(true);
    try {
      const res = await monitoringApi.allowRetake(selectedScheduleId, retakeTarget.studentId);
      if (res.success) {
        onShowToast(res.message || 'Izin ujian ulang berhasil diberikan.', 'success');
        setRetakeTarget(null);
        fetchMonitoring(selectedScheduleId);
      }
    } catch (err: any) {
      onShowToast(err.message || 'Gagal memberikan izin ujian ulang', 'error');
    } finally {
      setRetakeLoading(false);
    }
  };

  const getSubmissionStatusLabel = (status: ProctorStudentStatus['status']) => {
    if (status === 'submitted') return 'Dikumpulkan';
    if (status === 'timed_out' || status === 'force_submitted') return 'Otomatis (Waktu Habis)';
    if (status === 'in_progress') return 'Sedang Berlangsung';
    return 'Belum Mengumpulkan';
  };

  return (
    <div className={embedded ? 'space-y-5' : 'p-6 max-w-7xl mx-auto space-y-6'}>
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        {!embedded && (
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">Monitoring Sesi Ujian</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Pantau kehadiran, status pengerjaan, dan status pengumpulan siswa pada sesi ujian.
            </p>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedScheduleId}
            onChange={(e) => setSelectedScheduleId(e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold text-slate-800 dark:text-slate-100 text-xs focus:ring-2 focus:ring-purple-600 max-w-xs"
          >
            {schedules.map((s) => (
              <option key={s.id} value={s.id}>
                [{s.status.toUpperCase()}] {s.sessionName} ({s.examTitle})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setAutoRefresh(!autoRefresh)}
            className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
              autoRefresh
                ? 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                autoRefresh ? 'bg-emerald-600 dark:bg-emerald-400' : 'bg-slate-400'
              }`}
            />
            {autoRefresh ? 'Auto Sync (5d)' : 'Auto Sync Mati'}
          </button>

          <button
            type="button"
            onClick={() => selectedScheduleId && fetchMonitoring(selectedScheduleId)}
            className="p-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition cursor-pointer"
            title="Muat Ulang Sekarang"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-purple-600 dark:text-purple-400' : ''}`} />
          </button>
        </div>
      </div>

      {monitoringData ? (
        <>
          <div className="p-4 rounded-2xl bg-slate-900 dark:bg-slate-950 border border-slate-800 text-white flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-purple-600 text-white uppercase">
                  {monitoringData.status}
                </span>
                <h2 className="font-bold text-sm text-white">{monitoringData.sessionName}</h2>
              </div>
              <p className="text-slate-300 font-medium">
                {monitoringData.examTitle} · <span className="text-purple-300">{monitoringData.subjectName}</span>
              </p>
              <div className="text-[11px] text-slate-400 pt-0.5">
                Pengawas: <strong className="text-slate-200">{monitoringData.proctorName}</strong> · Durasi:{' '}
                <strong className="text-slate-200">{monitoringData.durationMinutes} Menit</strong>
              </div>
            </div>

            <div className="text-[11px] text-slate-400 md:text-right">
              <div>Pembaruan Terakhir</div>
              <div className="font-mono text-purple-300 text-xs font-semibold tabular-nums">
                {lastRefreshed.toLocaleTimeString('id-ID')}
              </div>
            </div>
          </div>

          {/* 5 Focused Summary Counters */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Total Peserta</span>
              <div className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono mt-1 tabular-nums">
                {monitoringData.totalParticipants}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Belum Mulai</span>
              <div className="text-2xl font-bold text-slate-600 dark:text-slate-300 font-mono mt-1 tabular-nums">
                {monitoringData.notStartedCount}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/60">
              <span className="text-[11px] font-medium text-amber-800 dark:text-amber-300">Mengerjakan</span>
              <div className="text-2xl font-bold text-amber-900 dark:text-amber-200 font-mono mt-1 tabular-nums">
                {monitoringData.inProgressCount}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800/60">
              <span className="text-[11px] font-medium text-emerald-800 dark:text-emerald-300">Selesai</span>
              <div className="text-2xl font-bold text-emerald-900 dark:text-emerald-200 font-mono mt-1 tabular-nums">
                {monitoringData.submittedCount}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/60">
              <span className="text-[11px] font-medium text-red-800 dark:text-red-300">Waktu Habis</span>
              <div className="text-2xl font-bold text-red-900 dark:text-red-200 font-mono mt-1 tabular-nums">
                {monitoringData.timedOutCount}
              </div>
            </div>
          </div>

          {/* Simplified Monitoring Table */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden text-xs">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100">Daftar Peserta Sesi</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">Status pengerjaan dan pengumpulan ujian siswa</p>
              </div>
              {onNavigate && !embedded && (
                <button
                  type="button"
                  onClick={() => onNavigate('results')}
                  className="text-xs font-semibold text-purple-700 dark:text-purple-400 hover:text-purple-800 dark:hover:text-purple-300 flex items-center gap-1 cursor-pointer"
                >
                  Rekap Hasil <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-900 dark:bg-slate-950 text-slate-200 uppercase tracking-wider text-[10px] font-bold">
                    <th className="py-3 px-4 w-12 text-center">No</th>
                    <th className="py-3 px-4">Nama Siswa</th>
                    <th className="py-3 px-4">Kelas</th>
                    <th className="py-3 px-4">Status Ujian</th>
                    <th className="py-3 px-4">Waktu Mulai</th>
                    <th className="py-3 px-4">Status Pengumpulan</th>
                    {canAllowRetake && <th className="py-3 px-4 text-right">Tindakan Admin</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {monitoringData.participants.length === 0 ? (
                    <tr>
                      <td colSpan={canAllowRetake ? 7 : 6} className="py-10 text-center text-slate-400">
                        Belum ada peserta yang terdaftar pada sesi ini.
                      </td>
                    </tr>
                  ) : (
                    monitoringData.participants.map((p, idx) => {
                      const canReset = p.status === 'submitted' || p.status === 'timed_out' || p.status === 'force_submitted';
                      return (
                        <tr key={p.studentId} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                          <td className="py-3.5 px-4 text-center font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                            {idx + 1}
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="font-bold text-slate-900 dark:text-slate-100">{p.studentName}</div>
                            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">NIS: {p.schoolId || '-'}</div>
                          </td>

                          <td className="py-3.5 px-4">
                            <span className="font-semibold text-slate-700 dark:text-slate-300">{p.studentClass}</span>
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap">
                            {p.status === 'not_started' && (
                              <span className="inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                Belum Mulai
                              </span>
                            )}
                            {p.status === 'in_progress' && (
                              <span className="inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-bold bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                                Mengerjakan
                              </span>
                            )}
                            {p.status === 'submitted' && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                Selesai
                              </span>
                            )}
                            {(p.status === 'timed_out' || p.status === 'force_submitted') && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold bg-red-100 dark:bg-red-900/40 text-red-800 dark:text-red-300 border border-red-200 dark:border-red-800">
                                <Clock className="w-3.5 h-3.5 text-red-600 dark:text-red-400" />
                                Waktu Habis
                              </span>
                            )}
                          </td>

                          <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 font-mono text-[11px] whitespace-nowrap tabular-nums">
                            {p.startedAt
                              ? new Date(p.startedAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) + ' WIB'
                              : '-'}
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span className="font-medium text-slate-700 dark:text-slate-200">
                              {getSubmissionStatusLabel(p.status)}
                            </span>
                            {p.submittedAt && (
                              <span className="ml-1.5 font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                                ({new Date(p.submittedAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB)
                              </span>
                            )}
                          </td>

                          {canAllowRetake && (
                            <td className="py-3.5 px-4 text-right whitespace-nowrap">
                              {canReset ? (
                                <button
                                  type="button"
                                  onClick={() => setRetakeTarget(p)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-50 dark:bg-purple-900/30 hover:bg-purple-100 dark:hover:bg-purple-900/50 text-purple-800 dark:text-purple-300 border border-purple-200 dark:border-purple-800 font-semibold text-[11px] transition-colors cursor-pointer"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span>Izinkan Ujian Ulang</span>
                                </button>
                              ) : (
                                <span className="text-slate-400 text-[11px]">-</span>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <div className="py-16 text-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
          <Activity className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
          <h3 className="font-bold text-base text-slate-800 dark:text-slate-100">Pilih Jadwal Sesi Ujian</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Pilih sesi ujian pada menu di atas untuk melihat status peserta.
          </p>
        </div>
      )}

      {/* Admin Retake Confirmation Modal */}
      {retakeTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="w-11 h-11 rounded-xl bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 flex items-center justify-center">
              <RotateCcw className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Izinkan Ujian Ulang?</h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                Anda akan memberikan izin ujian ulang kepada <strong>{retakeTarget.studentName}</strong> ({retakeTarget.studentClass}).
                Status pengerjaan sebelumnya pada sesi ini akan direset agar siswa dapat masuk ujian kembali.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setRetakeTarget(null)}
                disabled={retakeLoading}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmRetake}
                disabled={retakeLoading}
                className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                {retakeLoading ? 'Memproses...' : 'Ya, Izinkan Ujian Ulang'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

