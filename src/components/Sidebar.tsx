import React from 'react';
import { useAuth } from '../context/AuthContext.tsx';
import {
  LayoutDashboard,
  Users,
  Building2,
  BookOpen,
  CalendarClock,
  GraduationCap,
  UserCircle,
  Clock,
  Award,
  HelpCircle,
  Database,
  Settings,
  MonitorCheck,
  ClipboardList,
  X
} from 'lucide-react';

interface SidebarProps {
  currentTab: string;
  onSelectTab: (tab: string) => void;
  onOpenProfile: () => void;
  mobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  onSelectTab,
  onOpenProfile,
  mobileOpen = false,
  onCloseMobile,
}) => {
  const { isAdmin, isTeacher, isStudent } = useAuth();

  const handleSelect = (tab: string) => {
    onSelectTab(tab);
    if (onCloseMobile) onCloseMobile();
  };

  const navButtonClass = (active: boolean) =>
    `w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
      active
        ? 'bg-blue-700 text-white shadow-sm shadow-blue-950/50'
        : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
    }`;

  const sidebarContent = (
    <aside className="w-64 h-full bg-slate-950 text-slate-300 flex flex-col shrink-0 border-r border-slate-800">
      {/* Role Header */}
      <div className="p-4 border-b border-slate-800/80 bg-blue-950/50 flex items-center justify-between">
        <div>
          <div className="text-[10px] uppercase tracking-widest font-bold text-blue-300">
            CBT 46 · Computer Based Test
          </div>
          <div className="mt-1">
            <span className="text-sm font-bold text-white">
              {isAdmin && 'Administrator'}
              {isTeacher && 'Portal Guru'}
              {isStudent && 'Portal Siswa'}
            </span>
          </div>
        </div>
        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Tutup menu"
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 p-3 space-y-1.5 overflow-y-auto">
        {/* ================= ADMIN NAVIGATION ================= */}
        {isAdmin && (
          <>
            <div className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Menu Utama
            </div>

            <button
              onClick={() => handleSelect('dashboard')}
              className={navButtonClass(currentTab === 'dashboard')}
            >
              <LayoutDashboard className="w-4 h-4 shrink-0" />
              <span>Dashboard</span>
            </button>

            <button
              onClick={() => handleSelect('users')}
              className={navButtonClass(currentTab === 'users')}
            >
              <Users className="w-4 h-4 shrink-0" />
              <span>Pengguna</span>
            </button>

            <button
              onClick={() => handleSelect('classes')}
              className={navButtonClass(currentTab === 'classes')}
            >
              <Building2 className="w-4 h-4 shrink-0" />
              <span>Kelas & Jurusan</span>
            </button>

            <div className="px-3 pt-4 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Manajemen Ujian
            </div>

            <button
              onClick={() => handleSelect('questions')}
              className={navButtonClass(currentTab === 'questions')}
            >
              <BookOpen className="w-4 h-4 shrink-0" />
              <span>Bank Soal</span>
            </button>

            <button
              onClick={() => handleSelect('exams')}
              className={navButtonClass(currentTab === 'exams')}
            >
              <CalendarClock className="w-4 h-4 shrink-0" />
              <span>Ujian</span>
            </button>

            <button
              onClick={() => handleSelect('schedules')}
              className={navButtonClass(currentTab === 'schedules')}
            >
              <Clock className="w-4 h-4 shrink-0" />
              <span>Jadwal & Sesi</span>
            </button>

            <button
              onClick={() => handleSelect('monitoring')}
              className={navButtonClass(currentTab === 'monitoring')}
            >
              <MonitorCheck className="w-4 h-4 shrink-0" />
              <span>Monitoring Ujian</span>
            </button>

            <button
              onClick={() => handleSelect('results')}
              className={navButtonClass(currentTab === 'results')}
            >
              <Award className="w-4 h-4 shrink-0" />
              <span>Hasil & Nilai</span>
            </button>

            <div className="px-3 pt-4 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Sistem & Data
            </div>

            <button
              onClick={() => handleSelect('settings')}
              className={navButtonClass(currentTab === 'settings')}
            >
              <Settings className="w-4 h-4 shrink-0" />
              <span>Pengaturan Sistem</span>
            </button>

            <button
              onClick={() => handleSelect('audit')}
              className={navButtonClass(currentTab === 'audit')}
            >
              <ClipboardList className="w-4 h-4 shrink-0" />
              <span>Audit Log</span>
            </button>

            <button
              onClick={() => handleSelect('backup')}
              className={navButtonClass(currentTab === 'backup')}
            >
              <Database className="w-4 h-4 shrink-0" />
              <span>Backup & Restore</span>
            </button>
          </>
        )}

        {/* ================= TEACHER NAVIGATION (Strictly 3 Menus: Dashboard, Kelola Ujian, Hasil Ujian) ================= */}
        {isTeacher && (
          <>
            <div className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Menu Utama Guru
            </div>

            <button
              onClick={() => handleSelect('dashboard')}
              className={navButtonClass(currentTab === 'dashboard')}
            >
              <LayoutDashboard className="w-4 h-4 shrink-0" />
              <span>Dashboard</span>
            </button>

            <button
              onClick={() => handleSelect('exams')}
              className={navButtonClass(currentTab === 'exams')}
            >
              <CalendarClock className="w-4 h-4 shrink-0" />
              <span>Kelola Ujian</span>
            </button>

            <button
              onClick={() => handleSelect('results')}
              className={navButtonClass(currentTab === 'results')}
            >
              <Award className="w-4 h-4 shrink-0" />
              <span>Hasil Ujian</span>
            </button>
          </>
        )}

        {/* ================= STUDENT NAVIGATION ================= */}
        {isStudent && (
          <>
            <div className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Menu Siswa
            </div>

            <button
              onClick={() => handleSelect('dashboard')}
              className={navButtonClass(currentTab === 'dashboard')}
            >
              <GraduationCap className="w-4 h-4 shrink-0" />
              <span>Portal Ujian</span>
            </button>

            <button
              onClick={() => {
                onOpenProfile();
                if (onCloseMobile) onCloseMobile();
              }}
              className={navButtonClass(false)}
            >
              <UserCircle className="w-4 h-4 shrink-0" />
              <span>Profil Siswa</span>
            </button>

            <div className="px-3 pt-4 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Tata Tertib
            </div>

            <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 text-xs text-slate-400 space-y-2">
              <div className="flex items-center gap-2 text-slate-200 font-medium">
                <HelpCircle className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                <span>Panduan Singkat</span>
              </div>
              <p className="text-[11px] leading-relaxed text-slate-400">
                Ujian hanya dapat dimulai sesuai jadwal kelas Anda. Hindari berpindah tab selama ujian berlangsung.
              </p>
            </div>
          </>
        )}
      </nav>

      {/* Footer Info */}
      <div className="p-3.5 border-t border-slate-800 bg-slate-950 text-slate-400 text-xs">
        <div className="font-semibold text-white">CBT 46</div>
        <p className="text-[11px] text-slate-400 mt-0.5">
          SMK Negeri 46 Jakarta
        </p>
      </div>
    </aside>
  );

  return (
    <>
      {/* Desktop Static Sidebar */}
      <div className="hidden lg:flex shrink-0">{sidebarContent}</div>

      {/* Mobile Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
};
