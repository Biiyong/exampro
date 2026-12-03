import React, { useState, useEffect, useRef } from 'react';
import { BackupMetadata } from '../types/index.ts';
import { adminBackupApi } from '../services/api.ts';
import {
  Database,
  Download,
  Upload,
  RotateCcw,
  RefreshCw,
  ShieldCheck,
  AlertTriangle,
  HardDrive,
  Terminal,
  X
} from 'lucide-react';

interface DatabaseBackupPageProps {
  onShowToast: (message: string, type: 'success' | 'error' | 'info') => void;
}

const formatBytes = (bytes: number): string => {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

export const DatabaseBackupPage: React.FC<DatabaseBackupPageProps> = ({ onShowToast }) => {
  const [backups, setBackups] = useState<BackupMetadata[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [restoring, setRestoring] = useState(false);

  // Restore confirmation modal state (from server file or uploaded file)
  const [restoreConfirm, setRestoreConfirm] = useState<{
    mode: 'filename' | 'upload';
    label: string;
    filename?: string;
    fileBase64?: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    fetchBackups();
  }, []);

  const fetchBackups = async () => {
    setLoading(true);
    try {
      const res = await adminBackupApi.listBackups();
      if (res.success) {
        setBackups(res.backups || []);
      }
    } catch (err: any) {
      onShowToast(err.message || 'Gagal memuat daftar cadangan database', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateBackup = async () => {
    setCreating(true);
    try {
      const res = await adminBackupApi.createBackup('manual');
      if (res.success) {
        onShowToast(res.message || 'Cadangan database berhasil dibuat', 'success');
        await fetchBackups();
      }
    } catch (err: any) {
      onShowToast(err.message || 'Gagal membuat backup database', 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleDownload = async (filename: string) => {
    try {
      const blob = await adminBackupApi.downloadBackupBlob(filename);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      onShowToast(`Mengunduh ${filename}`, 'info');
    } catch (err: any) {
      onShowToast(err.message || 'Gagal mengunduh file backup', 'error');
    }
  };

  const handleSelectUploadFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.json') && !lower.endsWith('.db')) {
      onShowToast('Harap pilih file cadangan berekstensi .json atau .db', 'error');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        onShowToast('Gagal membaca file cadangan', 'error');
        return;
      }
      setRestoreConfirm({
        mode: 'upload',
        label: `${file.name} (${formatBytes(file.size)})`,
        fileBase64: result,
      });
    };
    reader.onerror = () => {
      onShowToast('Terjadi kesalahan saat membaca file', 'error');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleExecuteRestore = async () => {
    if (!restoreConfirm) return;
    setRestoring(true);
    try {
      const res =
        restoreConfirm.mode === 'filename' && restoreConfirm.filename
          ? await adminBackupApi.restoreFromFilename(restoreConfirm.filename)
          : await adminBackupApi.restoreFromFileBase64(restoreConfirm.fileBase64 || '');

      if (res.success) {
        onShowToast(
          `Database berhasil dipulihkan! Backup pengaman otomatis: ${res.safetyBackup}`,
          'success'
        );
        setRestoreConfirm(null);
        await fetchBackups();
      }
    } catch (err: any) {
      onShowToast(err.message || 'Gagal memulihkan database', 'error');
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight">
              Backup & Restore Database
            </h1>
            <span className="px-2.5 py-0.5 rounded-md text-xs font-bold bg-purple-100 dark:bg-purple-900/40 text-purple-800 dark:text-purple-300 border border-purple-200 dark:border-purple-800 font-mono">
              Snapshot JSON
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Cadangkan seluruh data ujian secara langsung tanpa menghentikan ujian berjalan, atau pulihkan dari arsip cadangan terverifikasi.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.db"
            onChange={handleSelectUploadFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 font-semibold text-xs sm:text-sm transition-colors cursor-pointer"
          >
            <Upload className="w-4 h-4 text-purple-600 dark:text-purple-400" />
            <span>Unggah & Restore (.json)</span>
          </button>

          <button
            type="button"
            onClick={handleCreateBackup}
            disabled={creating}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-semibold text-xs sm:text-sm shadow-sm transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Database className="w-4 h-4" />
            <span>{creating ? 'Membuat Backup...' : 'Buat Backup Sekarang'}</span>
          </button>
        </div>
      </div>

      {/* Info & Integrity Banner */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-slate-900 dark:bg-slate-800 text-purple-300 shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="text-xs space-y-1">
            <h2 className="font-bold text-slate-900 dark:text-slate-100">Verifikasi Integritas & Safety Snapshot</h2>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              Setiap proses restore memvalidasi struktur tabel inti CBT 46 serta otomatis menyimpan backup pengaman (<span className="font-mono">pre_restore</span>) sebelum data dipulihkan.
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-purple-50 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 shrink-0">
            <Terminal className="w-5 h-5" />
          </div>
          <div className="text-xs space-y-1">
            <h2 className="font-bold text-slate-900 dark:text-slate-100">Portabilitas Data Lintas Lingkungan</h2>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              Arsip cadangan berbentuk JSON terstruktur sehingga mudah diunduh, disimpan offline, atau dipulihkan kembali kapan saja.
            </p>
          </div>
        </div>
      </div>

      {/* Backups Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-purple-600 dark:text-purple-400" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">Daftar Arsip Cadangan Server</h2>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">({backups.length} file)</span>
          </div>

          <button
            type="button"
            onClick={fetchBackups}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            title="Muat ulang daftar backup"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-purple-600' : ''}`} />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-slate-900 dark:bg-slate-950 text-slate-200 text-[11px] font-bold uppercase tracking-wider">
                <th className="py-3.5 px-4 sm:px-6">Nama File Backup</th>
                <th className="py-3.5 px-4">Waktu Dibuat</th>
                <th className="py-3.5 px-4 text-right">Ukuran File</th>
                <th className="py-3.5 px-4 sm:px-6 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={4} className="py-12 text-center text-slate-400 text-xs">
                    Memuat arsip cadangan database...
                  </td>
                </tr>
              ) : backups.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-12 text-center text-slate-400 text-xs">
                    Belum ada file cadangan tersimpan. Klik "Buat Backup Sekarang" untuk membuat cadangan perdana.
                  </td>
                </tr>
              ) : (
                backups.map((bk) => (
                  <tr key={bk.filename} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors">
                    <td className="py-3.5 px-4 sm:px-6">
                      <div className="font-mono font-semibold text-slate-900 dark:text-slate-100 text-xs">{bk.filename}</div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                      {new Date(bk.createdAt).toLocaleString('id-ID', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-700 dark:text-slate-200 text-xs tabular-nums">
                      {formatBytes(bk.sizeBytes)}
                    </td>
                    <td className="py-3.5 px-4 sm:px-6 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleDownload(bk.filename)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold text-xs transition-colors cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5 text-slate-600 dark:text-slate-300" />
                          <span>Unduh</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setRestoreConfirm({
                              mode: 'filename',
                              label: bk.filename,
                              filename: bk.filename,
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-900/40 hover:bg-amber-100 dark:hover:bg-amber-900/60 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-300 font-semibold text-xs transition-colors cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                          <span>Restore</span>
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

      {/* Restore Confirmation Modal */}
      {restoreConfirm && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Konfirmasi Restore Database</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">CBT 46 · SMK Negeri 46 Jakarta</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRestoreConfirm(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="text-xs text-slate-700 dark:text-slate-300 space-y-2.5 leading-relaxed">
              <p>
                Anda akan memulihkan seluruh data aplikasi (akun, kelas, bank soal, paket ujian, jadwal, dan nilai) dari sumber:
              </p>
              <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono font-bold text-slate-900 dark:text-slate-100 break-all">
                {restoreConfirm.label}
              </div>
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200">
                Sistem otomatis membuat cadangan pengaman (<strong>pre_restore</strong>) dari kondisi database saat ini sebelum proses restore dijalankan.
              </div>
            </div>

            <div className="pt-2 flex justify-end gap-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setRestoreConfirm(null)}
                disabled={restoring}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleExecuteRestore}
                disabled={restoring}
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                {restoring ? 'Memverifikasi & Memulihkan...' : 'Ya, Pulihkan Database'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
