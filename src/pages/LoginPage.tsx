import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import { authApi } from '../services/api.ts';
import { HexHeaderBanner } from '../components/HexHeaderBanner.tsx';
import {
  Lock,
  User as UserIcon,
  Mail,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  ShieldCheck,
  ArrowRight,
  IdCard,
  GraduationCap,
  Users,
  Sun,
  Moon,
} from 'lucide-react';

interface LoginPageProps {
  onLoginSuccess?: () => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({ onLoginSuccess }) => {
  const { login, studentExamLogin } = useAuth();
  const { isDark, toggleTheme } = useTheme();

  // Initial Admin Setup gate
  const [checkingSetup, setCheckingSetup] = useState(true);
  const [needsInitialSetup, setNeedsInitialSetup] = useState(false);
  const [setupSuccessMessage, setSetupSuccessMessage] = useState<string | null>(null);

  // Initial Setup form state
  const [setupFullName, setSetupFullName] = useState('');
  const [setupUsername, setSetupUsername] = useState('');
  const [setupEmail, setSetupEmail] = useState('');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirmPassword, setSetupConfirmPassword] = useState('');
  const [showSetupPassword, setShowSetupPassword] = useState(false);
  const [isSetupSubmitting, setIsSetupSubmitting] = useState(false);

  // Login tabs & states
  const [loginMode, setLoginMode] = useState<'student' | 'staff'>('student');

  // Student Login state (lands on Student Dashboard)
  const [nis, setNis] = useState('');
  const [examPassword, setExamPassword] = useState('');
  const [showExamPassword, setShowExamPassword] = useState(false);

  // Teacher/Admin Login state
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const checkStatus = async () => {
      try {
        const res = await authApi.getSetupStatus();
        if (active && res.success) {
          setNeedsInitialSetup(Boolean(res.needsInitialSetup));
        }
      } catch {
        if (active) setNeedsInitialSetup(false);
      } finally {
        if (active) setCheckingSetup(false);
      }
    };
    checkStatus();
    return () => {
      active = false;
    };
  }, []);

  const handleInitialSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!setupFullName.trim() || !setupUsername.trim() || !setupEmail.trim() || !setupPassword) {
      setErrorMessage('Semua kolom wajib diisi');
      return;
    }
    if (setupPassword.length < 8) {
      setErrorMessage('Kata sandi Administrator minimal 8 karakter');
      return;
    }
    if (setupPassword !== setupConfirmPassword) {
      setErrorMessage('Konfirmasi kata sandi tidak cocok');
      return;
    }

    setIsSetupSubmitting(true);
    try {
      const res = await authApi.initialSetup({
        fullName: setupFullName.trim(),
        username: setupUsername.trim(),
        email: setupEmail.trim(),
        password: setupPassword,
        confirmPassword: setupConfirmPassword,
      });
      if (res.success) {
        setNeedsInitialSetup(false);
        setLoginMode('staff');
        setSetupFullName('');
        setSetupUsername('');
        setSetupEmail('');
        setSetupPassword('');
        setSetupConfirmPassword('');
        setSetupSuccessMessage(
          'Akun Administrator pertama berhasil dibuat. Silakan login menggunakan username dan kata sandi Anda.'
        );
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Gagal menyelesaikan setup Administrator pertama.');
    } finally {
      setIsSetupSubmitting(false);
    }
  };

  const handleStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nis.trim() || !examPassword.trim()) {
      setErrorMessage('Silakan masukkan Nomor Ujian / NIS dan Kata Sandi');
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);
    setSetupSuccessMessage(null);

    try {
      await studentExamLogin(nis.trim(), examPassword.trim());
      if (onLoginSuccess) {
        onLoginSuccess();
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Nomor Ujian / NIS atau Kata Sandi tidak sesuai.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleStaffSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || !password) {
      setErrorMessage('Silakan masukkan username/email dan kata sandi');
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);
    setSetupSuccessMessage(null);

    try {
      await login(identifier.trim(), password);
      if (onLoginSuccess) {
        onLoginSuccess();
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Login gagal. Periksa kembali kredensial Anda.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 flex flex-col font-sans transition-colors">
      {/* Blue Hexagonal Geometric Header Band — Adapted from SMKN 46 Jakarta CBT Reference */}
      <HexHeaderBanner>
        <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-5 pb-16 sm:pb-20">
          <div className="flex items-center justify-between mb-6">
            <div className="text-[11px] font-semibold uppercase tracking-widest text-blue-100">
              SMK Negeri 46 Jakarta · Kota Jakarta Timur
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
              className="p-2 rounded-lg bg-blue-900/70 hover:bg-blue-900 border border-blue-700/60 text-blue-100 transition-colors cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>

          <div className="flex flex-col items-center text-center">
            <div className="w-16 h-16 rounded-2xl bg-white text-blue-900 border-2 border-blue-200 shadow-md flex flex-col items-center justify-center mb-3.5">
              <span className="text-[9px] font-extrabold uppercase tracking-wider text-blue-700 leading-none">
                SMKN
              </span>
              <span className="text-2xl font-black tracking-tight text-blue-950 leading-none mt-0.5">
                46
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
              CBT 46
            </h1>
            <p className="text-xs sm:text-sm text-blue-100 mt-1 max-w-md">
              Computer Based Test — Sistem Pelaksanaan Ujian Sekolah Resmi SMK Negeri 46 Jakarta
            </p>
          </div>
        </div>
      </HexHeaderBanner>

      {/* Centered Card */}
      <main className="flex-1 flex flex-col items-center px-4 -mt-10 pb-10 relative z-10">
        {checkingSetup ? (
          <div className="max-w-md w-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-lg p-8 text-center space-y-3">
            <div className="w-7 h-7 border-2 border-blue-700 border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Memeriksa status inisialisasi sistem...
            </p>
          </div>
        ) : needsInitialSetup ? (
          <div className="max-w-md w-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-lg overflow-hidden">
            <div className="px-6 py-4 bg-slate-900 text-white border-b border-slate-800 flex items-center gap-2.5">
              <ShieldCheck className="w-5 h-5 text-blue-400 shrink-0" />
              <div>
                <h2 className="text-sm font-bold">Setup Administrator Pertama</h2>
                <p className="text-[11px] text-slate-300">
                  Konfigurasi awal sistem CBT 46 · SMK Negeri 46 Jakarta
                </p>
              </div>
            </div>

            <div className="p-6 sm:p-7 space-y-4">
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Sistem belum memiliki akun Administrator. Buat akun Administrator pertama Anda untuk mengelola pengguna, kelas, bank soal, dan jadwal ujian. Halaman ini akan terkunci otomatis setelah Administrator pertama terdaftar.
              </p>

              {errorMessage && (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                  <div className="flex-1 leading-relaxed">{errorMessage}</div>
                </div>
              )}

              <form onSubmit={handleInitialSetupSubmit} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Nama Lengkap
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                      <IdCard className="w-4 h-4" />
                    </div>
                    <input
                      type="text"
                      value={setupFullName}
                      onChange={(e) => setSetupFullName(e.target.value)}
                      placeholder="Nama lengkap administrator"
                      disabled={isSetupSubmitting}
                      required
                      className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Username
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                      <UserIcon className="w-4 h-4" />
                    </div>
                    <input
                      type="text"
                      value={setupUsername}
                      onChange={(e) => setSetupUsername(e.target.value)}
                      placeholder="Username untuk login"
                      disabled={isSetupSubmitting}
                      required
                      className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Email
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                      <Mail className="w-4 h-4" />
                    </div>
                    <input
                      type="email"
                      value={setupEmail}
                      onChange={(e) => setSetupEmail(e.target.value)}
                      placeholder="alamat@sekolah.sch.id"
                      disabled={isSetupSubmitting}
                      required
                      className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Kata Sandi (minimal 8 karakter)
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                      <Lock className="w-4 h-4" />
                    </div>
                    <input
                      type={showSetupPassword ? 'text' : 'password'}
                      value={setupPassword}
                      onChange={(e) => setSetupPassword(e.target.value)}
                      placeholder="Minimal 8 karakter"
                      disabled={isSetupSubmitting}
                      minLength={8}
                      required
                      className="w-full pl-10 pr-11 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSetupPassword(!showSetupPassword)}
                      className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                      aria-label={showSetupPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                    >
                      {showSetupPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Konfirmasi Kata Sandi
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                      <Lock className="w-4 h-4" />
                    </div>
                    <input
                      type={showSetupPassword ? 'text' : 'password'}
                      value={setupConfirmPassword}
                      onChange={(e) => setSetupConfirmPassword(e.target.value)}
                      placeholder="Ulangi kata sandi"
                      disabled={isSetupSubmitting}
                      minLength={8}
                      required
                      className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSetupSubmitting}
                  className="w-full py-3 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer mt-2"
                >
                  {isSetupSubmitting ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Menyimpan Akun Administrator...</span>
                    </>
                  ) : (
                    <>
                      <span>Buat Akun Administrator Pertama</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>
            </div>
          </div>
        ) : (
          <div className="max-w-md w-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-lg overflow-hidden">
            {/* Role Switcher Tabs */}
            <div className="grid grid-cols-2 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60">
              <button
                type="button"
                onClick={() => {
                  setLoginMode('student');
                  setErrorMessage(null);
                }}
                className={`py-3.5 px-3 text-xs font-bold flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
                  loginMode === 'student'
                    ? 'border-blue-700 dark:border-blue-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-white'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
              >
                <GraduationCap className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                <span>Peserta Ujian</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setLoginMode('staff');
                  setErrorMessage(null);
                }}
                className={`py-3.5 px-3 text-xs font-bold flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
                  loginMode === 'staff'
                    ? 'border-blue-700 dark:border-blue-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-white'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
              >
                <Users className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                <span>Guru & Admin</span>
              </button>
            </div>

            <div className="p-6 sm:p-7">
              <div className="mb-5">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  {loginMode === 'student' ? 'Login Peserta Ujian' : 'Login Pengelola Ujian'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {loginMode === 'student'
                    ? 'Masuk menggunakan Nomor Ujian / NIS untuk membuka Dashboard Siswa'
                    : 'Masuk dengan akun Guru atau Administrator terdaftar'}
                </p>
              </div>

              {setupSuccessMessage && (
                <div className="mb-4 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div className="flex-1 leading-relaxed">{setupSuccessMessage}</div>
                </div>
              )}

              {errorMessage && (
                <div className="mb-4 p-3 rounded-xl bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                  <div className="flex-1 leading-relaxed">{errorMessage}</div>
                </div>
              )}

              {loginMode === 'student' ? (
                <form onSubmit={handleStudentSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Nomor Ujian / NIS
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                        <IdCard className="w-4 h-4" />
                      </div>
                      <input
                        type="text"
                        value={nis}
                        onChange={(e) => setNis(e.target.value)}
                        placeholder="Masukkan Nomor Ujian atau NIS"
                        disabled={isLoading}
                        autoComplete="off"
                        required
                        className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-sm font-mono text-slate-900 dark:text-white placeholder-slate-400 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Kata Sandi / Password Ujian
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                        <Lock className="w-4 h-4" />
                      </div>
                      <input
                        type={showExamPassword ? 'text' : 'password'}
                        value={examPassword}
                        onChange={(e) => setExamPassword(e.target.value)}
                        placeholder="Masukkan kata sandi atau password ujian"
                        disabled={isLoading}
                        autoComplete="off"
                        required
                        className="w-full pl-10 pr-11 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-sm font-mono text-slate-900 dark:text-white placeholder-slate-400 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent"
                      />
                      <button
                        type="button"
                        onClick={() => setShowExamPassword(!showExamPassword)}
                        className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                        aria-label={showExamPassword ? 'Sembunyikan password ujian' : 'Tampilkan password ujian'}
                      >
                        {showExamPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full py-3 px-4 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {isLoading ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        <span>Memverifikasi Peserta...</span>
                      </>
                    ) : (
                      <>
                        <span>Masuk ke Dashboard Siswa</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>

                  {/* Demo Peserta Ujian Quick-Fill */}
                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Akun Demo Peserta Ujian
                      </span>
                      <span className="text-[11px] font-mono text-slate-400">Klik untuk isi</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setNis('54201');
                          setExamPassword('UJIAN46');
                          setErrorMessage(null);
                        }}
                        className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:border-blue-500 text-left transition-colors cursor-pointer"
                      >
                        <div className="text-xs font-bold text-slate-800 dark:text-slate-100">Ahmad Fauzi (XII RPL 1)</div>
                        <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                          NIS: 54201 · Sandi: UJIAN46
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setNis('54202');
                          setExamPassword('UJIAN46');
                          setErrorMessage(null);
                        }}
                        className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:border-blue-500 text-left transition-colors cursor-pointer"
                      >
                        <div className="text-xs font-bold text-slate-800 dark:text-slate-100">Siti Rahmawati (XII DKV 1)</div>
                        <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                          NIS: 54202 · Sandi: UJIAN46
                        </div>
                      </button>
                    </div>
                  </div>
                </form>
              ) : (
                <div className="space-y-4">
                  <form onSubmit={handleStaffSubmit} className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Username atau Email
                      </label>
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                          <UserIcon className="w-4 h-4" />
                        </div>
                        <input
                          type="text"
                          value={identifier}
                          onChange={(e) => setIdentifier(e.target.value)}
                          placeholder="Masukkan username atau email"
                          disabled={isLoading}
                          autoComplete="username"
                          required
                          className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Kata Sandi
                      </label>
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                          <Lock className="w-4 h-4" />
                        </div>
                        <input
                          type={showPassword ? 'text' : 'password'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Masukkan kata sandi"
                          disabled={isLoading}
                          autoComplete="current-password"
                          required
                          className="w-full pl-10 pr-11 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-white placeholder-slate-400 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-transparent"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                          aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={isLoading}
                      className="w-full py-3 px-4 rounded-xl bg-slate-900 dark:bg-blue-700 hover:bg-blue-800 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      {isLoading ? (
                        <>
                          <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                          <span>Memverifikasi...</span>
                        </>
                      ) : (
                        <>
                          <span>Masuk ke CBT 46</span>
                          <ArrowRight className="w-4 h-4" />
                        </>
                      )}
                    </button>
                  </form>

                  {/* Demo Guru & Admin Quick-Fill */}
                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        Akun Demo Guru & Admin
                      </span>
                      <span className="text-[11px] font-mono text-slate-400">Klik untuk isi</span>
                    </div>
                    <div className="space-y-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setIdentifier('admin');
                          setPassword('Admin46!2026');
                          setErrorMessage(null);
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:border-blue-500 flex items-center justify-between text-left transition-colors cursor-pointer"
                      >
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-100">Administrator</span>
                        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          admin / Admin46!2026
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIdentifier('guru.budi');
                          setPassword('Guru46!2026');
                          setErrorMessage(null);
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:border-blue-500 flex items-center justify-between text-left transition-colors cursor-pointer"
                      >
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-100">Guru (RPL)</span>
                        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          guru.budi / Guru46!2026
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIdentifier('guru.dewi');
                          setPassword('Guru46!2026');
                          setErrorMessage(null);
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:border-blue-500 flex items-center justify-between text-left transition-colors cursor-pointer"
                      >
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-100">Guru (DKV)</span>
                        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          guru.dewi / Guru46!2026
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Simple Footer */}
        <footer className="mt-6 text-center text-xs text-slate-500 dark:text-slate-400">
          <p className="flex items-center justify-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>CBT 46 · SMK Negeri 46 Jakarta · Jl. Cipinang Besar Selatan, Jatinegara</span>
          </p>
        </footer>
      </main>
    </div>
  );
};
