import React, { useState, useEffect } from 'react';
import { 
  ExamSchedule, 
  Exam, 
  User, 
  ScheduleStatus,
  ProctorStudentStatus,
  SchoolClass 
} from '../types/index.ts';
import { schedulesApi, examsApi, usersApi, classesApi } from '../services/api.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { 
  CalendarClock, 
  Plus, 
  Search, 
  Clock, 
  CheckCircle2, 
  AlertCircle, 
  Users, 
  Key, 
  Eye, 
  Trash2, 
  Edit, 
  RefreshCw, 
  ShieldCheck, 
  Copy, 
  Check, 
  X, 
  Sparkles,
  School,
  AlertTriangle,
  Play,
  Lock
} from 'lucide-react';

const toLocalDateTimeInput = (isoOrDate: string | Date) => {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

interface ExamSchedulePageProps {
  onShowToast: (message: string, type: 'success' | 'error' | 'info') => void;
  onNavigate?: (tab: string) => void;
  embedded?: boolean;
}

export const ExamSchedulePage: React.FC<ExamSchedulePageProps> = ({
  onShowToast,
  onNavigate,
  embedded = false,
}) => {
  const { user, isAdmin, isTeacher } = useAuth();
  const [schedules, setSchedules] = useState<ExamSchedule[]>([]);
  const [readyExams, setReadyExams] = useState<Exam[]>([]);
  const [teachers, setTeachers] = useState<User[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Filters & Search
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Modals
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [proctorModalOpen, setProctorModalOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);

  // Selected Data
  const [selectedSchedule, setSelectedSchedule] = useState<ExamSchedule | null>(null);
  const [proctorData, setProctorData] = useState<{
    schedule: ExamSchedule | null;
    totalAssigned: number;
    inProgressCount: number;
    submittedCount: number;
    notStartedCount: number;
    students: ProctorStudentStatus[];
  } | null>(null);
  const [loadingProctor, setLoadingProctor] = useState(false);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  // Form State
  const [formData, setFormData] = useState<{
    examId: string;
    sessionName: string;
    targetClasses: string[];
    startTime: string;
    endTime: string;
    durationMinutes: number;
    token: string;
    requireToken: boolean;
    examPassword: string;
    status: ScheduleStatus;
  }>({
    examId: '',
    sessionName: '',
    targetClasses: ['XII RPL 1'],
    startTime: '',
    endTime: '',
    durationMinutes: 90,
    token: 'SMK46A',
    requireToken: false,
    examPassword: '',
    status: 'scheduled',
  });

  const [formErrors, setFormErrors] = useState<string[]>([]);
  const [actionLoading, setActionLoading] = useState(false);

  const availableClasses = classes.length > 0
    ? [...classes.map((c) => c.name), 'Semua']
    : [
        'XII DKV 1',
        'XII MP 1',
        'XII RPL 1',
        'XII RPL 2',
        'XII BR 1',
        'XII AKL 1',
        'Semua',
      ];

  useEffect(() => {
    loadSchedules();
    loadExams();
    loadClasses();
    if (isAdmin) loadTeachers();
  }, [statusFilter]);

  useEffect(() => {
    const t = setTimeout(() => {
      loadSchedules();
    }, 350);
    return () => clearTimeout(t);
  }, [search]);

  const loadSchedules = async () => {
    setLoading(true);
    try {
      const res = await schedulesApi.getSchedules({
        search: search.trim() || undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
      });
      if (res.success) {
        setSchedules(res.schedules);
      }
    } catch (err: any) {
      onShowToast(err.message || 'Gagal memuat jadwal sesi', 'error');
    } finally {
      setLoading(false);
    }
  };

  const loadExams = async () => {
    try {
      const res = await examsApi.getExams();
      if (res.success) {
        // Only locked or ready exams can be scheduled
        setReadyExams(res.exams);
        if (!formData.examId && res.exams.length > 0) {
          setFormData((prev) => ({
            ...prev,
            examId: res.exams[0].id,
            durationMinutes: res.exams[0].durationMinutes || 90,
          }));
        }
      }
    } catch (err) {
      console.error('Failed to load exams:', err);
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

  const loadClasses = async () => {
    try {
      const res = await classesApi.getClasses();
      if (res.success) setClasses(res.classes || []);
    } catch {
      // Fallback to default class list
    }
  };

  const handleOpenCreate = () => {
    setSelectedSchedule(null);
    const now = new Date();
    const startStr = toLocalDateTimeInput(new Date(now.getTime() + 10 * 60 * 1000));
    const endStr = toLocalDateTimeInput(new Date(now.getTime() + 130 * 60 * 1000));

    const defaultExam = readyExams[0];
    const genToken = Math.random().toString(36).substring(2, 8).toUpperCase();

    const defaultClass = classes[0]?.name || 'XII RPL 1';
    setFormData({
      examId: defaultExam ? defaultExam.id : '',
      sessionName: 'Sesi Ujian CBT - Lab Komputer 1',
      targetClasses: [defaultClass],
      startTime: startStr,
      endTime: endStr,
      durationMinutes: defaultExam ? defaultExam.durationMinutes : 90,
      token: genToken,
      requireToken: false,
      examPassword: '',
      status: 'scheduled',
    });
    setFormErrors([]);
    setScheduleModalOpen(true);
  };

  const handleOpenEdit = (sch: ExamSchedule) => {
    setSelectedSchedule(sch);
    setFormData({
      examId: sch.examId,
      sessionName: sch.sessionName,
      targetClasses: sch.targetClasses || ['XII RPL 1'],
      startTime: sch.startTime ? toLocalDateTimeInput(sch.startTime) : '',
      endTime: sch.endTime ? toLocalDateTimeInput(sch.endTime) : '',
      durationMinutes: sch.durationMinutes,
      token: sch.token,
      requireToken: sch.requireToken,
      examPassword: '',
      status: sch.status,
    });
    setFormErrors([]);
    setScheduleModalOpen(true);
  };

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErrors([]);

    if (!formData.examId) {
      setFormErrors(['Paket ujian wajib dipilih']);
      return;
    }
    if (!formData.sessionName.trim()) {
      setFormErrors(['Nama sesi ujian wajib diisi']);
      return;
    }
    if (!formData.startTime || !formData.endTime) {
      setFormErrors(['Waktu mulai dan selesai wajib ditentukan']);
      return;
    }
    if (new Date(formData.startTime) >= new Date(formData.endTime)) {
      setFormErrors(['Waktu mulai harus lebih awal daripada waktu selesai']);
      return;
    }

    setActionLoading(true);
    try {
      const payload: Partial<ExamSchedule> & { examPassword?: string } = {
        examId: formData.examId,
        sessionName: formData.sessionName,
        targetClasses: formData.targetClasses,
        startTime: new Date(formData.startTime).toISOString(),
        endTime: new Date(formData.endTime).toISOString(),
        durationMinutes: formData.durationMinutes,
        token: formData.token,
        requireToken: formData.requireToken,
        status: formData.status,
      };
      if (formData.examPassword.trim()) {
        payload.examPassword = formData.examPassword.trim();
      }
      if (selectedSchedule) {
        await schedulesApi.updateSchedule(selectedSchedule.id, payload);
        onShowToast('Jadwal sesi ujian berhasil diperbarui!', 'success');
      } else {
        await schedulesApi.createSchedule(payload);
        onShowToast('Sesi ujian baru berhasil dijadwalkan!', 'success');
      }
      setScheduleModalOpen(false);
      loadSchedules();
    } catch (err: any) {
      setFormErrors([err.message || 'Gagal menyimpan jadwal sesi']);
    } finally {
      setActionLoading(false);
    }
  };

  const handleToggleClass = (cls: string) => {
    setFormData((prev) => {
      const exists = prev.targetClasses.includes(cls);
      let updated: string[];
      if (exists) {
        updated = prev.targetClasses.filter((c) => c !== cls);
      } else {
        updated = [...prev.targetClasses, cls];
      }
      return { ...prev, targetClasses: updated.length === 0 ? ['XII RPL 1'] : updated };
    });
  };

  // Live Proctor Monitor
  const handleOpenProctoring = async (sch: ExamSchedule) => {
    setSelectedSchedule(sch);
    setProctorModalOpen(true);
    setLoadingProctor(true);
    try {
      const res = await schedulesApi.getProctoring(sch.id);
      if (res.success) {
        setProctorData(res);
      }
    } catch (err: any) {
      onShowToast(err.message || 'Gagal memuat monitoring pengawas', 'error');
    } finally {
      setLoadingProctor(false);
    }
  };

  const handleRefreshProctor = async () => {
    if (!selectedSchedule) return;
    setLoadingProctor(true);
    try {
      const res = await schedulesApi.getProctoring(selectedSchedule.id);
      if (res.success) {
        setProctorData(res);
        onShowToast('Data kehadiran dan progres peserta diperbarui', 'info');
      }
    } catch (err: any) {
      onShowToast(err.message || 'Gagal memperbarui data pengawas', 'error');
    } finally {
      setLoadingProctor(false);
    }
  };

  // Delete Schedule
  const handleOpenDelete = (sch: ExamSchedule) => {
    setSelectedSchedule(sch);
    setDeleteModalOpen(true);
  };

  const handleDeleteSchedule = async () => {
    if (!selectedSchedule) return;
    setActionLoading(true);
    try {
      await schedulesApi.deleteSchedule(selectedSchedule.id);
      onShowToast('Jadwal sesi ujian berhasil dibatalkan/diarsipkan', 'success');
      setDeleteModalOpen(false);
      loadSchedules();
    } catch (err: any) {
      onShowToast(err.message || 'Gagal membatalkan sesi', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleCopyToken = (token: string) => {
    navigator.clipboard.writeText(token);
    setCopiedToken(token);
    onShowToast(`Token "${token}" disalin ke papan klip!`, 'info');
    setTimeout(() => setCopiedToken(null), 2500);
  };

  const handleQuickToggleStatus = async (sch: ExamSchedule, nextStatus: 'active' | 'closed') => {
    setActionLoading(true);
    try {
      await schedulesApi.updateSchedule(sch.id, { status: nextStatus });
      onShowToast(
        nextStatus === 'active'
          ? `Ujian "${sch.sessionName}" resmi dibuka untuk peserta.`
          : `Ujian "${sch.sessionName}" berhasil ditutup.`,
        'success'
      );
      loadSchedules();
    } catch (err: any) {
      onShowToast(err.message || 'Gagal mengubah status sesi ujian', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const getStatusBadge = (s: ScheduleStatus) => {
    if (s === 'active') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-bold bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700">
          <span>Berlangsung (Aktif)</span>
        </span>
      );
    }
    if (s === 'scheduled') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-100 dark:bg-blue-900/40 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-700">
          <Clock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          <span>Terjadwal</span>
        </span>
      );
    }
    if (s === 'closed') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700">
          <CheckCircle2 className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
          <span>Selesai / Ditutup</span>
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
        Diarsipkan
      </span>
    );
  };

  return (
    <div className={embedded ? 'space-y-6' : 'p-4 sm:p-6 lg:p-8 space-y-6'}>
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight">
              Jadwal & Sesi Ujian
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-purple-100 dark:bg-purple-900/40 text-purple-800 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
              {schedules.length} Sesi
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Penjadwalan sesi ujian, penetapan kelas peserta, token rilis, dan monitoring CBT 46 · SMK Negeri 46 Jakarta.
          </p>
        </div>

        {isAdmin && (
          <button
            onClick={handleOpenCreate}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-semibold text-xs sm:text-sm shadow-md shadow-purple-500/20 transition-all cursor-pointer self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>Jadwalkan Sesi Ujian</span>
          </button>
        )}
      </div>

      {!isAdmin && isTeacher && (
        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2.5">
          <CalendarClock className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
          <span>
            Jadwal sesi ujian dikelola oleh Administrator. Anda dapat melihat jadwal ujian Anda, menyalin token rilis, dan memantau progres peserta melalui tombol <strong>Monitor</strong>.
          </span>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
            <Search className="w-4 h-4" />
          </div>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari sesi, paket ujian, pengawas, atau token..."
            className="w-full pl-10 pr-4 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">Semua Status Sesi</option>
            <option value="active">Sedang Berlangsung (Aktif)</option>
            <option value="scheduled">Terjadwal</option>
            <option value="closed">Selesai / Ditutup</option>
          </select>

          <button
            onClick={loadSchedules}
            className="p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            title="Segarkan data jadwal"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Schedules Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-900 dark:bg-slate-950 border-b border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-200">
                <th className="py-3.5 px-4 sm:px-6">Sesi Ujian & Paket Soal</th>
                <th className="py-3.5 px-4">Waktu Pelaksanaan</th>
                <th className="py-3.5 px-4 text-center">Durasi</th>
                <th className="py-3.5 px-4 text-center">Token Rilis</th>
                <th className="py-3.5 px-4">Kelas Sasaran</th>
                <th className="py-3.5 px-4 text-center">Status</th>
                <th className="py-3.5 px-4 text-right">Aksi & Monitor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs sm:text-sm">
              {loading ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <div className="w-6 h-6 border-2 border-purple-600 border-t-transparent rounded-full animate-spin" />
                      <span>Memuat jadwal sesi ujian...</span>
                    </div>
                  </td>
                </tr>
              ) : schedules.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center">
                    <div className="max-w-xs mx-auto text-center space-y-2">
                      <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mx-auto">
                        <CalendarClock className="w-6 h-6" />
                      </div>
                      <p className="text-sm font-bold text-slate-700 dark:text-slate-200">Belum ada sesi ujian terjadwal</p>
                      <p className="text-xs text-slate-400">
                        {isAdmin
                          ? 'Klik tombol "Jadwalkan Sesi Ujian" untuk membuka sesi pengerjaan CBT.'
                          : 'Belum ada jadwal sesi ujian yang ditetapkan Administrator untuk paket ujian Anda.'}
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                schedules.map((sch) => {
                  const startTime = new Date(sch.startTime);
                  const endTime = new Date(sch.endTime);

                  return (
                    <tr key={sch.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/50 transition-colors">
                      {/* Session Name & Exam Title */}
                      <td className="py-3.5 px-4 sm:px-6">
                        <div className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                          {sch.sessionName}
                        </div>
                        <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 font-medium flex items-center gap-1.5">
                          <span className="text-purple-700 dark:text-purple-400 font-semibold">{sch.subjectName}</span>
                          <span>•</span>
                          <span className="text-slate-500 dark:text-slate-400 line-clamp-1">{sch.examTitle}</span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-1 flex items-center gap-2">
                          <span>Pengawas: <strong className="text-slate-600 dark:text-slate-300 font-medium">{sch.proctorName}</strong></span>
                        </div>
                      </td>

                      {/* Time Window */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-semibold text-slate-800 dark:text-slate-200 text-xs">
                          {startTime.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
                          {startTime.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} - {endTime.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB
                        </div>
                      </td>

                      {/* Duration */}
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        <span className="font-bold font-mono text-slate-800 dark:text-slate-200 text-xs bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">
                          {sch.durationMinutes} mnt
                        </span>
                      </td>

                      {/* Token */}
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        <button
                          onClick={() => handleCopyToken(sch.token)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-mono font-bold text-xs tracking-wider border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
                          title="Klik untuk menyalin token ujian"
                        >
                          <Key className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                          <span>{sch.token}</span>
                          {copiedToken === sch.token ? (
                            <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Copy className="w-3 h-3 text-slate-400" />
                          )}
                        </button>
                        {sch.requireToken && (
                          <div className="text-[9px] text-amber-600 dark:text-amber-400 font-bold uppercase mt-0.5">Wajib Token</div>
                        )}
                      </td>

                      {/* Target Classes */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex flex-wrap gap-1 max-w-xs">
                          {sch.targetClasses.map((cls, i) => (
                            <span key={i} className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-purple-50 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 border border-purple-100 dark:border-purple-800">
                              {cls}
                            </span>
                          ))}
                        </div>
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-4 text-center whitespace-nowrap">
                        {getStatusBadge(sch.status)}
                      </td>

                      {/* Actions & Live Monitor */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          {/* Live Proctoring Monitor Button */}
                          <button
                            onClick={() => handleOpenProctoring(sch)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-50 dark:bg-purple-900/30 hover:bg-purple-100 dark:hover:bg-purple-900/50 text-purple-700 dark:text-purple-300 font-bold text-xs border border-purple-200 dark:border-purple-800 transition-colors cursor-pointer"
                            title="Buka panel monitoring kehadiran dan progres pengerjaan siswa"
                          >
                            <ShieldCheck className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                            <span>Monitor</span>
                          </button>

                          {isAdmin && (
                            <>
                              {sch.status === 'scheduled' && (
                                <button
                                  type="button"
                                  disabled={actionLoading}
                                  onClick={() => handleQuickToggleStatus(sch, 'active')}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition-colors cursor-pointer disabled:opacity-50"
                                  title="Aktifkan dan buka ujian untuk peserta"
                                >
                                  <Play className="w-3.5 h-3.5 fill-current" />
                                  <span>Buka Ujian</span>
                                </button>
                              )}

                              {sch.status === 'active' && (
                                <button
                                  type="button"
                                  disabled={actionLoading}
                                  onClick={() => handleQuickToggleStatus(sch, 'closed')}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-700 hover:bg-slate-800 text-white font-bold text-xs transition-colors cursor-pointer disabled:opacity-50"
                                  title="Tutup sesi ujian"
                                >
                                  <Lock className="w-3.5 h-3.5" />
                                  <span>Tutup Ujian</span>
                                </button>
                              )}

                              <button
                                onClick={() => handleOpenEdit(sch)}
                                className="p-1.5 rounded-lg text-slate-600 dark:text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-900/30 transition-colors"
                                title="Edit Jadwal Sesi"
                              >
                                <Edit className="w-4 h-4" />
                              </button>

                              <button
                                onClick={() => handleOpenDelete(sch)}
                                className="p-1.5 rounded-lg text-slate-600 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 transition-colors"
                                title="Batalkan / Hapus Sesi"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ================= MODAL CREATE / EDIT SCHEDULE ================= */}
      {isAdmin && scheduleModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-2xl w-full max-h-[92vh] flex flex-col shadow-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-900 dark:bg-slate-950 text-white">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-purple-600 text-white">
                  <CalendarClock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">
                    {selectedSchedule ? 'Edit Jadwal Sesi Ujian' : 'Jadwalkan Sesi Ujian Baru'}
                  </h3>
                  <p className="text-xs text-slate-300">
                    CBT 46 · SMK Negeri 46 Jakarta
                  </p>
                </div>
              </div>
              <button
                onClick={() => setScheduleModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formErrors.length > 0 && (
              <div className="mx-6 mt-4 p-3 rounded-xl bg-red-50 dark:bg-red-900/30 border border-red-200 dark:border-red-800 text-red-800 dark:text-red-300 text-xs space-y-1">
                {formErrors.map((err, i) => (
                  <div key={i} className="flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0" />
                    <span>{err}</span>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleSaveSchedule} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
              {/* Exam Selection */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Pilih Paket Ujian CBT <span className="text-red-500">*</span>
                </label>
                <select
                  value={formData.examId}
                  onChange={(e) => {
                    const ex = readyExams.find((x) => x.id === e.target.value);
                    setFormData((prev) => ({
                      ...prev,
                      examId: e.target.value,
                      durationMinutes: ex ? ex.durationMinutes : prev.durationMinutes,
                    }));
                  }}
                  required
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500"
                >
                  {readyExams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      [{ex.subjectName}] {ex.title} ({ex.questionIds.length} Soal • {ex.durationMinutes} mnt)
                    </option>
                  ))}
                </select>
              </div>

              {/* Session Name */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Nama Sesi Ujian <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.sessionName}
                  onChange={(e) => setFormData({ ...formData, sessionName: e.target.value })}
                  placeholder="Contoh: Sesi 1 - Pagi (Ruang Lab Komputer 1)"
                  required
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* Target Classes */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Kelas / Rombel Peserta yang Diizinkan <span className="text-red-500">*</span>
                </label>
                <div className="flex flex-wrap gap-2 p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl">
                  {availableClasses.map((cls) => {
                    const isSelected = formData.targetClasses.includes(cls);
                    return (
                      <button
                        key={cls}
                        type="button"
                        onClick={() => handleToggleClass(cls)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-purple-600 text-white shadow-xs'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                        }`}
                      >
                        {cls}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Start & End Times */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Waktu Mulai Sesi <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="datetime-local"
                    value={formData.startTime}
                    onChange={(e) => setFormData({ ...formData, startTime: e.target.value })}
                    required
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Waktu Selesai / Tutup Sesi <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="datetime-local"
                    value={formData.endTime}
                    onChange={(e) => setFormData({ ...formData, endTime: e.target.value })}
                    required
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Duration & Token */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Durasi Pengerjaan (Menit)
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={300}
                    value={formData.durationMinutes}
                    onChange={(e) => setFormData({ ...formData, durationMinutes: parseInt(e.target.value, 10) || 90 })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Token Rilis Sesi
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      maxLength={8}
                      value={formData.token}
                      onChange={(e) => setFormData({ ...formData, token: e.target.value.toUpperCase() })}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold tracking-wider text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, token: Math.random().toString(36).substring(2, 8).toUpperCase() })}
                      className="px-2 py-2 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold"
                      title="Acak token baru"
                    >
                      Acak
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Wajib Masukkan Token?
                  </label>
                  <select
                    value={formData.requireToken ? 'yes' : 'no'}
                    onChange={(e) => setFormData({ ...formData, requireToken: e.target.value === 'yes' })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="no">Tidak (Langsung Buka)</option>
                    <option value="yes">Ya (Siswa Wajib Input Token)</option>
                  </select>
                </div>
              </div>

              {/* Status & Password Ujian */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Status Sesi
                  </label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value as ScheduleStatus })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-purple-600"
                  >
                    <option value="scheduled">Terjadwal (Menunggu Jam Mulai)</option>
                    <option value="active">Langsung Buka (Aktif Sekarang)</option>
                    <option value="closed">Ditutup / Selesai</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Password Ujian (Login NIS Siswa)
                  </label>
                  <input
                    type="text"
                    disabled={Boolean(
                      selectedSchedule &&
                      (selectedSchedule.status === 'active' ||
                        selectedSchedule.status === 'closed' ||
                        new Date(selectedSchedule.startTime).getTime() <= Date.now())
                    )}
                    value={formData.examPassword}
                    onChange={(e) => setFormData({ ...formData, examPassword: e.target.value })}
                    placeholder={
                      selectedSchedule?.hasExamPassword
                        ? 'Sudah diatur (kosongkan jika tetap)'
                        : 'Opsional (ikut password paket ujian)'
                    }
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-mono font-bold text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-purple-600 disabled:opacity-60"
                  />
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setScheduleModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold transition-colors"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-md shadow-purple-500/20 transition-all disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
                >
                  {actionLoading ? 'Menyimpan...' : selectedSchedule ? 'Perbarui Sesi' : 'Terbitkan Sesi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL LIVE PROCTORING MONITOR ================= */}
      {proctorModalOpen && selectedSchedule && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            {/* Proctor Header */}
            <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-900 dark:bg-slate-950 text-white">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-indigo-600 text-white">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold">
                      Live Proctoring: {selectedSchedule.sessionName}
                    </h3>
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                      Live
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Paket: {selectedSchedule.examTitle} · Token: <strong className="font-mono text-amber-300">{selectedSchedule.token}</strong>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={handleRefreshProctor}
                  className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
                  title="Segarkan data peserta"
                >
                  <RefreshCw className={`w-4 h-4 ${loadingProctor ? 'animate-spin' : ''}`} />
                </button>
                <button
                  onClick={() => setProctorModalOpen(false)}
                  className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Quick Metrics Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-xs">
              <div className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400 font-semibold">Total Peserta Terdaftar</span>
                <p className="text-lg font-black text-slate-900 dark:text-slate-100 mt-0.5">{proctorData?.totalAssigned || 0}</p>
              </div>
              <div className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/30 dark:bg-emerald-900/20">
                <span className="text-emerald-700 dark:text-emerald-300 font-semibold flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  Sedang Mengerjakan
                </span>
                <p className="text-lg font-black text-emerald-800 dark:text-emerald-200 mt-0.5">{proctorData?.inProgressCount || 0}</p>
              </div>
              <div className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-blue-200 dark:border-blue-800/60 bg-blue-50/30 dark:bg-blue-900/20">
                <span className="text-blue-700 dark:text-blue-300 font-semibold">Selesai Dikumpulkan</span>
                <p className="text-lg font-black text-blue-800 dark:text-blue-200 mt-0.5">{proctorData?.submittedCount || 0}</p>
              </div>
              <div className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400 font-semibold">Belum Memulai</span>
                <p className="text-lg font-black text-slate-600 dark:text-slate-300 mt-0.5">{proctorData?.notStartedCount || 0}</p>
              </div>
            </div>

            {/* Students Table */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-3">Nama Siswa & NIS</th>
                    <th className="py-2.5 px-3">Kelas</th>
                    <th className="py-2.5 px-3 text-center">Status</th>
                    <th className="py-2.5 px-3 text-center">Jawaban Terisi</th>
                    <th className="py-2.5 px-3 text-center">Ragu-Ragu</th>
                    <th className="py-2.5 px-3 text-center">Pelanggaran (Tab Switch)</th>
                    <th className="py-2.5 px-3 text-right">Skor / Nilai</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {loadingProctor ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400">
                        Memuat status live peserta...
                      </td>
                    </tr>
                  ) : !proctorData || proctorData.students.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400">
                        Tidak ada siswa terdaftar pada sesi ini.
                      </td>
                    </tr>
                  ) : (
                    proctorData.students.map((st) => (
                      <tr key={st.studentId} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                        <td className="py-3 px-3">
                          <div className="font-bold text-slate-900 dark:text-slate-100">{st.studentName}</div>
                          <div className="text-[10px] text-slate-400 font-mono">NIS: {st.schoolId}</div>
                        </td>
                        <td className="py-3 px-3 text-slate-600 dark:text-slate-300 font-medium">
                          {st.studentClass}
                        </td>
                        <td className="py-3 px-3 text-center">
                          {st.status === 'in_progress' && (
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700">
                              Mengerjakan
                            </span>
                          )}
                          {st.status === 'submitted' && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 dark:bg-blue-900/40 text-blue-800 dark:text-blue-300 border border-blue-300 dark:border-blue-700">
                              Selesai (Manual)
                            </span>
                          )}
                          {st.status === 'timed_out' && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 dark:bg-purple-900/40 text-purple-800 dark:text-purple-300">
                              Selesai (Waktu Habis)
                            </span>
                          )}
                          {st.status === 'not_started' && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                              Belum Masuk
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-center font-mono font-bold text-slate-800 dark:text-slate-200">
                          {st.answeredCount} / {st.totalQuestions}
                        </td>
                        <td className="py-3 px-3 text-center font-mono text-amber-700 dark:text-amber-400 font-bold">
                          {st.doubtfulCount > 0 ? (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300">
                              {st.doubtfulCount}
                            </span>
                          ) : (
                            '0'
                          )}
                        </td>
                        <td className="py-3 px-3 text-center">
                          {st.violationsCount > 0 ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-100 dark:bg-red-900/40 text-red-800 dark:text-red-300 border border-red-300 dark:border-red-700">
                              <AlertTriangle className="w-3 h-3 text-red-600 dark:text-red-400" />
                              {st.violationsCount}x Pindah Tab
                            </span>
                          ) : (
                            <span className="text-slate-400 font-mono">0</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-bold">
                          {st.score !== null && st.score !== undefined ? (
                            <span className={`text-xs ${st.percentage && st.percentage >= 75 ? 'text-emerald-700 dark:text-emerald-400' : 'text-slate-800 dark:text-slate-200'}`}>
                              {st.score} ({st.percentage}%)
                            </span>
                          ) : (
                            <span className="text-slate-400 font-normal">-</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="p-4 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex justify-between items-center text-xs text-slate-500 dark:text-slate-400">
              <span>Data pengawas tersinkronisasi otomatis dengan server CBT SMKN 46</span>
              <button
                onClick={() => setProctorModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-800 text-white font-semibold hover:bg-slate-800 dark:hover:bg-slate-700"
              >
                Tutup Monitor
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= MODAL DELETE / CANCEL SCHEDULE ================= */}
      {isAdmin && deleteModalOpen && selectedSchedule && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-red-100 dark:bg-red-900/40 text-red-600 dark:text-red-400 flex items-center justify-center">
              <AlertCircle className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Batalkan Sesi Ujian?</h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                Apakah Anda yakin ingin membatalkan sesi <strong>"{selectedSchedule.sessionName}"</strong>? Sesi akan diarsipkan untuk mempertahankan riwayat pengerjaan siswa.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                onClick={() => setDeleteModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Kembali
              </button>
              <button
                onClick={handleDeleteSchedule}
                disabled={actionLoading}
                className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700 disabled:opacity-50"
              >
                {actionLoading ? 'Membatalkan...' : 'Ya, Batalkan Sesi'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
