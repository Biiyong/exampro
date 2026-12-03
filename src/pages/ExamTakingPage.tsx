import React, { useState, useEffect, useRef } from 'react';
import {
  StudentExamAttempt,
  Question,
  StudentAnswerRecord,
  QuestionOption
} from '../types/index.ts';
import { examRunnerApi } from '../services/api.ts';
import { HexHeaderBanner } from '../components/HexHeaderBanner.tsx';
import {
  Clock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Flag,
  Save,
  ShieldAlert,
  Check,
  WifiOff,
  Maximize2,
  Minimize2,
  LayoutGrid,
  X
} from 'lucide-react';

interface ExamTakingPageProps {
  initialAttempt: StudentExamAttempt;
  initialQuestions: Array<Omit<Question, 'deletedAt'> & { isSnapshot?: boolean }>;
  initialRemainingSeconds: number;
  scheduleTitle: string;
  onExit: () => void;
  onShowToast: (message: string, type: 'success' | 'error' | 'info') => void;
}

export const ExamTakingPage: React.FC<ExamTakingPageProps> = ({
  initialAttempt,
  initialQuestions,
  initialRemainingSeconds,
  scheduleTitle,
  onExit,
  onShowToast,
}) => {
  const storageKey = `cbt46_pending_${initialAttempt.id}`;

  const [attempt, setAttempt] = useState<StudentExamAttempt>(() => {
    try {
      const cached = localStorage.getItem(storageKey);
      if (cached) {
        const parsed = JSON.parse(cached) as Record<string, StudentAnswerRecord>;
        return {
          ...initialAttempt,
          answers: { ...initialAttempt.answers, ...parsed },
        };
      }
    } catch {
      // ignore storage errors
    }
    return initialAttempt;
  });

  const [questions] = useState(initialQuestions);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [imageLoadError, setImageLoadError] = useState(false);
  const [optionImgErrors, setOptionImgErrors] = useState<Record<string, boolean>>({});

  // UI Accessibility & Distraction-Free Controls (Master Prompt Section G)
  const [fontScale, setFontScale] = useState<'sm' | 'md' | 'lg'>('md');
  const [focusMode, setFocusMode] = useState(false);
  const [paletteModalOpen, setPaletteModalOpen] = useState(false);

  // Server-synced countdown
  const [remainingSeconds, setRemainingSeconds] = useState(initialRemainingSeconds);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'offline'>('saved');
  const [lastSavedTime, setLastSavedTime] = useState<string>(new Date().toLocaleTimeString('id-ID'));

  // Submit Confirmation Modal
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [confirmAgreed, setConfirmAgreed] = useState(false);

  // Post Submission Screen State
  const [submitResult, setSubmitResult] = useState<{
    totalScore: number | null;
    maxScore: number;
    percentage: number | null;
    isPassed: boolean | null;
    passingScore: number;
    canViewResults: boolean;
    submittedAt: string;
    isAutomatic?: boolean;
  } | null>(null);

  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingQueueRef = useRef<Record<string, StudentAnswerRecord>>({});

  useEffect(() => {
    setImageLoadError(false);
    setOptionImgErrors({});
  }, [currentIndex]);

  // Restore pending unsynced answers on mount
  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, StudentAnswerRecord>;
        pendingQueueRef.current = parsed;
      }
    } catch {
      // ignore
    }
  }, [storageKey]);

  const persistPendingQueue = () => {
    try {
      if (Object.keys(pendingQueueRef.current).length === 0) {
        localStorage.removeItem(storageKey);
      } else {
        localStorage.setItem(storageKey, JSON.stringify(pendingQueueRef.current));
      }
    } catch {
      // ignore storage quota
    }
  };

  const flushPendingQueue = async (): Promise<boolean> => {
    const entries = Object.values(pendingQueueRef.current) as StudentAnswerRecord[];
    if (entries.length === 0) {
      setSaveStatus('saved');
      return true;
    }

    setSaveStatus('saving');
    let allOk = true;
    for (const ans of entries) {
      try {
        const res = await examRunnerApi.saveAnswer(attempt.id, {
          questionId: ans.questionId,
          selectedOptionIds: ans.selectedOptionIds,
          essayAnswer: ans.essayAnswer,
          isDoubtful: ans.isDoubtful,
          clientUpdatedAt: ans.clientUpdatedAt || ans.savedAt,
        });
        if (res.success) {
          const latest = pendingQueueRef.current[ans.questionId];
          if (latest && latest.clientUpdatedAt === ans.clientUpdatedAt) {
            delete pendingQueueRef.current[ans.questionId];
          }
        }
      } catch {
        allOk = false;
      }
    }
    persistPendingQueue();
    if (allOk && Object.keys(pendingQueueRef.current).length === 0) {
      setSaveStatus('saved');
      setLastSavedTime(new Date().toLocaleTimeString('id-ID'));
    } else {
      setSaveStatus('offline');
    }
    return allOk;
  };

  // Periodically retry pending queue & listen to online event
  useEffect(() => {
    if (submitResult) return;

    const retryInterval = setInterval(() => {
      if (Object.keys(pendingQueueRef.current).length > 0) {
        flushPendingQueue();
      }
    }, 4000);

    const handleOnline = () => {
      flushPendingQueue();
    };

    window.addEventListener('online', handleOnline);
    return () => {
      clearInterval(retryInterval);
      window.removeEventListener('online', handleOnline);
    };
  }, [attempt.id, submitResult]);

  // Countdown timer
  useEffect(() => {
    if (submitResult) return;

    const timer = setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          handleAutoSubmitTimeOut();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [submitResult]);

  const handleAutoSubmitTimeOut = async () => {
    setIsSubmitting(true);
    onShowToast('Waktu pengerjaan telah habis. Jawaban otomatis dikumpulkan.', 'info');
    try {
      await flushPendingQueue();
      const res = await examRunnerApi.submitExam(attempt.id, attempt.answers);
      if (res.success) {
        localStorage.removeItem(storageKey);
        setSubmitResult({
          totalScore: res.totalScore,
          maxScore: res.maxScore,
          percentage: res.percentage,
          isPassed: res.isPassed,
          passingScore: res.passingScore,
          canViewResults: res.canViewResults,
          submittedAt: new Date().toLocaleTimeString('id-ID'),
          isAutomatic: true,
        });
      }
    } catch (err: any) {
      onShowToast(err.message || 'Sesi berakhir', 'info');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Subtle server violation logging without disrupting exam UI
  useEffect(() => {
    if (submitResult) return;

    const handleVisibilityChange = () => {
      if (document.hidden) {
        examRunnerApi.recordViolation(attempt.id, 'tab_switch').catch(() => {});
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [attempt.id, submitResult]);

  const formatTime = (totalSeconds: number) => {
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  };

  const enqueueAndSaveAnswer = (ans: StudentAnswerRecord) => {
    pendingQueueRef.current[ans.questionId] = ans;
    persistPendingQueue();
    flushPendingQueue();
  };

  const currentQuestion = questions[currentIndex];
  const currentAnswer: StudentAnswerRecord = (attempt.answers && currentQuestion)
    ? attempt.answers[currentQuestion.id] || {
        questionId: currentQuestion.id,
        selectedOptionIds: [],
        essayAnswer: '',
        isDoubtful: false,
        savedAt: '',
      }
    : {
        questionId: '',
        selectedOptionIds: [],
        essayAnswer: '',
        isDoubtful: false,
        savedAt: '',
      };

  const handleSelectOption = (optId: string) => {
    if (!currentQuestion) return;

    let updatedOptionIds: string[] = [];
    if (currentQuestion.type === 'single_choice' || currentQuestion.type === 'true_false') {
      updatedOptionIds = [optId];
    } else if (currentQuestion.type === 'multiple_choice') {
      const existing = currentAnswer.selectedOptionIds || [];
      updatedOptionIds = existing.includes(optId)
        ? existing.filter((id) => id !== optId)
        : [...existing, optId];
    }

    const nowIso = new Date().toISOString();
    const updatedAnswer: StudentAnswerRecord = {
      ...currentAnswer,
      questionId: currentQuestion.id,
      selectedOptionIds: updatedOptionIds,
      savedAt: nowIso,
      clientUpdatedAt: nowIso,
    };

    setAttempt((prev) => ({
      ...prev,
      answers: {
        ...prev.answers,
        [currentQuestion.id]: updatedAnswer,
      },
    }));

    enqueueAndSaveAnswer(updatedAnswer);
  };

  const handleEssayChange = (text: string) => {
    if (!currentQuestion) return;

    const nowIso = new Date().toISOString();
    const updatedAnswer: StudentAnswerRecord = {
      ...currentAnswer,
      questionId: currentQuestion.id,
      essayAnswer: text,
      savedAt: nowIso,
      clientUpdatedAt: nowIso,
    };

    setAttempt((prev) => ({
      ...prev,
      answers: {
        ...prev.answers,
        [currentQuestion.id]: updatedAnswer,
      },
    }));

    pendingQueueRef.current[currentQuestion.id] = updatedAnswer;
    persistPendingQueue();

    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    setSaveStatus('saving');
    saveTimeoutRef.current = setTimeout(() => {
      flushPendingQueue();
    }, 600);
  };

  const handleToggleDoubtful = () => {
    if (!currentQuestion) return;

    const nowIso = new Date().toISOString();
    const updatedAnswer: StudentAnswerRecord = {
      ...currentAnswer,
      questionId: currentQuestion.id,
      isDoubtful: !currentAnswer.isDoubtful,
      savedAt: nowIso,
      clientUpdatedAt: nowIso,
    };

    setAttempt((prev) => ({
      ...prev,
      answers: {
        ...prev.answers,
        [currentQuestion.id]: updatedAnswer,
      },
    }));

    enqueueAndSaveAnswer(updatedAnswer);
  };

  const handleFinalSubmit = async () => {
    setIsSubmitting(true);
    try {
      await flushPendingQueue();
      const res = await examRunnerApi.submitExam(attempt.id, attempt.answers);
      if (res.success) {
        localStorage.removeItem(storageKey);
        setConfirmModalOpen(false);
        setSubmitResult({
          totalScore: res.totalScore,
          maxScore: res.maxScore,
          percentage: res.percentage,
          isPassed: res.isPassed,
          passingScore: res.passingScore,
          canViewResults: res.canViewResults,
          submittedAt: new Date().toLocaleTimeString('id-ID'),
        });
        onShowToast('Ujian Anda berhasil dikumpulkan.', 'success');
      }
    } catch (err: any) {
      onShowToast(err.message || 'Gagal mengumpulkan ujian', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const totalQuestions = questions.length;
  const answeredCount = questions.filter((q) => {
    const ans = attempt.answers[q.id];
    if (!ans) return false;
    return (ans.selectedOptionIds && ans.selectedOptionIds.length > 0) || (ans.essayAnswer && ans.essayAnswer.trim().length > 0);
  }).length;
  const doubtfulCount = questions.filter((q) => attempt.answers[q.id]?.isDoubtful).length;
  const unansweredCount = totalQuestions - answeredCount;

  const questionFontClass =
    fontScale === 'sm'
      ? 'text-xs sm:text-sm'
      : fontScale === 'lg'
      ? 'text-base sm:text-lg'
      : 'text-sm sm:text-base';

  const optionFontClass =
    fontScale === 'sm'
      ? 'text-xs'
      : fontScale === 'lg'
      ? 'text-sm sm:text-base'
      : 'text-xs sm:text-sm';

  // Post-Submission Receipt Screen
  if (submitResult) {
    return (
      <div className="min-h-screen bg-slate-100 dark:bg-slate-950 flex flex-col font-sans">
        <HexHeaderBanner>
          <div className="max-w-4xl mx-auto px-4 sm:px-6 py-4 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white text-blue-900 font-black text-sm flex items-center justify-center">
              46
            </div>
            <div>
              <div className="text-sm font-bold text-white">CBT 46</div>
              <div className="text-[11px] text-blue-100">SMK Negeri 46 Jakarta</div>
            </div>
          </div>
        </HexHeaderBanner>

        <div className="flex-1 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full p-6 sm:p-8 shadow-lg border border-slate-200 dark:border-slate-800 text-center space-y-6">
            <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 rounded-2xl flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-9 h-9" />
            </div>

            <div className="space-y-1">
              <span className="text-xs font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">
                Bukti Pengumpulan Jawaban
              </span>
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-slate-100">
                {submitResult.isAutomatic ? 'Waktu Habis & Ujian Tersimpan' : 'Ujian Berhasil Dikumpulkan'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Seluruh jawaban Anda telah tercatat resmi di server ujian sekolah.
              </p>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/70 p-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs space-y-2 text-left">
              <div className="flex justify-between py-1 border-b border-slate-200/70 dark:border-slate-700">
                <span className="text-slate-500 dark:text-slate-400">Peserta Ujian</span>
                <span className="font-bold text-slate-900 dark:text-slate-100">{attempt.studentName}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-200/70 dark:border-slate-700">
                <span className="text-slate-500 dark:text-slate-400">NIS</span>
                <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">{attempt.studentSchoolId}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-200/70 dark:border-slate-700">
                <span className="text-slate-500 dark:text-slate-400">Ujian</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">{scheduleTitle}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-200/70 dark:border-slate-700">
                <span className="text-slate-500 dark:text-slate-400">Waktu Pengumpulan</span>
                <span className="font-mono font-semibold text-slate-800 dark:text-slate-200 tabular-nums">{submitResult.submittedAt} WIB</span>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-500 dark:text-slate-400">Soal Dijawab</span>
                <span className="font-bold text-blue-700 dark:text-blue-400">{answeredCount} dari {totalQuestions} Soal</span>
              </div>
            </div>

            {submitResult.canViewResults && submitResult.totalScore !== null ? (
              <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-left space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-blue-900 dark:text-blue-200">Hasil Nilai Ujian</span>
                  <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${submitResult.isPassed ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>
                    {submitResult.isPassed ? 'LULUS KKM' : 'DI BAWAH KKM'}
                  </span>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-3xl font-black text-slate-900 dark:text-slate-100 font-mono tabular-nums">{submitResult.percentage}</span>
                  <span className="text-xs text-slate-600 dark:text-slate-300">
                    ({submitResult.totalScore} / {submitResult.maxScore} poin · KKM {submitResult.passingScore})
                  </span>
                </div>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs text-left flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                <span>
                  Jawaban Anda sudah tersimpan. Nilai akan diumumkan oleh guru setelah proses pemeriksaan selesai.
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={onExit}
              className="w-full py-3 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-bold text-sm transition-colors cursor-pointer"
            >
              Selesai & Keluar
            </button>
          </div>
        </div>
      </div>
    );
  }

  const timerWarning = remainingSeconds < 300;
  const timerNotice = remainingSeconds < 900;

  const renderPaletteGrid = (closeDrawer?: boolean) => (
    <>
      <div className="grid grid-cols-3 gap-1.5 text-[11px] text-slate-600 dark:text-slate-400">
        <div className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-blue-700 shrink-0" />
          <span>Dijawab</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-amber-400 shrink-0" />
          <span>Ragu</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 shrink-0" />
          <span>Belum</span>
        </div>
      </div>

      <div className="grid grid-cols-5 gap-2 overflow-y-auto max-h-72 p-1">
        {questions.map((q, idx) => {
          const ans = attempt.answers[q.id];
          const isAnswered =
            ans &&
            ((ans.selectedOptionIds && ans.selectedOptionIds.length > 0) ||
              (ans.essayAnswer && ans.essayAnswer.trim().length > 0));
          const isDoubtful = ans?.isDoubtful;
          const isActive = idx === currentIndex;

          let btnBg =
            'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700';
          if (isDoubtful) {
            btnBg = 'bg-amber-400 text-slate-900 font-bold border-amber-500';
          } else if (isAnswered) {
            btnBg = 'bg-blue-700 text-white font-bold border-blue-800';
          }

          return (
            <button
              key={q.id}
              type="button"
              onClick={() => {
                setCurrentIndex(idx);
                if (closeDrawer) setPaletteModalOpen(false);
              }}
              className={`h-10 rounded-lg font-mono text-xs font-bold border transition-colors cursor-pointer flex items-center justify-center relative ${btnBg} ${
                isActive ? 'ring-2 ring-slate-900 dark:ring-white ring-offset-1 dark:ring-offset-slate-900' : ''
              }`}
            >
              <span>{idx + 1}</span>
            </button>
          );
        })}
      </div>

      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs space-y-1.5">
        <div className="flex justify-between">
          <span className="text-slate-500 dark:text-slate-400">Sudah Dijawab:</span>
          <span className="font-bold text-blue-700 dark:text-blue-400 tabular-nums">{answeredCount}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-500 dark:text-slate-400">Ragu-Ragu:</span>
          <span className="font-bold text-amber-700 dark:text-amber-400 tabular-nums">{doubtfulCount}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-500 dark:text-slate-400">Belum Dijawab:</span>
          <span className="font-bold text-slate-600 dark:text-slate-300 tabular-nums">{unansweredCount}</span>
        </div>
      </div>

      <button
        type="button"
        onClick={() => {
          if (closeDrawer) setPaletteModalOpen(false);
          setConfirmModalOpen(true);
        }}
        className="w-full py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-bold text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer mt-auto"
      >
        <CheckCircle2 className="w-4 h-4" />
        <span>Kumpulkan Ujian</span>
      </button>
    </>
  );

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col font-sans select-none">
      {/* Compact SMKN 46 Blue Exam Top Bar */}
      <header className="bg-blue-900 dark:bg-blue-950 text-white border-b-2 border-blue-950 dark:border-blue-800 sticky top-0 z-30 px-3 sm:px-6 py-2.5">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
          {/* Left: Brand & Active Question Index */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-white text-blue-900 flex items-center justify-center font-black text-xs shrink-0">
              46
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-bold text-xs sm:text-sm text-white whitespace-nowrap">CBT 46</span>
                <span className="px-2 py-0.5 rounded bg-blue-800 border border-blue-600/60 text-[11px] font-mono font-bold text-blue-100 whitespace-nowrap tabular-nums">
                  Soal {currentIndex + 1}/{totalQuestions}
                </span>
              </div>
              {!focusMode && (
                <p className="hidden sm:block text-[11px] text-blue-100 truncate max-w-xs">{scheduleTitle}</p>
              )}
            </div>
          </div>

          {/* Right Controls: Zoom, Focus Mode, Daftar Soal, Autosave, Timer */}
          <div className="flex items-center gap-1.5 sm:gap-2.5">
            {/* Zoom Text Size Controls */}
            <div
              className="hidden sm:flex items-center bg-blue-950/70 border border-blue-700/70 rounded-lg p-0.5"
              aria-label="Ukuran Teks Soal"
            >
              <button
                type="button"
                onClick={() => setFontScale('sm')}
                title="Perkecil Teks"
                className={`px-2 py-1 rounded text-[11px] font-bold cursor-pointer transition-colors ${
                  fontScale === 'sm' ? 'bg-blue-600 text-white' : 'text-blue-200 hover:text-white'
                }`}
              >
                A-
              </button>
              <button
                type="button"
                onClick={() => setFontScale('md')}
                title="Ukuran Normal"
                className={`px-2 py-1 rounded text-[11px] font-bold cursor-pointer transition-colors ${
                  fontScale === 'md' ? 'bg-blue-600 text-white' : 'text-blue-200 hover:text-white'
                }`}
              >
                A
              </button>
              <button
                type="button"
                onClick={() => setFontScale('lg')}
                title="Perbesar Teks"
                className={`px-2 py-1 rounded text-[11px] font-bold cursor-pointer transition-colors ${
                  fontScale === 'lg' ? 'bg-blue-600 text-white' : 'text-blue-200 hover:text-white'
                }`}
              >
                A+
              </button>
            </div>

            {/* Focus Mode Toggle */}
            <button
              type="button"
              onClick={() => setFocusMode(!focusMode)}
              title={focusMode ? 'Keluar dari Mode Fokus' : 'Aktifkan Mode Fokus'}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                focusMode
                  ? 'bg-white text-blue-900 border-white'
                  : 'bg-blue-950/60 hover:bg-blue-800 border-blue-700/70 text-blue-100'
              }`}
            >
              {focusMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              <span className="hidden md:inline">{focusMode ? 'Keluar Fokus' : 'Mode Fokus'}</span>
            </button>

            {/* Daftar Soal Drawer Button (Always visible on mobile & when focusMode is active) */}
            <button
              type="button"
              onClick={() => setPaletteModalOpen(true)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-blue-800 hover:bg-blue-700 border border-blue-600/70 text-[11px] font-semibold text-white transition-colors cursor-pointer whitespace-nowrap ${
                focusMode ? '' : 'lg:hidden'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Daftar Soal</span>
            </button>

            {/* Autosave Status */}
            <div className="hidden xl:flex items-center gap-1.5 text-xs text-blue-100 bg-blue-950/60 px-2.5 py-1.5 rounded-lg border border-blue-800">
              {saveStatus === 'offline' ? (
                <WifiOff className="w-3.5 h-3.5 text-amber-400" />
              ) : (
                <Save className={`w-3.5 h-3.5 ${saveStatus === 'saving' ? 'text-blue-300' : 'text-emerald-400'}`} />
              )}
              <span className="text-[11px] whitespace-nowrap">
                {saveStatus === 'saving'
                  ? 'Menyimpan...'
                  : saveStatus === 'offline'
                  ? 'Tersimpan lokal'
                  : `Tersimpan (${lastSavedTime})`}
              </span>
            </div>

            {/* Countdown Timer */}
            <div
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border font-mono font-bold text-xs sm:text-sm tabular-nums ${
                timerWarning
                  ? 'bg-red-900/90 text-red-100 border-red-400'
                  : timerNotice
                  ? 'bg-amber-900/80 text-amber-100 border-amber-400'
                  : 'bg-blue-950 text-white border-blue-700'
              }`}
            >
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>{formatTime(remainingSeconds)}</span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div
        className={`mx-auto w-full flex-1 p-3 sm:p-5 flex flex-col lg:flex-row gap-4 sm:gap-6 ${
          focusMode ? 'max-w-4xl' : 'max-w-7xl'
        }`}
      >
        {/* Question Card */}
        <main className="flex-1 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50 dark:bg-slate-950">
            <div className="flex items-center gap-2.5">
              <span className="px-3 py-1 rounded-lg bg-blue-700 text-white font-bold text-xs sm:text-sm">
                Soal {currentIndex + 1}
              </span>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                dari {totalQuestions} Soal
              </span>
            </div>

            <div className="flex items-center gap-2">
              {/* Mobile Zoom Controls */}
              <div className="flex sm:hidden items-center bg-slate-200 dark:bg-slate-800 rounded-lg p-0.5">
                <button
                  type="button"
                  onClick={() => setFontScale('sm')}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                    fontScale === 'sm' ? 'bg-blue-700 text-white' : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  A-
                </button>
                <button
                  type="button"
                  onClick={() => setFontScale('md')}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                    fontScale === 'md' ? 'bg-blue-700 text-white' : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  A
                </button>
                <button
                  type="button"
                  onClick={() => setFontScale('lg')}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                    fontScale === 'lg' ? 'bg-blue-700 text-white' : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  A+
                </button>
              </div>

              <span className="text-[11px] font-semibold text-blue-700 dark:text-blue-400">
                {currentQuestion?.type === 'single_choice' && 'Pilihan Ganda'}
                {currentQuestion?.type === 'multiple_choice' && 'Pilihan Ganda Kompleks'}
                {currentQuestion?.type === 'true_false' && 'Benar / Salah'}
                {currentQuestion?.type === 'short_answer' && 'Isian Singkat'}
              </span>
            </div>
          </div>

          <div className="p-4 sm:p-6 flex-1 overflow-y-auto space-y-5">
            <div className="bg-slate-50 dark:bg-slate-800/70 p-4 rounded-xl border border-slate-200 dark:border-slate-700 space-y-3">
              <div className={`${questionFontClass} font-medium text-slate-900 dark:text-slate-100 leading-relaxed whitespace-pre-line`}>
                {currentQuestion?.questionText}
              </div>

              {currentQuestion?.imageUrl && (
                <div className="pt-1">
                  {!imageLoadError ? (
                    <img
                      src={currentQuestion.imageUrl}
                      alt={currentQuestion.attachmentName || `Ilustrasi Soal ${currentIndex + 1}`}
                      referrerPolicy="no-referrer"
                      onError={() => setImageLoadError(true)}
                      className="max-h-72 rounded-xl border border-slate-200 dark:border-slate-700 object-contain bg-white dark:bg-slate-900 p-1"
                    />
                  ) : (
                    <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-500">
                      Gambar lampiran soal gagal dimuat.
                    </div>
                  )}
                </div>
              )}
            </div>

            {currentQuestion &&
              (currentQuestion.type === 'single_choice' ||
                currentQuestion.type === 'multiple_choice' ||
                currentQuestion.type === 'true_false') && (
                <div className="space-y-2.5 pt-1">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400 block">
                    {currentQuestion.type === 'multiple_choice'
                      ? 'Pilih satu atau lebih jawaban yang tepat:'
                      : 'Pilih salah satu jawaban yang paling tepat:'}
                  </span>

                  <div className="space-y-2">
                    {currentQuestion.options.map((opt: QuestionOption) => {
                      const isSelected = (currentAnswer.selectedOptionIds || []).includes(opt.id);

                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleSelectOption(opt.id)}
                          className={`w-full p-3.5 rounded-xl border text-left flex items-start gap-3 transition-colors cursor-pointer ${
                            isSelected
                              ? 'border-blue-700 bg-blue-50 dark:bg-blue-950/50 text-slate-900 dark:text-slate-100'
                              : 'border-slate-200 dark:border-slate-700 hover:border-blue-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          <div
                            className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-xs shrink-0 ${
                              isSelected
                                ? 'bg-blue-700 text-white'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                            }`}
                          >
                            {opt.label}
                          </div>
                          <div className={`flex-1 ${optionFontClass} pt-1 leading-relaxed space-y-2`}>
                            <div>{opt.text}</div>
                            {opt.imageUrl && !optionImgErrors[opt.id] && (
                              <img
                                src={opt.imageUrl}
                                alt={`Lampiran Pilihan ${opt.label}`}
                                referrerPolicy="no-referrer"
                                onError={() => setOptionImgErrors((prev) => ({ ...prev, [opt.id]: true }))}
                                className="max-h-40 rounded-lg border border-slate-200 dark:border-slate-700 object-contain bg-white dark:bg-slate-900 p-1"
                              />
                            )}
                          </div>
                          {isSelected && (
                            <div className="w-5 h-5 rounded-full bg-blue-700 text-white flex items-center justify-center shrink-0 mt-1">
                              <Check className="w-3 h-3" />
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

            {currentQuestion && currentQuestion.type === 'short_answer' && (
              <div className="space-y-2 pt-1">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                  Jawaban Isian Singkat:
                </label>
                <input
                  type="text"
                  value={currentAnswer.essayAnswer || ''}
                  onChange={(e) => handleEssayChange(e.target.value)}
                  placeholder="Ketik jawaban singkat Anda secara tepat di sini..."
                  className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-600 focus:bg-white dark:focus:bg-slate-900"
                />
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                  <span>{(currentAnswer.essayAnswer || '').length} karakter</span>
                  <span>Penyimpanan otomatis aktif</span>
                </div>
              </div>
            )}
          </div>

          <div className="p-3 sm:p-4 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={() => setCurrentIndex((prev) => Math.max(0, prev - 1))}
              disabled={currentIndex === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 font-semibold text-xs hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Sebelumnya</span>
            </button>

            <button
              type="button"
              onClick={handleToggleDoubtful}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs transition-colors cursor-pointer ${
                currentAnswer.isDoubtful
                  ? 'bg-amber-400 text-slate-900'
                  : 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800 hover:bg-amber-100'
              }`}
            >
              <Flag className={`w-3.5 h-3.5 ${currentAnswer.isDoubtful ? 'fill-current' : ''}`} />
              <span>{currentAnswer.isDoubtful ? 'Ditandai Ragu' : 'Ragu-Ragu'}</span>
            </button>

            {currentIndex < totalQuestions - 1 ? (
              <button
                type="button"
                onClick={() => setCurrentIndex((prev) => Math.min(totalQuestions - 1, prev + 1))}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-bold text-xs transition-colors cursor-pointer"
              >
                <span>Berikutnya</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-bold text-xs transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Selesai Ujian</span>
              </button>
            )}
          </div>
        </main>

        {/* Desktop Right Column: Question Palette (hidden in Focus Mode) */}
        {!focusMode && (
          <aside className="hidden lg:flex w-72 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs p-5 flex-col space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <h4 className="font-bold text-slate-900 dark:text-slate-100 text-sm">Navigasi Nomor Soal</h4>
              <span className="text-[11px] font-mono font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                {answeredCount}/{totalQuestions}
              </span>
            </div>

            {renderPaletteGrid(false)}
          </aside>
        )}
      </div>

      {/* Daftar Soal Slide-Over / Modal Drawer (for Mobile & Focus Mode) */}
      {paletteModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-sm w-full p-5 shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <div>
                <h4 className="font-bold text-slate-900 dark:text-slate-100 text-sm">Daftar Nomor Soal</h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {answeredCount} dari {totalQuestions} soal terjawab
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPaletteModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                aria-label="Tutup daftar soal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {renderPaletteGrid(true)}
          </div>
        </div>
      )}

      {/* Submit Confirmation Modal */}
      {confirmModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="w-11 h-11 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 flex items-center justify-center">
              <CheckCircle2 className="w-6 h-6" />
            </div>

            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Konfirmasi Pengumpulan Jawaban</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Pastikan seluruh jawaban sudah diperiksa sebelum mengakhiri ujian.
              </p>
            </div>

            <div className="p-3.5 bg-slate-50 dark:bg-slate-800/70 rounded-xl border border-slate-200 dark:border-slate-700 text-xs space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-slate-300">Total Soal:</span>
                <span className="font-bold text-slate-900 dark:text-slate-100">{totalQuestions}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-slate-300">Soal Dijawab:</span>
                <span className="font-bold text-emerald-700 dark:text-emerald-400">{answeredCount}</span>
              </div>
              {doubtfulCount > 0 && (
                <div className="flex justify-between text-amber-700 dark:text-amber-400 font-semibold">
                  <span>Masih Ragu-Ragu:</span>
                  <span>{doubtfulCount} Soal</span>
                </div>
              )}
              {unansweredCount > 0 && (
                <div className="flex justify-between text-red-600 dark:text-red-400 font-semibold">
                  <span>Belum Dijawab:</span>
                  <span>{unansweredCount} Soal</span>
                </div>
              )}
            </div>

            <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={confirmAgreed}
                onChange={(e) => setConfirmAgreed(e.target.checked)}
                className="mt-0.5 rounded text-blue-700 focus:ring-blue-600 cursor-pointer"
              />
              <span>
                Saya yakin ingin mengumpulkan seluruh jawaban ujian. Lembar jawaban tidak dapat dibuka kembali setelah dikirim.
              </span>
            </label>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Lanjutkan Mengerjakan
              </button>
              <button
                type="button"
                disabled={!confirmAgreed || isSubmitting}
                onClick={handleFinalSubmit}
                className="px-5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-bold text-xs disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                {isSubmitting ? 'Mengumpulkan...' : 'Ya, Kumpulkan Jawaban'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
