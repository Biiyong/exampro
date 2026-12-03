import React, { useState, useEffect } from 'react';
import {
  Award,
  Search,
  Download,
  RotateCcw,
  CheckCircle2,
  Eye,
  EyeOff,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  Users,
  RefreshCw,
  ExternalLink,
  Activity,
  BarChart3,
  X
} from 'lucide-react';
import { ExamResultRecord, Exam, SchoolClass, ExamItemAnalysisResponse } from '../types/index.ts';
import { resultsApi, examsApi, classesApi } from '../services/api.ts';
import { ResultDetailModal } from '../components/ResultDetailModal.tsx';
import { ExamMonitoringPage } from './ExamMonitoringPage.tsx';

interface ExamResultsPageProps {
  onShowToast: (message: string, type: 'success' | 'error' | 'info') => void;
  userRole?: string;
  onNavigate?: (tab: string) => void;
  embedded?: boolean;
}

const QUESTION_TYPE_LABELS: Record<string, string> = {
  single_choice: 'Pilihan Ganda',
  multiple_choice: 'Pilihan Kompleks',
  true_false: 'Benar / Salah',
  short_answer: 'Isian Singkat',
};

export const ExamResultsPage: React.FC<ExamResultsPageProps> = ({
  onShowToast,
  userRole = 'admin',
  embedded = false,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'results' | 'item-analysis' | 'monitoring'>('results');
  const [results, setResults] = useState<ExamResultRecord[]>([]);
  const [stats, setStats] = useState({
    totalParticipants: 0,
    submittedCount: 0,
    waitingEssayCount: 0,
    finalGradeCount: 0,
    averageFinalScore: null as number | null,
    publishedCount: 0,
    passedCount: 0,
  });
  const [loading, setLoading] = useState(false);
  const [exams, setExams] = useState<Exam[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedClass, setSelectedClass] = useState('all');
  const [selectedExam, setSelectedExam] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [exporting, setExporting] = useState(false);

  // Item analysis state
  const [analysisExamId, setAnalysisExamId] = useState<string>('');
  const [itemAnalysis, setItemAnalysis] = useState<ExamItemAnalysisResponse | null>(null);
  const [loadingAnalysis, setLoadingAnalysis] = useState(false);

  // Modals state
  const [selectedResultId, setSelectedResultId] = useState<string | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [regradeTarget, setRegradeTarget] = useState<ExamResultRecord | null>(null);
  const [regrading, setRegrading] = useState(false);

  useEffect(() => {
    fetchExams();
    fetchClasses();
  }, []);

  useEffect(() => {
    if (activeSubTab === 'results') {
      fetchResults();
    } else if (activeSubTab === 'item-analysis' && analysisExamId) {
      fetchItemAnalysis(analysisExamId);
    }
  }, [searchQuery, selectedClass, selectedExam, selectedStatus, currentPage, activeSubTab, analysisExamId]);

  const fetchExams = async () => {
    try {
      const data = await examsApi.getExams();
      if (data.success) {
        const list = data.exams || [];
        setExams(list);
        if (list.length > 0 && !analysisExamId) {
          setAnalysisExamId(list[0].id);
        }
      }
    } catch {
      // ignore
    }
  };

  const fetchClasses = async () => {
    try {
      const data = await classesApi.getClasses();
      if (data.success) {
        setClasses(data.classes || []);
      }
    } catch {
      // ignore
    }
  };

  const fetchResults = async () => {
    setLoading(true);
    try {
      const data = await resultsApi.getResults({
        page: currentPage,
        limit: 15,
        search: searchQuery.trim() || undefined,
        studentClass: selectedClass !== 'all' ? selectedClass : undefined,
        examId: selectedExam !== 'all' ? selectedExam : undefined,
        status: selectedStatus !== 'all' ? selectedStatus : undefined,
      });

      if (data.success) {
        setResults(data.results || []);
        if (data.stats) setStats(data.stats);
        const total = data.total || 0;
        setTotalPages(Math.max(1, Math.ceil(total / 15)));
      }
    } catch (err: any) {
      onShowToast(err.message || 'Gagal memuat hasil ujian', 'error');
    } finally {
      setLoading(false);
    }
  };

  const fetchItemAnalysis = async (examId: string) => {
    if (!examId) return;
    setLoadingAnalysis(true);
    try {
      const data = await resultsApi.getItemAnalysis(examId);
      if (data.success) {
        setItemAnalysis({
          exam: data.exam,
          participantCount: data.participantCount,
          averageScore: data.averageScore,
          questions: data.questions || [],
        });
      }
    } catch (err: any) {
      onShowToast(err.message || 'Gagal memuat analisis butir soal', 'error');
      setItemAnalysis(null);
    } finally {
      setLoadingAnalysis(false);
    }
  };

  const handleExportCSV = async () => {
    setExporting(true);
    try {
      const blob = await resultsApi.exportCsvBlob({
        studentClass: selectedClass !== 'all' ? selectedClass : undefined,
        examId: selectedExam !== 'all' ? selectedExam : undefined,
      });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `rekap-nilai-cbt46-${Date.now()}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);

      onShowToast('Laporan rekapitulasi nilai berhasil diunduh (CSV)', 'success');
    } catch (err: any) {
      onShowToast(err.message || 'Gagal mengunduh file laporan CSV', 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleTogglePublish = async (result: ExamResultRecord) => {
    if (userRole !== 'admin') return;
    try {
      const res = result.isPublished
        ? await resultsApi.unpublishResult(result.id, 'Penarikan publikasi nilai dari tabel hasil')
        : await resultsApi.publishResult(result.id, 'Publikasi nilai dari tabel hasil');
      if (res.success) {
        onShowToast(res.message, 'success');
        fetchResults();
      }
    } catch (err: any) {
      onShowToast(err.message || 'Gagal mengubah status publikasi', 'error');
    }
  };

  const handleConfirmRegrade = async () => {
    if (!regradeTarget) return;
    setRegrading(true);
    try {
      const data = await resultsApi.regradeResult(regradeTarget.id);
      if (data.success) {
        onShowToast(
          `Nilai berhasil dihitung ulang: ${data.result.finalScore ?? '-'}`,
          'success'
        );
        setRegradeTarget(null);
        fetchResults();
      }
    } catch (err: any) {
      onShowToast(err.message || 'Gagal menilai ulang', 'error');
    } finally {
      setRegrading(false);
    }
  };

  const classOptions =
    classes.length > 0
      ? classes.map((c) => c.name)
      : ['XII DKV 1', 'XII MP 1', 'XII RPL 1', 'XII RPL 2', 'XII BR 1', 'XII AKL 1'];

  return (
    <div className={embedded ? 'space-y-6' : 'p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6'}>
      {/* Sub-navigation tabs when standalone */}
      {!embedded && (
        <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
          <button
            onClick={() => setActiveSubTab('results')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeSubTab === 'results'
                ? 'bg-slate-900 dark:bg-purple-600 text-white shadow-sm'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <Award className="w-4 h-4 text-purple-400" />
            <span>{userRole === 'teacher' ? 'Hasil Ujian Saya' : 'Hasil & Nilai Siswa'}</span>
          </button>

          <button
            onClick={() => {
              if (selectedExam !== 'all') {
                setAnalysisExamId(selectedExam);
              } else if (!analysisExamId && exams.length > 0) {
                setAnalysisExamId(exams[0].id);
              }
              setActiveSubTab('item-analysis');
            }}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeSubTab === 'item-analysis'
                ? 'bg-slate-900 dark:bg-purple-600 text-white shadow-sm'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <BarChart3 className="w-4 h-4 text-purple-400" />
            <span>Analisis Soal</span>
          </button>

          {(userRole === 'admin' || userRole === 'teacher') && (
            <button
              onClick={() => setActiveSubTab('monitoring')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeSubTab === 'monitoring'
                  ? 'bg-slate-900 dark:bg-purple-600 text-white shadow-sm'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Activity className="w-4 h-4 text-purple-400" />
              <span>Monitoring Sesi</span>
            </button>
          )}
        </div>
      )}

      {activeSubTab === 'monitoring' && (userRole === 'admin' || userRole === 'teacher') ? (
        <ExamMonitoringPage onShowToast={onShowToast} userRole={userRole} embedded />
      ) : activeSubTab === 'item-analysis' ? (
        <div className="space-y-6">
          {/* Item Analysis Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight">
                Analisis Butir Soal
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Evaluasi tingkat kesukaran, persentase ketepatan jawaban, dan efektivitas tiap butir soal otomatis CBT 46.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={analysisExamId}
                onChange={(e) => setAnalysisExamId(e.target.value)}
                aria-label="Pilih Paket Ujian untuk Analisis Soal"
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-purple-500 max-w-xs"
              >
                {exams.length === 0 ? (
                  <option value="">Belum ada paket ujian</option>
                ) : (
                  exams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.title} ({ex.subjectName})
                    </option>
                  ))
                )}
              </select>

              <button
                onClick={() => analysisExamId && fetchItemAnalysis(analysisExamId)}
                disabled={!analysisExamId || loadingAnalysis}
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition cursor-pointer disabled:opacity-50"
                title="Muat Ulang Analisis Soal"
              >
                <RefreshCw className={`w-4 h-4 ${loadingAnalysis ? 'animate-spin text-purple-600' : ''}`} />
              </button>
            </div>
          </div>

          {itemAnalysis && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Total Peserta Selesai</span>
                <div className="text-2xl font-black text-slate-900 dark:text-slate-100 font-mono mt-1 tabular-nums">
                  {itemAnalysis.participantCount}
                </div>
              </div>
              <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-purple-200 dark:border-purple-800/60 shadow-xs">
                <span className="text-[11px] font-medium text-purple-700 dark:text-purple-400">Rata-rata Skor</span>
                <div className="text-2xl font-black text-purple-900 dark:text-purple-300 font-mono mt-1 tabular-nums">
                  {itemAnalysis.averageScore !== null ? itemAnalysis.averageScore : '-'}
                </div>
              </div>
              <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Nilai KKM</span>
                <div className="text-2xl font-black text-slate-900 dark:text-slate-100 font-mono mt-1 tabular-nums">
                  {itemAnalysis.exam.passingScore}
                </div>
              </div>
              <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Jumlah Butir Soal</span>
                <div className="text-2xl font-black text-slate-900 dark:text-slate-100 font-mono mt-1 tabular-nums">
                  {itemAnalysis.questions.length}
                </div>
              </div>
            </div>
          )}

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-900 dark:bg-slate-950 border-b border-slate-800 text-slate-200 uppercase tracking-wider text-[10px] font-bold">
                    <th className="py-3 px-4 w-12 text-center">No</th>
                    <th className="py-3 px-4">Pertanyaan & Tipe Soal</th>
                    <th className="py-3 px-3 text-center">Bobot</th>
                    <th className="py-3 px-3 text-center">Benar</th>
                    <th className="py-3 px-3 text-center">Salah</th>
                    <th className="py-3 px-3 text-center">Kosong</th>
                    <th className="py-3 px-4">Tingkat Ketepatan (%)</th>
                    <th className="py-3 px-4 text-center">Tingkat Kesukaran</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {loadingAnalysis ? (
                    <tr>
                      <td colSpan={8} className="py-16 text-center text-slate-400">
                        <div className="w-6 h-6 border-2 border-purple-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                        Menghitung analisis butir soal...
                      </td>
                    </tr>
                  ) : !itemAnalysis || itemAnalysis.questions.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-16 text-center text-slate-400">
                        <BarChart3 className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-700 mb-2" />
                        <p className="font-semibold text-slate-600 dark:text-slate-300">
                          Belum ada data butir soal untuk ujian ini.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    itemAnalysis.questions.map((q) => {
                      const diffBadge =
                        q.difficultyIndex === 'Mudah'
                          ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                          : q.difficultyIndex === 'Sedang'
                          ? 'bg-blue-100 dark:bg-blue-900/40 text-blue-800 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                          : q.difficultyIndex === 'Sukar'
                          ? 'bg-rose-100 dark:bg-rose-900/40 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700';

                      return (
                        <tr key={q.questionId} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="py-3.5 px-4 text-center font-mono font-bold text-slate-500 dark:text-slate-400">
                            {q.questionNumber}
                          </td>
                          <td className="py-3.5 px-4 max-w-md">
                            <p className="font-medium text-slate-900 dark:text-slate-100 line-clamp-2">
                              {q.questionText}
                            </p>
                            <span className="inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                              {QUESTION_TYPE_LABELS[q.questionType] || q.questionType}
                            </span>
                          </td>
                          <td className="py-3.5 px-3 text-center font-mono font-bold text-slate-700 dark:text-slate-300">
                            {q.weight}
                          </td>
                          <td className="py-3.5 px-3 text-center font-mono font-bold text-emerald-700 dark:text-emerald-400">
                            {q.correctCount}
                          </td>
                          <td className="py-3.5 px-3 text-center font-mono font-bold text-red-600 dark:text-red-400">
                            {q.wrongCount}
                          </td>
                          <td className="py-3.5 px-3 text-center font-mono text-slate-500 dark:text-slate-400">
                            {q.emptyCount}
                          </td>
                          <td className="py-3.5 px-4 min-w-[160px]">
                            <div className="flex items-center gap-2">
                              <div className="flex-1 h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                                <div
                                  className="h-full bg-purple-600 rounded-full"
                                  style={{ width: `${Math.min(100, Math.max(0, q.correctRate))}%` }}
                                />
                              </div>
                              <span className="font-mono font-bold text-slate-800 dark:text-slate-200 w-10 text-right tabular-nums">
                                {q.correctRate}%
                              </span>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            <span className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${diffBadge}`}>
                              {q.difficultyIndex}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Header Banner */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight">
                {userRole === 'teacher' ? 'Hasil Ujian Saya' : 'Hasil Ujian & Nilai Siswa'}
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Rekapitulasi nilai otomatis penuh, analisis butir soal, status publikasi nilai, dan ekspor laporan CBT 46 · SMK Negeri 46 Jakarta.
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              {(userRole === 'admin' || userRole === 'teacher') && (
                <button
                  onClick={handleExportCSV}
                  disabled={exporting || results.length === 0}
                  className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-purple-600 hover:bg-slate-800 dark:hover:bg-purple-700 text-white text-xs font-semibold flex items-center gap-1.5 transition shadow-xs disabled:opacity-50 cursor-pointer"
                >
                  <Download className="w-4 h-4 text-purple-300 dark:text-white" />
                  {exporting ? 'Mengekspor...' : 'Ekspor Laporan (CSV)'}
                </button>
              )}
            </div>
          </div>

          {/* Stats KPI Overview Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Total Peserta Selesai</span>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono">{stats.totalParticipants}</span>
                <Users className="w-4 h-4 text-slate-400" />
              </div>
              <span className="text-[10px] text-slate-400 dark:text-slate-500 mt-1">Telah mengumpulkan</span>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Nilai Final Tersedia</span>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono">{stats.finalGradeCount}</span>
                <CheckCircle2 className="w-4 h-4 text-purple-600 dark:text-purple-400" />
              </div>
              <span className="text-[10px] text-slate-400 dark:text-slate-500 mt-1">Dinilai otomatis</span>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-purple-200 dark:border-purple-800/60 shadow-xs flex flex-col justify-between">
              <span className="text-[11px] font-medium text-purple-700 dark:text-purple-400">Rata-rata Nilai Final</span>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-2xl font-black text-purple-900 dark:text-purple-300 font-mono">
                  {stats.averageFinalScore !== null ? stats.averageFinalScore : '-'}
                </span>
                <TrendingUp className="w-4 h-4 text-purple-600 dark:text-purple-400" />
              </div>
              <span className="text-[10px] text-purple-600/80 dark:text-purple-400/80 mt-1">Skala 0 - 100</span>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800/60 shadow-xs flex flex-col justify-between">
              <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">Peserta Lulus (≥ KKM)</span>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-2xl font-bold text-emerald-900 dark:text-emerald-300 font-mono">{stats.passedCount}</span>
                <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                  {stats.finalGradeCount > 0
                    ? `${Math.round((stats.passedCount / stats.finalGradeCount) * 100)}%`
                    : '-'}
                </span>
              </div>
              <span className="text-[10px] text-emerald-600/80 dark:text-emerald-400/80 mt-1">Dari hasil final</span>
            </div>

            <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Status Terbit ke Siswa</span>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="text-2xl font-bold text-slate-900 dark:text-slate-100 font-mono">{stats.publishedCount}</span>
                <Eye className="w-4 h-4 text-emerald-500" />
              </div>
              <span className="text-[10px] text-slate-400 dark:text-slate-500 mt-1">Dapat dilihat siswa</span>
            </div>
          </div>

          {/* Filters & Search Toolbar */}
          <div className="p-4 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex-1 min-w-[240px] max-w-md relative">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Cari nama siswa, NISN, atau judul ujian..."
                className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-purple-500 bg-slate-50/50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 placeholder-slate-400"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Class Filter */}
              <div className="flex items-center gap-1.5">
                <span className="text-slate-400 font-medium">Kelas:</span>
                <select
                  value={selectedClass}
                  onChange={(e) => {
                    setSelectedClass(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500"
                >
                  <option value="all">Semua Kelas</option>
                  {classOptions.map((cls) => (
                    <option key={cls} value={cls}>
                      {cls}
                    </option>
                  ))}
                </select>
              </div>

              {/* Exam Filter */}
              <div className="flex items-center gap-1.5">
                <span className="text-slate-400 font-medium">Ujian:</span>
                <select
                  value={selectedExam}
                  onChange={(e) => {
                    setSelectedExam(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500 max-w-[180px] truncate"
                >
                  <option value="all">Semua Paket Ujian</option>
                  {exams.map((ex) => (
                    <option key={ex.id} value={ex.id}>
                      {ex.title}
                    </option>
                  ))}
                </select>
              </div>

              {/* Status Filter */}
              <div className="flex items-center gap-1.5">
                <span className="text-slate-400 font-medium">Status:</span>
                <select
                  value={selectedStatus}
                  onChange={(e) => {
                    setSelectedStatus(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500"
                >
                  <option value="all">Semua Status</option>
                  <option value="ready_to_publish">Siap Dipublikasikan</option>
                  <option value="published">Sudah Dipublikasikan</option>
                  <option value="unpublished">Belum Dipublikasikan</option>
                </select>
              </div>

              <button
                onClick={fetchResults}
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition cursor-pointer"
                title="Refresh Data"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-purple-600' : ''}`} />
              </button>
            </div>
          </div>

          {/* Main Results Table */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-900 dark:bg-slate-950 border-b border-slate-800 text-slate-200 uppercase tracking-wider text-[10px] font-bold">
                    <th className="py-3 px-4 w-12 text-center">No</th>
                    <th className="py-3 px-4">Nama Siswa / NISN</th>
                    <th className="py-3 px-3">Kelas</th>
                    <th className="py-3 px-4">Paket Ujian / Sesi</th>
                    <th className="py-3 px-3">Waktu Selesai</th>
                    <th className="py-3 px-3 text-center">B / S</th>
                    <th className="py-3 px-4 text-center">Nilai Akhir</th>
                    <th className="py-3 px-3 text-center">Status Penilaian</th>
                    <th className="py-3 px-3 text-center">Publikasi</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {loading && results.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-16 text-center text-slate-400">
                        <div className="w-6 h-6 border-2 border-purple-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                        Memuat data hasil ujian...
                      </td>
                    </tr>
                  ) : results.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="py-16 text-center text-slate-400">
                        <Award className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-700 mb-2" />
                        <p className="font-semibold text-slate-600 dark:text-slate-300">Tidak ada hasil ujian yang sesuai dengan filter.</p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Coba sesuaikan kata kunci pencarian atau ganti filter status di atas.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    results.map((r, index) => {
                      const rowNumber = (currentPage - 1) * 15 + index + 1;
                      return (
                        <tr key={r.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors">
                          <td className="py-3.5 px-4 text-center font-mono text-slate-400 font-semibold">
                            {rowNumber}
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="font-bold text-slate-900 dark:text-slate-100">{r.studentName}</div>
                            <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                              NISN: {r.studentSchoolId}
                            </div>
                          </td>

                          <td className="py-3.5 px-3">
                            <span className="font-semibold text-slate-700 dark:text-slate-300">{r.studentClass}</span>
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="font-semibold text-slate-800 dark:text-slate-200 line-clamp-1">{r.examTitle}</div>
                            <div className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-1">
                              <span>{r.subjectName}</span>
                              <span>•</span>
                              <span className="text-purple-600 dark:text-purple-400">{r.sessionName}</span>
                            </div>
                          </td>

                          <td className="py-3.5 px-3 text-slate-500 dark:text-slate-400 whitespace-nowrap text-[11px]">
                            <div>{new Date(r.submittedAt).toLocaleDateString('id-ID')}</div>
                            <div className="text-slate-400 font-mono">
                              {new Date(r.submittedAt).toLocaleTimeString('id-ID', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </div>
                          </td>

                          <td className="py-3.5 px-3 text-center whitespace-nowrap">
                            <span className="font-mono text-emerald-700 dark:text-emerald-400 font-bold">{r.correctCount}</span>
                            <span className="text-slate-300 dark:text-slate-600 mx-1">/</span>
                            <span className="font-mono text-red-600 dark:text-red-400 font-bold">{r.wrongCount}</span>
                          </td>

                          {/* Final Score */}
                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            {r.finalScore !== null ? (
                              <div className="flex flex-col items-center">
                                <span
                                  className={`text-base font-black font-mono ${
                                    r.isPassed ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'
                                  }`}
                                >
                                  {r.finalScore}
                                </span>
                                <span
                                  className={`text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.2 rounded ${
                                    r.isPassed
                                      ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300'
                                      : 'bg-red-100 dark:bg-red-900/50 text-red-800 dark:text-red-300'
                                  }`}
                                >
                                  {r.isPassed ? 'Lulus' : 'Remedial'}
                                </span>
                              </div>
                            ) : (
                              <span className="text-slate-400 font-mono">-</span>
                            )}
                          </td>

                          {/* Status Penilaian */}
                          <td className="py-3.5 px-3 text-center whitespace-nowrap">
                            {r.gradingStatus === 'ready_to_publish' ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 dark:bg-purple-900/40 text-purple-800 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                                Siap Terbit
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                                Final (Otomatis)
                              </span>
                            )}
                          </td>

                          {/* Status Publikasi */}
                          <td className="py-3.5 px-3 text-center whitespace-nowrap">
                            {r.isPublished ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300">
                                <Eye className="w-3 h-3" /> Terbit
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                                <EyeOff className="w-3 h-3" /> Belum
                              </span>
                            )}
                          </td>

                          {/* Action buttons */}
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => {
                                  setSelectedResultId(r.id);
                                  setIsDetailModalOpen(true);
                                }}
                                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-purple-400 hover:text-purple-700 dark:hover:text-purple-300 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold text-[11px] transition shadow-xs flex items-center gap-1 cursor-pointer"
                                title="Lihat Lembar Jawaban & Rincian"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                Rincian
                              </button>

                              {userRole === 'admin' && (
                                <button
                                  onClick={() => handleTogglePublish(r)}
                                  className={`p-1.5 rounded-lg border transition shadow-xs cursor-pointer ${
                                    r.isPublished
                                      ? 'border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-900/30'
                                      : 'border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-900/30'
                                  }`}
                                  title={r.isPublished ? 'Tarik Publikasi Nilai' : 'Publikasikan Nilai ke Siswa'}
                                >
                                  {r.isPublished ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                </button>
                              )}

                              {(userRole === 'admin' || userRole === 'teacher') && (
                                <button
                                  onClick={() => setRegradeTarget(r)}
                                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-slate-400 text-slate-500 dark:text-slate-300 transition shadow-xs cursor-pointer"
                                  title="Hitung Ulang Skor Otomatis (Regrade)"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                </button>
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

            {/* Pagination Footer */}
            {totalPages > 1 && (
              <div className="px-4 py-3 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>
                  Halaman <strong>{currentPage}</strong> dari <strong>{totalPages}</strong>
                </span>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage <= 1}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800 disabled:opacity-40"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={currentPage >= totalPages}
                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800 disabled:opacity-40"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* Detail Modal */}
      <ResultDetailModal
        isOpen={isDetailModalOpen}
        resultId={selectedResultId}
        onClose={() => {
          setIsDetailModalOpen(false);
          setSelectedResultId(null);
        }}
        onShowToast={onShowToast}
        onRefreshParent={fetchResults}
        userRole={userRole}
      />

      {/* Regrade Confirmation Modal (replaces window.confirm) */}
      {regradeTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-purple-100 dark:bg-purple-900/50 text-purple-700 dark:text-purple-300">
                  <RotateCcw className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Hitung Ulang Nilai</h3>
              </div>
              <button
                onClick={() => setRegradeTarget(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Proses penilaian ulang otomatis untuk siswa <strong>"{regradeTarget.studentName}"</strong> pada ujian{' '}
              <strong>"{regradeTarget.examTitle}"</strong>? Total nilai akan dikalkulasi ulang dari lembar jawaban tersimpan.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setRegradeTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmRegrade}
                disabled={regrading}
                className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                {regrading ? 'Menghitung...' : 'Ya, Hitung Ulang'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
