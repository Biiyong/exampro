import React, { useState, useEffect, useRef } from 'react';
import {
  Question,
  Subject,
  QuestionType,
  QuestionDifficulty,
  QuestionStatus,
  ScoringMethod,
  QuestionOption,
  SchoolDepartment
} from '../types/index.ts';
import { subjectsApi, questionsApi, departmentsApi } from '../services/api.ts';
import {
  X,
  Plus,
  Trash2,
  AlertCircle,
  FileText,
  Save,
  Check,
  Image as ImageIcon,
  Upload
} from 'lucide-react';

interface QuestionFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (message: string) => void;
  questionToEdit?: Question | null;
}

export const QuestionFormModal: React.FC<QuestionFormModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  questionToEdit,
}) => {
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [departments, setDepartments] = useState<SchoolDepartment[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Form Fields
  const [subjectId, setSubjectId] = useState('');
  const [gradeLevel, setGradeLevel] = useState('XII');
  const [major, setMajor] = useState('RPL');
  const [topic, setTopic] = useState('');
  const [type, setType] = useState<QuestionType>('single_choice');
  const [questionText, setQuestionText] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [attachmentName, setAttachmentName] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [weight, setWeight] = useState<number>(10);
  const [difficulty, setDifficulty] = useState<QuestionDifficulty>('medium');
  const [status, setStatus] = useState<QuestionStatus>('active');

  // Options & Answer Key
  const [options, setOptions] = useState<QuestionOption[]>([
    { id: 'opt_1', label: 'A', text: '' },
    { id: 'opt_2', label: 'B', text: '' },
    { id: 'opt_3', label: 'C', text: '' },
    { id: 'opt_4', label: 'D', text: '' },
  ]);

  const [correctOptionIds, setCorrectOptionIds] = useState<string[]>([]);
  const [acceptedAnswersText, setAcceptedAnswersText] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [scoringMethod, setScoringMethod] = useState<ScoringMethod>('all_or_nothing');
  const [explanation, setExplanation] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      loadSubjects();
    }
  }, [isOpen]);

  useEffect(() => {
    if (questionToEdit) {
      setSubjectId(questionToEdit.subjectId);
      setGradeLevel(questionToEdit.gradeLevel);
      setMajor(questionToEdit.major || 'Semua');
      setTopic(questionToEdit.topic);
      setType(questionToEdit.type);
      setQuestionText(questionToEdit.questionText);
      setImageUrl(questionToEdit.imageUrl || '');
      setAttachmentName(questionToEdit.attachmentName || '');
      setWeight(questionToEdit.weight);
      setDifficulty(questionToEdit.difficulty);
      setStatus(questionToEdit.status);

      if (questionToEdit.options && questionToEdit.options.length > 0) {
        setOptions(questionToEdit.options);
      }

      questionsApi.getAnswerKey(questionToEdit.id).then((res) => {
        if (res.success && res.answerKey) {
          setCorrectOptionIds(res.answerKey.correctOptionIds || []);
          setAcceptedAnswersText((res.answerKey.acceptedAnswers || []).join('\n'));
          setCaseSensitive(Boolean(res.answerKey.caseSensitive));
          setScoringMethod(res.answerKey.scoringMethod || 'all_or_nothing');
          setExplanation(res.answerKey.explanation || '');
        }
      }).catch(() => {
        // Ignored if forbidden
      });
    } else {
      resetForm();
    }
  }, [questionToEdit, isOpen]);

  const loadSubjects = async () => {
    try {
      const [subRes, deptRes] = await Promise.all([
        subjectsApi.getSubjects(),
        departmentsApi.getDepartments().catch(() => ({ success: false, departments: [] as SchoolDepartment[] })),
      ]);
      if (subRes.success) {
        setSubjects(subRes.subjects);
        if (!subjectId && subRes.subjects.length > 0) {
          setSubjectId(subRes.subjects[0].id);
        }
      }
      if (deptRes.success && deptRes.departments) {
        setDepartments(deptRes.departments);
      }
    } catch (err) {
      console.error('Failed to load subjects:', err);
    }
  };

  const resetForm = () => {
    setGradeLevel('XII');
    setMajor('RPL');
    setTopic('');
    setType('single_choice');
    setQuestionText('');
    setImageUrl('');
    setAttachmentName('');
    setWeight(10);
    setDifficulty('medium');
    setStatus('active');
    setOptions([
      { id: 'opt_1', label: 'A', text: '' },
      { id: 'opt_2', label: 'B', text: '' },
      { id: 'opt_3', label: 'C', text: '' },
      { id: 'opt_4', label: 'D', text: '' },
    ]);
    setCorrectOptionIds([]);
    setAcceptedAnswersText('');
    setCaseSensitive(false);
    setScoringMethod('all_or_nothing');
    setExplanation('');
    setErrorMessage(null);
  };

  const handleTypeChange = (newType: QuestionType) => {
    setType(newType);
    setErrorMessage(null);

    if (newType === 'true_false') {
      setOptions([
        { id: 'opt_tf_true', label: 'A', text: 'Benar' },
        { id: 'opt_tf_false', label: 'B', text: 'Salah' },
      ]);
      setCorrectOptionIds(['opt_tf_true']);
    } else if (newType === 'single_choice' || newType === 'multiple_choice') {
      if (options.length < 2) {
        setOptions([
          { id: 'opt_1', label: 'A', text: '' },
          { id: 'opt_2', label: 'B', text: '' },
          { id: 'opt_3', label: 'C', text: '' },
          { id: 'opt_4', label: 'D', text: '' },
        ]);
      }
      setCorrectOptionIds([]);
    } else if (newType === 'short_answer') {
      setOptions([]);
      setCorrectOptionIds([]);
    }
  };

  const handleImageFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setErrorMessage('File lampiran harus berupa gambar (PNG, JPG, GIF, atau WebP).');
      return;
    }
    if (file.size > 1.5 * 1024 * 1024) {
      setErrorMessage('Ukuran file gambar maksimal 1.5 MB agar halaman ujian tetap ringan.');
      return;
    }

    setUploadingImage(true);
    setErrorMessage(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
        reader.onerror = () => reject(new Error('Gagal membaca file gambar'));
        reader.readAsDataURL(file);
      });
      if (dataUrl) {
        try {
          const uploaded = await questionsApi.uploadImage({
            dataUrl,
            fileName: file.name,
            mimeType: file.type,
          });
          setImageUrl(uploaded.url || dataUrl);
          setAttachmentName(uploaded.fileName || file.name);
        } catch {
          setImageUrl(dataUrl);
          setAttachmentName(file.name);
        }
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Gagal memproses gambar soal');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleAddOption = () => {
    if (options.length >= 6) return;
    const nextLabel = String.fromCharCode(65 + options.length);
    const newId = `opt_${Date.now()}_${options.length}`;
    setOptions([...options, { id: newId, label: nextLabel, text: '' }]);
  };

  const handleRemoveOption = (index: number) => {
    if (options.length <= 2) return;
    const targetId = options[index].id;
    const filtered = options.filter((_, i) => i !== index);
    const relabeled = filtered.map((opt, i) => ({
      ...opt,
      label: String.fromCharCode(65 + i),
    }));
    setOptions(relabeled);
    setCorrectOptionIds(correctOptionIds.filter((id) => id !== targetId));
  };

  const handleOptionTextChange = (index: number, text: string) => {
    const updated = [...options];
    updated[index].text = text;
    setOptions(updated);
  };

  const handleToggleCorrectOption = (optId: string) => {
    if (type === 'single_choice' || type === 'true_false') {
      setCorrectOptionIds([optId]);
    } else if (type === 'multiple_choice') {
      if (correctOptionIds.includes(optId)) {
        setCorrectOptionIds(correctOptionIds.filter((id) => id !== optId));
      } else {
        setCorrectOptionIds([...correctOptionIds, optId]);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!questionText.trim()) {
      setErrorMessage('Teks pertanyaan soal wajib diisi!');
      return;
    }
    if (!subjectId) {
      setErrorMessage('Mata pelajaran wajib dipilih!');
      return;
    }
    if (!topic.trim()) {
      setErrorMessage('Materi atau topik soal wajib diisi!');
      return;
    }
    if (weight <= 0) {
      setErrorMessage('Bobot nilai harus berupa angka positif lebih dari 0!');
      return;
    }

    const parsedAccepted = acceptedAnswersText
      .split(/[\n|]/)
      .map((s) => s.trim())
      .filter(Boolean);

    if (type === 'single_choice') {
      if (options.some((o) => !o.text.trim())) {
        setErrorMessage('Seluruh teks opsi pilihan jawaban wajib diisi!');
        return;
      }
      if (correctOptionIds.length !== 1) {
        setErrorMessage('Soal Pilihan Ganda harus memiliki tepat satu kunci jawaban yang benar!');
        return;
      }
    } else if (type === 'multiple_choice') {
      if (options.some((o) => !o.text.trim())) {
        setErrorMessage('Seluruh teks opsi pilihan jawaban wajib diisi!');
        return;
      }
      if (correctOptionIds.length < 1) {
        setErrorMessage('Soal Pilihan Ganda Kompleks harus memiliki minimal 1 kunci jawaban benar!');
        return;
      }
    } else if (type === 'true_false') {
      if (correctOptionIds.length !== 1) {
        setErrorMessage('Soal Benar/Salah harus memilih salah satu jawaban sebagai kunci!');
        return;
      }
    } else if (type === 'short_answer') {
      if (parsedAccepted.length === 0) {
        setErrorMessage('Soal Isian Singkat wajib memiliki minimal 1 kunci jawaban yang diterima!');
        return;
      }
    }

    setSubmitting(true);

    const payload = {
      subjectId,
      gradeLevel,
      major,
      topic: topic.trim(),
      type,
      questionText: questionText.trim(),
      imageUrl: imageUrl.trim() || undefined,
      attachmentName: attachmentName.trim() || undefined,
      options: type === 'short_answer' ? [] : options,
      weight: Number(weight),
      difficulty,
      status,
      correctOptionIds,
      acceptedAnswers: type === 'short_answer' ? parsedAccepted : undefined,
      caseSensitive: type === 'short_answer' ? caseSensitive : undefined,
      scoringMethod: type === 'multiple_choice' ? scoringMethod : undefined,
      explanation: explanation.trim() || undefined,
    };

    try {
      if (questionToEdit) {
        await questionsApi.updateQuestion(questionToEdit.id, payload);
        onSuccess('Soal berhasil diperbarui di Bank Soal!');
      } else {
        await questionsApi.createQuestion(payload);
        onSuccess('Soal baru berhasil ditambahkan ke Bank Soal!');
      }
      onClose();
    } catch (err: any) {
      setErrorMessage(err.message || 'Gagal menyimpan soal');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-3xl w-full max-h-[92vh] flex flex-col shadow-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        {/* Modal Header */}
        <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-900 text-white">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-purple-600 text-white">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">
                {questionToEdit ? 'Edit Butir Soal' : 'Tambah Soal Baru ke Bank Soal'}
              </h3>
              <p className="text-xs text-slate-300">
                CBT 46 · SMK Negeri 46 Jakarta
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Error Alert */}
        {errorMessage && (
          <div className="mx-6 mt-4 p-3.5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-red-800 dark:text-red-200 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {/* Row 1: Mata Pelajaran, Tingkat, Jurusan */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                Mata Pelajaran <span className="text-red-500">*</span>
              </label>
              <select
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                required
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-purple-500"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    [{s.department}] {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                Tingkat / Kelas <span className="text-red-500">*</span>
              </label>
              <select
                value={gradeLevel}
                onChange={(e) => setGradeLevel(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-purple-500"
              >
                <option value="X">Kelas X</option>
                <option value="XI">Kelas XI</option>
                <option value="XII">Kelas XII</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                Konsentrasi Keahlian / Jurusan
              </label>
              <select
                value={major}
                onChange={(e) => setMajor(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-purple-500"
              >
                {departments.length > 0 ? (
                  departments.map((d) => (
                    <option key={d.id} value={d.code}>
                      {d.name} ({d.code})
                    </option>
                  ))
                ) : (
                  <>
                    <option value="DKV">Desain Komunikasi Visual (DKV)</option>
                    <option value="MP">Manajemen Perkantoran (MP)</option>
                    <option value="RPL">Rekayasa Perangkat Lunak (RPL)</option>
                    <option value="BR">Bisnis Retail (BR)</option>
                    <option value="AKL">Akuntansi & Keuangan Lembaga (AKL)</option>
                  </>
                )}
                <option value="Semua">Semua Jurusan (Umum)</option>
              </select>
            </div>
          </div>

          {/* Row 2: Topik & Jenis Soal */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                Materi / Topik Pembelajaran <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Contoh: Arsitektur REST API & Hashing Bcrypt"
                required
                className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-purple-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                Jenis / Tipe Soal <span className="text-red-500">*</span>
              </label>
              <select
                value={type}
                onChange={(e) => handleTypeChange(e.target.value as QuestionType)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-purple-700 dark:text-purple-300 outline-none focus:ring-2 focus:ring-purple-500"
              >
                <option value="single_choice">A. Pilihan Ganda (Tepat 1 Jawaban Benar)</option>
                <option value="multiple_choice">B. Pilihan Ganda Kompleks (Bisa &gt; 1 Jawaban Benar)</option>
                <option value="true_false">C. Benar / Salah</option>
                <option value="short_answer">D. Isian Singkat (Penilaian Otomatis)</option>
              </select>
            </div>
          </div>

          {/* Row 3: Teks Pertanyaan */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
              Teks Pertanyaan Soal <span className="text-red-500">*</span>
            </label>
            <textarea
              rows={4}
              value={questionText}
              onChange={(e) => setQuestionText(e.target.value)}
              placeholder="Tuliskan pertanyaan soal secara lengkap, jelas, dan lugas..."
              required
              className="w-full p-3.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-xs sm:text-sm text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-purple-500 leading-relaxed font-sans"
            />
          </div>

          {/* Row 3b: Gambar / Media Soal (Opsional) */}
          <div className="bg-slate-50/80 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  Lampiran Gambar Soal (Opsional)
                </span>
              </div>

              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleImageFileSelect}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingImage}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Upload className="w-3.5 h-3.5 text-purple-600" />
                  <span>{uploadingImage ? 'Mengunggah...' : 'Unggah Gambar'}</span>
                </button>
                {imageUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setImageUrl('');
                      setAttachmentName('');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Hapus</span>
                  </button>
                )}
              </div>
            </div>

            <input
              type="text"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder="Atau tempel tautan URL gambar (https://...) jika tersedia..."
              className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-purple-500"
            />

            {imageUrl && (
              <div className="p-2.5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 flex flex-col items-center gap-1.5">
                <img
                  src={imageUrl}
                  alt={attachmentName || 'Pratinjau gambar soal'}
                  referrerPolicy="no-referrer"
                  className="max-h-48 object-contain rounded-lg"
                />
                {attachmentName && (
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    {attachmentName}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Row 4: Pilihan Jawaban & Kunci (Untuk Pilihan Ganda / PG Kompleks / Benar-Salah) */}
          {(type === 'single_choice' || type === 'multiple_choice' || type === 'true_false') && (
            <div className="bg-slate-50/80 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    Pilihan Jawaban & Penentuan Kunci
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {type === 'single_choice' && 'Klik tombol huruf pada opsi yang merupakan kunci jawaban yang benar'}
                    {type === 'multiple_choice' && 'Tandai semua opsi yang bernilai benar (minimal 1 pilihan)'}
                    {type === 'true_false' && 'Pilih pernyataan Benar atau Salah sebagai kunci jawaban'}
                  </p>
                </div>
                {type !== 'true_false' && options.length < 6 && (
                  <button
                    type="button"
                    onClick={handleAddOption}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 hover:bg-purple-200 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Opsi</span>
                  </button>
                )}
              </div>

              {type === 'multiple_choice' && (
                <div className="p-3 bg-blue-50/70 dark:bg-slate-900 border border-blue-200 dark:border-slate-700 rounded-xl space-y-1 text-xs">
                  <label className="font-bold text-blue-900 dark:text-blue-300 block">
                    Metode Penilaian Pilihan Ganda Kompleks:
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-1">
                    <label className="flex items-center gap-2 p-2 bg-white dark:bg-slate-800 rounded-lg border border-blue-100 dark:border-slate-700 cursor-pointer text-slate-700 dark:text-slate-200">
                      <input
                        type="radio"
                        name="scoringMethod"
                        checked={scoringMethod === 'all_or_nothing'}
                        onChange={() => setScoringMethod('all_or_nothing')}
                        className="text-purple-600"
                      />
                      <span className="text-[11px]">Semua Benar Baru Penuh (All-or-Nothing)</span>
                    </label>
                    <label className="flex items-center gap-2 p-2 bg-white dark:bg-slate-800 rounded-lg border border-blue-100 dark:border-slate-700 cursor-pointer text-slate-700 dark:text-slate-200">
                      <input
                        type="radio"
                        name="scoringMethod"
                        checked={scoringMethod === 'partial_with_penalty'}
                        onChange={() => setScoringMethod('partial_with_penalty')}
                        className="text-purple-600"
                      />
                      <span className="text-[11px]">Penilaian Parsial Proporsional (Batas Min: 0)</span>
                    </label>
                  </div>
                </div>
              )}

              <div className="space-y-2 pt-1">
                {options.map((opt, idx) => {
                  const isCorrect = correctOptionIds.includes(opt.id);

                  return (
                    <div
                      key={opt.id}
                      className={`flex items-center gap-2.5 p-2 rounded-xl border transition-all ${
                        isCorrect
                          ? 'border-emerald-400 bg-emerald-50/60 dark:bg-emerald-950/30 dark:border-emerald-700'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleToggleCorrectOption(opt.id)}
                        title={isCorrect ? 'Kunci Jawaban Terpilih' : 'Klik untuk jadikan Kunci Jawaban'}
                        className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs shrink-0 transition-colors cursor-pointer ${
                          isCorrect
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                        }`}
                      >
                        {isCorrect ? <Check className="w-4 h-4" /> : opt.label}
                      </button>

                      <input
                        type="text"
                        value={opt.text}
                        onChange={(e) => handleOptionTextChange(idx, e.target.value)}
                        placeholder={`Teks pilihan ${opt.label}...`}
                        disabled={type === 'true_false'}
                        className="flex-1 px-3 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs sm:text-sm text-slate-900 dark:text-slate-100 outline-none focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-purple-500"
                      />

                      {type !== 'true_false' && options.length > 2 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveOption(idx)}
                          title="Hapus Opsi"
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 rounded-lg transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Row 5A: Kunci Jawaban Isian Singkat */}
          {type === 'short_answer' && (
            <div className="bg-slate-50/80 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-900 dark:text-slate-100 mb-1">
                  Variasi Kunci Jawaban yang Diterima <span className="text-red-500">*</span>
                </label>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-2">
                  Masukkan satu jawaban per baris (atau pisahkan dengan tanda <code className="font-mono">|</code>) untuk variasi penulisan yang tetap dinilai benar otomatis.
                </p>
                <textarea
                  rows={3}
                  value={acceptedAnswersText}
                  onChange={(e) => setAcceptedAnswersText(e.target.value)}
                  placeholder={"Contoh:\nHypertext Preprocessor\nPHP"}
                  required
                  className="w-full p-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-slate-100 font-mono outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={caseSensitive}
                  onChange={(e) => setCaseSensitive(e.target.checked)}
                  className="rounded text-purple-600 focus:ring-purple-500"
                />
                <span>Cocokkan huruf besar & kecil secara persis (Case Sensitive)</span>
              </label>
            </div>
          )}

          {/* Row 6: Bobot Nilai, Kesulitan, Status */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                Bobot Nilai Poin <span className="text-red-500">*</span>
              </label>
              <input
                type="number"
                min={1}
                max={100}
                value={weight}
                onChange={(e) => setWeight(Number(e.target.value))}
                required
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-purple-500 font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                Tingkat Kesulitan
              </label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as QuestionDifficulty)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-purple-500"
              >
                <option value="easy">Mudah (Dasar Pemahaman)</option>
                <option value="medium">Sedang (Aplikasi Konsep)</option>
                <option value="hard">Sulit (Analisis & Evaluasi)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                Status Soal
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as QuestionStatus)}
                className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-purple-500"
              >
                <option value="active">Aktif (Siap Masuk Ujian)</option>
                <option value="draft">Draft (Konsep Sementara)</option>
              </select>
            </div>
          </div>

          {/* Row 7: Pembahasan Jawaban (Opsional) */}
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
              Pembahasan Jawaban (Opsional untuk Review Siswa)
            </label>
            <textarea
              rows={2}
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              placeholder="Berikan penjelasan kunci jawaban untuk dipelajari siswa setelah ujian selesai..."
              className="w-full p-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-purple-500"
            />
          </div>
        </form>

        {/* Modal Footer */}
        <div className="p-4 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <button
            type="button"
            onClick={resetForm}
            className="text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
          >
            Reset Isian
          </button>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting || uploadingImage}
              className="px-5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold shadow-md shadow-purple-500/20 disabled:opacity-50 flex items-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{submitting ? 'Menyimpan...' : questionToEdit ? 'Simpan Perubahan' : 'Simpan ke Bank Soal'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
