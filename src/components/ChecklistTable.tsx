import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  Cloud,
  Printer,
  Save,
  ShieldAlert,
} from 'lucide-react';
import {
  CHECKLIST_OPTIONS,
  computeChecklistSummary,
  computePeriodChecklistSummary,
  DEFAULT_REFLECTION_PROMPTS,
  formatIndonesianDate,
  getCheckOptionMeta,
  getIsoWeekNumber,
  getTodayIsoDate,
  MAX_CHECKLIST_WEIGHT,
  normalizeCheckValue,
  SCHOOL_CONTACT_LINE,
} from '../constants/rubricDefaults';
import { saveDailyAssessment, saveWeeklyReflection } from '../services/firestoreService';
import {
  ChecklistStatus,
  CheckValue,
  DailyAssessment,
  RubricConfig,
  Student,
  WeeklyReflection,
} from '../types';

interface ChecklistTableProps {
  viewerRole: 'orangtua' | 'guru' | 'admin' | 'kepala_sekolah';
  actorUid: string;
  actorName: string;
  student: Student;
  date: string;
  periodMode?: 'daily' | 'weekly';
  weekRangeLabel?: string;
  rubric: RubricConfig;
  assessment?: DailyAssessment;
  weekAssessments: DailyAssessment[];
  reflection?: WeeklyReflection;
}

export const ChecklistTable: React.FC<ChecklistTableProps> = ({
  viewerRole,
  actorUid,
  actorName,
  student,
  date,
  periodMode = 'daily',
  weekRangeLabel,
  rubric,
  assessment,
  weekAssessments,
  reflection,
}) => {
  const weekNumber = getIsoWeekNumber(date);
  const isWeekly = periodMode === 'weekly';
  const periodDescriptor = isWeekly ? `Minggu ke-${weekNumber}` : date;

  const [parentChecks, setParentChecks] = useState<Record<string, CheckValue>>({});
  const [parentNotes, setParentNotes] = useState<Record<string, string>>({});
  const [teacherChecks, setTeacherChecks] = useState<Record<string, CheckValue>>({});
  const [teacherNotes, setTeacherNotes] = useState<Record<string, string>>({});

  const [goodBehavior, setGoodBehavior] = useState('');
  const [characterGrowth, setCharacterGrowth] = useState('');
  const [needsGuidance, setNeedsGuidance] = useState('');
  const [specialExperience, setSpecialExperience] = useState('');
  const [parentSuggestions, setParentSuggestions] = useState('');
  const [teacherFeedback, setTeacherFeedback] = useState('');

  const [savingStatus, setSavingStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [savingNotes, setSavingNotes] = useState(false);
  const [dailySaveMsg, setDailySaveMsg] = useState('');
  const [dailySaveError, setDailySaveError] = useState('');
  const [savingReflection, setSavingReflection] = useState(false);
  const [reflectionSavedMsg, setReflectionSavedMsg] = useState('');
  const [reflectionSaveError, setReflectionSaveError] = useState('');

  useEffect(() => {
    setParentChecks(assessment?.parentChecks || {});
    setParentNotes(assessment?.parentNotes || {});
    setTeacherChecks(assessment?.teacherChecks || {});
    setTeacherNotes(assessment?.teacherNotes || {});
  }, [assessment, student.id, date]);

  useEffect(() => {
    setDailySaveMsg('');
    setDailySaveError('');
    setSavingStatus('idle');
  }, [student.id, date]);

  useEffect(() => {
    setGoodBehavior(reflection?.goodBehavior || '');
    setCharacterGrowth(reflection?.characterGrowth || '');
    setNeedsGuidance(reflection?.needsGuidance || '');
    setSpecialExperience(reflection?.specialExperience || '');
    setParentSuggestions(reflection?.parentSuggestions || reflection?.appreciation || '');
    setTeacherFeedback(reflection?.teacherFeedback || '');
  }, [reflection, student.id, weekNumber]);

  useEffect(() => {
    setReflectionSavedMsg('');
    setReflectionSaveError('');
  }, [student.id, weekNumber]);

  const canEditParent = viewerRole === 'orangtua' || viewerRole === 'admin';
  const canEditTeacher = viewerRole === 'guru' || viewerRole === 'admin';

  const parentSummary = computeChecklistSummary(rubric.indicators, parentChecks, rubric.categories);
  const teacherSummary = computeChecklistSummary(rubric.indicators, teacherChecks, rubric.categories);

  const weeklyParentSummary = computePeriodChecklistSummary(
    rubric.indicators,
    weekAssessments,
    'parent',
    rubric.categories
  );
  const weeklyTeacherSummary = computePeriodChecklistSummary(
    rubric.indicators,
    weekAssessments,
    'teacher',
    rubric.categories
  );

  const formatTimeNow = () =>
    new Date().toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

  const formatSaveErrorMessage = (err: unknown, contextLabel: string): string => {
    const rawMsg = err instanceof Error ? err.message : String(err || '');
    const lower = rawMsg.toLowerCase();
    if (lower.includes('permission') || lower.includes('insufficient')) {
      return `Gagal menyimpan ${contextLabel} ke Cloud karena izin akses akun belum sesuai untuk data siswa ini. Silakan muat ulang halaman atau hubungi Admin Sekolah.`;
    }
    if (lower.includes('quota')) {
      return `Gagal menyimpan ${contextLabel} karena kuota harian database sedang penuh. Silakan coba lagi nanti.`;
    }
    if (lower.includes('offline') || lower.includes('network') || lower.includes('unavailable')) {
      return `Gagal menyimpan ${contextLabel} ke Cloud karena perangkat sedang offline atau koneksi terputus. Periksa internet Anda lalu coba lagi.`;
    }
    return `Gagal menyimpan ${contextLabel} ke Cloud. Silakan muat ulang halaman atau coba beberapa saat lagi.`;
  };

  const persistChecklist = async (
    nextParentChecks: Record<string, CheckValue>,
    nextParentNotes: Record<string, string>,
    nextTeacherChecks: Record<string, CheckValue>,
    nextTeacherNotes: Record<string, string>,
    actionSummary: string,
    explicitSave = false
  ) => {
    setSavingStatus('saving');
    setDailySaveError('');
    if (explicitSave) {
      setSavingNotes(true);
    }
    try {
      const writeRole: 'orangtua' | 'guru' | 'admin' =
        viewerRole === 'kepala_sekolah' ? 'admin' : viewerRole;
      await saveDailyAssessment({
        actorUid,
        actorName,
        actorRole: writeRole,
        student,
        date,
        existing: assessment,
        parentChecks: canEditParent ? nextParentChecks : undefined,
        parentNotes: canEditParent ? nextParentNotes : undefined,
        teacherChecks: canEditTeacher ? nextTeacherChecks : undefined,
        teacherNotes: canEditTeacher ? nextTeacherNotes : undefined,
        summaryText: actionSummary,
      });
      setSavingStatus('saved');
      const timeNow = formatTimeNow();
      setDailySaveMsg(
        explicitSave
          ? `Status: Catatan ${isWeekly ? 'mingguan' : 'harian'} sudah tersimpan di Cloud (pukul ${timeNow}).`
          : `Status: Ceklis ${isWeekly ? 'mingguan' : 'harian'} sudah tersimpan di Cloud (pukul ${timeNow}).`
      );
      setTimeout(() => setSavingStatus('idle'), 2500);
    } catch (err) {
      console.error('Error saving assessment:', err);
      setSavingStatus('idle');
      setDailySaveError(formatSaveErrorMessage(err, isWeekly ? 'catatan mingguan' : 'catatan harian'));
    } finally {
      if (explicitSave) {
        setSavingNotes(false);
      }
    }
  };

  const handleSelectParentCheck = (indicatorId: string, desc: string, nextVal: ChecklistStatus) => {
    if (!canEditParent) return;
    const current = normalizeCheckValue(parentChecks[indicatorId]);
    if (current === nextVal && parentChecks[indicatorId] !== undefined) return;
    const next = { ...parentChecks, [indicatorId]: nextVal };
    const meta = getCheckOptionMeta(nextVal);
    setParentChecks(next);
    void persistChecklist(
      next,
      parentNotes,
      teacherChecks,
      teacherNotes,
      `${actorName} (${viewerRole === 'admin' ? 'Admin' : 'Orang Tua'}) memilih "${meta.label} (bobot ${meta.weight})" pada indikator "${desc.slice(0, 48)}..." untuk ${student.studentName} (${periodDescriptor}).`,
      false
    );
  };

  const handleSelectTeacherCheck = (indicatorId: string, desc: string, nextVal: ChecklistStatus) => {
    if (!canEditTeacher) return;
    const current = normalizeCheckValue(teacherChecks[indicatorId]);
    if (current === nextVal && teacherChecks[indicatorId] !== undefined) return;
    const next = { ...teacherChecks, [indicatorId]: nextVal };
    const meta = getCheckOptionMeta(nextVal);
    setTeacherChecks(next);
    void persistChecklist(
      parentChecks,
      parentNotes,
      next,
      teacherNotes,
      `${actorName} (${viewerRole === 'admin' ? 'Admin' : 'Guru'}) memilih "${meta.label} (bobot ${meta.weight})" pada indikator "${desc.slice(0, 48)}..." untuk ${student.studentName} (${periodDescriptor}).`,
      false
    );
  };

  const handleSaveNotes = async (explicitSave = false) => {
    await persistChecklist(
      parentChecks,
      parentNotes,
      teacherChecks,
      teacherNotes,
      `${actorName} memperbarui catatan ${isWeekly ? 'mingguan' : 'harian'} ceklis Kebopkrian untuk ${student.studentName} (${periodDescriptor}).`,
      explicitSave
    );
  };

  const handleSaveReflection = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingReflection(true);
    setReflectionSavedMsg('');
    setReflectionSaveError('');
    try {
      const writeRole: 'orangtua' | 'guru' | 'admin' =
        viewerRole === 'kepala_sekolah' ? 'admin' : viewerRole;
      await saveWeeklyReflection({
        actorUid,
        actorName,
        actorRole: writeRole,
        student,
        weekNumber,
        goodBehavior: canEditParent ? goodBehavior : undefined,
        characterGrowth: canEditParent ? characterGrowth : undefined,
        needsGuidance: canEditParent ? needsGuidance : undefined,
        specialExperience: canEditParent ? specialExperience : undefined,
        parentSuggestions: canEditParent ? parentSuggestions : undefined,
        appreciation: canEditParent ? '' : undefined,
        parentSignatureDate: canEditParent
          ? formatIndonesianDate(isWeekly ? getTodayIsoDate() : date)
          : undefined,
        teacherFeedback: canEditTeacher ? teacherFeedback : undefined,
      });
      setReflectionSavedMsg(
        `Status: Refleksi mingguan sudah tersimpan di Cloud (pukul ${formatTimeNow()}).`
      );
    } catch (err) {
      console.error('Error saving weekly reflection:', err);
      setReflectionSaveError(formatSaveErrorMessage(err, 'refleksi mingguan'));
    } finally {
      setSavingReflection(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Official Sheet Header Banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 border-b border-slate-200 pb-5 mb-5">
          <div>
            <p className="text-xs font-semibold text-[#1B365D] tracking-wide">
              SD BOPKRI GONDOLAYU · YOGYAKARTA
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">{SCHOOL_CONTACT_LINE}</p>
            <h2 className="text-xl font-bold text-slate-900 mt-1">{rubric.title}</h2>
            <p className="text-sm text-slate-600 mt-0.5">{rubric.subtitle}</p>
          </div>
          <div className="flex items-center gap-3 shrink-0 no-print">
            {savingStatus === 'saving' && (
              <span className="text-xs text-slate-500">Menyimpan ke Cloud...</span>
            )}
            {savingStatus === 'saved' && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                <Cloud className="w-3.5 h-3.5" />
                Sudah tersimpan di Cloud
              </span>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak Lembar
            </button>
          </div>
        </div>

        {/* Integrity Notice if Admin flagged */}
        {assessment?.integrityFlag && (
          <div className="mb-5 p-4 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
            <div className="text-xs text-red-800 space-y-1">
              <p className="font-semibold">Peringatan Integritas / Ketidaksesuaian Data (Audit Admin)</p>
              <p>{assessment.adminNote || 'Penilaian tanggal ini sedang ditinjau oleh Admin Sekolah.'}</p>
            </div>
          </div>
        )}

        {/* Student Metadata Grid (Matches PDF Page 1 Top Table) */}
        <div className="grid grid-cols-1 md:grid-cols-2 border border-slate-200 rounded-lg overflow-hidden text-sm">
          <div className="divide-y divide-slate-200 border-b md:border-b-0 md:border-r border-slate-200">
            <div className="grid grid-cols-3 px-4 py-2.5 bg-slate-50/70">
              <span className="text-slate-500 font-medium">Nama Siswa</span>
              <span className="col-span-2 font-semibold text-slate-900">{student.studentName}</span>
            </div>
            <div className="grid grid-cols-3 px-4 py-2.5">
              <span className="text-slate-500 font-medium">Orang Tua/Wali</span>
              <span className="col-span-2 text-slate-800">{student.parentName}</span>
            </div>
          </div>
          <div className="divide-y divide-slate-200">
            <div className="grid grid-cols-3 px-4 py-2.5 bg-slate-50/70">
              <span className="text-slate-500 font-medium">Kelas</span>
              <span className="col-span-2 font-semibold text-slate-900">Kelas {student.classId}</span>
            </div>
            <div className="grid grid-cols-3 px-4 py-2.5">
              <span className="text-slate-500 font-medium">Periode</span>
              <span className="col-span-2 text-slate-800 tabular-nums">
                {isWeekly
                  ? `Minggu ke-${weekNumber}${weekRangeLabel ? ` (${weekRangeLabel})` : ''}`
                  : `Minggu ke-${weekNumber} · ${formatIndonesianDate(date)}`}
              </span>
            </div>
          </div>
        </div>

        {/* Petunjuk Pengisian */}
        <div className="mt-5 pt-4 border-t border-slate-100">
          <h3 className="text-xs font-bold text-[#1B365D] uppercase tracking-wider mb-2">
            Petunjuk Pengisian
          </h3>
          <ul className="space-y-1 text-xs text-slate-600 list-disc pl-5 leading-relaxed">
            {rubric.instructions.map((inst, idx) => (
              <li key={idx}>{inst}</li>
            ))}
          </ul>
        </div>
      </div>

      {/* Section A: Dual-Assessor Real-Time Checklist Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              A. Ceklis Perilaku {isWeekly ? `Mingguan (Minggu ke-${weekNumber})` : 'Harian'} Tersinkronisasi (Rumah & Sekolah)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {viewerRole === 'orangtua'
                ? 'Anda mengisi kolom Orang Tua (Rumah). Kolom Guru (Sekolah) tampil otomatis secara real-time.'
                : viewerRole === 'guru'
                ? 'Anda mengisi kolom Guru (Sekolah). Kolom Orang Tua (Rumah) tampil otomatis secara real-time.'
                : viewerRole === 'kepala_sekolah'
                ? 'Mode Kepala Sekolah: Menampilkan hasil ceklis Rumah & Sekolah secara real-time (hanya baca).'
                : 'Mode Admin: Anda dapat mengaudit dan menyunting kolom Orang Tua maupun Guru.'}
            </p>
          </div>
          {(canEditParent || canEditTeacher) && (
            <div className="flex flex-wrap items-center gap-3 shrink-0 no-print">
              {dailySaveMsg && !savingNotes && (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                  <Cloud className="w-3.5 h-3.5 shrink-0" />
                  <span>Sudah tersimpan di Cloud</span>
                </span>
              )}
              <button
                type="button"
                disabled={savingNotes}
                onClick={() => void handleSaveNotes(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1B365D] rounded-lg hover:bg-[#142847] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {savingNotes
                  ? 'Menyimpan ke Cloud...'
                  : isWeekly
                  ? 'Simpan Catatan Mingguan'
                  : 'Simpan Catatan Harian'}
              </button>
            </div>
          )}
        </div>

        {dailySaveMsg && (
          <div className="mx-6 mt-4 p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-medium text-emerald-800 flex items-center gap-2 no-print">
            <Cloud className="w-4 h-4 shrink-0 text-emerald-700" />
            <span>{dailySaveMsg}</span>
          </div>
        )}
        {dailySaveError && (
          <div className="mx-6 mt-4 p-3 bg-red-50 border border-red-200 rounded-lg text-xs font-medium text-red-700 flex items-center gap-2 no-print">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{dailySaveError}</span>
          </div>
        )}

        {/* Weighting Legend Strip */}
        <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-slate-700">
            Pilihan Centang & Pembobotan Angka:
          </span>
          <div className="flex flex-wrap items-center gap-3 tabular-nums">
            <span className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
              <Check className="w-3.5 h-3.5 stroke-[2.5]" />
              Selalu dilakukan = 4
            </span>
            <span className="inline-flex items-center gap-1.5 text-teal-700 font-medium">
              <Check className="w-3.5 h-3.5 stroke-[2.5]" />
              Sering dilakukan = 3
            </span>
            <span className="inline-flex items-center gap-1.5 text-amber-700 font-medium">
              <Check className="w-3.5 h-3.5 stroke-[2.5]" />
              Kadang-kadang = 2
            </span>
            <span className="inline-flex items-center gap-1.5 text-rose-700 font-medium">
              Belum dilakukan = 1
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-600 font-medium">
              Tidak teramati = 0
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#1B365D] text-white text-xs font-semibold">
                <th className="py-3 px-4 w-12 text-center">No.</th>
                <th className="py-3 px-4 w-32">Nilai Kebopkrian</th>
                <th className="py-3 px-4 min-w-[220px]">Indikator Perilaku</th>
                <th className="py-3 px-4 min-w-[240px]">Orang Tua (Lingkungan Rumah)</th>
                <th className="py-3 px-4 min-w-[240px]">Guru (Lingkungan Sekolah)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {rubric.indicators.map((ind, idx) => {
                const pStatus = normalizeCheckValue(parentChecks[ind.id]);
                const pMeta = getCheckOptionMeta(pStatus);
                const tStatus = normalizeCheckValue(teacherChecks[ind.id]);
                const tMeta = getCheckOptionMeta(tStatus);

                const getSelectStyleClass = (
                  status: ChecklistStatus,
                  side: 'parent' | 'teacher'
                ) => {
                  if (status === 'selalu_dilakukan') {
                    return side === 'parent'
                      ? 'bg-emerald-50 border-emerald-400 text-emerald-900 focus:border-emerald-600'
                      : 'bg-blue-50 border-[#1B365D] text-[#1B365D] focus:border-[#1B365D]';
                  }
                  if (status === 'sering') {
                    return side === 'parent'
                      ? 'bg-teal-50 border-teal-400 text-teal-900 focus:border-teal-600'
                      : 'bg-sky-50 border-blue-600 text-blue-900 focus:border-blue-700';
                  }
                  if (status === 'kadang_kadang') {
                    return 'bg-amber-50 border-amber-400 text-amber-900 focus:border-amber-600';
                  }
                  if (status === 'belum_dilakukan') {
                    return 'bg-rose-50 border-rose-400 text-rose-900 focus:border-rose-600';
                  }
                  return 'bg-white border-slate-300 text-slate-700 focus:border-[#1B365D]';
                };

                const getReadOnlyStatusClass = (status: ChecklistStatus, side: 'parent' | 'teacher') => {
                  if (status === 'selalu_dilakukan') {
                    return side === 'parent'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-blue-50 border-blue-200 text-[#1B365D]';
                  }
                  if (status === 'sering') {
                    return 'bg-teal-50 border-teal-200 text-teal-800';
                  }
                  if (status === 'kadang_kadang') {
                    return 'bg-amber-50 border-amber-200 text-amber-800';
                  }
                  if (status === 'belum_dilakukan') {
                    return 'bg-rose-50 border-rose-200 text-rose-800';
                  }
                  return 'bg-slate-100 border-slate-200 text-slate-500';
                };

                return (
                  <tr key={ind.id} className="hover:bg-slate-50/70 align-top">
                    <td className="py-3.5 px-4 text-center font-mono text-xs text-slate-500 tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="py-3.5 px-4 font-bold text-xs text-[#1B365D]">
                      {ind.valueName}
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="text-sm font-medium text-slate-800 leading-relaxed">{ind.description}</p>
                    </td>

                    {/* Orang Tua Column */}
                    <td className="py-3.5 px-4 space-y-2 bg-slate-50/30">
                      {ind.homeContext && (
                        <p className="text-[11px] text-slate-600 leading-snug">
                          {ind.homeContext}
                        </p>
                      )}
                      {canEditParent ? (
                        <>
                          <div className="relative no-print">
                            <select
                              aria-label={`Penilaian Orang Tua indikator ${idx + 1}`}
                              value={pStatus}
                              onChange={(e) =>
                                handleSelectParentCheck(
                                  ind.id,
                                  ind.description,
                                  e.target.value as ChecklistStatus
                                )
                              }
                              className={`w-full appearance-none pl-3 pr-8 py-2 text-xs font-semibold rounded-lg border cursor-pointer focus:outline-none transition-colors ${getSelectStyleClass(
                                pStatus,
                                'parent'
                              )}`}
                            >
                              {CHECKLIST_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value} className="bg-white text-slate-800">
                                  {opt.weight} — {opt.label}
                                </option>
                              ))}
                            </select>
                            <ChevronDown className="w-4 h-4 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 opacity-70" />
                          </div>
                          <div className="hidden print:inline-flex items-center gap-1.5 text-xs font-medium text-slate-900">
                            {pMeta.weight > 1 && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                            <span>
                              {pMeta.label} (Bobot {pMeta.weight}/{MAX_CHECKLIST_WEIGHT})
                            </span>
                          </div>
                        </>
                      ) : (
                        <div
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded border ${getReadOnlyStatusClass(
                            pStatus,
                            'parent'
                          )}`}
                        >
                          {pMeta.weight > 1 && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                          <span>{pMeta.label}</span>
                          <span className="font-mono text-[11px] opacity-80">
                            ({pMeta.weight}/{MAX_CHECKLIST_WEIGHT})
                          </span>
                        </div>
                      )}

                      {canEditParent ? (
                        <input
                          type="text"
                          value={parentNotes[ind.id] || ''}
                          onChange={(e) =>
                            setParentNotes((prev) => ({ ...prev, [ind.id]: e.target.value }))
                          }
                          onBlur={() => void handleSaveNotes(false)}
                          placeholder="Catatan singkat (opsional)"
                          maxLength={250}
                          className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded bg-white focus:outline-none focus:border-[#1B365D]"
                        />
                      ) : (
                        <p className="text-xs text-slate-600 italic min-h-[20px]">
                          {parentNotes[ind.id] ? `"${parentNotes[ind.id]}"` : '—'}
                        </p>
                      )}
                    </td>

                    {/* Guru Column */}
                    <td className="py-3.5 px-4 space-y-2">
                      {ind.schoolContext && (
                        <p className="text-[11px] text-slate-600 leading-snug">
                          {ind.schoolContext}
                        </p>
                      )}
                      {canEditTeacher ? (
                        <>
                          <div className="relative no-print">
                            <select
                              aria-label={`Penilaian Guru indikator ${idx + 1}`}
                              value={tStatus}
                              onChange={(e) =>
                                handleSelectTeacherCheck(
                                  ind.id,
                                  ind.description,
                                  e.target.value as ChecklistStatus
                                )
                              }
                              className={`w-full appearance-none pl-3 pr-8 py-2 text-xs font-semibold rounded-lg border cursor-pointer focus:outline-none transition-colors ${getSelectStyleClass(
                                tStatus,
                                'teacher'
                              )}`}
                            >
                              {CHECKLIST_OPTIONS.map((opt) => (
                                <option key={opt.value} value={opt.value} className="bg-white text-slate-800">
                                  {opt.weight} — {opt.label}
                                </option>
                              ))}
                            </select>
                            <ChevronDown className="w-4 h-4 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 opacity-70" />
                          </div>
                          <div className="hidden print:inline-flex items-center gap-1.5 text-xs font-medium text-slate-900">
                            {tMeta.weight > 1 && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                            <span>
                              {tMeta.label} (Bobot {tMeta.weight}/{MAX_CHECKLIST_WEIGHT})
                            </span>
                          </div>
                        </>
                      ) : (
                        <div
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded border ${getReadOnlyStatusClass(
                            tStatus,
                            'teacher'
                          )}`}
                        >
                          {tMeta.weight > 1 && <Check className="w-3.5 h-3.5 stroke-[2.5]" />}
                          <span>{tMeta.label}</span>
                          <span className="font-mono text-[11px] opacity-80">
                            ({tMeta.weight}/{MAX_CHECKLIST_WEIGHT})
                          </span>
                        </div>
                      )}

                      {canEditTeacher ? (
                        <input
                          type="text"
                          value={teacherNotes[ind.id] || ''}
                          onChange={(e) =>
                            setTeacherNotes((prev) => ({ ...prev, [ind.id]: e.target.value }))
                          }
                          onBlur={() => void handleSaveNotes(false)}
                          placeholder="Catatan guru (opsional)"
                          maxLength={250}
                          className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded bg-white focus:outline-none focus:border-[#1B365D]"
                        />
                      ) : (
                        <p className="text-xs text-slate-600 italic min-h-[20px]">
                          {teacherNotes[ind.id] ? `"${teacherNotes[ind.id]}"` : '—'}
                        </p>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Section B: Rekapitulasi Hasil (Mingguan / Harian) */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
          <h3 className="text-base font-bold text-slate-900">
            {isWeekly
              ? `B. Rekapitulasi Hasil Berbobot — Minggu ke-${weekNumber}${weekRangeLabel ? ` (${weekRangeLabel})` : ''}`
              : `B. Rekapitulasi Hasil Berbobot (Harian & Mingguan — Minggu ke-${weekNumber})`}
          </h3>
          <span className="text-xs text-slate-500">
            Rumus: (Total Skor Bobot ÷ Skor Maksimal) × 100% · Maks {parentSummary.maxScore} poin/{isWeekly ? 'minggu' : 'hari'}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm border border-slate-200 rounded-lg overflow-hidden">
            <thead>
              <tr className="bg-slate-100 text-slate-700 text-xs font-semibold border-b border-slate-200">
                <th className="py-2.5 px-4 text-left">Nilai Kebopkrian</th>
                {isWeekly ? (
                  <>
                    <th className="py-2.5 px-4 text-right">
                      Orang Tua (Rumah — Minggu ke-{weekNumber})
                    </th>
                    <th className="py-2.5 px-4 text-right">
                      Guru (Sekolah — Minggu ke-{weekNumber})
                    </th>
                  </>
                ) : (
                  <>
                    <th className="py-2.5 px-4 text-right">Orang Tua (Hari Ini)</th>
                    <th className="py-2.5 px-4 text-right">Guru (Hari Ini)</th>
                    <th className="py-2.5 px-4 text-right">
                      Minggu ke-{weekNumber} Rumah ({weeklyParentSummary.assessedDays} hr)
                    </th>
                    <th className="py-2.5 px-4 text-right">
                      Minggu ke-{weekNumber} Sekolah ({weeklyTeacherSummary.assessedDays} hr)
                    </th>
                  </>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 tabular-nums">
              {parentSummary.byValue.map((val, idx) => {
                const tVal = teacherSummary.byValue[idx];
                const wpVal = weeklyParentSummary.byValue[idx];
                const wtVal = weeklyTeacherSummary.byValue[idx];
                return (
                  <tr key={val.valueName}>
                    <td className="py-2.5 px-4 font-medium text-slate-900">{val.valueName}</td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs">
                      {val.score} / {val.maxScore} ({val.pct}%)
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs">
                      {tVal.score} / {tVal.maxScore} ({tVal.pct}%)
                    </td>
                    {!isWeekly && (
                      <>
                        <td className="py-2.5 px-4 text-right font-mono text-xs">
                          {wpVal.score} / {wpVal.maxScore} ({wpVal.pct}%)
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono text-xs">
                          {wtVal.score} / {wtVal.maxScore} ({wtVal.pct}%)
                        </td>
                      </>
                    )}
                  </tr>
                );
              })}
              <tr className="bg-slate-50 font-bold text-slate-900">
                <td className="py-3 px-4">TOTAL SKOR</td>
                <td className={`py-3 px-4 text-right font-mono text-xs ${isWeekly ? 'text-emerald-700' : ''}`}>
                  {parentSummary.score} / {parentSummary.maxScore} ({parentSummary.percentage}%)
                </td>
                <td className={`py-3 px-4 text-right font-mono text-xs ${isWeekly ? 'text-[#1B365D]' : ''}`}>
                  {teacherSummary.score} / {teacherSummary.maxScore} ({teacherSummary.percentage}%)
                </td>
                {!isWeekly && (
                  <>
                    <td className="py-3 px-4 text-right font-mono text-xs text-emerald-700">
                      {weeklyParentSummary.score} / {weeklyParentSummary.maxScore} ({weeklyParentSummary.percentage}%)
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-[#1B365D]">
                      {weeklyTeacherSummary.score} / {weeklyTeacherSummary.maxScore} ({weeklyTeacherSummary.percentage}%)
                    </td>
                  </>
                )}
              </tr>
            </tbody>
          </table>
        </div>

        {/* Distribution Strip */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="p-3.5 border border-slate-200 rounded-lg bg-slate-50/60 flex flex-wrap items-center justify-between gap-2 tabular-nums">
            <span className="font-semibold text-slate-700">
              {isWeekly ? `Sebaran Minggu ke-${weekNumber} (Rumah):` : 'Sebaran Hari Ini (Rumah):'}
            </span>
            <span className="font-mono text-slate-700">
              Selalu: {parentSummary.countsByStatus.selalu_dilakukan} · Sering:{' '}
              {parentSummary.countsByStatus.sering} · Kadang:{' '}
              {parentSummary.countsByStatus.kadang_kadang} · Belum:{' '}
              {parentSummary.countsByStatus.belum_dilakukan} · Tidak teramati:{' '}
              {parentSummary.countsByStatus.tidak_teramati}
            </span>
          </div>
          <div className="p-3.5 border border-slate-200 rounded-lg bg-slate-50/60 flex flex-wrap items-center justify-between gap-2 tabular-nums">
            <span className="font-semibold text-slate-700">
              {isWeekly ? `Sebaran Minggu ke-${weekNumber} (Sekolah):` : 'Sebaran Hari Ini (Sekolah):'}
            </span>
            <span className="font-mono text-slate-700">
              Selalu: {teacherSummary.countsByStatus.selalu_dilakukan} · Sering:{' '}
              {teacherSummary.countsByStatus.sering} · Kadang:{' '}
              {teacherSummary.countsByStatus.kadang_kadang} · Belum:{' '}
              {teacherSummary.countsByStatus.belum_dilakukan} · Tidak teramati:{' '}
              {teacherSummary.countsByStatus.tidak_teramati}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
          {(() => {
            const pCatSummary = isWeekly ? parentSummary : weeklyParentSummary;
            const tCatSummary = isWeekly ? teacherSummary : weeklyTeacherSummary;
            return (
              <>
                <div className="p-4 border border-slate-200 rounded-lg">
                  <p className="text-xs text-slate-500">
                    Kategori Perkembangan (Lingkungan Rumah · Minggu ke-{weekNumber})
                  </p>
                  <div className="mt-1 flex items-center gap-2">
                    {pCatSummary.percentage >= 71 ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                    )}
                    <span className="text-sm font-bold text-slate-900">
                      {pCatSummary.category.label}
                    </span>
                    <span className="font-mono text-xs text-slate-600 tabular-nums">
                      ({pCatSummary.percentage}%)
                    </span>
                  </div>
                </div>
                <div className="p-4 border border-slate-200 rounded-lg">
                  <p className="text-xs text-slate-500">
                    Kategori Perkembangan (Lingkungan Sekolah · Minggu ke-{weekNumber})
                  </p>
                  <div className="mt-1 flex items-center gap-2">
                    {tCatSummary.percentage >= 71 ? (
                      <CheckCircle2 className="w-4 h-4 text-[#1B365D] shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                    )}
                    <span className="text-sm font-bold text-slate-900">
                      {tCatSummary.category.label}
                    </span>
                    <span className="font-mono text-xs text-slate-600 tabular-nums">
                      ({tCatSummary.percentage}%)
                    </span>
                  </div>
                </div>
              </>
            );
          })()}
        </div>
      </div>

      {/* Section C: Refleksi dan Catatan Orang Tua & Pendampingan Guru */}
      <form
        onSubmit={handleSaveReflection}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              C. Refleksi dan Catatan Orang Tua &amp; Pendampingan Guru (Minggu ke-{weekNumber})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Bahan percakapan, apresiasi, dan pendampingan karakter bersama antara rumah dan sekolah.
            </p>
          </div>
          {(canEditParent || canEditTeacher) && (
            <div className="flex flex-wrap items-center gap-3 shrink-0 no-print">
              {reflectionSavedMsg && !savingReflection && (
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                  <Cloud className="w-3.5 h-3.5 shrink-0" />
                  <span>Sudah tersimpan di Cloud</span>
                </span>
              )}
              <button
                type="submit"
                disabled={savingReflection}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1B365D] rounded-lg hover:bg-[#142847] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {savingReflection ? 'Menyimpan ke Cloud...' : 'Simpan Refleksi Mingguan'}
              </button>
            </div>
          )}
        </div>

        {reflectionSavedMsg && (
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-medium text-emerald-800 flex items-center gap-2 no-print">
            <Cloud className="w-4 h-4 shrink-0 text-emerald-700" />
            <span>{reflectionSavedMsg}</span>
          </div>
        )}
        {reflectionSaveError && (
          <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs font-medium text-red-700 flex items-center gap-2 no-print">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{reflectionSaveError}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1 leading-relaxed">
                {rubric.reflectionPrompts[0] || DEFAULT_REFLECTION_PROMPTS[0]}
              </label>
              <textarea
                rows={3}
                disabled={!canEditParent}
                value={goodBehavior}
                onChange={(e) => setGoodBehavior(e.target.value)}
                maxLength={1000}
                placeholder={canEditParent ? 'Tuliskan pengamatan perilaku positif anak...' : 'Belum diisi orang tua'}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50 disabled:text-slate-600 focus:outline-none focus:border-[#1B365D]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1 leading-relaxed">
                {rubric.reflectionPrompts[1] || DEFAULT_REFLECTION_PROMPTS[1]}
              </label>
              <textarea
                rows={3}
                disabled={!canEditParent}
                value={characterGrowth}
                onChange={(e) => setCharacterGrowth(e.target.value)}
                maxLength={1000}
                placeholder={canEditParent ? 'Tuliskan perubahan atau perkembangan karakter anak...' : 'Belum diisi orang tua'}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50 disabled:text-slate-600 focus:outline-none focus:border-[#1B365D]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1 leading-relaxed">
                {rubric.reflectionPrompts[2] || DEFAULT_REFLECTION_PROMPTS[2]}
              </label>
              <textarea
                rows={3}
                disabled={!canEditParent}
                value={needsGuidance}
                onChange={(e) => setNeedsGuidance(e.target.value)}
                maxLength={1000}
                placeholder={canEditParent ? 'Tuliskan perilaku yang masih perlu ditingkatkan atau didampingi...' : 'Belum diisi orang tua'}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50 disabled:text-slate-600 focus:outline-none focus:border-[#1B365D]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1 leading-relaxed">
                {rubric.reflectionPrompts[3] || DEFAULT_REFLECTION_PROMPTS[3]}
              </label>
              <textarea
                rows={3}
                disabled={!canEditParent}
                value={specialExperience}
                onChange={(e) => setSpecialExperience(e.target.value)}
                maxLength={1000}
                placeholder={canEditParent ? 'Tuliskan pengalaman khusus penerapan kasih, integritas, atau pelayanan yang tulus...' : 'Belum diisi orang tua'}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50 disabled:text-slate-600 focus:outline-none focus:border-[#1B365D]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1 leading-relaxed">
                {rubric.reflectionPrompts[4] || DEFAULT_REFLECTION_PROMPTS[4]}
              </label>
              <textarea
                rows={3}
                disabled={!canEditParent}
                value={parentSuggestions}
                onChange={(e) => setParentSuggestions(e.target.value)}
                maxLength={1000}
                placeholder={canEditParent ? 'Tuliskan saran atau masukan orang tua untuk kegiatan CI / pembelajaran reguler...' : 'Belum diisi orang tua'}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50 disabled:text-slate-600 focus:outline-none focus:border-[#1B365D]"
              />
            </div>
          </div>

          <div className="space-y-4 flex flex-col justify-between">
            <div>
              <label className="block text-xs font-semibold text-[#1B365D] mb-1">
                Catatan &amp; Pendampingan Guru Kelas:
              </label>
              <textarea
                rows={10}
                disabled={!canEditTeacher}
                value={teacherFeedback}
                onChange={(e) => setTeacherFeedback(e.target.value)}
                maxLength={1000}
                placeholder={
                  canEditTeacher
                    ? 'Tuliskan umpan balik dan pendampingan guru untuk siswa dan orang tua...'
                    : 'Menunggu tanggapan guru kelas'
                }
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg disabled:bg-slate-50 disabled:text-slate-600 focus:outline-none focus:border-[#1B365D]"
              />
            </div>

            <div className="p-4 border border-slate-200 rounded-lg bg-slate-50 text-xs text-slate-700 flex items-center justify-between gap-4">
              <div>
                <p className="font-semibold">
                  Yogyakarta,{' '}
                  {reflection?.parentSignatureDate ||
                    (isWeekly ? `Minggu ke-${weekNumber}` : formatIndonesianDate(date))}
                </p>
                <p className="text-slate-500 mt-0.5">Orang Tua/Wali: {student.parentName}</p>
              </div>
              <span className="font-mono text-slate-500">SD BOPKRI Gondolayu</span>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
};
