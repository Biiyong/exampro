import React, { useState, useEffect } from 'react';
import { Question, AnswerKeyData } from '../types/index.ts';
import {
  Eye,
  X,
  CheckCircle2,
  Award,
  ShieldCheck,
  ImageOff
} from 'lucide-react';

interface QuestionPreviewModalProps {
  question: Question | null;
  answerKey?: AnswerKeyData | null;
  isOpen: boolean;
  onClose: () => void;
  showTeacherTools?: boolean;
}

export const QuestionPreviewModal: React.FC<QuestionPreviewModalProps> = ({
  question,
  answerKey,
  isOpen,
  onClose,
  showTeacherTools = true,
}) => {
  const [showKey, setShowKey] = useState(false);
  const [simulatedChoice, setSimulatedChoice] = useState<string[]>([]);
  const [simulatedShortAnswer, setSimulatedShortAnswer] = useState('');
  const [imageError, setImageError] = useState(false);

  useEffect(() => {
    setSimulatedChoice([]);
    setSimulatedShortAnswer('');
    setImageError(false);
    setShowKey(false);
  }, [question?.id, isOpen]);

  if (!isOpen || !question) return null;

  const handleSelectOption = (optId: string) => {
    if (question.type === 'single_choice' || question.type === 'true_false') {
      setSimulatedChoice([optId]);
    } else if (question.type === 'multiple_choice') {
      if (simulatedChoice.includes(optId)) {
        setSimulatedChoice(simulatedChoice.filter((id) => id !== optId));
      } else {
        setSimulatedChoice([...simulatedChoice, optId]);
      }
    }
  };

  const getDifficultyBadge = (d: string) => {
    if (d === 'easy') return <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300">Mudah</span>;
    if (d === 'hard') return <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-red-100 dark:bg-red-950/60 text-red-800 dark:text-red-300">Sulit</span>;
    return <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300">Sedang</span>;
  };

  const getTypeLabel = (t: string) => {
    if (t === 'single_choice') return 'Pilihan Ganda (Tunggal)';
    if (t === 'multiple_choice') return 'Pilihan Ganda Kompleks';
    if (t === 'true_false') return 'Benar / Salah';
    return 'Isian Singkat';
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-900 text-white">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-purple-600 text-white">
              <Eye className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-white">Pratinjau Butir Soal CBT 46</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-purple-500/20 text-purple-200 border border-purple-400/30">
                  {getTypeLabel(question.type)}
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                {question.subjectName} • Kelas {question.gradeLevel} ({question.major})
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

        {/* Question Metadata Bar */}
        <div className="px-5 py-2.5 bg-slate-100/70 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between text-xs text-slate-600 dark:text-slate-300 gap-2">
          <div className="flex items-center gap-3">
            <span className="font-semibold text-slate-800 dark:text-slate-100">Topik: {question.topic}</span>
            <span className="text-slate-300 dark:text-slate-600">|</span>
            <span className="flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-200">
              <Award className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
              Bobot: {question.weight} Poin
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span>Tingkat:</span>
            {getDifficultyBadge(question.difficulty)}
          </div>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {/* Question Text & Optional Image */}
          <div className="bg-slate-50/80 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700 space-y-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Pertanyaan Soal
            </div>
            <div className="text-sm sm:text-base font-medium text-slate-900 dark:text-slate-100 leading-relaxed whitespace-pre-line">
              {question.questionText}
            </div>
            {question.imageUrl && (
              <div className="pt-1">
                {!imageError ? (
                  <img
                    src={question.imageUrl}
                    alt={question.attachmentName || 'Ilustrasi soal'}
                    referrerPolicy="no-referrer"
                    onError={() => setImageError(true)}
                    className="max-h-72 rounded-xl border border-slate-200 dark:border-slate-700 object-contain bg-white dark:bg-slate-900 p-1"
                  />
                ) : (
                  <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-500 flex items-center gap-2">
                    <ImageOff className="w-4 h-4" />
                    <span>Gambar lampiran tidak dapat dimuat.</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Options / Answer Input depending on type */}
          {(question.type === 'single_choice' || question.type === 'multiple_choice' || question.type === 'true_false') && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-semibold px-1">
                <span>
                  {question.type === 'single_choice' && 'Pilih satu jawaban yang paling tepat:'}
                  {question.type === 'multiple_choice' && 'Pilih satu atau lebih jawaban yang benar (Pilihan Ganda Kompleks):'}
                  {question.type === 'true_false' && 'Tentukan apakah pernyataan di atas Benar atau Salah:'}
                </span>
                {question.type === 'multiple_choice' && answerKey?.scoringMethod && (
                  <span className="text-[10px] text-blue-600 dark:text-blue-300 font-mono bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 rounded border border-blue-100 dark:border-blue-800">
                    Metode: {answerKey.scoringMethod === 'all_or_nothing' ? 'Semua Benar Penuh' : 'Parsial Terkendali'}
                  </span>
                )}
              </div>

              <div className="space-y-2">
                {question.options.map((opt) => {
                  const isSelected = simulatedChoice.includes(opt.id);
                  const isCorrect = showKey && answerKey?.correctOptionIds.includes(opt.id);

                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleSelectOption(opt.id)}
                      className={`w-full p-3.5 rounded-2xl border text-left flex items-start gap-3 transition-all cursor-pointer ${
                        isCorrect
                          ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-950 dark:text-emerald-200 font-medium'
                          : isSelected
                          ? 'border-purple-500 bg-purple-50/60 dark:bg-purple-950/40 text-slate-900 dark:text-slate-100'
                          : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      <div
                        className={`w-7 h-7 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 transition-colors ${
                          isCorrect
                            ? 'bg-emerald-600 text-white'
                            : isSelected
                            ? 'bg-purple-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {opt.label}
                      </div>
                      <div className="flex-1 text-xs sm:text-sm pt-0.5 leading-relaxed">
                        {opt.text}
                      </div>
                      {isCorrect && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-200 dark:bg-emerald-900 text-emerald-800 dark:text-emerald-200 shrink-0">
                          Kunci Jawaban
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Short Answer Input Simulation */}
          {question.type === 'short_answer' && (
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                Kolom Isian Singkat Siswa (Simulasi Pengerjaan):
              </label>
              <input
                type="text"
                value={simulatedShortAnswer}
                onChange={(e) => setSimulatedShortAnswer(e.target.value)}
                placeholder="Ketik jawaban singkat di sini..."
                className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-purple-500"
              />
              <p className="text-[11px] text-slate-400">
                Jawaban isian singkat akan dinilai otomatis oleh server sesuai daftar kunci jawaban yang diterima.
              </p>
            </div>
          )}

          {/* Teacher / Admin Key & Explanation Panel */}
          {showTeacherTools && answerKey && (
            <div className="border-t border-slate-200 dark:border-slate-800 pt-4">
              <div className="flex items-center justify-between mb-3">
                <button
                  type="button"
                  onClick={() => setShowKey(!showKey)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-800 hover:bg-amber-100 transition-colors cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span>{showKey ? 'Sembunyikan Kunci & Pembahasan' : 'Lihat Kunci & Pembahasan (Guru / Admin)'}</span>
                </button>
              </div>

              {showKey && (
                <div className="p-4 rounded-2xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800 space-y-3 text-xs text-amber-950 dark:text-amber-100">
                  <div className="flex flex-wrap items-center gap-2 font-bold text-amber-900 dark:text-amber-200">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span>Kunci Jawaban Resmi:</span>
                    <span className="font-mono bg-white dark:bg-slate-900 px-2 py-0.5 rounded border border-amber-200 dark:border-amber-800">
                      {question.type === 'short_answer'
                        ? (answerKey.acceptedAnswers || []).join(' | ') || '-'
                        : answerKey.correctOptionIds.length > 0
                        ? answerKey.correctOptionIds
                            .map((id) => {
                              const found = question.options.find((o) => o.id === id);
                              return found ? `${found.label} (${found.text})` : id;
                            })
                            .join(', ')
                        : '-'}
                    </span>
                    {question.type === 'short_answer' && (
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-800">
                        {answerKey.caseSensitive ? 'Case-Sensitive' : 'Tidak Case-Sensitive'}
                      </span>
                    )}
                  </div>

                  {answerKey.explanation && (
                    <div className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-amber-200 dark:border-slate-700 space-y-1">
                      <span className="font-bold text-slate-800 dark:text-slate-200 block text-[11px] uppercase tracking-wider">
                        Pembahasan Jawaban:
                      </span>
                      <p className="text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                        {answerKey.explanation}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-slate-900 dark:bg-purple-600 text-white font-semibold text-xs hover:bg-slate-800 dark:hover:bg-purple-700 transition-colors cursor-pointer"
          >
            Tutup Pratinjau
          </button>
        </div>
      </div>
    </div>
  );
};
