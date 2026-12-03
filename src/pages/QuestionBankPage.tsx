import React, { useState, useEffect, useRef } from 'react';
import {
  Question,
  AnswerKeyData,
  Subject,
  QuestionType,
  QuestionDifficulty
} from '../types/index.ts';
import { questionsApi, subjectsApi } from '../services/api.ts';
import { useAuth } from '../context/AuthContext.tsx';
import { QuestionFormModal } from '../components/QuestionFormModal.tsx';
import { QuestionPreviewModal } from '../components/QuestionPreviewModal.tsx';
import { parseCsvRecords } from '../utils/csvParser.ts';
import {
  BookOpen,
  Plus,
  Search,
  Edit,
  Copy,
  Eye,
  Trash2,
  Clock,
  AlertTriangle,
  Upload,
  Download,
  Image as ImageIcon,
  X,
  FileSpreadsheet
} from 'lucide-react';

interface QuestionBankPageProps {
  onShowToast: (message: string, type: 'success' | 'error' | 'info') => void;
  embedded?: boolean;
}

export const QuestionBankPage: React.FC<QuestionBankPageProps> = ({ onShowToast, embedded = false }) => {
  const { isAdmin, isTeacher } = useAuth();
  const [questions, setQuestions] = useState<Question[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit] = useState(8);

  // Filters
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [gradeFilter, setGradeFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [difficultyFilter, setDifficultyFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  // Modals
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [selectedQuestion, setSelectedQuestion] = useState<Question | null>(null);
  const [selectedAnswerKey, setSelectedAnswerKey] = useState<AnswerKeyData | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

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
    loadSubjects();
  }, []);

  useEffect(() => {
    loadQuestions();
  }, [page, subjectFilter, gradeFilter, typeFilter, difficultyFilter, statusFilter]);

  useEffect(() => {
    const t = setTimeout(() => {
      setPage(1);
      loadQuestions();
    }, 350);
    return () => clearTimeout(t);
  }, [search]);

  const loadSubjects = async () => {
    try {
      const res = await subjectsApi.getSubjects();
      if (res.success) setSubjects(res.subjects);
    } catch (err) {
      console.error('Failed to load subjects:', err);
    }
  };

  const loadQuestions = async () => {
    setLoading(true);
    try {
      const res = await questionsApi.getQuestions({
        search: search.trim() || undefined,
        subjectId: subjectFilter !== 'all' ? subjectFilter : undefined,
        gradeLevel: gradeFilter !== 'all' ? gradeFilter : undefined,
        type: typeFilter !== 'all' ? typeFilter : undefined,
        difficulty: difficultyFilter !== 'all' ? difficultyFilter : undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        page,
        limit,
      });
      if (res.success) {
        setQuestions(res.questions);
        setTotal(res.total);
      }
    } catch (err: any) {
      onShowToast(err.message || 'Gagal memuat bank soal', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleOpenPreview = async (q: Question) => {
    setSelectedQuestion(q);
    setSelectedAnswerKey(null);
    setPreviewModalOpen(true);
    try {
      const res = await questionsApi.getPreview(q.id);
      if (res.success) {
        setSelectedAnswerKey(res.preview.answerKey || null);
      }
    } catch {
      // Ignored
    }
  };

  const handleOpenEdit = (q: Question) => {
    setSelectedQuestion(q);
    setFormModalOpen(true);
  };

  const handleDuplicate = async (q: Question) => {
    try {
      const res = await questionsApi.duplicateQuestion(q.id);
      if (res.success) {
        onShowToast('Soal berhasil diduplikasi sebagai draf baru!', 'success');
        loadQuestions();
      }
    } catch (err: any) {
      onShowToast(err.message || 'Gagal menduplikasi soal', 'error');
    }
  };

  const handleOpenDelete = (q: Question) => {
    setSelectedQuestion(q);
    setDeleteModalOpen(true);
  };

  const handleDelete = async () => {
    if (!selectedQuestion) return;
    setActionLoading(true);
    try {
      const res = await questionsApi.deleteQuestion(selectedQuestion.id);
      if (res.success) {
        onShowToast(res.message, 'success');
        setDeleteModalOpen(false);
        loadQuestions();
      }
    } catch (err: any) {
      onShowToast(err.message || 'Gagal menghapus soal', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const blob = await questionsApi.exportQuestionsCsvBlob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `bank-soal-cbt46-${Date.now()}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
      onShowToast('Bank soal berhasil diekspor ke CSV', 'success');
    } catch (err: any) {
      onShowToast(err.message || 'Gagal mengekspor bank soal CSV', 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleDownloadCsvTemplate = () => {
    const sample = [
      'Mata Pelajaran,Tingkat,Jurusan,Topik,Tipe,Pertanyaan,Opsi A,Opsi B,Opsi C,Opsi D,Opsi E,Kunci Jawaban,Bobot,Kesulitan,Pembahasan',
      '"Pemrograman Web & Perangkat Bergerak","XII","RPL","HTTP Method","single_choice","Method HTTP yang paling tepat untuk membuat resource baru di REST API adalah?","GET","POST","DELETE","HEAD","","B","10","easy","POST digunakan untuk membuat entitas baru di server."',
      '"Pemrograman Web & Perangkat Bergerak","XII","RPL","Protokol Keamanan","short_answer","Sebutkan singkatan standar enkripsi koneksi HTTPS yang modern.","","","","","","TLS | Transport Layer Security","10","medium","TLS menggantikan SSL sebagai standar keamanan transport web."',
    ].join('\n');
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'template-impor-soal-cbt46.csv';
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
      .map((rec) => ({
        subjectName: rec['mata pelajaran'] || rec['subjectname'] || rec['subject'] || '',
        subjectId: rec['subjectid'] || '',
        gradeLevel: rec['tingkat'] || rec['gradelevel'] || 'XII',
        major: rec['jurusan'] || rec['major'] || 'Semua',
        topic: rec['topik'] || rec['topic'] || 'Umum',
        type: (rec['tipe'] || rec['type'] || 'single_choice') as QuestionType,
        questionText: rec['pertanyaan'] || rec['questiontext'] || rec['question'] || '',
        optionA: rec['opsi a'] || rec['optiona'] || '',
        optionB: rec['opsi b'] || rec['optionb'] || '',
        optionC: rec['opsi c'] || rec['optionc'] || '',
        optionD: rec['opsi d'] || rec['optiond'] || '',
        optionE: rec['opsi e'] || rec['optione'] || '',
        correctAnswer: rec['kunci jawaban'] || rec['correctanswer'] || '',
        weight: Number(rec['bobot'] || rec['weight'] || 10) || 10,
        difficulty: (rec['kesulitan'] || rec['difficulty'] || 'medium') as QuestionDifficulty,
        explanation: rec['pembahasan'] || rec['explanation'] || '',
      }))
      .filter((row) => row.questionText.trim().length > 0);

    setImportFileName(file.name);
    setImportRows(mapped);
    setImportResult(null);
  };

  const handleRunImport = async () => {
    if (importRows.length === 0) return;
    setActionLoading(true);
    try {
      const res = await questionsApi.importQuestions(importRows);
      setImportResult({
        createdCount: res.createdCount,
        skippedCount: res.skippedCount,
        errors: res.errors || [],
      });
      if (res.createdCount > 0) {
        onShowToast(`${res.createdCount} soal berhasil diimpor ke Bank Soal`, 'success');
        loadQuestions();
      } else {
        onShowToast('Tidak ada soal baru yang diimpor. Periksa ringkasan galat.', 'error');
      }
    } catch (err: any) {
      onShowToast(err.message || 'Gagal mengimpor file CSV soal', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const getTypeBadge = (t: QuestionType) => {
    if (t === 'single_choice') {
      return <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">PG Tunggal</span>;
    }
    if (t === 'multiple_choice') {
      return <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">PG Kompleks</span>;
    }
    if (t === 'true_false') {
      return <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800">Benar/Salah</span>;
    }
    return <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800">Isian Singkat</span>;
  };

  const getDifficultyBadge = (d: QuestionDifficulty) => {
    if (d === 'easy') return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">Mudah</span>;
    if (d === 'hard') return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300">Sulit</span>;
    return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300">Sedang</span>;
  };

  const totalPages = Math.ceil(total / limit) || 1;

  return (
    <div className={embedded ? 'space-y-6' : 'p-4 sm:p-6 lg:p-8 space-y-6'}>
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight">
              {isTeacher ? 'Bank Soal Saya' : 'Bank Soal'}
            </h1>
            <span className="px-2.5 py-0.5 rounded-md text-xs font-bold bg-purple-100 dark:bg-purple-950/60 text-purple-800 dark:text-purple-300 border border-purple-200 dark:border-purple-800 tabular-nums">
              {total} Butir Soal
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            {isTeacher
              ? 'Kelola butir soal, lampiran gambar, dan kunci jawaban milik Anda untuk CBT 46.'
              : 'Pusat penyusunan dan pengelolaan seluruh soal ujian CBT 46 SMK Negeri 46 Jakarta.'}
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
            onClick={handleExportCsv}
            disabled={exporting || total === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold text-xs shadow-xs transition-all cursor-pointer disabled:opacity-50"
          >
            <Download className="w-4 h-4 text-purple-600 dark:text-purple-400" />
            <span>{exporting ? 'Mengekspor...' : 'Ekspor CSV'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedQuestion(null);
              setFormModalOpen(true);
            }}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white font-semibold text-xs sm:text-sm shadow-sm transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Soal</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Toolbar */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
        <div className="relative">
          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
            <Search className="w-4 h-4" />
          </div>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari berdasarkan teks pertanyaan, materi, topik, atau pembuat soal..."
            className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:bg-white dark:focus:bg-slate-900 transition-all"
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-1">
          <select
            value={subjectFilter}
            onChange={(e) => { setSubjectFilter(e.target.value); setPage(1); }}
            aria-label="Filter Mata Pelajaran"
            className="px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500"
          >
            <option value="all">Semua Mata Pelajaran</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            value={gradeFilter}
            onChange={(e) => { setGradeFilter(e.target.value); setPage(1); }}
            aria-label="Filter Tingkat Kelas"
            className="px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500"
          >
            <option value="all">Semua Tingkat</option>
            <option value="X">Kelas X</option>
            <option value="XI">Kelas XI</option>
            <option value="XII">Kelas XII</option>
          </select>

          <select
            value={typeFilter}
            onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }}
            aria-label="Filter Tipe Soal"
            className="px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500"
          >
            <option value="all">Semua Jenis Soal</option>
            <option value="single_choice">Pilihan Ganda</option>
            <option value="multiple_choice">PG Kompleks</option>
            <option value="true_false">Benar / Salah</option>
            <option value="short_answer">Isian Singkat</option>
          </select>

          <select
            value={difficultyFilter}
            onChange={(e) => { setDifficultyFilter(e.target.value); setPage(1); }}
            aria-label="Filter Tingkat Kesulitan"
            className="px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500"
          >
            <option value="all">Semua Kesulitan</option>
            <option value="easy">Mudah</option>
            <option value="medium">Sedang</option>
            <option value="hard">Sulit</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
            aria-label="Filter Status Soal"
            className="px-2.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-purple-500"
          >
            <option value="all">Semua Status</option>
            <option value="active">Aktif</option>
            <option value="draft">Draft</option>
          </select>
        </div>
      </div>

      {/* Questions Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-900 dark:bg-slate-950 text-slate-200 text-[11px] font-bold uppercase tracking-wider">
                <th className="py-3.5 px-4 sm:px-6">Pertanyaan & Topik</th>
                <th className="py-3.5 px-4">Mapel & Tingkat</th>
                <th className="py-3.5 px-4 text-center">Tipe Soal</th>
                <th className="py-3.5 px-4 text-center">Bobot</th>
                <th className="py-3.5 px-4 text-center">Tingkat</th>
                <th className="py-3.5 px-4">Pembuat</th>
                <th className="py-3.5 px-4 text-center">Status</th>
                <th className="py-3.5 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs sm:text-sm">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <div className="w-6 h-6 border-2 border-purple-600 border-t-transparent rounded-full animate-spin" />
                      <span>Memuat data bank soal...</span>
                    </div>
                  </td>
                </tr>
              ) : questions.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center">
                    <div className="max-w-xs mx-auto text-center space-y-2">
                      <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mx-auto">
                        <BookOpen className="w-6 h-6" />
                      </div>
                      <p className="text-sm font-bold text-slate-700 dark:text-slate-200">Belum ada butir soal ditemukan</p>
                      <p className="text-xs text-slate-400">
                        Klik tombol "Tambah Soal" atau "Impor CSV" untuk menyusun bank soal CBT 46.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                questions.map((q) => (
                  <tr key={q.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="py-3.5 px-4 sm:px-6 max-w-sm">
                      <div className="font-semibold text-slate-900 dark:text-slate-100 line-clamp-2 leading-relaxed">
                        {q.questionText}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-1 flex flex-wrap items-center gap-2">
                        <span className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-1.5 py-0.5 rounded font-mono">
                          {q.topic}
                        </span>
                        {q.imageUrl && (
                          <span className="inline-flex items-center gap-1 bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 px-1.5 py-0.5 rounded text-[10px] font-semibold">
                            <ImageIcon className="w-3 h-3" /> Gambar
                          </span>
                        )}
                        {q.options && q.options.length > 0 && (
                          <span className="text-slate-400">
                            • {q.options.length} Pilihan
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-bold text-slate-800 dark:text-slate-100 text-xs">
                        {q.subjectName}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Kelas {q.gradeLevel} ({q.major})
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-center whitespace-nowrap">
                      {getTypeBadge(q.type)}
                    </td>

                    <td className="py-3.5 px-4 text-center whitespace-nowrap font-mono font-bold text-slate-800 dark:text-slate-100 tabular-nums">
                      {q.weight} pt
                    </td>

                    <td className="py-3.5 px-4 text-center whitespace-nowrap">
                      {getDifficultyBadge(q.difficulty)}
                    </td>

                    <td className="py-3.5 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      <div className="font-medium text-slate-800 dark:text-slate-100">{q.authorName}</div>
                      <div className="text-[10px] text-slate-400 font-mono">
                        {new Date(q.createdAt).toLocaleDateString('id-ID')}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-center whitespace-nowrap">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        q.status === 'active'
                          ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                      }`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${q.status === 'active' ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                        <span>{q.status === 'active' ? 'Aktif' : 'Draft'}</span>
                      </span>
                    </td>

                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => handleOpenPreview(q)}
                          title="Pratinjau Tampilan CBT & Kunci Jawaban"
                          className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-colors cursor-pointer"
                        >
                          <Eye className="w-4 h-4" />
                        </button>

                        <button
                          onClick={() => handleDuplicate(q)}
                          title="Duplikat Soal"
                          className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition-colors cursor-pointer"
                        >
                          <Copy className="w-4 h-4" />
                        </button>

                        <button
                          onClick={() => handleOpenEdit(q)}
                          title="Edit Soal"
                          className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40 transition-colors cursor-pointer"
                        >
                          <Edit className="w-4 h-4" />
                        </button>

                        <button
                          onClick={() => handleOpenDelete(q)}
                          title="Hapus Soal"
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
            Menampilkan <span className="font-semibold text-slate-800 dark:text-slate-200">{questions.length}</span> dari{' '}
            <span className="font-semibold text-slate-800 dark:text-slate-200">{total}</span> butir soal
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

      {/* MODAL: CREATE / EDIT QUESTION */}
      <QuestionFormModal
        isOpen={formModalOpen}
        onClose={() => setFormModalOpen(false)}
        onSuccess={(msg) => {
          onShowToast(msg, 'success');
          loadQuestions();
        }}
        questionToEdit={selectedQuestion}
      />

      {/* MODAL: PREVIEW QUESTION */}
      <QuestionPreviewModal
        isOpen={previewModalOpen}
        onClose={() => setPreviewModalOpen(false)}
        question={selectedQuestion}
        answerKey={selectedAnswerKey}
        showTeacherTools={isAdmin || isTeacher}
      />

      {/* MODAL: IMPORT CSV QUESTIONS */}
      {importModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Impor Bank Soal (CSV)</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Unggah daftar soal dari berkas CSV</p>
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
                  Gunakan format kolom standar CBT 46 agar mapel dan tipe soal terbaca otomatis.
                </span>
                <button
                  type="button"
                  onClick={handleDownloadCsvTemplate}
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
                    {importFileName ? `${importFileName} (${importRows.length} baris soal siap diimpor)` : 'Pilih berkas CSV dari perangkat'}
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
                {actionLoading ? 'Mengimpor...' : `Impor ${importRows.length} Soal`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: DELETE QUESTION CONFIRMATION */}
      {deleteModalOpen && selectedQuestion && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="p-2.5 rounded-xl bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Konfirmasi Hapus Soal</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">ID: {selectedQuestion.id}</p>
              </div>
            </div>

            <div className="mt-4 space-y-3">
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                Apakah Anda yakin ingin menghapus butir soal berikut?
              </p>
              <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-xs italic text-slate-800 dark:text-slate-200 line-clamp-3">
                "{selectedQuestion.questionText}"
              </div>

              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-[11px] text-amber-800 dark:text-amber-200 space-y-1">
                <p className="font-bold flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                  Aturan Keamanan Ujian (Safeguard)
                </p>
                <p>
                  Soal yang telah dikunci pada ujian aktif atau telah memiliki riwayat pengerjaan siswa tidak dapat dihapus permanen.
                </p>
              </div>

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
                  onClick={handleDelete}
                  disabled={actionLoading}
                  className="px-5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-md shadow-red-500/20 disabled:opacity-50 flex items-center gap-2 cursor-pointer"
                >
                  {actionLoading ? 'Menghapus...' : 'Ya, Hapus Soal'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
