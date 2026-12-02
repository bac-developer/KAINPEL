import React, { useMemo, useState } from 'react';
import { Calendar, CheckCircle2, Users } from 'lucide-react';
import {
  computeChecklistSummary,
  getIsoWeekNumber,
  getTodayIsoDate,
} from '../constants/rubricDefaults';
import {
  DailyAssessment,
  RubricConfig,
  Student,
  UserProfile,
  WeeklyReflection,
} from '../types';
import { ChecklistTable } from './ChecklistTable';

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
  const [selectedStudentId, setSelectedStudentId] = useState<string>(students[0]?.id || '');
  const [selectedDate, setSelectedDate] = useState<string>(getTodayIsoDate());

  const activeStudent = useMemo(() => {
    return students.find((s) => s.id === selectedStudentId) || students[0] || null;
  }, [students, selectedStudentId]);

  const currentWeek = getIsoWeekNumber(selectedDate);

  const activeAssessment = useMemo(() => {
    if (!activeStudent) return undefined;
    return assessments.find(
      (a) => a.studentId === activeStudent.id && a.date === selectedDate
    );
  }, [assessments, activeStudent, selectedDate]);

  const weekAssessments = useMemo(() => {
    if (!activeStudent) return [];
    return assessments
      .filter((a) => a.studentId === activeStudent.id && a.weekNumber === currentWeek)
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [assessments, activeStudent, currentWeek]);

  const activeReflection = useMemo(() => {
    if (!activeStudent) return undefined;
    return reflections.find(
      (r) => r.studentId === activeStudent.id && r.weekNumber === currentWeek
    );
  }, [reflections, activeStudent, currentWeek]);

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
            <span>Akses Terbatas Perkembangan Putra/Putri Sendiri</span>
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

          <div className="flex items-center gap-2 border border-slate-300 rounded-lg px-3 py-1.5 bg-white">
            <Calendar className="w-4 h-4 text-slate-500" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="text-sm font-mono text-slate-800 focus:outline-none tabular-nums"
            />
          </div>
        </div>
      </div>

      {/* Weekly Activity Strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 no-print">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <h2 className="text-sm font-bold text-slate-900">
            Riwayat Penilaian Harian · Minggu ke-{currentWeek}
          </h2>
          <span className="text-xs text-slate-500 tabular-nums">
            {weekAssessments.length} hari tercatat pada minggu ini
          </span>
        </div>

        {weekAssessments.length === 0 ? (
          <p className="text-xs text-slate-500">
            Belum ada ceklis harian yang tersimpan pada Minggu ke-{currentWeek}. Silakan centang tabel di bawah untuk mulai mencatat hari ini ({selectedDate}).
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {weekAssessments.map((item) => {
              const pSum = computeChecklistSummary(rubric.indicators, item.parentChecks || {}, rubric.categories);
              const tSum = computeChecklistSummary(rubric.indicators, item.teacherChecks || {}, rubric.categories);
              const isSelected = item.date === selectedDate;
              return (
                <button
                  key={item.date}
                  type="button"
                  onClick={() => setSelectedDate(item.date)}
                  className={`text-left p-3 rounded-lg border transition-colors ${
                    isSelected
                      ? 'border-[#1B365D] bg-slate-50'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      {item.date}
                    </span>
                    {isSelected && (
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#1B365D] shrink-0" />
                    )}
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs text-slate-600 tabular-nums">
                    <span>Rumah: {pSum.score}/{pSum.maxScore} ({pSum.percentage}%)</span>
                    <span>Sekolah: {tSum.score}/{tSum.maxScore} ({tSum.percentage}%)</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Real-Time Checklist */}
      <ChecklistTable
        viewerRole="orangtua"
        actorUid={profile.uid}
        actorName={profile.fullName}
        student={activeStudent}
        date={selectedDate}
        rubric={rubric}
        assessment={activeAssessment}
        weekAssessments={weekAssessments}
        reflection={activeReflection}
      />
    </div>
  );
};
