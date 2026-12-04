import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  FileText,
  GraduationCap,
  Search,
  ShieldAlert,
  User,
  Users,
} from 'lucide-react';
import {
  computePeriodChecklistSummary,
  DEFAULT_CLASSES,
  getIsoWeekNumber,
  getTodayIsoDate,
} from '../constants/rubricDefaults';
import {
  ClassRoom,
  DailyAssessment,
  RubricConfig,
  Student,
  UserProfile,
  WeeklyReflection,
} from '../types';
import { ChecklistTable } from './ChecklistTable';
import { MonthlyClassReport } from './MonthlyClassReport';

interface PrincipalDashboardProps {
  profile: UserProfile;
  classes: ClassRoom[];
  students: Student[];
  assessments: DailyAssessment[];
  reflections: WeeklyReflection[];
  rubric: RubricConfig;
}

type PrincipalViewMode = 'per_kelas' | 'per_anak';

export const PrincipalDashboard: React.FC<PrincipalDashboardProps> = ({
  profile,
  classes,
  students,
  assessments,
  reflections,
  rubric,
}) => {
  const todayStr = getTodayIsoDate();
  const [viewMode, setViewMode] = useState<PrincipalViewMode>('per_kelas');
  const [selectedMonth, setSelectedMonth] = useState<string>(todayStr.slice(0, 7));
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);

  // Per-class view state
  const [selectedClassId, setSelectedClassId] = useState<string>('ALL');
  const [classStudentSearch, setClassStudentSearch] = useState<string>('');
  const [pdfModalClassId, setPdfModalClassId] = useState<string | null>(null);

  // Per-student view state
  const [studentClassFilter, setStudentClassFilter] = useState<string>('ALL');
  const [studentSearch, setStudentSearch] = useState<string>('');
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');

  const classList = useMemo(() => {
    if (classes.length > 0) return classes;
    return DEFAULT_CLASSES.map((c) => ({
      ...c,
      teacherUids: [],
      teacherNames: [],
      updatedAt: null,
    }));
  }, [classes]);

  const monthAssessments = useMemo(() => {
    return assessments.filter((a) => a.date.startsWith(selectedMonth));
  }, [assessments, selectedMonth]);

  // Helper to compute monthly weighted summary per student
  const getStudentMonthlySummary = (studentId: string) => {
    const items = monthAssessments.filter((a) => a.studentId === studentId);
    const hasViolation = items.some((a) => a.integrityFlag);

    const parentSummary = computePeriodChecklistSummary(
      rubric.indicators,
      items,
      'parent',
      rubric.categories
    );
    const teacherSummary = computePeriodChecklistSummary(
      rubric.indicators,
      items,
      'teacher',
      rubric.categories
    );

    return {
      daysCount: Math.max(parentSummary.assessedDays, teacherSummary.assessedDays, items.length),
      hasViolation,
      parentSummary,
      teacherSummary,
      items,
    };
  };

  // School-wide KPIs
  const schoolStats = useMemo(() => {
    const activeStudents = students.filter((s) => s.active !== false);
    const classesWithStudents = new Set(activeStudents.map((s) => s.classId));
    const todayCount = assessments.filter((a) => a.date === selectedDate).length;

    let teacherPctSum = 0;
    let countedStudents = 0;
    for (const s of activeStudents) {
      const items = monthAssessments.filter((a) => a.studentId === s.id);
      const tSum = computePeriodChecklistSummary(
        rubric.indicators,
        items,
        'teacher',
        rubric.categories
      );
      if (tSum.assessedDays > 0) {
        teacherPctSum += tSum.percentage;
        countedStudents++;
      }
    }

    const avgSchoolPct = countedStudents > 0 ? Math.round(teacherPctSum / countedStudents) : 0;

    return {
      totalStudents: activeStudents.length,
      activeClassesCount: classesWithStudents.size,
      todayCount,
      avgSchoolPct,
      countedStudents,
    };
  }, [students, assessments, monthAssessments, selectedDate, rubric]);

  // Per-class aggregation
  const classSummaries = useMemo(() => {
    return classList.map((cls) => {
      const clsStudents = students.filter((s) => s.classId === cls.id);
      let parentPctSum = 0;
      let teacherPctSum = 0;
      let kasihSum = 0;
      let integritasSum = 0;
      let pelayananSum = 0;
      let recordedDaysTotal = 0;

      for (const s of clsStudents) {
        const res = getStudentMonthlySummary(s.id);
        recordedDaysTotal += res.daysCount;
        parentPctSum += res.parentSummary.percentage;
        teacherPctSum += res.teacherSummary.percentage;

        const kVal = res.teacherSummary.byValue.find((v) => v.valueName === 'KASIH');
        const iVal = res.teacherSummary.byValue.find((v) => v.valueName === 'INTEGRITAS');
        const pVal = res.teacherSummary.byValue.find((v) => v.valueName === 'PELAYANAN YANG TULUS');
        kasihSum += kVal ? kVal.pct : 0;
        integritasSum += iVal ? iVal.pct : 0;
        pelayananSum += pVal ? pVal.pct : 0;
      }

      const n = clsStudents.length;
      const avgParentPct = n > 0 ? Math.round(parentPctSum / n) : 0;
      const avgTeacherPct = n > 0 ? Math.round(teacherPctSum / n) : 0;
      const avgKasih = n > 0 ? Math.round(kasihSum / n) : 0;
      const avgIntegritas = n > 0 ? Math.round(integritasSum / n) : 0;
      const avgPelayanan = n > 0 ? Math.round(pelayananSum / n) : 0;

      const category =
        rubric.categories.find((c) => avgTeacherPct >= c.minPct && avgTeacherPct <= c.maxPct) ||
        rubric.categories[rubric.categories.length - 1];

      return {
        cls,
        studentCount: n,
        recordedDaysTotal,
        avgParentPct,
        avgTeacherPct,
        avgKasih,
        avgIntegritas,
        avgPelayanan,
        categoryLabel: n > 0 && recordedDaysTotal > 0 ? category?.label || '—' : 'Belum ada data',
      };
    });
  }, [classList, students, monthAssessments, rubric]);

  const selectedClassObj = classList.find((c) => c.id === selectedClassId) || null;

  const selectedClassStudents = useMemo(() => {
    if (selectedClassId === 'ALL') return [];
    return students
      .filter((s) => s.classId === selectedClassId)
      .filter((s) => {
        if (!classStudentSearch.trim()) return true;
        const q = classStudentSearch.toLowerCase();
        return (
          s.studentName.toLowerCase().includes(q) ||
          s.parentName.toLowerCase().includes(q) ||
          s.studentNumber.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.studentName.localeCompare(b.studentName));
  }, [students, selectedClassId, classStudentSearch]);

  // Per-student filtering
  const filteredAllStudents = useMemo(() => {
    return students
      .filter((s) => studentClassFilter === 'ALL' || s.classId === studentClassFilter)
      .filter((s) => {
        if (!studentSearch.trim()) return true;
        const q = studentSearch.toLowerCase();
        return (
          s.studentName.toLowerCase().includes(q) ||
          s.parentName.toLowerCase().includes(q) ||
          s.classId.toLowerCase().includes(q) ||
          s.studentNumber.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.classId.localeCompare(b.classId) || a.studentName.localeCompare(b.studentName));
  }, [students, studentClassFilter, studentSearch]);

  const activeStudent = useMemo(() => {
    return (
      filteredAllStudents.find((s) => s.id === selectedStudentId) ||
      students.find((s) => s.id === selectedStudentId) ||
      filteredAllStudents[0] ||
      null
    );
  }, [filteredAllStudents, students, selectedStudentId]);

  const activeStudentMonthly = useMemo(() => {
    if (!activeStudent) return null;
    return getStudentMonthlySummary(activeStudent.id);
  }, [activeStudent, monthAssessments, rubric]);

  const activeStudentReflections = useMemo(() => {
    if (!activeStudent) return [];
    return reflections
      .filter((r) => r.studentId === activeStudent.id)
      .sort((a, b) => b.weekNumber - a.weekNumber);
  }, [reflections, activeStudent]);

  const activeWeek = getIsoWeekNumber(selectedDate);

  const activeDailyAssessment = useMemo(() => {
    if (!activeStudent) return undefined;
    return assessments.find((a) => a.studentId === activeStudent.id && a.date === selectedDate);
  }, [assessments, activeStudent, selectedDate]);

  const activeWeekAssessments = useMemo(() => {
    if (!activeStudent) return [];
    return assessments.filter(
      (a) => a.studentId === activeStudent.id && a.weekNumber === activeWeek
    );
  }, [assessments, activeStudent, activeWeek]);

  const activeWeekReflection = useMemo(() => {
    if (!activeStudent) return undefined;
    return reflections.find(
      (r) => r.studentId === activeStudent.id && r.weekNumber === activeWeek
    );
  }, [reflections, activeStudent, activeWeek]);

  const activeStudentClassTeachers = useMemo(() => {
    if (!activeStudent) return '';
    const cls = classList.find((c) => c.id === activeStudent.classId);
    return cls && cls.teacherNames.length > 0 ? cls.teacherNames.join(', ') : 'Belum ditetapkan';
  }, [activeStudent, classList]);

  const handleOpenStudentReport = (stu: Student) => {
    setStudentClassFilter(stu.classId);
    setSelectedStudentId(stu.id);
    setViewMode('per_anak');
  };

  const pdfModalTeacherName = useMemo(() => {
    if (!pdfModalClassId) return undefined;
    const cls = classList.find((c) => c.id === pdfModalClassId);
    if (cls && cls.teacherNames.length > 0) return cls.teacherNames.join(', ');
    return undefined;
  }, [pdfModalClassId, classList]);

  return (
    <div className="space-y-6">
      {/* Header & Mode Switch */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>Dasbor Kepala Sekolah</span>
            <span aria-hidden="true">·</span>
            <span>{profile.fullName}</span>
            <span aria-hidden="true">·</span>
            <span>Pemantauan Seluruh Siswa & Kelas</span>
          </div>
          <h1 className="text-xl font-bold text-slate-900">
            Laporan Perkembangan Nilai Kebopkrian Sekolah
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setViewMode('per_kelas')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'per_kelas'
                  ? 'bg-white text-[#1B365D] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <GraduationCap className="w-3.5 h-3.5" />
              Laporan Per Kelas
            </button>
            <button
              type="button"
              onClick={() => setViewMode('per_anak')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'per_anak'
                  ? 'bg-white text-[#1B365D] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <User className="w-3.5 h-3.5" />
              Laporan Per Anak
            </button>
          </div>

          <div className="flex items-center gap-2 border border-slate-300 rounded-lg px-3 py-1.5 bg-white">
            <span className="text-xs text-slate-500 whitespace-nowrap">Bulan:</span>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="text-xs font-mono text-slate-800 focus:outline-none tabular-nums"
            />
          </div>
        </div>
      </div>

      {/* School-Wide KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 no-print">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Total Siswa Terdaftar</p>
          <p className="text-2xl font-bold font-mono text-slate-900 mt-1 tabular-nums">
            {schoolStats.totalStudents}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Kelas Aktif Terpantau</p>
          <p className="text-2xl font-bold font-mono text-[#1B365D] mt-1 tabular-nums">
            {schoolStats.activeClassesCount} / {classList.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Penilaian Tanggal {selectedDate}</p>
          <p className="text-2xl font-bold font-mono text-emerald-700 mt-1 tabular-nums">
            {schoolStats.todayCount}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Rata-Rata Capaian Sekolah ({selectedMonth})</p>
          <p className="text-2xl font-bold font-mono text-slate-900 mt-1 tabular-nums">
            {schoolStats.avgSchoolPct}%
          </p>
        </div>
      </div>

      {/* VIEW 1: LAPORAN PER KELAS */}
      {viewMode === 'per_kelas' && (
        <div className="space-y-6">
          {selectedClassId === 'ALL' ? (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Rekapitulasi Perkembangan Seluruh Kelas ({selectedMonth})
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Pilih kelas untuk melihat daftar perkembangan tiap siswa atau mengunduh rekap PDF bulanan kelas.
                  </p>
                </div>
                <select
                  value={selectedClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white font-medium text-slate-800"
                >
                  <option value="ALL">Semua Kelas (Ringkasan)</option>
                  {classList.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <th className="py-2.5 px-4">Kelas</th>
                      <th className="py-2.5 px-4">Wali / Guru Kelas</th>
                      <th className="py-2.5 px-4 text-right">Siswa</th>
                      <th className="py-2.5 px-4 text-right">Catatan Bulan Ini</th>
                      <th className="py-2.5 px-4 text-right">Rumah</th>
                      <th className="py-2.5 px-4 text-right">Sekolah</th>
                      <th className="py-2.5 px-4">Kategori</th>
                      <th className="py-2.5 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-xs">
                    {classSummaries.map((row) => (
                      <tr key={row.cls.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-bold text-[#1B365D] whitespace-nowrap">
                          {row.cls.name}
                        </td>
                        <td className="py-3 px-4 text-slate-700">
                          {row.cls.teacherNames.length > 0
                            ? row.cls.teacherNames.join(', ')
                            : 'Belum ditetapkan'}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800">
                          {row.studentCount}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                          {row.recordedDaysTotal} hari
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-emerald-700 font-semibold">
                          {row.avgParentPct}%
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-[#1B365D] font-semibold">
                          {row.avgTeacherPct}%
                        </td>
                        <td className="py-3 px-4 text-slate-700">{row.categoryLabel}</td>
                        <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedClassId(row.cls.id);
                              setClassStudentSearch('');
                            }}
                            className="px-3 py-1.5 text-xs font-semibold text-white bg-[#1B365D] rounded-md hover:bg-[#142847] whitespace-nowrap"
                          >
                            Detail Kelas
                          </button>
                          <button
                            type="button"
                            onClick={() => setPdfModalClassId(row.cls.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            PDF
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={() => setSelectedClassId('ALL')}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1B365D] hover:underline"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Kembali ke Semua Kelas
                  </button>
                  <h2 className="text-base font-bold text-slate-900">
                    Laporan Siswa {selectedClassObj?.name || `Kelas ${selectedClassId}`} ({selectedMonth})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Guru Kelas:{' '}
                    {selectedClassObj && selectedClassObj.teacherNames.length > 0
                      ? selectedClassObj.teacherNames.join(', ')
                      : 'Belum ditetapkan'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={selectedClassId}
                    onChange={(e) => setSelectedClassId(e.target.value)}
                    className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white font-medium text-slate-800"
                  >
                    <option value="ALL">Semua Kelas</option>
                    {classList.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>

                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={classStudentSearch}
                      onChange={(e) => setClassStudentSearch(e.target.value)}
                      placeholder="Cari siswa / orang tua..."
                      className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-[#1B365D]"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => setPdfModalClassId(selectedClassId)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#1B365D] rounded-lg hover:bg-[#142847] whitespace-nowrap shrink-0"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Unduh Laporan Bulanan (PDF)
                  </button>
                </div>
              </div>

              {selectedClassStudents.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  Belum ada siswa terdaftar di Kelas {selectedClassId}.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                        <th className="py-2.5 px-4 w-12 text-center">No.</th>
                        <th className="py-2.5 px-4">Nama Siswa</th>
                        <th className="py-2.5 px-4">Orang Tua / Wali</th>
                        <th className="py-2.5 px-4 text-right">Hari Tercatat</th>
                        <th className="py-2.5 px-4 text-right">Kasih (Sekolah)</th>
                        <th className="py-2.5 px-4 text-right">Integritas (Sekolah)</th>
                        <th className="py-2.5 px-4 text-right">Pelayanan (Sekolah)</th>
                        <th className="py-2.5 px-4 text-right">Rumah / Sekolah</th>
                        <th className="py-2.5 px-4">Kategori</th>
                        <th className="py-2.5 px-4 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-xs">
                      {selectedClassStudents.map((stu, idx) => {
                        const res = getStudentMonthlySummary(stu.id);
                        const kVal = res.teacherSummary.byValue.find((v) => v.valueName === 'KASIH');
                        const iVal = res.teacherSummary.byValue.find((v) => v.valueName === 'INTEGRITAS');
                        const pVal = res.teacherSummary.byValue.find(
                          (v) => v.valueName === 'PELAYANAN YANG TULUS'
                        );
                        return (
                          <tr key={stu.id} className="hover:bg-slate-50">
                            <td className="py-3 px-4 text-center font-mono text-slate-500 tabular-nums">
                              {idx + 1}
                            </td>
                            <td className="py-3 px-4 font-semibold text-slate-900">
                              {stu.studentName}
                              {stu.studentNumber && (
                                <span className="ml-2 font-mono font-normal text-slate-500">
                                  #{stu.studentNumber}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-slate-700">{stu.parentName}</td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                              {res.daysCount} hari
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums">
                              {kVal ? `${kVal.pct}%` : '0%'}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums">
                              {iVal ? `${iVal.pct}%` : '0%'}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums">
                              {pVal ? `${pVal.pct}%` : '0%'}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                              <span className="text-emerald-700 font-semibold">
                                {res.parentSummary.percentage}%
                              </span>
                              <span className="text-slate-400 mx-1">/</span>
                              <span className="text-[#1B365D] font-semibold">
                                {res.teacherSummary.percentage}%
                              </span>
                            </td>
                            <td className="py-3 px-4 text-slate-700">
                              {res.daysCount > 0 ? res.teacherSummary.category.label : 'Belum ada data'}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => handleOpenStudentReport(stu)}
                                className="px-3 py-1.5 text-xs font-semibold text-[#1B365D] bg-slate-100 rounded-md hover:bg-slate-200 whitespace-nowrap"
                              >
                                Laporan Anak
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* VIEW 2: LAPORAN PER ANAK */}
      {viewMode === 'per_anak' && (
        <div className="space-y-6">
          {/* Student Selector Toolbar */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 no-print">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Pemantauan Perkembangan Per Siswa
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pilih atau cari nama siswa untuk melihat rekap bulanan, refleksi mingguan, dan lembar ceklis harian.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                    placeholder="Cari nama siswa / orang tua..."
                    className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-[#1B365D]"
                  />
                </div>
                <select
                  value={studentClassFilter}
                  onChange={(e) => {
                    setStudentClassFilter(e.target.value);
                    setSelectedStudentId('');
                  }}
                  className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="ALL">Semua Kelas</option>
                  {classList.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <div className="flex items-center gap-1.5 border border-slate-300 rounded-lg px-2.5 py-1 bg-white">
                  <Calendar className="w-3.5 h-3.5 text-slate-500" />
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className="text-xs font-mono text-slate-800 focus:outline-none tabular-nums"
                  />
                </div>
              </div>
            </div>

            {filteredAllStudents.length > 0 && (
              <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-3 border-t border-slate-100">
                <label className="text-xs font-semibold text-slate-700 whitespace-nowrap">
                  Pilih Siswa ({filteredAllStudents.length}):
                </label>
                <select
                  value={activeStudent?.id || ''}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white font-medium text-slate-900"
                >
                  {filteredAllStudents.map((s) => (
                    <option key={s.id} value={s.id}>
                      Kelas {s.classId} — {s.studentName} (Orang Tua: {s.parentName})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {!activeStudent || !activeStudentMonthly ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
              <Users className="w-8 h-8 text-slate-400 mx-auto mb-3" />
              <h3 className="text-base font-bold text-slate-900">Belum Ada Data Siswa</h3>
              <p className="text-sm text-slate-500 mt-1">
                Tidak ada siswa yang sesuai dengan filter pencarian atau kelas yang dipilih.
              </p>
            </div>
          ) : (
            <>
              {/* Monthly Individual Development Summary */}
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-200 pb-4">
                  <div>
                    <p className="text-xs font-semibold text-[#1B365D]">
                      Ringkasan Perkembangan Siswa · Periode {selectedMonth}
                    </p>
                    <h3 className="text-lg font-bold text-slate-900 mt-0.5">
                      {activeStudent.studentName} — Kelas {activeStudent.classId}
                    </h3>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 mt-1">
                      <span>Orang Tua/Wali: {activeStudent.parentName}</span>
                      <span aria-hidden="true">·</span>
                      <span>Guru Kelas: {activeStudentClassTeachers}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 text-xs font-semibold">
                    {activeStudentMonthly.hasViolation ? (
                      <span className="inline-flex items-center gap-1.5 text-red-700">
                        <ShieldAlert className="w-4 h-4" />
                        Ada Catatan Integritas Bulan Ini
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 text-emerald-700">
                        <CheckCircle2 className="w-4 h-4" />
                        Valid / Normal
                      </span>
                    )}
                  </div>
                </div>

                {/* 4-column Individual Metrics */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="p-4 border border-slate-200 rounded-lg bg-slate-50/60">
                    <p className="text-xs text-slate-500">Capaian Rumah (Bulan {selectedMonth})</p>
                    <p className="text-xl font-bold font-mono text-emerald-700 mt-1 tabular-nums">
                      {activeStudentMonthly.parentSummary.percentage}%
                    </p>
                    <p className="text-xs text-slate-600 mt-1">
                      {activeStudentMonthly.daysCount > 0
                        ? activeStudentMonthly.parentSummary.category.label
                        : 'Belum ada data'}
                    </p>
                  </div>
                  <div className="p-4 border border-slate-200 rounded-lg bg-slate-50/60">
                    <p className="text-xs text-slate-500">Capaian Sekolah (Bulan {selectedMonth})</p>
                    <p className="text-xl font-bold font-mono text-[#1B365D] mt-1 tabular-nums">
                      {activeStudentMonthly.teacherSummary.percentage}%
                    </p>
                    <p className="text-xs text-slate-600 mt-1">
                      {activeStudentMonthly.daysCount > 0
                        ? activeStudentMonthly.teacherSummary.category.label
                        : 'Belum ada data'}
                    </p>
                  </div>
                  <div className="p-4 border border-slate-200 rounded-lg bg-slate-50/60">
                    <p className="text-xs text-slate-500">Hari Terpantau ({selectedMonth})</p>
                    <p className="text-xl font-bold font-mono text-slate-900 mt-1 tabular-nums">
                      {activeStudentMonthly.daysCount} hari
                    </p>
                    <p className="text-xs text-slate-600 mt-1">Sinkron Rumah & Sekolah</p>
                  </div>
                  <div className="p-4 border border-slate-200 rounded-lg bg-slate-50/60">
                    <p className="text-xs text-slate-500">Refleksi Mingguan Tersimpan</p>
                    <p className="text-xl font-bold font-mono text-slate-900 mt-1 tabular-nums">
                      {activeStudentReflections.length} minggu
                    </p>
                    <p className="text-xs text-slate-600 mt-1">Kolaborasi Orang Tua & Guru</p>
                  </div>
                </div>

                {/* Breakdown by Value */}
                <div className="overflow-x-auto">
                  <table className="w-full text-sm border border-slate-200 rounded-lg overflow-hidden">
                    <thead>
                      <tr className="bg-slate-100 text-slate-700 text-xs font-semibold border-b border-slate-200">
                        <th className="py-2.5 px-4 text-left">Nilai Kebopkrian</th>
                        <th className="py-2.5 px-4 text-right">Lingkungan Rumah (Orang Tua)</th>
                        <th className="py-2.5 px-4 text-right">Lingkungan Sekolah (Guru)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 tabular-nums text-xs">
                      {activeStudentMonthly.parentSummary.byValue.map((pVal, idx) => {
                        const tVal = activeStudentMonthly.teacherSummary.byValue[idx];
                        return (
                          <tr key={pVal.valueName}>
                            <td className="py-2.5 px-4 font-semibold text-slate-900">
                              {pVal.valueName}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono text-emerald-700">
                              {pVal.score}/{pVal.maxScore} ({pVal.pct}%)
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono text-[#1B365D]">
                              {tVal ? `${tVal.score}/${tVal.maxScore} (${tVal.pct}%)` : '0/0 (0%)'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Weekly Reflections History */}
                <div className="pt-2 border-t border-slate-200 space-y-3">
                  <h4 className="text-sm font-bold text-slate-900">
                    Catatan Refleksi Mingguan Orang Tua & Pendampingan Guru
                  </h4>
                  {activeStudentReflections.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Belum ada catatan refleksi mingguan untuk siswa ini.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs border border-slate-200">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                            <th className="py-2 px-3 w-24">Minggu</th>
                            <th className="py-2 px-3">Perilaku Baik & Hal Perlu Didampingi (Orang Tua)</th>
                            <th className="py-2 px-3">Catatan & Pendampingan Guru Kelas</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {activeStudentReflections.map((ref) => (
                            <tr key={ref.id || ref.weekNumber} className="align-top">
                              <td className="py-2.5 px-3 font-mono font-semibold text-[#1B365D] whitespace-nowrap">
                                Minggu ke-{ref.weekNumber}
                              </td>
                              <td className="py-2.5 px-3 space-y-1.5 text-slate-700">
                                {ref.goodBehavior && (
                                  <p>
                                    <span className="font-semibold text-slate-900">1. Perilaku positif menonjol:</span>{' '}
                                    {ref.goodBehavior}
                                  </p>
                                )}
                                {ref.characterGrowth && (
                                  <p>
                                    <span className="font-semibold text-slate-900">2. Perkembangan karakter:</span>{' '}
                                    {ref.characterGrowth}
                                  </p>
                                )}
                                {ref.needsGuidance && (
                                  <p>
                                    <span className="font-semibold text-slate-900">3. Perlu ditingkatkan/didampingi:</span>{' '}
                                    {ref.needsGuidance}
                                  </p>
                                )}
                                {ref.specialExperience && (
                                  <p>
                                    <span className="font-semibold text-slate-900">4. Pengalaman khusus nilai Kebopkrian:</span>{' '}
                                    {ref.specialExperience}
                                  </p>
                                )}
                                {(ref.parentSuggestions || ref.appreciation) && (
                                  <p>
                                    <span className="font-semibold text-slate-900">5. Saran / masukan orang tua:</span>{' '}
                                    {ref.parentSuggestions || ref.appreciation}
                                  </p>
                                )}
                                {!ref.goodBehavior &&
                                  !ref.characterGrowth &&
                                  !ref.needsGuidance &&
                                  !ref.specialExperience &&
                                  !ref.parentSuggestions &&
                                  !ref.appreciation && (
                                    <span className="text-slate-400">Belum diisi orang tua</span>
                                  )}
                              </td>
                              <td className="py-2.5 px-3 text-slate-700">
                                {ref.teacherFeedback || (
                                  <span className="text-slate-400">Belum ada tanggapan guru</span>
                                )}
                                {ref.integrityFlag && (
                                  <p className="mt-1 text-red-700 font-semibold inline-flex items-center gap-1">
                                    <AlertTriangle className="w-3.5 h-3.5" />
                                    Ditandai pada audit integritas
                                  </p>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>

              {/* Daily Checklist Sheet Inspection (Read-Only) */}
              <ChecklistTable
                viewerRole="kepala_sekolah"
                actorUid={profile.uid}
                actorName={profile.fullName}
                student={activeStudent}
                date={selectedDate}
                rubric={rubric}
                assessment={activeDailyAssessment}
                weekAssessments={activeWeekAssessments}
                reflection={activeWeekReflection}
              />
            </>
          )}
        </div>
      )}

      {/* Monthly Class PDF Report Modal */}
      {pdfModalClassId && (
        <MonthlyClassReport
          profile={profile}
          classId={pdfModalClassId}
          teacherName={pdfModalTeacherName}
          students={students}
          assessments={assessments}
          rubric={rubric}
          onClose={() => setPdfModalClassId(null)}
        />
      )}
    </div>
  );
};
