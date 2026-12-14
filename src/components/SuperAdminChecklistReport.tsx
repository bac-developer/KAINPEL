import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Printer,
  Search,
  Users,
  X,
} from 'lucide-react';
import {
  computeChecklistSummary,
  DEFAULT_CLASSES,
  findWeeklyAssessment,
  getCurrentIsoWeekInfo,
  getWeekDateRange,
  SCHOOL_CONTACT_LINE,
} from '../constants/rubricDefaults';
import { ClassRoom, DailyAssessment, RubricConfig, Student, UserProfile } from '../types';
import { WeeklyPeriodSelector } from './WeeklyPeriodSelector';

interface SuperAdminChecklistReportProps {
  adminProfile: UserProfile;
  students: Student[];
  classes: ClassRoom[];
  assessments: DailyAssessment[];
  rubric: RubricConfig;
}

type CriteriaMode = 'any' | 'parent' | 'teacher' | 'both';
type StatusFilter = 'all' | 'checked' | 'unchecked';

function compareClassIds(a: string, b: string): number {
  const parse = (id: string) => {
    const match = id.match(/^(\d+)\.(\d+)$/);
    if (match) return [Number(match[1]), Number(match[2])];
    return [999, 999];
  };
  const [ag, as] = parse(a);
  const [bg, bs] = parse(b);
  if (ag !== bg) return ag - bg;
  if (as !== bs) return as - bs;
  return a.localeCompare(b);
}

const CRITERIA_LABELS: Record<CriteriaMode, string> = {
  any: 'Rumah atau Sekolah (Salah Satu)',
  parent: 'Ceklis Orang Tua (Rumah)',
  teacher: 'Ceklis Guru (Sekolah)',
  both: 'Lengkap Keduanya (Rumah & Sekolah)',
};

const STATUS_FILTER_LABELS: Record<StatusFilter, string> = {
  all: 'Semua Murid',
  checked: 'Sudah Diceklis Saja',
  unchecked: 'Belum Diceklis Saja',
};

export const SuperAdminChecklistReport: React.FC<SuperAdminChecklistReportProps> = ({
  adminProfile,
  students,
  classes,
  assessments,
  rubric,
}) => {
  const initialWeek = useMemo(() => getCurrentIsoWeekInfo(), []);
  const [selectedYear, setSelectedYear] = useState<number>(initialWeek.year);
  const [selectedWeek, setSelectedWeek] = useState<number>(initialWeek.week);
  const [scopeFilter, setScopeFilter] = useState<string>('ALL');
  const [criteriaMode, setCriteriaMode] = useState<CriteriaMode>('any');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showPdfPreview, setShowPdfPreview] = useState<boolean>(false);

  const weekRange = useMemo(
    () => getWeekDateRange(selectedYear, selectedWeek),
    [selectedYear, selectedWeek]
  );

  const orderedClasses = useMemo(() => {
    const map = new Map<string, { id: string; name: string }>();
    for (const c of DEFAULT_CLASSES) {
      map.set(c.id, { id: c.id, name: c.name });
    }
    for (const c of classes) {
      map.set(c.id, { id: c.id, name: c.name || `Kelas ${c.id}` });
    }
    for (const s of students) {
      if (s.classId && !map.has(s.classId)) {
        map.set(s.classId, { id: s.classId, name: `Kelas ${s.classId}` });
      }
    }
    return Array.from(map.values()).sort((a, b) => compareClassIds(a.id, b.id));
  }, [classes, students]);

  const activeStudentsInScope = useMemo(() => {
    return students
      .filter((s) => s.active !== false)
      .filter((s) => (scopeFilter === 'ALL' ? true : s.classId === scopeFilter))
      .sort((a, b) => {
        const clsCmp = compareClassIds(a.classId, b.classId);
        if (clsCmp !== 0) return clsCmp;
        return a.studentName.localeCompare(b.studentName);
      });
  }, [students, scopeFilter]);

  const studentRows = useMemo(() => {
    return activeStudentsInScope.map((student) => {
      const assessment = findWeeklyAssessment(
        assessments,
        student.id,
        selectedWeek,
        weekRange.canonicalDate
      );

      const hasParentCheck = Boolean(
        assessment && Object.keys(assessment.parentChecks || {}).length > 0
      );
      const hasTeacherCheck = Boolean(
        assessment && Object.keys(assessment.teacherChecks || {}).length > 0
      );

      const parentSummary = hasParentCheck
        ? computeChecklistSummary(
            rubric.indicators,
            assessment?.parentChecks || {},
            rubric.categories
          )
        : null;
      const teacherSummary = hasTeacherCheck
        ? computeChecklistSummary(
            rubric.indicators,
            assessment?.teacherChecks || {},
            rubric.categories
          )
        : null;

      let isChecked = false;
      if (criteriaMode === 'any') isChecked = hasParentCheck || hasTeacherCheck;
      else if (criteriaMode === 'parent') isChecked = hasParentCheck;
      else if (criteriaMode === 'teacher') isChecked = hasTeacherCheck;
      else isChecked = hasParentCheck && hasTeacherCheck;

      return {
        student,
        hasParentCheck,
        hasTeacherCheck,
        parentSummary,
        teacherSummary,
        isChecked,
      };
    });
  }, [activeStudentsInScope, assessments, selectedWeek, weekRange.canonicalDate, rubric, criteriaMode]);

  const scopeSummary = useMemo(() => {
    const total = studentRows.length;
    const checked = studentRows.filter((r) => r.isChecked).length;
    const unchecked = total - checked;
    const parentChecked = studentRows.filter((r) => r.hasParentCheck).length;
    const teacherChecked = studentRows.filter((r) => r.hasTeacherCheck).length;
    const bothChecked = studentRows.filter((r) => r.hasParentCheck && r.hasTeacherCheck).length;
    const pct = total > 0 ? Math.round((checked / total) * 1000) / 10 : 0;

    return {
      total,
      checked,
      unchecked,
      parentChecked,
      teacherChecked,
      bothChecked,
      pct,
    };
  }, [studentRows]);

  const classRecapRows = useMemo(() => {
    if (scopeFilter !== 'ALL') return [];
    return orderedClasses
      .map((cls) => {
        const rows = studentRows.filter((r) => r.student.classId === cls.id);
        const total = rows.length;
        const checked = rows.filter((r) => r.isChecked).length;
        const unchecked = total - checked;
        const parentChecked = rows.filter((r) => r.hasParentCheck).length;
        const teacherChecked = rows.filter((r) => r.hasTeacherCheck).length;
        const pct = total > 0 ? Math.round((checked / total) * 1000) / 10 : 0;
        return {
          classId: cls.id,
          className: cls.name,
          total,
          checked,
          unchecked,
          parentChecked,
          teacherChecked,
          pct,
        };
      })
      .filter((row) => row.total > 0);
  }, [scopeFilter, orderedClasses, studentRows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return studentRows.filter((row) => {
      if (statusFilter === 'checked' && !row.isChecked) return false;
      if (statusFilter === 'unchecked' && row.isChecked) return false;
      if (!q) return true;
      return (
        row.student.studentName.toLowerCase().includes(q) ||
        row.student.classId.toLowerCase().includes(q) ||
        (row.student.parentName || '').toLowerCase().includes(q) ||
        (row.student.studentNumber || '').toLowerCase().includes(q)
      );
    });
  }, [studentRows, statusFilter, searchQuery]);

  const scopeLabel =
    scopeFilter === 'ALL' ? 'Semua Murid (Seluruh Kelas)' : `Kelas ${scopeFilter}`;

  const yearOptions = useMemo(() => {
    const base = initialWeek.year;
    return [base - 1, base, base + 1];
  }, [initialWeek.year]);

  const handlePrintPdf = () => {
    window.print();
  };

  const printedDateLabel = new Date().toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  return (
    <div className="space-y-6">
      {/* Control Toolbar Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 no-print">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span>Laporan Khusus Superadmin</span>
              <span aria-hidden="true">·</span>
              <span>Status Pengisian Ceklis Mingguan</span>
            </div>
            <h2 className="text-lg font-bold text-slate-900 mt-0.5">
              Rekapitulasi Murid Sudah & Belum Diceklis
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Pantau jumlah murid yang sudah maupun belum mengisi ceklis per kelas atau seluruh sekolah, lalu cetak ke format PDF resmi.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowPdfPreview(true)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#1B365D] rounded-lg hover:bg-[#142847] transition-colors whitespace-nowrap shrink-0"
          >
            <Printer className="w-4 h-4" />
            <span>Pratinjau & Unduh PDF</span>
          </button>
        </div>

        {/* Filters Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Cakupan Murid / Kelas
            </label>
            <select
              value={scopeFilter}
              onChange={(e) => setScopeFilter(e.target.value)}
              className="w-full px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-800"
            >
              <option value="ALL">Semua Murid (Seluruh Kelas)</option>
              {orderedClasses.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name} ({cls.id})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Tahun & Periode Minggu
            </label>
            <div className="flex items-center gap-2">
              <select
                aria-label="Tahun Pemantauan"
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="px-2.5 py-2 text-xs font-semibold border border-slate-300 rounded-lg bg-white text-slate-800 tabular-nums"
              >
                {yearOptions.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
              <div className="min-w-0 flex-1 overflow-x-auto">
                <WeeklyPeriodSelector
                  year={selectedYear}
                  selectedWeek={selectedWeek}
                  onChangeWeek={setSelectedWeek}
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Kriteria Status Ceklis
            </label>
            <select
              value={criteriaMode}
              onChange={(e) => setCriteriaMode(e.target.value as CriteriaMode)}
              className="w-full px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white text-slate-800"
            >
              <option value="any">Rumah atau Sekolah (Salah Satu)</option>
              <option value="parent">Ceklis Orang Tua (Rumah)</option>
              <option value="teacher">Ceklis Guru (Sekolah)</option>
              <option value="both">Lengkap Keduanya (Rumah & Sekolah)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Cari Murid / Orang Tua
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Nama murid, NIS, atau orang tua..."
                className="w-full pl-8 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-[#1B365D]"
              />
            </div>
          </div>
        </div>

        {/* Status Segmented Filter + Summary KPI Strip */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
            {(
              [
                { id: 'all', label: `Semua (${scopeSummary.total})` },
                { id: 'checked', label: `Sudah Diceklis (${scopeSummary.checked})` },
                { id: 'unchecked', label: `Belum Diceklis (${scopeSummary.unchecked})` },
              ] as { id: StatusFilter; label: string }[]
            ).map((btn) => {
              const active = statusFilter === btn.id;
              return (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => setStatusFilter(btn.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white text-[#1B365D] shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {btn.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums">
            <span>Periode: Minggu ke-{selectedWeek} ({weekRange.labelRange})</span>
            <span aria-hidden="true">·</span>
            <span>Ceklis Rumah: {scopeSummary.parentChecked}/{scopeSummary.total}</span>
            <span aria-hidden="true">·</span>
            <span>Ceklis Sekolah: {scopeSummary.teacherChecked}/{scopeSummary.total}</span>
          </div>
        </div>
      </div>

      {/* Summary KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 no-print">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Total Murid ({scopeLabel})</p>
          <p className="text-2xl font-bold font-mono text-slate-900 mt-1 tabular-nums">
            {scopeSummary.total}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Sudah Diceklis</p>
          <p className="text-2xl font-bold font-mono text-emerald-700 mt-1 tabular-nums">
            {scopeSummary.checked}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Belum Diceklis</p>
          <p
            className={`text-2xl font-bold font-mono mt-1 tabular-nums ${
              scopeSummary.unchecked > 0 ? 'text-amber-700' : 'text-slate-900'
            }`}
          >
            {scopeSummary.unchecked}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Persentase Terceklis</p>
          <p className="text-2xl font-bold font-mono text-[#1B365D] mt-1 tabular-nums">
            {scopeSummary.pct}%
          </p>
        </div>
      </div>

      {/* Per-Class Summary Table when ALL selected */}
      {scopeFilter === 'ALL' && classRecapRows.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden no-print">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Rekapitulasi Per Kelas — Minggu ke-{selectedWeek}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Perbandingan jumlah murid yang sudah diceklis dan belum diceklis pada setiap kelas ({weekRange.labelRange}).
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                  <th className="py-2.5 px-4">Kelas</th>
                  <th className="py-2.5 px-4 text-right">Total Murid</th>
                  <th className="py-2.5 px-4 text-right">Sudah Diceklis</th>
                  <th className="py-2.5 px-4 text-right">Belum Diceklis</th>
                  <th className="py-2.5 px-4 text-right">Ceklis Rumah</th>
                  <th className="py-2.5 px-4 text-right">Ceklis Sekolah</th>
                  <th className="py-2.5 px-4 text-right">Kepatuhan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {classRecapRows.map((row) => (
                  <tr
                    key={row.classId}
                    onClick={() => setScopeFilter(row.classId)}
                    className="hover:bg-slate-50 cursor-pointer transition-colors"
                    title={`Klik untuk melihat detail Kelas ${row.classId}`}
                  >
                    <td className="py-2.5 px-4 font-semibold text-[#1B365D]">
                      {row.className}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-800">
                      {row.total}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700">
                      {row.checked}
                    </td>
                    <td
                      className={`py-2.5 px-4 text-right font-mono tabular-nums font-semibold ${
                        row.unchecked > 0 ? 'text-amber-700' : 'text-slate-500'
                      }`}
                    >
                      {row.unchecked}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                      {row.parentChecked}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                      {row.teacherChecked}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-slate-900">
                      {row.pct}%
                    </td>
                  </tr>
                ))}
                <tr className="bg-slate-50 font-bold text-slate-900 border-t-2 border-slate-300">
                  <td className="py-2.5 px-4">Total Seluruh Kelas</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                    {scopeSummary.total}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-700">
                    {scopeSummary.checked}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-amber-700">
                    {scopeSummary.unchecked}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                    {scopeSummary.parentChecked}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                    {scopeSummary.teacherChecked}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#1B365D]">
                    {scopeSummary.pct}%
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Detail Table on Screen */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden no-print">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Daftar Status Ceklis Murid ({filteredRows.length})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {scopeLabel} · Kriteria: {CRITERIA_LABELS[criteriaMode]} · {STATUS_FILTER_LABELS[statusFilter]}
            </p>
          </div>
        </div>

        {filteredRows.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Users className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-700">
              Tidak ada data murid yang sesuai filter
            </p>
            <p className="text-xs text-slate-500">
              Ubah filter kelas, minggu pemantauan, atau kata kunci pencarian untuk menampilkan daftar murid.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                  <th className="py-2.5 px-4 w-12 text-center">No.</th>
                  <th className="py-2.5 px-4 w-20">Kelas</th>
                  <th className="py-2.5 px-4">Nama Murid</th>
                  <th className="py-2.5 px-4">Orang Tua / Wali</th>
                  <th className="py-2.5 px-4">Ceklis Rumah (Orang Tua)</th>
                  <th className="py-2.5 px-4">Ceklis Sekolah (Guru)</th>
                  <th className="py-2.5 px-4 w-36">Status Ceklis</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredRows.map((row, idx) => (
                  <tr key={row.student.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 text-center font-mono text-slate-500 tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="py-3 px-4 font-mono font-semibold text-slate-800">
                      {row.student.classId}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{row.student.studentName}</p>
                      {row.student.studentNumber && (
                        <p className="text-[11px] font-mono text-slate-500">
                          NIS/Absen: {row.student.studentNumber}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-700">
                      {row.student.parentName || 'Belum tertaut akun'}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums">
                      {row.hasParentCheck && row.parentSummary ? (
                        <span className="text-emerald-700 font-semibold">
                          Sudah ({row.parentSummary.checkedCount}/{row.parentSummary.total} · {row.parentSummary.percentage}%)
                        </span>
                      ) : (
                        <span className="text-slate-400">Belum diisi</span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums">
                      {row.hasTeacherCheck && row.teacherSummary ? (
                        <span className="text-emerald-700 font-semibold">
                          Sudah ({row.teacherSummary.checkedCount}/{row.teacherSummary.total} · {row.teacherSummary.percentage}%)
                        </span>
                      ) : (
                        <span className="text-slate-400">Belum diisi</span>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap font-semibold">
                      {row.isChecked ? (
                        <span className="inline-flex items-center gap-1.5 text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Sudah Diceklis</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-amber-700">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>Belum Diceklis</span>
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* PRINTABLE PDF MODAL */}
      {showPdfPreview && (
        <div className="print-modal-root fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-5xl w-full p-6 lg:p-8 space-y-6 max-h-[92vh] flex flex-col shadow-2xl print-scroll-reset print:shadow-none print:border-none print:p-0 print:max-w-none print:rounded-none">
            {/* Modal Toolbar (Hidden when printing) */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4 no-print shrink-0">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-[#1B365D]/10 text-[#1B365D] rounded-xl">
                  <ClipboardCheck className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Pratinjau Laporan PDF — Status Ceklis Siswa
                  </h2>
                  <p className="text-xs text-slate-500">
                    {scopeLabel} · Minggu ke-{selectedWeek} ({weekRange.labelRange})
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handlePrintPdf}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1B365D] rounded-xl hover:bg-[#142847] transition-colors shadow-sm whitespace-nowrap"
                >
                  <Printer className="w-4 h-4" />
                  <span>Cetak / Simpan sebagai PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowPdfPreview(false)}
                  aria-label="Tutup pratinjau PDF"
                  className="p-2 text-slate-500 hover:text-slate-800 rounded-xl hover:bg-slate-100 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Printable A4 Sheet */}
            <div className="flex-1 overflow-y-auto bg-slate-100 p-4 sm:p-6 rounded-xl border border-slate-200 print-scroll-reset print:p-0 print:bg-white print:border-none">
              <div className="bg-white max-w-4xl mx-auto p-6 sm:p-8 rounded-xl shadow-sm border border-slate-200 print:shadow-none print:border-none print:p-0 print:max-w-none space-y-6">
                {/* Official School Letterhead */}
                <div className="text-center border-b-2 border-slate-900 pb-4 space-y-1">
                  <p className="text-[11px] font-bold tracking-widest text-slate-600 uppercase">
                    YAYASAN PERGURUAN TINGGI KRISTEN GADJAH MADA
                  </p>
                  <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#1B365D]">
                    SD BOPKRI GONDOLAYU YOGYAKARTA
                  </h1>
                  <p className="text-xs text-slate-600">{SCHOOL_CONTACT_LINE}</p>
                  <div className="pt-3">
                    <h2 className="text-sm sm:text-base font-bold uppercase tracking-wide text-slate-900">
                      LAPORAN STATUS CEKLIS PEMANTAUAN KARAKTER SISWA
                    </h2>
                    <p className="text-xs text-slate-700 mt-1">
                      Periode: <span className="font-semibold">Minggu ke-{selectedWeek} ({weekRange.labelRange})</span>
                      {' · '}
                      Cakupan: <span className="font-semibold">{scopeLabel}</span>
                    </p>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Kriteria Penilaian: <span className="font-semibold">{CRITERIA_LABELS[criteriaMode]}</span>
                      {' · '}
                      Tampilan Daftar: <span className="font-semibold">{STATUS_FILTER_LABELS[statusFilter]}</span>
                    </p>
                  </div>
                </div>

                {/* Summary Box */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="p-3 bg-slate-50 border border-slate-300 rounded-lg">
                    <p className="text-slate-600">Total Murid</p>
                    <p className="text-lg font-bold font-mono text-slate-900 mt-0.5 tabular-nums">
                      {scopeSummary.total} Anak
                    </p>
                  </div>
                  <div className="p-3 bg-emerald-50/70 border border-emerald-300 rounded-lg">
                    <p className="text-emerald-800">Sudah Diceklis</p>
                    <p className="text-lg font-bold font-mono text-emerald-800 mt-0.5 tabular-nums">
                      {scopeSummary.checked} Anak
                    </p>
                  </div>
                  <div className="p-3 bg-amber-50/70 border border-amber-300 rounded-lg">
                    <p className="text-amber-800">Belum Diceklis</p>
                    <p className="text-lg font-bold font-mono text-amber-800 mt-0.5 tabular-nums">
                      {scopeSummary.unchecked} Anak
                    </p>
                  </div>
                  <div className="p-3 bg-slate-50 border border-slate-300 rounded-lg">
                    <p className="text-slate-600">Persentase Terceklis</p>
                    <p className="text-lg font-bold font-mono text-[#1B365D] mt-0.5 tabular-nums">
                      {scopeSummary.pct}%
                    </p>
                  </div>
                </div>

                <div className="text-[11px] text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 tabular-nums">
                  <span>
                    Rincian Pengisian Mingguan: Ceklis Rumah (Orang Tua) ={' '}
                    <strong>{scopeSummary.parentChecked}</strong>/{scopeSummary.total} murid
                    {' · '}Ceklis Sekolah (Guru) ={' '}
                    <strong>{scopeSummary.teacherChecked}</strong>/{scopeSummary.total} murid
                  </span>
                  <span>
                    Lengkap Keduanya: <strong>{scopeSummary.bothChecked}</strong> murid
                  </span>
                </div>

                {/* Per-Class Summary Table in PDF when ALL classes selected */}
                {scopeFilter === 'ALL' && classRecapRows.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                      A. Ringkasan Status Ceklis Per Kelas
                    </h3>
                    <table className="w-full text-left border-collapse text-[11px]">
                      <thead>
                        <tr className="bg-[#1B365D] text-white font-semibold">
                          <th className="py-2 px-2.5 border border-[#1B365D]">Kelas</th>
                          <th className="py-2 px-2.5 border border-[#1B365D] text-right">Total Murid</th>
                          <th className="py-2 px-2.5 border border-[#1B365D] text-right">Sudah Diceklis</th>
                          <th className="py-2 px-2.5 border border-[#1B365D] text-right">Belum Diceklis</th>
                          <th className="py-2 px-2.5 border border-[#1B365D] text-right">Ceklis Rumah</th>
                          <th className="py-2 px-2.5 border border-[#1B365D] text-right">Ceklis Sekolah</th>
                          <th className="py-2 px-2.5 border border-[#1B365D] text-right">Kepatuhan (%)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {classRecapRows.map((row) => (
                          <tr key={row.classId} className="border-b border-slate-200">
                            <td className="py-1.5 px-2.5 border border-slate-300 font-semibold text-slate-900">
                              {row.className}
                            </td>
                            <td className="py-1.5 px-2.5 border border-slate-300 text-right font-mono tabular-nums">
                              {row.total}
                            </td>
                            <td className="py-1.5 px-2.5 border border-slate-300 text-right font-mono tabular-nums font-semibold text-emerald-800">
                              {row.checked}
                            </td>
                            <td className="py-1.5 px-2.5 border border-slate-300 text-right font-mono tabular-nums font-semibold text-amber-800">
                              {row.unchecked}
                            </td>
                            <td className="py-1.5 px-2.5 border border-slate-300 text-right font-mono tabular-nums">
                              {row.parentChecked}
                            </td>
                            <td className="py-1.5 px-2.5 border border-slate-300 text-right font-mono tabular-nums">
                              {row.teacherChecked}
                            </td>
                            <td className="py-1.5 px-2.5 border border-slate-300 text-right font-mono tabular-nums font-bold text-[#1B365D]">
                              {row.pct}%
                            </td>
                          </tr>
                        ))}
                        <tr className="bg-slate-100 font-bold text-slate-900">
                          <td className="py-1.5 px-2.5 border border-slate-300">Total Sekolah</td>
                          <td className="py-1.5 px-2.5 border border-slate-300 text-right font-mono tabular-nums">
                            {scopeSummary.total}
                          </td>
                          <td className="py-1.5 px-2.5 border border-slate-300 text-right font-mono tabular-nums text-emerald-800">
                            {scopeSummary.checked}
                          </td>
                          <td className="py-1.5 px-2.5 border border-slate-300 text-right font-mono tabular-nums text-amber-800">
                            {scopeSummary.unchecked}
                          </td>
                          <td className="py-1.5 px-2.5 border border-slate-300 text-right font-mono tabular-nums">
                            {scopeSummary.parentChecked}
                          </td>
                          <td className="py-1.5 px-2.5 border border-slate-300 text-right font-mono tabular-nums">
                            {scopeSummary.teacherChecked}
                          </td>
                          <td className="py-1.5 px-2.5 border border-slate-300 text-right font-mono tabular-nums text-[#1B365D]">
                            {scopeSummary.pct}%
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Per-Student Detail Table in PDF */}
                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                    {scopeFilter === 'ALL'
                      ? `B. Daftar Detail Status Ceklis Murid (${filteredRows.length} Murid)`
                      : `Daftar Status Ceklis Murid ${scopeLabel} (${filteredRows.length} Murid)`}
                  </h3>
                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead>
                      <tr className="bg-[#1B365D] text-white font-semibold">
                        <th className="py-2 px-2.5 w-10 text-center border border-[#1B365D]">No.</th>
                        <th className="py-2 px-2.5 w-16 text-center border border-[#1B365D]">Kelas</th>
                        <th className="py-2 px-2.5 border border-[#1B365D]">Nama Murid</th>
                        <th className="py-2 px-2.5 border border-[#1B365D]">Orang Tua / Wali</th>
                        <th className="py-2 px-2.5 text-center border border-[#1B365D]">Rumah (Ortu)</th>
                        <th className="py-2 px-2.5 text-center border border-[#1B365D]">Sekolah (Guru)</th>
                        <th className="py-2 px-2.5 w-28 text-center border border-[#1B365D]">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredRows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={7}
                            className="py-6 text-center text-slate-500 border border-slate-300"
                          >
                            Tidak ada data murid pada filter yang dipilih.
                          </td>
                        </tr>
                      ) : (
                        filteredRows.map((row, idx) => (
                          <tr key={row.student.id}>
                            <td className="py-1.5 px-2.5 text-center font-mono border border-slate-300 tabular-nums">
                              {idx + 1}
                            </td>
                            <td className="py-1.5 px-2.5 text-center font-mono font-semibold border border-slate-300">
                              {row.student.classId}
                            </td>
                            <td className="py-1.5 px-2.5 font-semibold text-slate-900 border border-slate-300">
                              {row.student.studentName}
                            </td>
                            <td className="py-1.5 px-2.5 text-slate-700 border border-slate-300">
                              {row.student.parentName || '—'}
                            </td>
                            <td className="py-1.5 px-2.5 text-center font-mono border border-slate-300 tabular-nums">
                              {row.hasParentCheck && row.parentSummary
                                ? `Sudah (${row.parentSummary.percentage}%)`
                                : 'Belum'}
                            </td>
                            <td className="py-1.5 px-2.5 text-center font-mono border border-slate-300 tabular-nums">
                              {row.hasTeacherCheck && row.teacherSummary
                                ? `Sudah (${row.teacherSummary.percentage}%)`
                                : 'Belum'}
                            </td>
                            <td
                              className={`py-1.5 px-2.5 text-center font-semibold border border-slate-300 ${
                                row.isChecked ? 'text-emerald-800' : 'text-amber-800'
                              }`}
                            >
                              {row.isChecked ? 'Sudah Diceklis' : 'Belum Diceklis'}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Official Signature Footer */}
                <div className="pt-4 grid grid-cols-2 text-xs">
                  <div className="text-center space-y-14">
                    <p className="text-slate-700">
                      Mengetahui,
                      <br />
                      Kepala Sekolah SD BOPKRI Gondolayu
                    </p>
                    <p className="font-semibold text-slate-900">
                      ( .................................................... )
                    </p>
                  </div>
                  <div className="text-center space-y-14">
                    <p className="text-slate-700">
                      Yogyakarta, {printedDateLabel}
                      <br />
                      Superadmin Sistem Pemantauan
                    </p>
                    <p className="font-semibold text-slate-900">({adminProfile.fullName})</p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
