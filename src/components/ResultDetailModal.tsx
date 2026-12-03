import React, { useState, useEffect } from 'react';
import {
  X,
  Award,
  CheckCircle2,
  XCircle,
  Clock,
  User,
  BookOpen,
  FileText,
  History,
  Eye,
  EyeOff
} from 'lucide-react';
import { ExamResultRecord, QuestionScoreRecord, GradeChangeLog } from '../types/index.ts';
import { resultsApi } from '../services/api.ts';

interface ResultDetailModalProps {
  isOpen: boolean;
  resultId: string | null;
  onClose: () => void;
  onShowToast: (message: string, type: 'success' | 'error' | 'info') => void;
  onRefreshParent?: () => void;
  userRole?: string;
}

export const ResultDetailModal: React.FC<ResultDetailModalProps> = ({
  isOpen,
  resultId,
  onClose,
  onShowToast,
  onRefreshParent,
  userRole = 'admin',
}) => {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ExamResultRecord | null>(null);
  const [questionScores, setQuestionScores] = useState<QuestionScoreRecord[]>([]);
  const [changeLogs, setChangeLogs] = useState<GradeChangeLog[]>([]);
  const [activeTab, setActiveTab] = useState<'questions' | 'logs'>('questions');
  const [publishing, setPublishing] = useState(false);

  useEffect(() => {
    if (isOpen && resultId) {
      fetchDetails();
    } else {
      setResult(null);
      setQuestionScores([]);
      setChangeLogs([]);
      setActiveTab('questions');
    }
  }, [isOpen, resultId]);

  const fetchDetails = async () => {
    if (!resultId) return;
    setLoading(true);
    try {
      const data = await resultsApi.getResultDetails(resultId);
      if (data.success) {
        setResult(data.result);
        setQuestionScores(data.questionScores || []);
        setChangeLogs(data.gradeChangeLogs || []);
      } else {
        onShowToast(data.message || 'Gagal memuat rincian hasil', 'error');
        onClose();
      }
    } catch (err: any) {
      onShowToast(err.message || 'Terjadi kesalahan saat memuat rincian hasil', 'error');
      onClose();
    } finally {
      setLoading(false);
    }
  };

  const handleTogglePublish = async () => {
    if (!result || userRole !== 'admin') return;
    setPublishing(true);
    try {
      const data = result.isPublished
        ? await resultsApi.unpublishResult(result.id, 'Penarikan publikasi manual untuk peninjauan')
        : await resultsApi.publishResult(result.id, 'Publikasi hasil nilai ujian');

      if (data.success) {
        onShowToast(data.message, 'success');
        fetchDetails();
        if (onRefreshParent) onRefreshParent();
      } else {
        onShowToast(data.message || 'Gagal mengubah status publikasi', 'error');
      }
    } catch (err: any) {
      onShowToast(err.message || 'Gagal menghubungi server', 'error');
    } finally {
      setPublishing(false);
    }
  };

  if (!isOpen) return null;

  const canViewAnswerKey = userRole === 'admin' || userRole === 'teacher';
  const canPublish = userRole === 'admin';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fade-in">
      <div className="relative w-full max-w-4xl max-h-[92vh] flex flex-col bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-slate-900 dark:bg-slate-950 text-white border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-purple-600/30 border border-purple-500/40 text-purple-300">
              <Award className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-base text-slate-100 flex items-center gap-2">
                Rincian Lembar Jawaban & Nilai Ujian
                {result?.isPublished ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    <Eye className="w-3 h-3" /> Dipublikasikan
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                    <EyeOff className="w-3 h-3" /> Draf / Belum Publikasi
                  </span>
                )}
              </h3>
              <p className="text-xs text-slate-400">
                CBT 46 · SMK Negeri 46 Jakarta
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {loading ? (
            <div className="py-20 flex flex-col items-center justify-center gap-3">
              <div className="w-8 h-8 border-3 border-blue-600 border-t-transparent rounded-full animate-spin" />
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Memuat rincian hasil ujian...</p>
            </div>
          ) : result ? (
            <>
              {/* Student and Exam Meta Card */}
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                    <User className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Peserta:</span>
                    <strong className="text-slate-800 dark:text-slate-100 text-sm font-semibold">{result.studentName}</strong>
                    <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono text-[10px]">
                      NISN: {result.studentSchoolId}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                    <span className="font-medium text-slate-500 dark:text-slate-400">Kelas:</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-100">{result.studentClass}</span>
                    <span className="text-slate-400">•</span>
                    <span className="font-medium text-slate-500 dark:text-slate-400">Sesi:</span>
                    <span className="text-slate-700 dark:text-slate-300">{result.sessionName}</span>
                  </div>
                </div>

                <div className="space-y-1.5 md:text-right">
                  <div className="flex items-center md:justify-end gap-2 text-slate-700 dark:text-slate-300">
                    <BookOpen className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                    <span className="font-bold text-slate-900 dark:text-slate-100">{result.examTitle}</span>
                  </div>
                  <div className="flex items-center md:justify-end gap-2 text-slate-500 dark:text-slate-400 text-[11px]">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <span>Dikumpulkan: {new Date(result.submittedAt).toLocaleString('id-ID')}</span>
                  </div>
                </div>
              </div>

              {/* Score Highlight Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl bg-blue-50/70 dark:bg-blue-900/20 border border-blue-100 dark:border-blue-800/60 flex flex-col">
                  <span className="text-[11px] font-medium text-blue-700 dark:text-blue-300">Poin Diperoleh</span>
                  <div className="mt-1 flex items-baseline gap-1">
                    <span className="text-2xl font-bold text-blue-900 dark:text-blue-100">{result.totalPointsEarned}</span>
                    <span className="text-xs text-blue-600 dark:text-blue-400">/ {result.totalPointsMax} pt</span>
                  </div>
                  <span className="text-[10px] text-blue-600/80 dark:text-blue-400/80 mt-0.5">Bobot murni</span>
                </div>

                <div className="p-3.5 rounded-xl bg-purple-50/70 dark:bg-purple-900/20 border border-purple-100 dark:border-purple-800/60 flex flex-col">
                  <span className="text-[11px] font-medium text-purple-700 dark:text-purple-300">Nilai Akhir (Skala 100)</span>
                  <div className="mt-1">
                    <span className="text-2xl font-black text-purple-900 dark:text-purple-200 font-mono">
                      {result.finalScore ?? '-'}
                    </span>
                  </div>
                  <span className="text-[10px] text-purple-600/80 dark:text-purple-400/80 mt-0.5">
                    KKM: {result.passingScore}
                  </span>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-col">
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">Status Kelulusan</span>
                  <div className="mt-1">
                    {result.isPassed === null ? (
                      <span className="inline-flex px-2 py-0.5 rounded text-xs font-semibold bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        Belum Selesai
                      </span>
                    ) : result.isPassed ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> LULUS
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-red-100 dark:bg-red-900/40 text-red-800 dark:text-red-300 border border-red-300 dark:border-red-700">
                        <XCircle className="w-3.5 h-3.5 text-red-600 dark:text-red-400" /> REMEDIAL
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {result.correctCount} Benar • {result.wrongCount} Salah
                  </span>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex flex-col">
                  <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">Status Penilaian</span>
                  <div className="mt-1">
                    {result.gradingStatus === 'ready_to_publish' ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-blue-100 dark:bg-blue-900/40 text-blue-800 dark:text-blue-300">
                        Siap Publikasi
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300">
                        {result.isPublished ? 'Dipublikasikan' : 'Selesai'}
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Penilaian otomatis penuh
                  </span>
                </div>
              </div>

              {/* Navigation Tabs */}
              <div className="border-b border-slate-200 dark:border-slate-800 flex gap-4">
                <button
                  onClick={() => setActiveTab('questions')}
                  className={`pb-2.5 text-xs font-semibold flex items-center gap-2 border-b-2 transition ${
                    activeTab === 'questions'
                      ? 'border-blue-600 dark:border-purple-400 text-blue-600 dark:text-purple-400'
                      : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <FileText className="w-4 h-4" />
                  Rincian Butir Soal ({questionScores.length})
                </button>
                {changeLogs.length > 0 && (
                  <button
                    onClick={() => setActiveTab('logs')}
                    className={`pb-2.5 text-xs font-semibold flex items-center gap-2 border-b-2 transition ${
                      activeTab === 'logs'
                        ? 'border-blue-600 dark:border-purple-400 text-blue-600 dark:text-purple-400'
                        : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    <History className="w-4 h-4" />
                    Riwayat Perubahan Nilai ({changeLogs.length})
                  </button>
                )}
              </div>

              {/* Tab 1: Questions Breakdown */}
              {activeTab === 'questions' && (
                <div className="space-y-3">
                  {questionScores.map((qs) => {
                    const studentAnswerText =
                      qs.questionType === 'short_answer'
                        ? (qs.essayAnswer || (qs.selectedOptionIds && qs.selectedOptionIds.join(', ')) || '<Tidak Menjawab>')
                        : (qs.selectedOptionIds && qs.selectedOptionIds.length > 0
                            ? qs.selectedOptionIds.join(', ')
                            : '<Tidak Menjawab>');

                    return (
                      <div
                        key={qs.id}
                        className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700 transition space-y-2 text-xs"
                      >
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex items-center gap-2">
                            <span className="w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold flex items-center justify-center text-xs">
                              {qs.questionNumber}
                            </span>
                            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 uppercase">
                              {qs.questionType.replace('_', ' ')}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            {qs.isCorrect === true ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300">
                                <CheckCircle2 className="w-3 h-3" /> Benar (+{qs.pointsEarned}/{qs.weight} pt)
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-red-100 dark:bg-red-900/40 text-red-800 dark:text-red-300">
                                <XCircle className="w-3 h-3" /> Salah ({qs.pointsEarned}/{qs.weight} pt)
                              </span>
                            )}
                          </div>
                        </div>

                        <p className="text-slate-800 dark:text-slate-100 font-medium whitespace-pre-wrap leading-relaxed">
                          {qs.questionText}
                        </p>

                        {/* Student answer details */}
                        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 text-[11px] space-y-1">
                          <div className="flex items-center gap-2 text-slate-600 dark:text-slate-400">
                            <span className="font-semibold text-slate-700 dark:text-slate-300">Jawaban Siswa:</span>
                            <span className="font-mono text-blue-700 dark:text-blue-400 font-bold">
                              {studentAnswerText}
                            </span>
                          </div>

                          {canViewAnswerKey && qs.correctOptionIds && qs.correctOptionIds.length > 0 && (
                            <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                              <span className="font-semibold text-emerald-700 dark:text-emerald-400">Kunci Jawaban:</span>
                              <span className="font-mono text-emerald-800 dark:text-emerald-300 font-bold">
                                {qs.correctOptionIds.join(', ')}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Tab 2: Change Logs */}
              {activeTab === 'logs' && (
                <div className="space-y-3">
                  {changeLogs.map((log) => (
                    <div
                      key={log.id}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-[11px]">
                        <span>Oleh: <strong className="text-slate-700 dark:text-slate-200">{log.changedByName}</strong> ({log.changedByRole})</span>
                        <span>{new Date(log.createdAt).toLocaleString('id-ID')}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-700 dark:text-slate-300">Perubahan Nilai:</span>
                        <span className="text-slate-500 dark:text-slate-400 line-through">{log.previousScore ?? '-'}</span>
                        <span className="text-slate-400">➔</span>
                        <strong className="text-purple-700 dark:text-purple-400 text-sm font-bold">{log.newScore}</strong>
                      </div>
                      <p className="text-slate-600 dark:text-slate-300 italic">"{log.reason}"</p>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : null}
        </div>

        {/* Modal Footer Actions */}
        <div className="px-6 py-4 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            {canPublish && result && (
              <button
                onClick={handleTogglePublish}
                disabled={publishing}
                className={`px-3 py-2 rounded-xl font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                  result.isPublished
                    ? 'border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-900/30 hover:bg-amber-100 dark:hover:bg-amber-900/50'
                    : 'bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed'
                }`}
              >
                {result.isPublished ? (
                  <>
                    <EyeOff className="w-3.5 h-3.5" />
                    Tarik Publikasi Nilai
                  </>
                ) : (
                  <>
                    <Eye className="w-3.5 h-3.5" />
                    Publikasikan Nilai ke Siswa
                  </>
                )}
              </button>
            )}
          </div>

          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-800 dark:bg-slate-700 text-white font-semibold hover:bg-slate-900 dark:hover:bg-slate-600 transition cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
