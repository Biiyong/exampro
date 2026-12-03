import React, { useState, useEffect, useRef } from 'react';
import { User, UserRole, UserStatus, SchoolClass } from '../types/index.ts';
import { usersApi, classesApi } from '../services/api.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { parseCsvRecords } from '../utils/csvParser.ts';
import {
  Users,
  UserPlus,
  Search,
  Edit,
  KeyRound,
  Trash2,
  Shield,
  BookOpen,
  GraduationCap,
  RefreshCw,
  AlertTriangle,
  Copy,
  Check,
  X,
  Upload,
  Download,
  FileSpreadsheet
} from 'lucide-react';

interface UserManagementPageProps {
  onShowToast: (message: string, type: 'success' | 'error' | 'info') => void;
}

const OFFICIAL_MAJORS = ['DKV', 'MP', 'RPL', 'BR', 'AKL'] as const;

export const UserManagementPage: React.FC<UserManagementPageProps> = ({ onShowToast }) => {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [total, setTotal] = useState<number>(0);
  const [page, setPage] = useState<number>(1);
  const [limit] = useState<number>(8);

  // Filters & Search
  const [search, setSearch] = useState<string>('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [classFilter, setClassFilter] = useState<string>('all');
  const [majorFilter, setMajorFilter] = useState<string>('all');

  // Modals
  const [addModalOpen, setAddModalOpen] = useState<boolean>(false);
  const [editModalOpen, setEditModalOpen] = useState<boolean>(false);
  const [resetModalOpen, setResetModalOpen] = useState<boolean>(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState<boolean>(false);
  const [importModalOpen, setImportModalOpen] = useState<boolean>(false);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);

  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [formData, setFormData] = useState({
    username: '',
    email: '',
    fullName: '',
    role: 'student' as UserRole,
    status: 'active' as UserStatus,
    schoolId: '',
    className: 'XII RPL 1',
    password: '',
  });

  const [editFormData, setEditFormData] = useState({
    fullName: '',
    email: '',
    role: 'student' as UserRole,
    status: 'active' as UserStatus,
    schoolId: '',
    className: 'XII RPL 1',
  });

  const [resetPasswordVal, setResetPasswordVal] = useState<string>('');
  const [copiedPassword, setCopiedPassword] = useState<boolean>(false);
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [exporting, setExporting] = useState<boolean>(false);

  // CSV Import state
  const [importRows, setImportRows] = useState<any[]>([]);
  const [importFileName, setImportFileName] = useState('');
  const [importResult, setImportResult] = useState<{
    createdCount: number;
    skippedCount: number;
    errors: string[];
  } | null>(null);
  const csvInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    classesApi.getClasses().then((res) => {
      if (res.success) setClasses(res.classes || []);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    fetchUsers();
  }, [page, roleFilter, statusFilter, classFilter, majorFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      fetchUsers();
    }, 350);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const res = await usersApi.getUsers({
        search: search.trim() || undefined,
        role: roleFilter !== 'all' ? roleFilter : undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        className: classFilter !== 'all' ? classFilter : undefined,
        major: majorFilter !== 'all' ? majorFilter : undefined,
        page,
        limit,
      });
      if (res.success) {
        setUsers(res.users);
        setTotal(res.total);
      }
    } catch (err: any) {
      onShowToast(err.message || 'Gagal memuat data pengguna', 'error');
    } finally {
      setLoading(false);
    }
  };

  const generateRandomPassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%';
    let res = '';
    for (let i = 0; i < 10; i++) {
      res += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return res;
  };

  const handleOpenAddModal = () => {
    setFormData({
      username: '',
      email: '',
      fullName: '',
      role: 'student',
      status: 'active',
      schoolId: '',
      className: classes[0]?.name || 'XII RPL 1',
      password: generateRandomPassword(),
    });
    setAddModalOpen(true);
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionLoading(true);
    try {
      const payload = {
        ...formData,
        className: formData.role === 'student' ? formData.className : undefined,
      };
      const res = await usersApi.createUser(payload);
      if (res.success) {
        onShowToast(`Pengguna ${res.user.fullName} (${res.user.role}) berhasil ditambahkan!`, 'success');
        setAddModalOpen(false);
        fetchUsers();
      }
    } catch (err: any) {
      onShowToast(err.message || 'Gagal membuat pengguna', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleOpenEditModal = (u: User) => {
    setSelectedUser(u);
    setEditFormData({
      fullName: u.fullName,
      email: u.email,
      role: u.role,
      status: u.status,
      schoolId: u.schoolId || '',
      className: u.className || classes[0]?.name || 'XII RPL 1',
    });
    setEditModalOpen(true);
  };

  const handleUpdateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUser) return;
    setActionLoading(true);
    try {
      const payload = {
        ...editFormData,
        className: editFormData.role === 'student' ? editFormData.className : '',
      };
      const res = await usersApi.updateUser(selectedUser.id, payload);
      if (res.success) {
        onShowToast(`Data pengguna ${res.user.fullName} berhasil diperbarui!`, 'success');
        setEditModalOpen(false);
        fetchUsers();
      }
    } catch (err: any) {
      onShowToast(err.message || 'Gagal memperbarui pengguna', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleToggleStatus = async (u: User) => {
    const newStatus: UserStatus = u.status === 'active' ? 'inactive' : 'active';
    try {
      const res = await usersApi.updateStatus(u.id, newStatus);
      if (res.success) {
        onShowToast(`Status ${u.fullName} diubah menjadi ${newStatus === 'active' ? 'Aktif' : 'Nonaktif'}`, 'success');
        fetchUsers();
      }
    } catch (err: any) {
      onShowToast(err.message || 'Gagal mengubah status', 'error');
    }
  };

  const handleOpenResetModal = (u: User) => {
    setSelectedUser(u);
    setResetPasswordVal(generateRandomPassword());
    setCopiedPassword(false);
    setResetModalOpen(true);
  };

  const handleResetPassword = async () => {
    if (!selectedUser) return;
    setActionLoading(true);
    try {
      const res = await usersApi.resetPassword(selectedUser.id, resetPasswordVal);
      if (res.success) {
        onShowToast(`Password untuk ${selectedUser.username} berhasil direset!`, 'success');
        setResetModalOpen(false);
      }
    } catch (err: any) {
      onShowToast(err.message || 'Gagal mereset password', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleOpenDeleteModal = (u: User) => {
    setSelectedUser(u);
    setDeleteModalOpen(true);
  };

  const handleDeleteUser = async () => {
    if (!selectedUser) return;
    setActionLoading(true);
    try {
      const res = await usersApi.deleteUser(selectedUser.id);
      if (res.success) {
        onShowToast(res.message, 'success');
        setDeleteModalOpen(false);
        fetchUsers();
      }
    } catch (err: any) {
      onShowToast(err.message || 'Gagal menghapus pengguna', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleExportUsersCsv = async () => {
    setExporting(true);
    try {
      const blob = await usersApi.exportUsersCsvBlob({
        role: roleFilter !== 'all' ? roleFilter : undefined,
        className: classFilter !== 'all' ? classFilter : undefined,
      });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `pengguna-cbt46-${Date.now()}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      onShowToast('Daftar pengguna berhasil diekspor ke CSV', 'success');
    } catch (err: any) {
      onShowToast(err.message || 'Gagal mengekspor data pengguna', 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleDownloadUserTemplate = () => {
    const csv = [
      'Username,Email,Nama Lengkap,Role,NIS/NIP,Kelas,Password,Status',
      '"siswa.nabila","nabila.dkv@smkn46jkt.sch.id","Nabila Azzahra","student","54901","XII DKV 1","Siswa46!","active"',
      '"guru.rahmat","rahmat.rpl@smkn46jkt.sch.id","Rahmat Hidayat, S.Kom.","teacher","198902112019031002","","Guru46!","active"',
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'template-impor-pengguna-cbt46.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  };

  const handleCsvFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const text = await file.text();
    const parsed = parseCsvRecords(text);
    const mapped = parsed
      .map((rec) => {
        const rawRole = (rec['role'] || 'student').toLowerCase();
        const normalizedRole: UserRole =
          rawRole === 'admin' || rawRole === 'administrator'
            ? 'admin'
            : rawRole === 'teacher' || rawRole === 'guru'
            ? 'teacher'
            : 'student';
        return {
          username: rec['username'] || rec['nis/nip'] || rec['nis'] || '',
          email: rec['email'] || '',
          fullName: rec['nama lengkap'] || rec['fullname'] || rec['nama'] || '',
          role: normalizedRole,
          schoolId: rec['nis/nip'] || rec['schoolid'] || rec['nis'] || rec['nip'] || '',
          className: rec['kelas'] || rec['classname'] || '',
          password: rec['password'] || '',
          status: (rec['status'] === 'inactive' ? 'inactive' : 'active') as UserStatus,
        };
      })
      .filter((r) => r.fullName.trim().length > 0 && r.username.trim().length > 0);

    setImportFileName(file.name);
    setImportRows(mapped);
    setImportResult(null);
  };

  const handleRunImport = async () => {
    if (importRows.length === 0) return;
    setActionLoading(true);
    try {
      const res = await usersApi.importUsers(importRows);
      setImportResult({
        createdCount: res.createdCount,
        skippedCount: res.skippedCount,
        errors: res.errors || [],
      });
      if (res.createdCount > 0) {
        onShowToast(`${res.createdCount} akun pengguna berhasil diimpor`, 'success');
        fetchUsers();
      } else {
        onShowToast('Tidak ada pengguna baru yang diimpor. Periksa pesan galat.', 'error');
      }
    } catch (err: any) {
      onShowToast(err.message || 'Gagal mengimpor CSV pengguna', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedPassword(true);
    setTimeout(() => setCopiedPassword(false), 2000);
  };

  const totalPages = Math.ceil(total / limit) || 1;

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight">
              Manajemen Pengguna
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 tabular-nums">
              {total} Total Akun
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Kelola hak akses, status akun, kredensial, dan data identitas civitas SMK Negeri 46 Jakarta.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => {
              setImportRows([]);
              setImportFileName('');
              setImportResult(null);
              setImportModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold text-xs shadow-xs transition-all cursor-pointer"
          >
            <Upload className="w-4 h-4 text-purple-600 dark:text-purple-400" />
            <span>Impor CSV</span>
          </button>

          <button
            type="button"
            onClick={handleExportUsersCsv}
            disabled={exporting || total === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold text-xs shadow-xs transition-all cursor-pointer disabled:opacity-50"
          >
            <Download className="w-4 h-4 text-purple-600 dark:text-purple-400" />
            <span>{exporting ? 'Mengekspor...' : 'Ekspor CSV'}</span>
          </button>

          <button
            onClick={handleOpenAddModal}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-semibold text-xs sm:text-sm shadow-sm transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            <UserPlus className="w-4 h-4" />
            <span>Tambah Pengguna Baru</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
        <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          <div className="relative flex-1">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
              <Search className="w-4 h-4" />
            </div>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari berdasarkan nama, username, email, atau NIS/NIP..."
              className="w-full pl-10 pr-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:bg-white dark:focus:bg-slate-900 transition-all"
            />
          </div>

          <div className="flex flex-wrap sm:flex-nowrap gap-2 items-center">
            <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-medium">
              {([
                { key: 'all', label: 'Semua', activeClass: 'text-slate-900 dark:text-white' },
                { key: 'admin', label: 'Admin', activeClass: 'text-red-700 dark:text-red-400' },
                { key: 'teacher', label: 'Guru', activeClass: 'text-emerald-700 dark:text-emerald-400' },
                { key: 'student', label: 'Siswa', activeClass: 'text-blue-700 dark:text-blue-400' },
              ] as const).map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => { setRoleFilter(tab.key); setPage(1); }}
                  className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                    roleFilter === tab.key
                      ? `bg-white dark:bg-slate-900 shadow-xs font-bold ${tab.activeClass}`
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              onClick={() => fetchUsers()}
              title="Muat Ulang Data"
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-purple-600' : ''}`} />
            </button>
          </div>
        </div>

        {/* Class, Major, Status Filters */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <select
            value={majorFilter}
            onChange={(e) => { setMajorFilter(e.target.value); setPage(1); }}
            aria-label="Filter berdasarkan jurusan"
            className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500"
          >
            <option value="all">Semua Jurusan</option>
            {OFFICIAL_MAJORS.map((m) => (
              <option key={m} value={m}>
                Jurusan {m}
              </option>
            ))}
          </select>

          <select
            value={classFilter}
            onChange={(e) => { setClassFilter(e.target.value); setPage(1); }}
            aria-label="Filter berdasarkan kelas"
            className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500"
          >
            <option value="all">Semua Kelas</option>
            {classes.map((cls) => (
              <option key={cls.id} value={cls.name}>
                {cls.name} ({cls.major})
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
            aria-label="Filter berdasarkan status akun"
            className="px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500"
          >
            <option value="all">Semua Status</option>
            <option value="active">Aktif Saja</option>
            <option value="inactive">Nonaktif Saja</option>
          </select>
        </div>
      </div>

      {/* Users Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <th className="py-3.5 px-4 sm:px-6">Nama Lengkap</th>
                <th className="py-3.5 px-4">Identitas / Username</th>
                <th className="py-3.5 px-4">Email</th>
                <th className="py-3.5 px-4 text-center">Role</th>
                <th className="py-3.5 px-4 text-center">Status</th>
                <th className="py-3.5 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs sm:text-sm">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <div className="w-6 h-6 border-2 border-purple-600 border-t-transparent rounded-full animate-spin" />
                      <span>Memuat data pengguna...</span>
                    </div>
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center">
                    <div className="max-w-xs mx-auto text-center space-y-2">
                      <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mx-auto">
                        <Users className="w-6 h-6" />
                      </div>
                      <p className="text-sm font-bold text-slate-700 dark:text-slate-200">Tidak ada pengguna ditemukan</p>
                      <p className="text-xs text-slate-400">
                        Sesuaikan kata kunci pencarian atau ubah filter untuk menemukan akun yang dicari.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="py-3.5 px-4 sm:px-6">
                      <div className="flex items-center gap-3">
                        <div className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs text-white shrink-0 shadow-xs ${
                          u.role === 'admin' ? 'bg-red-600' : u.role === 'teacher' ? 'bg-emerald-600' : 'bg-blue-600'
                        }`}>
                          {u.fullName.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <div className="font-bold text-slate-900 dark:text-slate-100 leading-tight">
                            {u.fullName}
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                            ID: {u.id.substring(0, 14)}...
                          </div>
                        </div>
                      </div>
                    </td>

                    <td className="py-3.5 px-4">
                      <div className="font-mono text-xs font-semibold text-slate-800 dark:text-slate-100">
                        @{u.username}
                      </div>
                      {u.schoolId ? (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                          {u.role === 'teacher' ? 'NIP: ' : u.role === 'student' ? 'NIS: ' : 'ID: '}
                          {u.schoolId}
                          {u.role === 'student' && u.className ? ` · ${u.className}` : ''}
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400 italic">
                          {u.role === 'student' && u.className ? u.className : '-'}
                        </span>
                      )}
                    </td>

                    <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 text-xs">
                      {u.email}
                    </td>

                    <td className="py-3.5 px-4 text-center">
                      {u.role === 'admin' && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-800">
                          <Shield className="w-3 h-3 text-red-600 dark:text-red-400" />
                          Administrator
                        </span>
                      )}
                      {u.role === 'teacher' && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                          <BookOpen className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                          Guru
                        </span>
                      )}
                      {u.role === 'student' && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                          <GraduationCap className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                          Siswa
                        </span>
                      )}
                    </td>

                    <td className="py-3.5 px-4 text-center">
                      <button
                        onClick={() => handleToggleStatus(u)}
                        title={`Klik untuk ${u.status === 'active' ? 'menonaktifkan' : 'mengaktifkan'} akun`}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer ${
                          u.status === 'active'
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${u.status === 'active' ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                        <span>{u.status === 'active' ? 'Aktif' : 'Nonaktif'}</span>
                      </button>
                    </td>

                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => handleOpenEditModal(u)}
                          title="Edit Pengguna"
                          className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors cursor-pointer"
                        >
                          <Edit className="w-4 h-4" />
                        </button>

                        <button
                          onClick={() => handleOpenResetModal(u)}
                          title="Reset Password"
                          className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40 transition-colors cursor-pointer"
                        >
                          <KeyRound className="w-4 h-4" />
                        </button>

                        <button
                          onClick={() => handleOpenDeleteModal(u)}
                          title="Hapus Akun"
                          className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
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

        {/* Pagination Footer */}
        <div className="px-4 sm:px-6 py-3.5 bg-slate-50/80 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
          <div>
            Menampilkan <span className="font-semibold text-slate-800 dark:text-slate-200">{users.length}</span> dari{' '}
            <span className="font-semibold text-slate-800 dark:text-slate-200">{total}</span> pengguna
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium text-slate-700 dark:text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              Sebelumnya
            </button>
            <span className="px-3 py-1.5 font-bold text-slate-800 dark:text-slate-200 tabular-nums">
              Halaman {page} dari {totalPages}
            </span>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium text-slate-700 dark:text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              Selanjutnya
            </button>
          </div>
        </div>
      </div>

      {/* MODAL: IMPORT CSV USERS */}
      {importModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Impor Akun Pengguna (CSV)</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Tambahkan siswa atau guru secara massal</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
                <span className="text-slate-600 dark:text-slate-300">
                  Unduh template CSV agar kolom NIS/NIP, kelas, role, dan password terisi dengan tepat.
                </span>
                <button
                  type="button"
                  onClick={handleDownloadUserTemplate}
                  className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 font-semibold text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-slate-800 shrink-0 cursor-pointer"
                >
                  Unduh Template
                </button>
              </div>

              <div>
                <input
                  ref={csvInputRef}
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleCsvFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => csvInputRef.current?.click()}
                  className="w-full py-6 border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-xl hover:border-purple-500 transition-colors flex flex-col items-center justify-center gap-2 text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <Upload className="w-6 h-6 text-purple-600 dark:text-purple-400" />
                  <span className="font-semibold">
                    {importFileName ? `${importFileName} (${importRows.length} akun siap diimpor)` : 'Pilih berkas CSV dari perangkat'}
                  </span>
                </button>
              </div>

              {importResult && (
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-1.5">
                  <div className="font-bold text-slate-800 dark:text-slate-100">
                    Hasil Impor: {importResult.createdCount} berhasil, {importResult.skippedCount} dilewati
                  </div>
                  {importResult.errors.length > 0 && (
                    <ul className="list-disc pl-4 text-red-600 dark:text-red-400 max-h-28 overflow-y-auto space-y-0.5">
                      {importResult.errors.slice(0, 8).map((errMsg, idx) => (
                        <li key={idx}>{errMsg}</li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            <div className="pt-2 flex justify-end gap-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Tutup
              </button>
              <button
                type="button"
                disabled={importRows.length === 0 || actionLoading}
                onClick={handleRunImport}
                className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                {actionLoading ? 'Mengimpor...' : `Impor ${importRows.length} Akun`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 1: ADD USER */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-purple-100 dark:bg-purple-950/60 text-purple-600 dark:text-purple-300">
                  <UserPlus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Tambah Akun Pengguna Baru</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">CBT 46 · SMK Negeri 46 Jakarta</p>
                </div>
              </div>
              <button
                onClick={() => setAddModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                  Nama Lengkap Civitas <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.fullName}
                  onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                  placeholder="Contoh: Muhammad Ihsan, S.Pd. atau Rian Kurnia"
                  required
                  className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-purple-500 outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                    Username Unik <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.username}
                    onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                    placeholder="Contoh: guru.ihsan"
                    required
                    className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-purple-500 outline-none font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                    Email Resmi <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="user@smkn46jkt.sch.id"
                    required
                    className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-purple-500 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                    Role Hak Akses <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={formData.role}
                    onChange={(e) => setFormData({ ...formData, role: e.target.value as UserRole })}
                    className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-purple-500 outline-none"
                  >
                    <option value="student">Siswa (Peserta Ujian)</option>
                    <option value="teacher">Guru (Tenaga Pengajar)</option>
                    <option value="admin">Administrator (Akses Penuh)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                    {formData.role === 'student' ? 'NIS (Nomor Induk Siswa)' : formData.role === 'teacher' ? 'NIP (Opsional)' : 'ID Pegawai (Opsional)'}
                  </label>
                  <input
                    type="text"
                    value={formData.schoolId}
                    onChange={(e) => setFormData({ ...formData, schoolId: e.target.value })}
                    placeholder={formData.role === 'student' ? 'Contoh: 54210 (unik untuk login ujian)' : 'NIP / ID'}
                    required={formData.role === 'student'}
                    className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-purple-500 outline-none font-mono"
                  />
                </div>
              </div>

              {formData.role === 'student' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                    Kelas Siswa <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={formData.className}
                    onChange={(e) => setFormData({ ...formData, className: e.target.value })}
                    className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-purple-500 outline-none"
                  >
                    {classes.length > 0 ? (
                      classes.map((cls) => (
                        <option key={cls.id} value={cls.name}>
                          {cls.name} ({cls.major})
                        </option>
                      ))
                    ) : (
                      <>
                        <option value="XII DKV 1">XII DKV 1</option>
                        <option value="XII MP 1">XII MP 1</option>
                        <option value="XII RPL 1">XII RPL 1</option>
                        <option value="XII RPL 2">XII RPL 2</option>
                        <option value="XII BR 1">XII BR 1</option>
                        <option value="XII AKL 1">XII AKL 1</option>
                      </>
                    )}
                  </select>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                    Password Awal <span className="text-red-500">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, password: generateRandomPassword() })}
                    className="text-[11px] font-semibold text-purple-600 dark:text-purple-400 hover:text-purple-700 flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Generate Acak</span>
                  </button>
                </div>
                <input
                  type="text"
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  required
                  minLength={6}
                  className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-slate-100 font-mono focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-purple-500 outline-none"
                />
                <p className="text-[10px] text-slate-400 mt-1">
                  Password akan dienkripsi menggunakan bcrypt (10 rounds) sebelum disimpan di database.
                </p>
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-md shadow-purple-500/20 disabled:opacity-50 flex items-center gap-2 cursor-pointer"
                >
                  {actionLoading ? 'Menyimpan...' : 'Simpan Pengguna'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: EDIT USER */}
      {editModalOpen && selectedUser && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-purple-100 dark:bg-purple-950/60 text-purple-600 dark:text-purple-300">
                  <Edit className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Edit Pengguna</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">@{selectedUser.username}</p>
                </div>
              </div>
              <button
                onClick={() => setEditModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUpdateUser} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  value={editFormData.fullName}
                  onChange={(e) => setEditFormData({ ...editFormData, fullName: e.target.value })}
                  required
                  className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-purple-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                  Email
                </label>
                <input
                  type="email"
                  value={editFormData.email}
                  onChange={(e) => setEditFormData({ ...editFormData, email: e.target.value })}
                  required
                  className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-purple-500 outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                    Role Pengguna
                  </label>
                  <select
                    value={editFormData.role}
                    onChange={(e) => setEditFormData({ ...editFormData, role: e.target.value as UserRole })}
                    className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-purple-500 outline-none"
                  >
                    <option value="student">Siswa</option>
                    <option value="teacher">Guru</option>
                    <option value="admin">Administrator</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                    Status Akun
                  </label>
                  <select
                    value={editFormData.status}
                    onChange={(e) => setEditFormData({ ...editFormData, status: e.target.value as UserStatus })}
                    className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-purple-500 outline-none"
                  >
                    <option value="active">Aktif</option>
                    <option value="inactive">Nonaktif</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                    {editFormData.role === 'student' ? 'NIS (Nomor Induk Siswa)' : 'Identitas Sekolah (NIP)'}
                  </label>
                  <input
                    type="text"
                    value={editFormData.schoolId}
                    onChange={(e) => setEditFormData({ ...editFormData, schoolId: e.target.value })}
                    required={editFormData.role === 'student'}
                    className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-purple-500 outline-none font-mono"
                  />
                </div>

                {editFormData.role === 'student' && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                      Kelas Siswa
                    </label>
                    <select
                      value={editFormData.className}
                      onChange={(e) => setEditFormData({ ...editFormData, className: e.target.value })}
                      className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-purple-500 outline-none"
                    >
                      {classes.length > 0 ? (
                        classes.map((cls) => (
                          <option key={cls.id} value={cls.name}>
                            {cls.name} ({cls.major})
                          </option>
                        ))
                      ) : (
                        <>
                          <option value="XII DKV 1">XII DKV 1</option>
                          <option value="XII MP 1">XII MP 1</option>
                          <option value="XII RPL 1">XII RPL 1</option>
                          <option value="XII RPL 2">XII RPL 2</option>
                          <option value="XII BR 1">XII BR 1</option>
                          <option value="XII AKL 1">XII AKL 1</option>
                        </>
                      )}
                    </select>
                  </div>
                )}
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-sm disabled:opacity-50 flex items-center gap-2 cursor-pointer"
                >
                  {actionLoading ? 'Menyimpan...' : 'Perbarui Akun'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: RESET PASSWORD */}
      {resetModalOpen && selectedUser && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="p-2 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Reset Password Pengguna</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">{selectedUser.fullName} (@{selectedUser.username})</p>
              </div>
            </div>

            <div className="mt-4 space-y-3.5">
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Password baru akan disimpan menggunakan enkripsi bcrypt. Seluruh sesi aktif dan token pengguna ini akan langsung dicabut (revoked) demi keamanan.
              </p>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                  Password Baru yang Ditetapkan
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={resetPasswordVal}
                    onChange={(e) => setResetPasswordVal(e.target.value)}
                    className="flex-1 px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-mono font-bold text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-amber-500 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => copyToClipboard(resetPasswordVal)}
                    title="Salin Password"
                    className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors flex items-center gap-1 text-xs cursor-pointer"
                  >
                    {copiedPassword ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedPassword ? 'Tersalin' : 'Salin'}</span>
                  </button>
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setResetModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleResetPassword}
                  disabled={actionLoading || resetPasswordVal.length < 6}
                  className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold shadow-md shadow-amber-500/20 disabled:opacity-50 flex items-center gap-2 cursor-pointer"
                >
                  {actionLoading ? 'Mereset...' : 'Terapkan Password Baru'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 4: DELETE CONFIRMATION */}
      {deleteModalOpen && selectedUser && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="p-2.5 rounded-xl bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Konfirmasi Penghapusan Akun</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">@{selectedUser.username}</p>
              </div>
            </div>

            <div className="mt-4 space-y-3">
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                Apakah Anda yakin ingin menghapus akun <span className="font-bold">{selectedUser.fullName}</span>?
              </p>

              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-800 dark:text-amber-200 space-y-1">
                <p className="font-bold flex items-center gap-1.5">
                  <Shield className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  Perlindungan Integritas Data (Soft Delete)
                </p>
                <p>
                  Sistem menerapkan soft-delete: riwayat ujian, nilai, dan audit log siswa/guru ini akan tetap dipertahankan untuk kebutuhan rekapitulasi sekolah. Akun tidak akan dapat login lagi.
                </p>
              </div>

              {selectedUser.id === currentUser?.id && (
                <div className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300 font-semibold">
                  Peringatan: Anda tidak dapat menghapus akun Anda sendiri!
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setDeleteModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleDeleteUser}
                  disabled={actionLoading || selectedUser.id === currentUser?.id}
                  className="px-5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-md shadow-red-500/20 disabled:opacity-50 flex items-center gap-2 cursor-pointer"
                >
                  {actionLoading ? 'Menghapus...' : 'Ya, Hapus Akun'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
