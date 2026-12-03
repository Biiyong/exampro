import React, { useState, useEffect } from 'react';
import { SystemSettings, SchoolAnnouncement } from '../types/index.ts';
import {
  systemSettingsApi,
  announcementsApi,
} from '../services/api.ts';
import {
  Settings,
  Save,
  School,
  ShieldAlert,
  CheckCircle2,
  RotateCcw,
  Megaphone,
  Plus,
  Edit,
  Trash2,
  X,
} from 'lucide-react';

interface SystemSettingsPageProps {
  onShowToast: (message: string, type: 'success' | 'error' | 'info') => void;
}

export const SystemSettingsPage: React.FC<SystemSettingsPageProps> = ({ onShowToast }) => {
  const [settings, setSettings] = useState<SystemSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [schoolName, setSchoolName] = useState('SMK Negeri 46 Jakarta');
  const [npsn, setNpsn] = useState('20103786');
  const [city, setCity] = useState('Kota Jakarta Timur');
  const [academicYear, setAcademicYear] = useState('2025/2026');
  const [semester, setSemester] = useState<'Ganjil' | 'Genap'>('Genap');
  const [defaultPassingScore, setDefaultPassingScore] = useState<number>(75);
  const [maxTabSwitchViolations, setMaxTabSwitchViolations] = useState<number>(5);
  const [allowStudentScorePreview, setAllowStudentScorePreview] = useState<boolean>(false);

  // Announcements management state
  const [announcements, setAnnouncements] = useState<SchoolAnnouncement[]>([]);
  const [loadingAnnouncements, setLoadingAnnouncements] = useState(false);
  const [annModalOpen, setAnnModalOpen] = useState(false);
  const [editingAnn, setEditingAnn] = useState<SchoolAnnouncement | null>(null);
  const [savingAnn, setSavingAnn] = useState(false);
  const [annForm, setAnnForm] = useState<{
    title: string;
    content: string;
    category: 'pengumuman' | 'instruksi' | 'jadwal';
    targetAudience: 'all' | 'student' | 'teacher';
    isActive: boolean;
  }>({
    title: '',
    content: '',
    category: 'pengumuman',
    targetAudience: 'all',
    isActive: true,
  });

  useEffect(() => {
    loadSettings();
    loadAnnouncements();
  }, []);

  const loadSettings = async () => {
    setLoading(true);
    try {
      const res = await systemSettingsApi.getSettings();
      if (res.success && res.settings) {
        const s = res.settings;
        setSettings(s);
        setSchoolName(s.schoolName);
        setNpsn(s.npsn);
        setCity(s.city);
        setAcademicYear(s.academicYear);
        setSemester(s.semester);
        setDefaultPassingScore(s.defaultPassingScore);
        setMaxTabSwitchViolations(s.maxTabSwitchViolations);
        setAllowStudentScorePreview(s.allowStudentScorePreview);
      }
    } catch (err: any) {
      onShowToast(err.message || 'Gagal memuat pengaturan sistem', 'error');
    } finally {
      setLoading(false);
    }
  };

  const loadAnnouncements = async () => {
    setLoadingAnnouncements(true);
    try {
      const res = await announcementsApi.getAnnouncements();
      if (res.success) {
        setAnnouncements(res.announcements || []);
      }
    } catch (err: any) {
      onShowToast(err.message || 'Gagal memuat pengumuman sekolah', 'error');
    } finally {
      setLoadingAnnouncements(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await systemSettingsApi.updateSettings({
        schoolName,
        npsn,
        city,
        academicYear,
        semester,
        defaultPassingScore: Number(defaultPassingScore),
        maxTabSwitchViolations: Number(maxTabSwitchViolations),
        allowStudentScorePreview,
      });
      setSettings(res.settings);
      onShowToast(res.message || 'Pengaturan sistem berhasil disimpan', 'success');
    } catch (err: any) {
      onShowToast(err.message || 'Gagal menyimpan pengaturan sistem', 'error');
    } finally {
      setSaving(false);
    }
  };

  const openAddAnnouncement = () => {
    setEditingAnn(null);
    setAnnForm({
      title: '',
      content: '',
      category: 'pengumuman',
      targetAudience: 'all',
      isActive: true,
    });
    setAnnModalOpen(true);
  };

  const openEditAnnouncement = (ann: SchoolAnnouncement) => {
    setEditingAnn(ann);
    setAnnForm({
      title: ann.title,
      content: ann.content,
      category: ann.category,
      targetAudience: ann.targetAudience,
      isActive: ann.isActive,
    });
    setAnnModalOpen(true);
  };

  const handleSaveAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAnn(true);
    try {
      if (editingAnn) {
        const res = await announcementsApi.updateAnnouncement(editingAnn.id, annForm);
        if (res.success) {
          onShowToast('Pengumuman berhasil diperbarui', 'success');
          setAnnModalOpen(false);
          loadAnnouncements();
        }
      } else {
        const res = await announcementsApi.createAnnouncement(annForm);
        if (res.success) {
          onShowToast('Pengumuman sekolah berhasil ditambahkan', 'success');
          setAnnModalOpen(false);
          loadAnnouncements();
        }
      }
    } catch (err: any) {
      onShowToast(err.message || 'Gagal menyimpan pengumuman', 'error');
    } finally {
      setSavingAnn(false);
    }
  };

  const handleToggleAnnouncement = async (ann: SchoolAnnouncement) => {
    try {
      const res = await announcementsApi.updateAnnouncement(ann.id, { isActive: !ann.isActive });
      if (res.success) {
        onShowToast(
          res.announcement.isActive ? 'Pengumuman diaktifkan di dashboard' : 'Pengumuman dinonaktifkan',
          'info'
        );
        loadAnnouncements();
      }
    } catch (err: any) {
      onShowToast(err.message || 'Gagal memperbarui status pengumuman', 'error');
    }
  };

  const handleDeleteAnnouncement = async (id: string) => {
    try {
      const res = await announcementsApi.deleteAnnouncement(id);
      if (res.success) {
        onShowToast(res.message || 'Pengumuman dihapus', 'success');
        loadAnnouncements();
      }
    } catch (err: any) {
      onShowToast(err.message || 'Gagal menghapus pengumuman', 'error');
    }
  };

  if (loading) {
    return (
      <div className="p-6 max-w-4xl mx-auto space-y-4">
        <div className="h-24 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
        <div className="h-72 rounded-2xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-4xl mx-auto space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2.5">
            <Settings className="w-6 h-6 text-blue-700 dark:text-blue-400" />
            <span>Pengaturan Sistem & Pengumuman CBT 46</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Konfigurasi identitas sekolah, kebijakan ujian, dan panel pengumuman untuk siswa dan guru.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            loadSettings();
            loadAnnouncements();
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer self-start sm:self-auto"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Muat Ulang
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Identitas Sekolah */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <School className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Identitas Satuan Pendidikan
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Nama Sekolah
              </label>
              <input
                type="text"
                value={schoolName}
                onChange={(e) => setSchoolName(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                NPSN Sekolah
              </label>
              <input
                type="text"
                value={npsn}
                onChange={(e) => setNpsn(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Wilayah / Kota Administrasi
              </label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                required
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Tahun Ajaran
                </label>
                <input
                  type="text"
                  value={academicYear}
                  onChange={(e) => setAcademicYear(e.target.value)}
                  placeholder="2025/2026"
                  required
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Semester
                </label>
                <select
                  value={semester}
                  onChange={(e) => setSemester(e.target.value as 'Ganjil' | 'Genap')}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="Ganjil">Ganjil</option>
                  <option value="Genap">Genap</option>
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Kebijakan Ujian & Keamanan */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <ShieldAlert className="w-4 h-4 text-blue-700 dark:text-blue-400" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Kebijakan Standar Ujian & Pengawasan
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                KKM Default Sekolah (0 - 100)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={defaultPassingScore}
                onChange={(e) => setDefaultPassingScore(Number(e.target.value))}
                required
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Nilai ketuntasan minimal standar saat pembuatan paket ujian baru.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Batas Peringatan Perpindahan Tab (1 - 20)
              </label>
              <input
                type="number"
                min={1}
                max={20}
                value={maxTabSwitchViolations}
                onChange={(e) => setMaxTabSwitchViolations(Number(e.target.value))}
                required
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono tabular-nums text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Ambang batas pelanggaran berpindah tab yang ditandai pada monitoring pengawas.
              </p>
            </div>
          </div>

          <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 cursor-pointer">
            <input
              type="checkbox"
              checked={allowStudentScorePreview}
              onChange={(e) => setAllowStudentScorePreview(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
            />
            <div>
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                Izinkan Pratinjau Nilai Otomatis Setelah Ujian Selesai
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Jika dinonaktifkan, siswa hanya dapat melihat nilai setelah hasil resmi dipublikasikan oleh Guru atau Administrator.
              </p>
            </div>
          </label>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>
              Terakhir diperbarui:{' '}
              {settings?.updatedAt ? new Date(settings.updatedAt).toLocaleString('id-ID') : '-'}
            </span>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs sm:text-sm font-bold transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
          </button>
        </div>
      </form>

      {/* Pengumuman & Panel Informasi Siswa */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <Megaphone className="w-4 h-4 text-blue-700 dark:text-blue-400" />
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Pengumuman & Panel Informasi Siswa
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Pengumuman aktif otomatis muncul pada Portal Dashboard Siswa dan Guru.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={openAddAnnouncement}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold transition-colors cursor-pointer self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah Pengumuman</span>
          </button>
        </div>

        {loadingAnnouncements ? (
          <div className="py-6 text-center text-xs text-slate-400">Memuat pengumuman...</div>
        ) : announcements.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
            Belum ada pengumuman sekolah yang dibuat.
          </p>
        ) : (
          <div className="space-y-3">
            {announcements.map((ann) => (
              <div
                key={ann.id}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
              >
                <div className="space-y-1.5 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-blue-100 dark:bg-blue-900/50 text-blue-800 dark:text-blue-300">
                      {ann.category}
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                      Target: {ann.targetAudience === 'all' ? 'Semua' : ann.targetAudience === 'student' ? 'Siswa' : 'Guru'}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        ann.isActive
                          ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300'
                          : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
                      }`}
                    >
                      {ann.isActive ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </div>
                  <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100">{ann.title}</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{ann.content}</p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggleAnnouncement(ann)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {ann.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditAnnouncement(ann)}
                    title="Edit Pengumuman"
                    className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:text-blue-700 hover:bg-blue-50 dark:hover:bg-blue-900/30 cursor-pointer"
                  >
                    <Edit className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteAnnouncement(ann.id)}
                    title="Hapus Pengumuman"
                    className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal Add / Edit Announcement */}
      {annModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300">
                  <Megaphone className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {editingAnn ? 'Edit Pengumuman' : 'Tambah Pengumuman'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setAnnModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAnnouncement} className="mt-4 space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Judul Pengumuman <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={annForm.title}
                  onChange={(e) => setAnnForm({ ...annForm, title: e.target.value })}
                  placeholder="Contoh: Tata Tertib Ujian Akhir Semester"
                  className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-blue-600 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Kategori</label>
                  <select
                    value={annForm.category}
                    onChange={(e) => setAnnForm({ ...annForm, category: e.target.value as any })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-blue-600 outline-none"
                  >
                    <option value="pengumuman">Pengumuman</option>
                    <option value="instruksi">Instruksi</option>
                    <option value="jadwal">Jadwal</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">Target</label>
                  <select
                    value={annForm.targetAudience}
                    onChange={(e) => setAnnForm({ ...annForm, targetAudience: e.target.value as any })}
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-blue-600 outline-none"
                  >
                    <option value="all">Semua Pengguna</option>
                    <option value="student">Khusus Siswa</option>
                    <option value="teacher">Khusus Guru</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Isi Pengumuman <span className="text-red-500">*</span>
                </label>
                <textarea
                  rows={4}
                  required
                  value={annForm.content}
                  onChange={(e) => setAnnForm({ ...annForm, content: e.target.value })}
                  placeholder="Tulis informasi penting atau instruksi ujian..."
                  className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-blue-600 outline-none"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={annForm.isActive}
                  onChange={(e) => setAnnForm({ ...annForm, isActive: e.target.checked })}
                  className="rounded text-blue-700 focus:ring-blue-600"
                />
                <span>Tampilkan di Dashboard Siswa / Guru</span>
              </label>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setAnnModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingAnn}
                  className="px-5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                >
                  {savingAnn ? 'Menyimpan...' : 'Simpan Pengumuman'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
