import React, { useState, useEffect } from 'react';
import { SchoolClass, Subject, SchoolDepartment } from '../types/index.ts';
import { classesApi, subjectsApi, departmentsApi } from '../services/api.ts';
import {
  Building2,
  Plus,
  Search,
  Edit,
  Trash2,
  RefreshCw,
  AlertTriangle,
  Users,
  X,
  BookOpen,
  GraduationCap
} from 'lucide-react';

interface ClassManagementPageProps {
  onShowToast: (message: string, type: 'success' | 'error' | 'info') => void;
}

export const ClassManagementPage: React.FC<ClassManagementPageProps> = ({ onShowToast }) => {
  const [activeSubTab, setActiveSubTab] = useState<'classes' | 'majors' | 'subjects'>('classes');

  // Classes state
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [search, setSearch] = useState<string>('');
  const [gradeFilter, setGradeFilter] = useState<string>('all');

  // Departments (Jurusan) state
  const [departments, setDepartments] = useState<SchoolDepartment[]>([]);
  const [loadingDepartments, setLoadingDepartments] = useState<boolean>(false);
  const [deptModalOpen, setDeptModalOpen] = useState<boolean>(false);
  const [deptDeleteModalOpen, setDeptDeleteModalOpen] = useState<boolean>(false);
  const [selectedDept, setSelectedDept] = useState<SchoolDepartment | null>(null);
  const [deptForm, setDeptForm] = useState<{
    code: string;
    name: string;
    description: string;
  }>({
    code: '',
    name: '',
    description: '',
  });

  // Subjects state
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loadingSubjects, setLoadingSubjects] = useState<boolean>(false);
  const [subjectSearch, setSubjectSearch] = useState<string>('');

  // Class Modals
  const [formModalOpen, setFormModalOpen] = useState<boolean>(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState<boolean>(false);
  const [selectedClass, setSelectedClass] = useState<SchoolClass | null>(null);
  const [actionLoading, setActionLoading] = useState<boolean>(false);

  // Subject Modals
  const [subjectModalOpen, setSubjectModalOpen] = useState<boolean>(false);
  const [subjectDeleteModalOpen, setSubjectDeleteModalOpen] = useState<boolean>(false);
  const [selectedSubject, setSelectedSubject] = useState<Subject | null>(null);
  const [subjectForm, setSubjectForm] = useState<{
    code: string;
    name: string;
    department: string;
  }>({
    code: '',
    name: '',
    department: 'Umum',
  });

  // Class Form state
  const [formData, setFormData] = useState<{
    name: string;
    gradeLevel: 'X' | 'XI' | 'XII';
    major: string;
    homeroomTeacher: string;
  }>({
    name: '',
    gradeLevel: 'XII',
    major: 'RPL',
    homeroomTeacher: '',
  });

  useEffect(() => {
    fetchClasses();
    fetchDepartments();
    fetchSubjects();
  }, []);

  const fetchClasses = async () => {
    setLoading(true);
    try {
      const res = await classesApi.getClasses();
      if (res.success) {
        setClasses(res.classes || []);
      }
    } catch (err: any) {
      onShowToast(err.message || 'Gagal memuat data kelas', 'error');
    } finally {
      setLoading(false);
    }
  };

  const fetchDepartments = async () => {
    setLoadingDepartments(true);
    try {
      const res = await departmentsApi.getDepartments();
      if (res.success) {
        setDepartments(res.departments || []);
      }
    } catch (err: any) {
      onShowToast(err.message || 'Gagal memuat data jurusan', 'error');
    } finally {
      setLoadingDepartments(false);
    }
  };

  const fetchSubjects = async () => {
    setLoadingSubjects(true);
    try {
      const res = await subjectsApi.getSubjects();
      if (res.success) {
        setSubjects(res.subjects || []);
      }
    } catch (err: any) {
      onShowToast(err.message || 'Gagal memuat daftar mata pelajaran', 'error');
    } finally {
      setLoadingSubjects(false);
    }
  };

  // Class CRUD Handlers
  const handleOpenAdd = () => {
    setSelectedClass(null);
    setFormData({
      name: '',
      gradeLevel: 'XII',
      major: 'RPL',
      homeroomTeacher: '',
    });
    setFormModalOpen(true);
  };

  const handleOpenEdit = (cls: SchoolClass) => {
    setSelectedClass(cls);
    setFormData({
      name: cls.name,
      gradeLevel: (cls.gradeLevel as 'X' | 'XI' | 'XII') || 'XII',
      major: cls.major || 'RPL',
      homeroomTeacher: cls.homeroomTeacher || '',
    });
    setFormModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      onShowToast('Nama kelas wajib diisi', 'error');
      return;
    }

    setActionLoading(true);
    try {
      if (selectedClass) {
        const res = await classesApi.updateClass(selectedClass.id, formData);
        if (res.success) {
          onShowToast(`Kelas "${res.schoolClass.name}" berhasil diperbarui`, 'success');
          setFormModalOpen(false);
          fetchClasses();
        }
      } else {
        const res = await classesApi.createClass(formData);
        if (res.success) {
          onShowToast(`Kelas "${res.schoolClass.name}" berhasil ditambahkan`, 'success');
          setFormModalOpen(false);
          fetchClasses();
        }
      }
    } catch (err: any) {
      onShowToast(err.message || 'Gagal menyimpan data kelas', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleOpenDelete = (cls: SchoolClass) => {
    setSelectedClass(cls);
    setDeleteModalOpen(true);
  };

  const handleDelete = async () => {
    if (!selectedClass) return;
    setActionLoading(true);
    try {
      const res = await classesApi.deleteClass(selectedClass.id);
      if (res.success) {
        onShowToast(res.message || 'Kelas berhasil dihapus', 'success');
        setDeleteModalOpen(false);
        fetchClasses();
      }
    } catch (err: any) {
      onShowToast(err.message || 'Gagal menghapus kelas', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  // Subject CRUD Handlers
  const handleOpenAddSubject = () => {
    setSelectedSubject(null);
    setSubjectForm({ code: '', name: '', department: 'Umum' });
    setSubjectModalOpen(true);
  };

  const handleOpenEditSubject = (sub: Subject) => {
    setSelectedSubject(sub);
    setSubjectForm({ code: sub.code, name: sub.name, department: sub.department });
    setSubjectModalOpen(true);
  };

  const handleSaveSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subjectForm.code.trim() || !subjectForm.name.trim()) {
      onShowToast('Kode dan nama mata pelajaran wajib diisi', 'error');
      return;
    }

    setActionLoading(true);
    try {
      if (selectedSubject) {
        const res = await subjectsApi.updateSubject(selectedSubject.id, subjectForm);
        if (res.success) {
          onShowToast(`Mata pelajaran "${res.subject.name}" berhasil diperbarui`, 'success');
          setSubjectModalOpen(false);
          fetchSubjects();
        }
      } else {
        const res = await subjectsApi.createSubject(subjectForm);
        if (res.success) {
          onShowToast(`Mata pelajaran "${res.subject.name}" berhasil ditambahkan`, 'success');
          setSubjectModalOpen(false);
          fetchSubjects();
        }
      }
    } catch (err: any) {
      onShowToast(err.message || 'Gagal menyimpan mata pelajaran', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeleteSubject = async () => {
    if (!selectedSubject) return;
    setActionLoading(true);
    try {
      const res = await subjectsApi.deleteSubject(selectedSubject.id);
      if (res.success) {
        onShowToast(res.message || 'Mata pelajaran berhasil dihapus', 'success');
        setSubjectDeleteModalOpen(false);
        fetchSubjects();
      }
    } catch (err: any) {
      onShowToast(err.message || 'Gagal menghapus mata pelajaran', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  // Department (Jurusan) CRUD Handlers
  const handleOpenAddDepartment = () => {
    setSelectedDept(null);
    setDeptForm({ code: '', name: '', description: '' });
    setDeptModalOpen(true);
  };

  const handleOpenEditDepartment = (dept: SchoolDepartment) => {
    setSelectedDept(dept);
    setDeptForm({
      code: dept.code,
      name: dept.name,
      description: dept.description || '',
    });
    setDeptModalOpen(true);
  };

  const handleSaveDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deptForm.code.trim() || !deptForm.name.trim()) {
      onShowToast('Kode singkat dan nama jurusan wajib diisi', 'error');
      return;
    }

    setActionLoading(true);
    try {
      if (selectedDept) {
        const res = await departmentsApi.updateDepartment(selectedDept.id, {
          code: deptForm.code.trim().toUpperCase(),
          name: deptForm.name.trim(),
          description: deptForm.description.trim(),
        });
        if (res.success) {
          onShowToast(`Jurusan "${res.department.code}" berhasil diperbarui`, 'success');
          setDeptModalOpen(false);
          fetchDepartments();
          fetchClasses();
        }
      } else {
        const res = await departmentsApi.createDepartment({
          code: deptForm.code.trim().toUpperCase(),
          name: deptForm.name.trim(),
          description: deptForm.description.trim(),
        });
        if (res.success) {
          onShowToast(`Jurusan "${res.department.code}" berhasil ditambahkan`, 'success');
          setDeptModalOpen(false);
          fetchDepartments();
        }
      }
    } catch (err: any) {
      onShowToast(err.message || 'Gagal menyimpan data jurusan', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeleteDepartment = async () => {
    if (!selectedDept) return;
    setActionLoading(true);
    try {
      const res = await departmentsApi.deleteDepartment(selectedDept.id);
      if (res.success) {
        onShowToast(res.message || 'Jurusan berhasil dihapus', 'success');
        setDeptDeleteModalOpen(false);
        fetchDepartments();
      }
    } catch (err: any) {
      onShowToast(err.message || 'Gagal menghapus jurusan', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const filteredClasses = classes.filter((cls) => {
    const matchesGrade = gradeFilter === 'all' || cls.gradeLevel === gradeFilter;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      cls.name.toLowerCase().includes(q) ||
      cls.major.toLowerCase().includes(q) ||
      (cls.homeroomTeacher || '').toLowerCase().includes(q);
    return matchesGrade && matchesSearch;
  });

  const filteredSubjects = subjects.filter((s) => {
    const q = subjectSearch.trim().toLowerCase();
    return (
      !q ||
      s.code.toLowerCase().includes(q) ||
      s.name.toLowerCase().includes(q) ||
      s.department.toLowerCase().includes(q)
    );
  });

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight">
              Kelas, Jurusan & Mata Pelajaran
            </h1>
            <span className="px-2.5 py-0.5 rounded-md text-xs font-bold bg-blue-100 dark:bg-blue-900/40 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-800 tabular-nums">
              {classes.length} Rombel · {departments.length} Jurusan · {subjects.length} Mapel
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Manajemen rombongan belajar, kompetensi keahlian (jurusan), dan daftar mata pelajaran SMKN 46 Jakarta.
          </p>
        </div>

        {activeSubTab === 'classes' && (
          <button
            onClick={handleOpenAdd}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-semibold text-xs sm:text-sm shadow-sm transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Kelas</span>
          </button>
        )}

        {activeSubTab === 'majors' && (
          <button
            onClick={handleOpenAddDepartment}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-semibold text-xs sm:text-sm shadow-sm transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Jurusan</span>
          </button>
        )}

        {activeSubTab === 'subjects' && (
          <button
            onClick={handleOpenAddSubject}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white font-semibold text-xs sm:text-sm shadow-sm transition-all cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Mata Pelajaran</span>
          </button>
        )}
      </div>

      {/* Sub-Tabs */}
      <div className="bg-white dark:bg-slate-900 p-1.5 rounded-2xl border border-slate-200 dark:border-slate-800 inline-flex flex-wrap gap-1.5 shadow-xs">
        <button
          type="button"
          onClick={() => setActiveSubTab('classes')}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
            activeSubTab === 'classes'
              ? 'bg-blue-700 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Building2 className="w-4 h-4" />
          <span>Kelas / Rombel ({classes.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('majors')}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
            activeSubTab === 'majors'
              ? 'bg-blue-700 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <GraduationCap className="w-4 h-4" />
          <span>Jurusan SMKN 46 ({departments.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('subjects')}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap ${
            activeSubTab === 'subjects'
              ? 'bg-blue-700 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>Mata Pelajaran ({subjects.length})</span>
        </button>
      </div>

      {/* SUB-TAB 1: CLASSES */}
      {activeSubTab === 'classes' && (
        <>
          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
            <div className="relative flex-1">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                <Search className="w-4 h-4" />
              </div>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama kelas, jurusan, atau wali kelas..."
                className="w-full pl-10 pr-4 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 transition-all"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                value={gradeFilter}
                onChange={(e) => setGradeFilter(e.target.value)}
                aria-label="Filter Tingkat Kelas"
                className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="all">Semua Tingkat</option>
                <option value="X">Kelas X</option>
                <option value="XI">Kelas XI</option>
                <option value="XII">Kelas XII</option>
              </select>

              <button
                onClick={fetchClasses}
                title="Muat Ulang Data Kelas"
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-blue-600' : ''}`} />
              </button>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-900 dark:bg-slate-950 text-slate-200 text-[11px] font-bold uppercase tracking-wider">
                    <th className="py-3.5 px-4 sm:px-6">Nama Kelas</th>
                    <th className="py-3.5 px-4 text-center">Tingkat</th>
                    <th className="py-3.5 px-4">Jurusan / Kompetensi</th>
                    <th className="py-3.5 px-4">Wali Kelas</th>
                    <th className="py-3.5 px-4 text-center">Jumlah Siswa</th>
                    <th className="py-3.5 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs sm:text-sm">
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-400">
                        <div className="flex flex-col items-center justify-center gap-2">
                          <div className="w-6 h-6 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
                          <span>Memuat daftar kelas...</span>
                        </div>
                      </td>
                    </tr>
                  ) : filteredClasses.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center">
                        <div className="max-w-xs mx-auto text-center space-y-2">
                          <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mx-auto">
                            <Building2 className="w-6 h-6" />
                          </div>
                          <p className="text-sm font-bold text-slate-700 dark:text-slate-200">Belum ada data kelas</p>
                          <p className="text-xs text-slate-400">
                            Tambahkan rombongan belajar baru untuk penempatan siswa dan jadwal ujian.
                          </p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredClasses.map((cls) => (
                      <tr key={cls.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors">
                        <td className="py-3.5 px-4 sm:px-6">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-xl bg-blue-900 dark:bg-blue-950 text-white font-bold text-xs flex items-center justify-center shrink-0">
                              {cls.gradeLevel}
                            </div>
                            <span className="font-bold text-slate-900 dark:text-slate-100">{cls.name}</span>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 text-center">
                          <span className="px-2.5 py-0.5 rounded-md text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                            Kelas {cls.gradeLevel}
                          </span>
                        </td>

                        <td className="py-3.5 px-4">
                          <span className="px-2.5 py-0.5 rounded-md text-xs font-semibold bg-blue-50 dark:bg-blue-900/40 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                            {cls.major}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 text-slate-700 dark:text-slate-300 text-xs font-medium">
                          {cls.homeroomTeacher || <span className="text-slate-400 italic">Belum ditetapkan</span>}
                        </td>

                        <td className="py-3.5 px-4 text-center">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 tabular-nums">
                            <Users className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                            {cls.studentCount ?? 0} Siswa
                          </span>
                        </td>

                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={() => handleOpenEdit(cls)}
                              title="Edit Kelas"
                              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-900/30 transition-colors cursor-pointer"
                            >
                              <Edit className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleOpenDelete(cls)}
                              title="Hapus Kelas"
                              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 transition-colors cursor-pointer"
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
          </div>
        </>
      )}

      {/* SUB-TAB 2: COMPETENCY MAJORS (JURUSAN CRUD) */}
      {activeSubTab === 'majors' && (
        <div className="space-y-4">
          {loadingDepartments && departments.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-10 text-center text-xs text-slate-400">
              Memuat daftar jurusan...
            </div>
          ) : departments.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-10 text-center space-y-2">
              <GraduationCap className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">Belum ada data jurusan</p>
              <p className="text-xs text-slate-400">Klik "Tambah Jurusan" untuk menambahkan kompetensi keahlian.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {departments.map((m) => {
                const classCount = m.classCount ?? classes.filter((c) => c.major.toUpperCase() === m.code.toUpperCase()).length;
                const totalStudentsInMajor = m.studentCount ?? classes
                  .filter((c) => c.major.toUpperCase() === m.code.toUpperCase())
                  .reduce((sum, c) => sum + (c.studentCount || 0), 0);

                return (
                  <div
                    key={m.id}
                    className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs space-y-3 flex flex-col justify-between"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-3 py-1 rounded-lg bg-blue-800 text-white font-black text-xs tracking-wider">
                          {m.code}
                        </span>
                        <div className="flex items-center gap-1">
                          <span className="text-xs font-mono font-bold text-slate-500 dark:text-slate-400 tabular-nums mr-1.5">
                            {classCount} Rombel
                          </span>
                          <button
                            onClick={() => handleOpenEditDepartment(m)}
                            title="Edit Jurusan"
                            className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-900/30 transition-colors cursor-pointer"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => {
                              setSelectedDept(m);
                              setDeptDeleteModalOpen(true);
                            }}
                            title="Hapus Jurusan"
                            className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{m.name}</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                        {m.description || 'Kompetensi keahlian SMKN 46 Jakarta.'}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                      <span className="text-slate-500 dark:text-slate-400">Siswa Terdaftar</span>
                      <span className="font-bold text-blue-700 dark:text-blue-400 tabular-nums">
                        {totalStudentsInMajor} Siswa
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 3: SUBJECTS CRUD */}
      {activeSubTab === 'subjects' && (
        <>
          <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
            <div className="relative flex-1">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                <Search className="w-4 h-4" />
              </div>
              <input
                type="text"
                value={subjectSearch}
                onChange={(e) => setSubjectSearch(e.target.value)}
                placeholder="Cari kode mapel, nama mata pelajaran, atau jurusan..."
                className="w-full pl-10 pr-4 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-xs sm:text-sm text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600 transition-all"
              />
            </div>

            <button
              onClick={fetchSubjects}
              title="Muat Ulang Mata Pelajaran"
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer self-end sm:self-auto"
            >
              <RefreshCw className={`w-4 h-4 ${loadingSubjects ? 'animate-spin text-blue-600' : ''}`} />
            </button>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-900 dark:bg-slate-950 text-slate-200 text-[11px] font-bold uppercase tracking-wider">
                    <th className="py-3.5 px-4 sm:px-6">Kode</th>
                    <th className="py-3.5 px-4">Nama Mata Pelajaran</th>
                    <th className="py-3.5 px-4">Kompetensi / Kelompok</th>
                    <th className="py-3.5 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs sm:text-sm">
                  {loadingSubjects ? (
                    <tr>
                      <td colSpan={4} className="py-12 text-center text-slate-400">
                        Memuat daftar mata pelajaran...
                      </td>
                    </tr>
                  ) : filteredSubjects.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-12 text-center text-slate-400">
                        Belum ada mata pelajaran yang sesuai filter.
                      </td>
                    </tr>
                  ) : (
                    filteredSubjects.map((sub) => (
                      <tr key={sub.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors">
                        <td className="py-3.5 px-4 sm:px-6 font-mono font-bold text-blue-700 dark:text-blue-400">
                          {sub.code}
                        </td>
                        <td className="py-3.5 px-4 font-bold text-slate-900 dark:text-slate-100">{sub.name}</td>
                        <td className="py-3.5 px-4">
                          <span className="px-2.5 py-0.5 rounded-md text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                            {sub.department}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={() => handleOpenEditSubject(sub)}
                              title="Edit Mata Pelajaran"
                              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-900/30 transition-colors cursor-pointer"
                            >
                              <Edit className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => {
                                setSelectedSubject(sub);
                                setSubjectDeleteModalOpen(true);
                              }}
                              title="Hapus Mata Pelajaran"
                              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/30 transition-colors cursor-pointer"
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
          </div>
        </>
      )}

      {/* Modal Add / Edit Class */}
      {formModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {selectedClass ? 'Edit Data Kelas' : 'Tambah Kelas Baru'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">CBT 46 · SMK Negeri 46 Jakarta</p>
                </div>
              </div>
              <button
                onClick={() => setFormModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-4 space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Nama Kelas <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="Contoh: XII RPL 1"
                  required
                  className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-blue-600 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Tingkat <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={formData.gradeLevel}
                    onChange={(e) => setFormData({ ...formData, gradeLevel: e.target.value as 'X' | 'XI' | 'XII' })}
                    className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-blue-600 outline-none"
                  >
                    <option value="X">Kelas X</option>
                    <option value="XI">Kelas XI</option>
                    <option value="XII">Kelas XII</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Jurusan <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={formData.major}
                    onChange={(e) => setFormData({ ...formData, major: e.target.value })}
                    className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-blue-600 outline-none"
                  >
                    {departments.length > 0 ? (
                      departments.map((d) => (
                        <option key={d.id} value={d.code}>
                          {d.code} ({d.name})
                        </option>
                      ))
                    ) : (
                      <>
                        <option value="DKV">DKV (Desain Komunikasi Visual)</option>
                        <option value="MP">MP (Manajemen Perkantoran)</option>
                        <option value="RPL">RPL (Rekayasa Perangkat Lunak)</option>
                        <option value="BR">BR (Bisnis Retail)</option>
                        <option value="AKL">AKL (Akuntansi & Keuangan Lembaga)</option>
                      </>
                    )}
                    <option value="Umum">Umum</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Wali Kelas (Opsional)
                </label>
                <input
                  type="text"
                  value={formData.homeroomTeacher}
                  onChange={(e) => setFormData({ ...formData, homeroomTeacher: e.target.value })}
                  placeholder="Contoh: Budi Santoso, M.Kom."
                  className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-blue-600 outline-none"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setFormModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  {actionLoading ? 'Menyimpan...' : selectedClass ? 'Simpan Perubahan' : 'Simpan Kelas'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Delete Class */}
      {deleteModalOpen && selectedClass && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="p-2.5 rounded-xl bg-red-100 dark:bg-red-900/40 text-red-600 dark:text-red-400">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Hapus Kelas</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">{selectedClass.name}</p>
              </div>
            </div>

            <div className="mt-4 space-y-3 text-xs text-slate-700 dark:text-slate-300">
              <p>
                Apakah Anda yakin ingin menghapus kelas <strong>{selectedClass.name}</strong>?
              </p>
              {(selectedClass.studentCount ?? 0) > 0 && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200">
                  Kelas ini masih memiliki <strong>{selectedClass.studentCount} siswa</strong> aktif. Pindahkan siswa ke kelas lain terlebih dahulu sebelum menghapus.
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setDeleteModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={actionLoading}
                  className="px-5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                >
                  {actionLoading ? 'Menghapus...' : 'Ya, Hapus Kelas'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Add / Edit Subject */}
      {subjectModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300">
                  <BookOpen className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {selectedSubject ? 'Edit Mata Pelajaran' : 'Tambah Mata Pelajaran'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">CBT 46 · SMK Negeri 46 Jakarta</p>
                </div>
              </div>
              <button
                onClick={() => setSubjectModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveSubject} className="mt-4 space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Kode Mata Pelajaran <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={subjectForm.code}
                  onChange={(e) => setSubjectForm({ ...subjectForm, code: e.target.value.toUpperCase() })}
                  placeholder="Contoh: RPL-PBO"
                  required
                  className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-mono text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-blue-600 outline-none uppercase"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Nama Mata Pelajaran <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={subjectForm.name}
                  onChange={(e) => setSubjectForm({ ...subjectForm, name: e.target.value })}
                  placeholder="Contoh: Pemrograman Berorientasi Objek"
                  required
                  className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-blue-600 outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Kelompok / Jurusan <span className="text-red-500">*</span>
                </label>
                <select
                  value={subjectForm.department}
                  onChange={(e) => setSubjectForm({ ...subjectForm, department: e.target.value })}
                  className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-blue-600 outline-none"
                >
                  <option value="Umum">Umum (Normatif & Adaptif)</option>
                  {departments.length > 0 ? (
                    departments.map((d) => (
                      <option key={d.id} value={d.code}>
                        {d.code} ({d.name})
                      </option>
                    ))
                  ) : (
                    <>
                      <option value="DKV">DKV (Desain Komunikasi Visual)</option>
                      <option value="MP">MP (Manajemen Perkantoran)</option>
                      <option value="RPL">RPL (Rekayasa Perangkat Lunak)</option>
                      <option value="BR">BR (Bisnis Retail)</option>
                      <option value="AKL">AKL (Akuntansi & Keuangan Lembaga)</option>
                    </>
                  )}
                </select>
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setSubjectModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  {actionLoading ? 'Menyimpan...' : selectedSubject ? 'Simpan Perubahan' : 'Simpan Mapel'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Delete Subject */}
      {subjectDeleteModalOpen && selectedSubject && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="p-2.5 rounded-xl bg-red-100 dark:bg-red-900/40 text-red-600 dark:text-red-400">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Hapus Mata Pelajaran</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">{selectedSubject.code} · {selectedSubject.name}</p>
              </div>
            </div>

            <p className="text-xs text-slate-700 dark:text-slate-300">
              Apakah Anda yakin ingin menghapus mata pelajaran <strong>{selectedSubject.name}</strong>? Mata pelajaran yang masih digunakan pada bank soal atau paket ujian tidak dapat dihapus.
            </p>

            <div className="pt-2 flex justify-end gap-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setSubjectDeleteModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleDeleteSubject}
                disabled={actionLoading}
                className="px-5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                {actionLoading ? 'Menghapus...' : 'Ya, Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Add / Edit Jurusan (Department) */}
      {deptModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300">
                  <GraduationCap className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {selectedDept ? 'Edit Jurusan' : 'Tambah Jurusan Baru'}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">CBT 46 · SMK Negeri 46 Jakarta</p>
                </div>
              </div>
              <button
                onClick={() => setDeptModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveDepartment} className="mt-4 space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Kode Jurusan <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  maxLength={16}
                  value={deptForm.code}
                  onChange={(e) => setDeptForm({ ...deptForm, code: e.target.value.toUpperCase() })}
                  placeholder="Contoh: RPL"
                  required
                  className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-sm font-mono font-bold text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-blue-600 outline-none uppercase"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Nama Lengkap Kompetensi Keahlian <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={deptForm.name}
                  onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })}
                  placeholder="Contoh: Rekayasa Perangkat Lunak"
                  required
                  className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-blue-600 outline-none"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Deskripsi (Opsional)
                </label>
                <textarea
                  rows={3}
                  maxLength={300}
                  value={deptForm.description}
                  onChange={(e) => setDeptForm({ ...deptForm, description: e.target.value })}
                  placeholder="Ringkasan kompetensi keahlian..."
                  className="w-full px-3.5 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-blue-600 outline-none"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setDeptModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="px-5 py-2 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-bold shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  {actionLoading ? 'Menyimpan...' : selectedDept ? 'Simpan Perubahan' : 'Simpan Jurusan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Delete Jurusan */}
      {deptDeleteModalOpen && selectedDept && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-4">
            <div className="flex items-center gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="p-2.5 rounded-xl bg-red-100 dark:bg-red-900/40 text-red-600 dark:text-red-400">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Hapus Jurusan</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">{selectedDept.code} · {selectedDept.name}</p>
              </div>
            </div>

            <p className="text-xs text-slate-700 dark:text-slate-300">
              Apakah Anda yakin ingin menghapus jurusan <strong>{selectedDept.name} ({selectedDept.code})</strong>? Jurusan yang masih digunakan oleh kelas atau mata pelajaran aktif tidak dapat dihapus.
            </p>

            <div className="pt-2 flex justify-end gap-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setDeptDeleteModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleDeleteDepartment}
                disabled={actionLoading}
                className="px-5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                {actionLoading ? 'Menghapus...' : 'Ya, Hapus Jurusan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
