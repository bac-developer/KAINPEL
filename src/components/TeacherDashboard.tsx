import React, { useMemo, useState } from 'react';
import { CheckCircle2, FileText, Search, Users } from 'lucide-react';
import {
  computeChecklistSummary,
  findWeeklyAssessment,
  getCurrentIsoWeekInfo,
  getWeekDateRange,
} from '../constants/rubricDefaults';
import {
  DailyAssessment,
  RubricConfig,
  Student,
  UserProfile,
  WeeklyReflection,
} from '../types';
import { ChecklistTable } from './ChecklistTable';
import { MonthlyClassReport } from './MonthlyClassReport';
import { WeeklyPeriodSelector } from './WeeklyPeriodSelector';

interface TeacherDashboardProps {
  profile: UserProfile;
  students: Student[];
  assessments: DailyAssessment[];
  reflections: WeeklyReflection[];
  rubric: RubricConfig;
}

export const TeacherDashboard: React.FC<TeacherDashboardProps> = ({
  profile,
  students,
  assessments,
  reflections,
  rubric,
}) => {
  const assignedClasses = useMemo(() => {
    if (profile.assignedClasses.length > 0) return profile.assignedClasses;
    return Array.from(new Set(students.map((s) => s.classId))).sort();
  }, [profile.assignedClasses, students]);

  const initialWeekInfo = useMemo(() => getCurrentIsoWeekInfo(), []);
  const [selectedClass, setSelectedClass] = useState<string>(assignedClasses[0] || '');
  const [selectedYear] = useState<number>(initialWeekInfo.year);
  const [selectedWeek, setSelectedWeek] = useState<number>(initialWeekInfo.week);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStudentId, setSelectedStudentId] = useState<string>('');
  const [showMonthlyModal, setShowMonthlyModal] = useState(false);

  const activeClassId = selectedClass || assignedClasses[0] || '';

  const weekRange = useMemo(
    () => getWeekDateRange(selectedYear, selectedWeek),
    [selectedYear, selectedWeek]
  );

  const classStudents = useMemo(() => {
    return students
      .filter((s) => s.classId === activeClassId)
      .filter((s) => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        return (
          s.studentName.toLowerCase().includes(q) ||
          s.parentName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.studentName.localeCompare(b.studentName));
  }, [students, activeClassId, searchQuery]);

  const activeStudent = useMemo(() => {
    return (
      classStudents.find((s) => s.id === selectedStudentId) ||
      classStudents[0] ||
      null
    );
  }, [classStudents, selectedStudentId]);

  const activeAssessment = useMemo(() => {
    if (!activeStudent) return undefined;
    return findWeeklyAssessment(
      assessments,
      activeStudent.id,
      selectedWeek,
      weekRange.canonicalDate
    );
  }, [assessments, activeStudent, selectedWeek, weekRange.canonicalDate]);

  const targetDate = activeAssessment?.date || weekRange.canonicalDate;

  const activeWeekAssessments = useMemo(() => {
    if (!activeStudent) return [];
    return assessments.filter(
      (a) => a.studentId === activeStudent.id && a.weekNumber === selectedWeek
    );
  }, [assessments, activeStudent, selectedWeek]);

  const activeReflection = useMemo(() => {
    if (!activeStudent) return undefined;
    return reflections.find(
      (r) => r.studentId === activeStudent.id && r.weekNumber === selectedWeek
    );
  }, [reflections, activeStudent, selectedWeek]);

  // Class weekly statistics
  const classStats = useMemo(() => {
    const total = classStudents.length;
    let parentDoneCount = 0;
    let teacherDoneCount = 0;
    let totalPctSum = 0;

    for (const s of classStudents) {
      const a = findWeeklyAssessment(
        assessments,
        s.id,
        selectedWeek,
        weekRange.canonicalDate
      );
      const tSum = computeChecklistSummary(
        rubric.indicators,
        a?.teacherChecks || {},
        rubric.categories
      );
      if (a && Object.keys(a.parentChecks || {}).length > 0) parentDoneCount++;
      if (a && Object.keys(a.teacherChecks || {}).length > 0) teacherDoneCount++;
      totalPctSum += tSum.percentage;
    }

    return {
      total,
      parentDoneCount,
      teacherDoneCount,
      avgTeacherPct: total > 0 ? Math.round(totalPctSum / total) : 0,
    };
  }, [classStudents, assessments, selectedWeek, weekRange.canonicalDate, rubric]);

  if (assignedClasses.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-2xl mx-auto mt-8">
        <Users className="w-8 h-8 text-slate-400 mx-auto mb-3" />
        <h2 className="text-lg font-bold text-slate-900">Belum Ada Kelas Ditugaskan</h2>
        <p className="text-sm text-slate-600 mt-1.5">
          Akun Guru Anda belum memiliki penugasan kelas. Hubungi Admin Sekolah untuk menetapkan kelas yang Anda ampu.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Toolbar: Class Selection, Week Selector & Monthly Report PDF Button */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>Dasbor Guru Kelas</span>
            <span aria-hidden="true">·</span>
            <span>{profile.fullName}</span>
            <span aria-hidden="true">·</span>
            <span>Pemantauan Mingguan Per Kelas</span>
          </div>
          <h1 className="text-xl font-bold text-slate-900">
            Pemantauan Siswa Kelas {activeClassId}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Class Segmented Selector */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {assignedClasses.map((cls) => {
              const isActive = activeClassId === cls;
              return (
                <button
                  key={cls}
                  type="button"
                  onClick={() => {
                    setSelectedClass(cls);
                    setSelectedStudentId('');
                  }}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Kelas {cls}
                </button>
              );
            })}
          </div>

          <WeeklyPeriodSelector
            year={selectedYear}
            selectedWeek={selectedWeek}
            onChangeWeek={setSelectedWeek}
          />

          <button
            type="button"
            onClick={() => setShowMonthlyModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1B365D] rounded-lg hover:bg-[#142847] transition-colors whitespace-nowrap shadow-sm"
          >
            <FileText className="w-4 h-4" />
            Unduh Laporan Bulanan (PDF)
          </button>
        </div>
      </div>

      {/* Class Summary Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 no-print">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Total Siswa Kelas {activeClassId}</p>
          <p className="text-2xl font-bold font-mono text-slate-900 mt-1 tabular-nums">
            {classStats.total}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Orang Tua Mengisi (Minggu ke-{selectedWeek})</p>
          <p className="text-2xl font-bold font-mono text-emerald-700 mt-1 tabular-nums">
            {classStats.parentDoneCount} / {classStats.total}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Guru Menilai (Minggu ke-{selectedWeek})</p>
          <p className="text-2xl font-bold font-mono text-[#1B365D] mt-1 tabular-nums">
            {classStats.teacherDoneCount} / {classStats.total}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Rata-Rata Ceklis Sekolah (Minggu ke-{selectedWeek})</p>
          <p className="text-2xl font-bold font-mono text-slate-900 mt-1 tabular-nums">
            {classStats.avgTeacherPct}%
          </p>
        </div>
      </div>

      {/* Student + Parent Roster Table for Selected Class */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden no-print">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Daftar Siswa & Orang Tua — Kelas {activeClassId}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Pilih siswa untuk mengisi ceklis mingguan guru (Minggu ke-{selectedWeek}) dan melihat sinkronisasi laporan orang tua secara real-time.
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama siswa / orang tua..."
              className="w-full pl-9 pr-3 py-1.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#1B365D]"
            />
          </div>
        </div>

        {classStudents.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Belum ada siswa terdaftar di Kelas {activeClassId}. Siswa dan orang tua yang telah diverifikasi Admin pada kelas ini akan otomatis tampil di sini.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-4">Nama Siswa</th>
                  <th className="py-2.5 px-4">Nama Orang Tua / Wali</th>
                  <th className="py-2.5 px-4 text-right">Ceklis Rumah (Minggu ke-{selectedWeek})</th>
                  <th className="py-2.5 px-4 text-right">Ceklis Sekolah (Minggu ke-{selectedWeek})</th>
                  <th className="py-2.5 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {classStudents.map((stu) => {
                  const a = findWeeklyAssessment(
                    assessments,
                    stu.id,
                    selectedWeek,
                    weekRange.canonicalDate
                  );
                  const pSum = computeChecklistSummary(
                    rubric.indicators,
                    a?.parentChecks || {},
                    rubric.categories
                  );
                  const tSum = computeChecklistSummary(
                    rubric.indicators,
                    a?.teacherChecks || {},
                    rubric.categories
                  );
                  const isSelected = activeStudent?.id === stu.id;

                  return (
                    <tr
                      key={stu.id}
                      onClick={() => setSelectedStudentId(stu.id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-3 px-4 font-semibold text-slate-900">
                        {stu.studentName}
                        {stu.studentNumber && (
                          <span className="ml-2 font-mono text-xs font-normal text-slate-500">
                            #{stu.studentNumber}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-700">
                        {stu.parentName} · <span className="text-xs text-slate-500">{stu.relationship}</span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                        <span className={pSum.score > 0 ? 'text-emerald-700 font-semibold' : 'text-slate-400'}>
                          {pSum.score}/{pSum.maxScore} ({pSum.percentage}%)
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs tabular-nums">
                        <span className={tSum.score > 0 ? 'text-[#1B365D] font-semibold' : 'text-slate-400'}>
                          {tSum.score}/{tSum.maxScore} ({tSum.percentage}%)
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedStudentId(stu.id);
                          }}
                          className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold rounded-md whitespace-nowrap ${
                            isSelected
                              ? 'bg-[#1B365D] text-white'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          {isSelected && <CheckCircle2 className="w-3.5 h-3.5" />}
                          {isSelected ? 'Sedang Dibuka' : 'Buka Ceklis'}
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

      {/* Active Student Weekly Checklist */}
      {activeStudent && (
        <ChecklistTable
          viewerRole="guru"
          actorUid={profile.uid}
          actorName={profile.fullName}
          student={activeStudent}
          date={targetDate}
          periodMode="weekly"
          weekRangeLabel={weekRange.labelRange}
          rubric={rubric}
          assessment={activeAssessment}
          weekAssessments={activeWeekAssessments}
          reflection={activeReflection}
        />
      )}

      {/* Monthly Report PDF Modal */}
      {showMonthlyModal && (
        <MonthlyClassReport
          profile={profile}
          classId={activeClassId}
          students={students}
          assessments={assessments}
          rubric={rubric}
          onClose={() => setShowMonthlyModal(false)}
        />
      )}
    </div>
  );
};
