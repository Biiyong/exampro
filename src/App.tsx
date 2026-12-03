/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext.tsx';
import { LoginPage } from './pages/LoginPage.tsx';
import { Navbar } from './components/Navbar.tsx';
import { Sidebar } from './components/Sidebar.tsx';
import { AdminDashboard } from './pages/AdminDashboard.tsx';
import { UserManagementPage } from './pages/UserManagementPage.tsx';
import { ClassManagementPage } from './pages/ClassManagementPage.tsx';
import { AuditLogPage } from './pages/AuditLogPage.tsx';
import { QuestionBankPage } from './pages/QuestionBankPage.tsx';
import { ExamManagementPage } from './pages/ExamManagementPage.tsx';
import { ExamSchedulePage } from './pages/ExamSchedulePage.tsx';
import { ExamTakingPage } from './pages/ExamTakingPage.tsx';
import { ExamResultsPage } from './pages/ExamResultsPage.tsx';
import { ExamMonitoringPage } from './pages/ExamMonitoringPage.tsx';
import { TeacherDashboard } from './pages/TeacherDashboard.tsx';
import { StudentDashboard } from './pages/StudentDashboard.tsx';
import { DatabaseBackupPage } from './pages/DatabaseBackupPage.tsx';
import { SystemSettingsPage } from './pages/SystemSettingsPage.tsx';
import { ProfileModal } from './components/ProfileModal.tsx';
import { Toast, ToastItem } from './components/Toast.tsx';
import { StudentExamAttempt, Question } from './types/index.ts';

function MainApp() {
  const { user, loading, isAdmin, isTeacher, isStudent } = useAuth();
  const [currentTab, setCurrentTab] = useState<string>('dashboard');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState<boolean>(false);
  const [profileOpen, setProfileOpen] = useState<boolean>(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // Active Exam Runner State (ONLY entered via StudentDashboard confirmation flow)
  const [activeExamSession, setActiveExamSession] = useState<{
    attempt: StudentExamAttempt;
    questions: Array<Omit<Question, 'deletedAt'> & { isSnapshot?: boolean }>;
    remainingSeconds: number;
    scheduleTitle: string;
  } | null>(null);

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'info') => {
    const id = `t_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  };

  const handleDismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  // Clear exam state on logout
  useEffect(() => {
    if (!user) {
      setActiveExamSession(null);
      setCurrentTab('dashboard');
    }
  }, [user]);

  // Guard against direct URL access to exam pages bypassing Dashboard Siswa
  useEffect(() => {
    const enforceRouteGuard = () => {
      const path = window.location.pathname || '/';
      const search = window.location.search || '';
      const hash = window.location.hash || '';
      const hasDeepExamPath =
        path !== '/' ||
        /exam|ujian|schedule|attempt/i.test(search) ||
        /exam|ujian|schedule|attempt/i.test(hash);

      if (hasDeepExamPath) {
        window.history.replaceState(null, '', '/');
        if (isStudent && !activeExamSession) {
          showToast('Silakan pilih dan konfirmasi ujian melalui Dashboard Siswa.', 'info');
        }
      }
    };

    enforceRouteGuard();
    window.addEventListener('popstate', enforceRouteGuard);
    window.addEventListener('hashchange', enforceRouteGuard);
    return () => {
      window.removeEventListener('popstate', enforceRouteGuard);
      window.removeEventListener('hashchange', enforceRouteGuard);
    };
  }, [isStudent, activeExamSession]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center text-white p-4">
        <div className="w-10 h-10 border-3 border-purple-500 border-t-transparent rounded-full animate-spin mb-4" />
        <p className="text-sm font-semibold tracking-wide text-slate-300">
          Memuat CBT 46 · SMK Negeri 46 Jakarta...
        </p>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <LoginPage onLoginSuccess={() => showToast('Selamat datang di CBT 46', 'success')} />
        <Toast toasts={toasts} onDismiss={handleDismissToast} />
      </>
    );
  }

  // 1. Active Student Exam Runner (full-screen distraction-free, entered ONLY from Dashboard Confirmation)
  if (isStudent && activeExamSession) {
    return (
      <>
        <ExamTakingPage
          initialAttempt={activeExamSession.attempt}
          initialQuestions={activeExamSession.questions}
          initialRemainingSeconds={activeExamSession.remainingSeconds}
          scheduleTitle={activeExamSession.scheduleTitle}
          onExit={() => {
            setActiveExamSession(null);
            setCurrentTab('dashboard');
          }}
          onShowToast={showToast}
        />
        <Toast toasts={toasts} onDismiss={handleDismissToast} />
      </>
    );
  }

  // 2. Student Dashboard (ALL student logins land here first)
  if (isStudent) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col font-sans">
        <Navbar onOpenProfile={() => setProfileOpen(true)} />
        <main className="flex-1 overflow-y-auto">
          <StudentDashboard
            onOpenProfile={() => setProfileOpen(true)}
            onShowToast={showToast}
            onStartExam={(att, qs, remSec, title) => {
              setActiveExamSession({
                attempt: att,
                questions: qs,
                remainingSeconds: remSec,
                scheduleTitle: title,
              });
            }}
          />
        </main>
        <ProfileModal
          isOpen={profileOpen}
          onClose={() => setProfileOpen(false)}
          onShowToast={showToast}
        />
        <Toast toasts={toasts} onDismiss={handleDismissToast} />
      </div>
    );
  }

  const teacherAllowedTabs = new Set(['dashboard', 'exams', 'results']);
  const effectiveTeacherTab = teacherAllowedTabs.has(currentTab) ? currentTab : 'dashboard';

  // 3. Admin & Teacher Workspace
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col font-sans transition-colors">
      <Navbar
        onOpenProfile={() => setProfileOpen(true)}
        onToggleMobileSidebar={() => setMobileSidebarOpen((v) => !v)}
      />

      <div className="flex-1 flex overflow-hidden">
        <Sidebar
          currentTab={isTeacher ? effectiveTeacherTab : currentTab}
          onSelectTab={setCurrentTab}
          onOpenProfile={() => setProfileOpen(true)}
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
        />

        <main className="flex-1 overflow-y-auto">
          {/* ADMINISTRATOR VIEWS */}
          {isAdmin && (
            <>
              {currentTab === 'dashboard' && (
                <AdminDashboard
                  onNavigate={setCurrentTab}
                  onOpenAddUser={() => setCurrentTab('users')}
                />
              )}
              {currentTab === 'users' && (
                <UserManagementPage onShowToast={showToast} />
              )}
              {currentTab === 'classes' && (
                <ClassManagementPage onShowToast={showToast} />
              )}
              {currentTab === 'audit' && (
                <AuditLogPage onShowToast={showToast} />
              )}
              {currentTab === 'questions' && (
                <QuestionBankPage onShowToast={showToast} />
              )}
              {currentTab === 'exams' && (
                <ExamManagementPage onShowToast={showToast} userRole="admin" onNavigate={setCurrentTab} />
              )}
              {currentTab === 'schedules' && (
                <ExamSchedulePage onShowToast={showToast} onNavigate={setCurrentTab} />
              )}
              {currentTab === 'monitoring' && (
                <ExamMonitoringPage onShowToast={showToast} userRole="admin" onNavigate={setCurrentTab} />
              )}
              {currentTab === 'results' && (
                <ExamResultsPage onShowToast={showToast} userRole="admin" onNavigate={setCurrentTab} />
              )}
              {currentTab === 'settings' && (
                <SystemSettingsPage onShowToast={showToast} />
              )}
              {currentTab === 'backup' && (
                <DatabaseBackupPage onShowToast={showToast} />
              )}
            </>
          )}

          {/* TEACHER VIEWS (Strictly 3 menu routes: dashboard, exams, results) */}
          {isTeacher && (
            <>
              {effectiveTeacherTab === 'dashboard' && (
                <TeacherDashboard
                  onOpenProfile={() => setProfileOpen(true)}
                  onShowToast={showToast}
                  onNavigate={setCurrentTab}
                />
              )}
              {effectiveTeacherTab === 'exams' && (
                <ExamManagementPage onShowToast={showToast} userRole="teacher" onNavigate={setCurrentTab} />
              )}
              {effectiveTeacherTab === 'results' && (
                <ExamResultsPage onShowToast={showToast} userRole="teacher" onNavigate={setCurrentTab} />
              )}
            </>
          )}
        </main>
      </div>

      <ProfileModal
        isOpen={profileOpen}
        onClose={() => setProfileOpen(false)}
        onShowToast={showToast}
      />

      <Toast toasts={toasts} onDismiss={handleDismissToast} />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <MainApp />
    </AuthProvider>
  );
}
