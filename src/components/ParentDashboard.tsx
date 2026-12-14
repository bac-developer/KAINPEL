import React, { useMemo, useState } from 'react';
import { CheckCircle2, Users } from 'lucide-react';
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
import { WeeklyPeriodSelector } from './WeeklyPeriodSelector';

interface ParentDashboardProps {
  profile: UserProfile;
  students: Student[];
  assessments: DailyAssessment[];
  reflections: WeeklyReflection[];
  rubric: RubricConfig;
}

export const ParentDashboard: React.FC<ParentDashboardProps> = ({
  profile,
  students,
  assessments,
  reflections,
  rubric,
}) => {
  const initialWeekInfo = useMemo(() => getCurrentIsoWeekInfo(), []);
  const [selectedStudentId, setSelectedStudentId] = useState<string>(students[0]?.id || '');
  const [selectedYear] = useState<number>(initialWeekInfo.year);
  const [selectedWeek, setSelectedWeek] = useState<number>(initialWeekInfo.week);

  const activeStudent = useMemo(() => {
    return students.find((s) => s.id === selectedStudentId) || students[0] || null;
  }, [students, selectedStudentId]);

  const weekRange = useMemo(
    () => getWeekDateRange(selectedYear, selectedWeek),
    [selectedYear, selectedWeek]
  );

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

  const weekAssessments = useMemo(() => {
    if (!activeStudent) return [];
    return assessments
      .filter((a) => a.studentId === activeStudent.id && a.weekNumber === selectedWeek)
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [assessments, activeStudent, selectedWeek]);

  // All recorded weeks for this student so parents can jump across weeks quickly
  const recordedWeeksHistory = useMemo(() => {
    if (!activeStudent) return [];
    const byWeek = new Map<number, DailyAssessment>();
    for (const a of assessments) {
      if (a.studentId !== activeStudent.id) continue;
      const existing = byWeek.get(a.weekNumber);
      if (!existing) {
        byWeek.set(a.weekNumber, a);
      } else {
        const existingTime = existing.updatedAt?.toMillis?.() || 0;
        const currTime = a.updatedAt?.toMillis?.() || 0;
        if (currTime > existingTime) {
          byWeek.set(a.weekNumber, a);
        }
      }
    }
    return Array.from(byWeek.entries())
      .sort((a, b) => b[0] - a[0])
      .slice(0, 8)
      .map(([weekNum, item]) => ({
        weekNum,
        item,
        range: getWeekDateRange(selectedYear, weekNum),
      }));
  }, [assessments, activeStudent, selectedYear]);

  const activeReflection = useMemo(() => {
    if (!activeStudent) return undefined;
    return reflections.find(
      (r) => r.studentId === activeStudent.id && r.weekNumber === selectedWeek
    );
  }, [reflections, activeStudent, selectedWeek]);

  if (!activeStudent) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center max-w-2xl mx-auto mt-8">
        <Users className="w-8 h-8 text-slate-400 mx-auto mb-3" />
        <h2 className="text-lg font-bold text-slate-900">Data Siswa Belum Terhubung</h2>
        <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
          Akun Anda sudah terverifikasi sebagai Orang Tua/Wali, namun data siswa belum ditautkan oleh Admin Sekolah. Silakan hubungi Admin SD BOPKRI Gondolayu.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Control Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>Portal Orang Tua / Wali</span>
            <span aria-hidden="true">·</span>
            <span>Pemantauan Mingguan Putra/Putri</span>
          </div>
          <h1 className="text-xl font-bold text-slate-900">
            {activeStudent.studentName} — Kelas {activeStudent.classId}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {students.length > 1 && (
            <select
              value={activeStudent.id}
              onChange={(e) => setSelectedStudentId(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white font-medium text-slate-800"
            >
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.studentName} (Kelas {s.classId})
                </option>
              ))}
            </select>
          )}

          <WeeklyPeriodSelector
            year={selectedYear}
            selectedWeek={selectedWeek}
            onChangeWeek={setSelectedWeek}
          />
        </div>
      </div>

      {/* Weekly History Strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 no-print">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <h2 className="text-sm font-bold text-slate-900">
            Riwayat Pemantauan Mingguan · Minggu ke-{selectedWeek} ({weekRange.labelRange})
          </h2>
          <span className="text-xs text-slate-500 tabular-nums">
            {recordedWeeksHistory.length} minggu tercatat
          </span>
        </div>

        {recordedWeeksHistory.length === 0 ? (
          <p className="text-xs text-slate-500">
            Belum ada ceklis mingguan yang tersimpan. Silakan pilih status pada tabel di bawah untuk mulai mencatat Minggu ke-{selectedWeek}.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {recordedWeeksHistory.map(({ weekNum, item, range }) => {
              const pSum = computeChecklistSummary(
                rubric.indicators,
                item.parentChecks || {},
                rubric.categories
              );
              const tSum = computeChecklistSummary(
                rubric.indicators,
                item.teacherChecks || {},
                rubric.categories
              );
              const isSelected = weekNum === selectedWeek;
              return (
                <button
                  key={weekNum}
                  type="button"
                  onClick={() => setSelectedWeek(weekNum)}
                  className={`text-left p-3 rounded-lg border transition-colors ${
                    isSelected
                      ? 'border-[#1B365D] bg-slate-50'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 tabular-nums">
                      Minggu ke-{weekNum}
                    </span>
                    {isSelected && (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#1B365D] shrink-0" />
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                    {range.labelRange}
                  </p>
                  <div className="mt-2 flex items-center justify-between text-xs text-slate-600 tabular-nums">
                    <span>Rumah: {pSum.percentage}%</span>
                    <span>Sekolah: {tSum.percentage}%</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Real-Time Weekly Checklist */}
      <ChecklistTable
        viewerRole="orangtua"
        actorUid={profile.uid}
        actorName={profile.fullName}
        student={activeStudent}
        date={targetDate}
        periodMode="weekly"
        weekRangeLabel={weekRange.labelRange}
        rubric={rubric}
        assessment={activeAssessment}
        weekAssessments={weekAssessments}
        reflection={activeReflection}
      />
    </div>
  );
};
