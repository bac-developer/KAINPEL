import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Lock,
  MessageSquarePlus,
  Printer,
  Search,
  Send,
  ShieldAlert,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  DEFAULT_CLASSES,
  getCurrentSemesterInfo,
  getLitbangCategoryLabel,
  LITBANG_CATEGORY_OPTIONS,
  SCHOOL_CONTACT_LINE,
} from '../constants/rubricDefaults';
import {
  submitLitbangFeedback,
  superAdminDeleteLitbangSubmission,
} from '../services/firestoreService';
import {
  ClassRoom,
  LitbangCategory,
  LitbangPoll,
  LitbangPollVote,
  LitbangSubmission,
  Student,
  UserProfile,
  VALIDATION_LIMITS,
} from '../types';
import { LitbangPollingSection } from './LitbangPollingSection';

interface LitbangPortalProps {
  profile: UserProfile;
  isSuperAdmin: boolean;
  isViewerOnly: boolean; // true for Kepala Sekolah & Superadmin
  canAccessFeedbackSection: boolean;
  students: Student[];
  classes: ClassRoom[];
  submissions: LitbangSubmission[];
  polls: LitbangPoll[];
  myVotes: LitbangPollVote[];
  initialSubTab?: 'feedback' | 'polling';
  onBack: () => void;
}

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

const RATING_LABELS: Record<number, string> = {
  1: 'Kurang',
  2: 'Cukup',
  3: 'Baik',
  4: 'Sangat Baik',
  5: 'Istimewa',
};

export const LitbangPortal: React.FC<LitbangPortalProps> = ({
  profile,
  isSuperAdmin,
  isViewerOnly,
  canAccessFeedbackSection,
  students,
  classes,
  submissions,
  polls,
  myVotes,
  initialSubTab = 'feedback',
  onBack,
}) => {
  const currentSemester = useMemo(() => getCurrentSemesterInfo(), []);
  const [subTab, setSubTab] = useState<'feedback' | 'polling'>(
    !canAccessFeedbackSection ? 'polling' : initialSubTab
  );

  useEffect(() => {
    if (!canAccessFeedbackSection) {
      setSubTab('polling');
    } else if (initialSubTab) {
      setSubTab(initialSubTab);
    }
  }, [canAccessFeedbackSection, initialSubTab]);

  const activePollCount = useMemo(
    () => polls.filter((p) => p.active).length,
    [polls]
  );

  // Parent submission state
  const [selectedStudentId, setSelectedStudentId] = useState<string>(students[0]?.id || '');
  const [category, setCategory] = useState<LitbangCategory>('kurikulum_pembelajaran');
  const [aspectRating, setAspectRating] = useState<number>(5);
  const [suggestion, setSuggestion] = useState<string>('');
  const [feedback, setFeedback] = useState<string>('');
  const [formError, setFormError] = useState<string>('');
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitSuccess, setSubmitSuccess] = useState<string>('');

  // Viewer (Kepala Sekolah & Superadmin) filter state
  const [semesterFilter, setSemesterFilter] = useState<string>('ALL');
  const [classFilter, setClassFilter] = useState<string>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showPrintModal, setShowPrintModal] = useState<boolean>(false);

  // Superadmin delete confirmation state
  const [deleteTarget, setDeleteTarget] = useState<LitbangSubmission | null>(null);
  const [deleting, setDeleting] = useState<boolean>(false);

  const activeStudent = useMemo(() => {
    if (students.length === 0) return null;
    return students.find((s) => s.id === selectedStudentId) || students[0];
  }, [students, selectedStudentId]);

  const currentSemesterSubmission = useMemo(() => {
    return submissions.find((s) => s.semesterKey === currentSemester.semesterKey) || null;
  }, [submissions, currentSemester.semesterKey]);

  const orderedClasses = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of DEFAULT_CLASSES) map.set(c.id, c.name);
    for (const c of classes) map.set(c.id, c.name || `Kelas ${c.id}`);
    for (const s of submissions) {
      if (s.classId && !map.has(s.classId)) map.set(s.classId, `Kelas ${s.classId}`);
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => compareClassIds(a.id, b.id));
  }, [classes, submissions]);

  const semesterOptions = useMemo(() => {
    const map = new Map<string, string>();
    map.set(currentSemester.semesterKey, currentSemester.label);
    for (const item of submissions) {
      if (item.semesterKey) {
        map.set(item.semesterKey, item.semesterLabel || item.semesterKey);
      }
    }
    return Array.from(map.entries())
      .map(([key, label]) => ({ key, label }))
      .sort((a, b) => b.key.localeCompare(a.key));
  }, [submissions, currentSemester]);

  const filteredSubmissions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return submissions.filter((item) => {
      if (semesterFilter !== 'ALL' && item.semesterKey !== semesterFilter) return false;
      if (classFilter !== 'ALL' && item.classId !== classFilter) return false;
      if (categoryFilter !== 'ALL' && item.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        item.parentName.toLowerCase().includes(q) ||
        item.studentName.toLowerCase().includes(q) ||
        item.classId.toLowerCase().includes(q) ||
        item.suggestion.toLowerCase().includes(q) ||
        item.feedback.toLowerCase().includes(q)
      );
    });
  }, [submissions, semesterFilter, classFilter, categoryFilter, searchQuery]);

  const viewerStats = useMemo(() => {
    const total = filteredSubmissions.length;
    const activeSemesterCount = submissions.filter(
      (s) => s.semesterKey === currentSemester.semesterKey
    ).length;
    const avgRating =
      total > 0
        ? Math.round(
            (filteredSubmissions.reduce((acc, s) => acc + (Number(s.aspectRating) || 0), 0) /
              total) *
              10
          ) / 10
        : 0;
    const representedClasses = new Set(
      filteredSubmissions.map((s) => s.classId).filter(Boolean)
    ).size;

    return {
      total,
      activeSemesterCount,
      avgRating,
      representedClasses,
    };
  }, [filteredSubmissions, submissions, currentSemester.semesterKey]);

  const handleOpenConfirmSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    setSubmitSuccess('');
    if (suggestion.trim().length < 5) {
      setFormError('Usulan pengembangan sekolah minimal 5 karakter.');
      return;
    }
    if (feedback.trim().length < 5) {
      setFormError('Masukan/evaluasi untuk sekolah minimal 5 karakter.');
      return;
    }
    setConfirmSubmitOpen(true);
  };

  const handleConfirmSubmit = async () => {
    setSubmitting(true);
    setFormError('');
    try {
      await submitLitbangFeedback({
        profile,
        student: activeStudent,
        category,
        aspectRating,
        suggestion,
        feedback,
      });
      setConfirmSubmitOpen(false);
      setSuggestion('');
      setFeedback('');
      setSubmitSuccess(
        `Terima kasih! Usulan & masukan Litbang Anda untuk ${currentSemester.label} telah tercatat.`
      );
    } catch (err: unknown) {
      setConfirmSubmitOpen(false);
      setFormError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadExcel = () => {
    const exportRows = filteredSubmissions.map((item, idx) => ({
      No: idx + 1,
      'Tanggal Kirim': item.createdAt?.toDate
        ? item.createdAt.toDate().toLocaleString('id-ID')
        : '-',
      Semester: item.semesterLabel || item.semesterKey,
      'Nama Orang Tua / Wali': item.parentName,
      'Nama Murid': item.studentName || '-',
      Kelas: item.classId || '-',
      'Bidang / Kategori': getLitbangCategoryLabel(item.category),
      'Penilaian Layanan (1-5)': item.aspectRating,
      'Usulan Pengembangan Sekolah': item.suggestion,
      'Masukan / Evaluasi untuk Sekolah': item.feedback,
    }));

    const ws = XLSX.utils.json_to_sheet(exportRows);
    ws['!cols'] = [
      { wch: 5 },
      { wch: 20 },
      { wch: 30 },
      { wch: 24 },
      { wch: 24 },
      { wch: 8 },
      { wch: 32 },
      { wch: 16 },
      { wch: 45 },
      { wch: 45 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Hasil Litbang');
    const dateTag = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `Hasil_Litbang_SD_BOPKRI_Gondolayu_${dateTag}.xlsx`);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await superAdminDeleteLitbangSubmission({
        adminUid: profile.uid,
        adminName: profile.fullName,
        submission: deleteTarget,
      });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const printedDateLabel = new Date().toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const effectiveSubTab = !canAccessFeedbackSection ? 'polling' : subTab;

  const portalNavHeader = (
    <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 no-print">
      <div className="space-y-1">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1B365D] hover:underline"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Kembali ke Dasbor</span>
        </button>
        <h1 className="text-xl font-bold text-slate-900">
          Litbang SD BOPKRI Gondolayu
        </h1>
        <p className="text-xs text-slate-500">
          Pusat Penelitian & Pengembangan: aspirasi orang tua serta polling kebijakan sekolah secara terbuka.
        </p>
      </div>

      <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start md:self-auto shrink-0">
        {canAccessFeedbackSection && (
          <button
            type="button"
            onClick={() => setSubTab('feedback')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              effectiveSubTab === 'feedback'
                ? 'bg-white text-[#1B365D] shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
            <span>Usulan & Masukan</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => setSubTab('polling')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
            effectiveSubTab === 'polling'
              ? 'bg-white text-[#1B365D] shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" />
          <span>
            Polling Sekolah{activePollCount > 0 ? ` (${activePollCount})` : ''}
          </span>
        </button>
      </div>
    </div>
  );

  if (effectiveSubTab === 'polling') {
    return (
      <div className="space-y-6">
        {portalNavHeader}
        <LitbangPollingSection
          profile={profile}
          isSuperAdmin={isSuperAdmin}
          polls={polls}
          myVotes={myVotes}
        />
      </div>
    );
  }

  // VIEW 1: KEPALA SEKOLAH & SUPERADMIN (LIHAT SEMUA, DOWNLOAD & CETAK)
  if (isViewerOnly) {
    return (
      <div className="space-y-6">
        {portalNavHeader}
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 no-print">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 pb-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span>Usulan & Masukan Orang Tua</span>
                <span aria-hidden="true">·</span>
                <span>{isSuperAdmin ? 'Akses Superadmin' : 'Akses Kepala Sekolah'}</span>
              </div>
              <h2 className="text-lg font-bold text-slate-900">
                Rekapitulasi Usulan & Masukan Orang Tua (Litbang)
              </h2>
              <p className="text-xs text-slate-500">
                Seluruh aspirasi, usulan pengembangan, dan masukan evaluasi dari orang tua murid setiap semester.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleDownloadExcel}
                disabled={filteredSubmissions.length === 0}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#1B365D] bg-white border border-[#1B365D] rounded-lg hover:bg-slate-50 transition-colors disabled:opacity-45 whitespace-nowrap"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Download Excel (.xlsx)</span>
              </button>
              <button
                type="button"
                onClick={() => setShowPrintModal(true)}
                disabled={filteredSubmissions.length === 0}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#1B365D] rounded-lg hover:bg-[#142847] transition-colors disabled:opacity-45 whitespace-nowrap"
              >
                <Printer className="w-4 h-4" />
                <span>Cetak / Unduh PDF</span>
              </button>
            </div>
          </div>

          {/* Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Filter Semester
              </label>
              <select
                value={semesterFilter}
                onChange={(e) => setSemesterFilter(e.target.value)}
                className="w-full px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white"
              >
                <option value="ALL">Semua Semester</option>
                {semesterOptions.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Filter Kelas
              </label>
              <select
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                className="w-full px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white"
              >
                <option value="ALL">Semua Kelas</option>
                {orderedClasses.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name} ({cls.id})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Bidang / Kategori
              </label>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="w-full px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white"
              >
                <option value="ALL">Semua Bidang</option>
                {LITBANG_CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Cari Usulan / Nama
              </label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Nama ortu, murid, atau kata kunci..."
                  className="w-full pl-8 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-[#1B365D]"
                />
              </div>
            </div>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 no-print">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-500">Total Masukan Ditampilkan</p>
            <p className="text-2xl font-bold font-mono text-slate-900 mt-1 tabular-nums">
              {viewerStats.total}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-500">Masukan Semester Aktif</p>
            <p className="text-2xl font-bold font-mono text-[#1B365D] mt-1 tabular-nums">
              {viewerStats.activeSemesterCount}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-500">Rata-rata Penilaian Layanan</p>
            <p className="text-2xl font-bold font-mono text-emerald-700 mt-1 tabular-nums">
              {viewerStats.avgRating > 0 ? `${viewerStats.avgRating} / 5` : '—'}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-500">Kelas Terwakili</p>
            <p className="text-2xl font-bold font-mono text-slate-900 mt-1 tabular-nums">
              {viewerStats.representedClasses}
            </p>
          </div>
        </div>

        {/* Submissions List */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden no-print">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900">
              Daftar Usulan & Masukan Orang Tua ({filteredSubmissions.length})
            </h2>
            <span className="text-xs text-slate-500">{currentSemester.label}</span>
          </div>

          {filteredSubmissions.length === 0 ? (
            <div className="p-12 text-center space-y-2">
              <MessageSquarePlus className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-semibold text-slate-700">
                Belum Ada Usulan & Masukan Litbang
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Belum ada orang tua yang mengirimkan usulan pada filter yang dipilih. Setiap orang tua dapat mengirimkan 1 masukan tiap semester melalui menu Litbang.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {filteredSubmissions.map((item, idx) => {
                const dateStr = item.createdAt?.toDate
                  ? item.createdAt.toDate().toLocaleDateString('id-ID', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })
                  : 'Baru saja';
                return (
                  <div key={item.id || idx} className="p-6 space-y-4 hover:bg-slate-50/40">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="font-mono font-semibold text-[#1B365D] tabular-nums">
                            #{idx + 1}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-slate-700">
                            {item.semesterLabel || item.semesterKey}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>Kelas {item.classId || '—'}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{dateStr}</span>
                        </div>
                        <h3 className="text-sm font-bold text-slate-900">
                          {item.parentName}{' '}
                          {item.studentName ? (
                            <span className="font-normal text-slate-600">
                              (Orang Tua dari {item.studentName})
                            </span>
                          ) : null}
                        </h3>
                        <p className="text-xs font-medium text-slate-600">
                          Bidang: {getLitbangCategoryLabel(item.category)} · Skor Layanan:{' '}
                          <span className="font-mono font-semibold text-slate-900 tabular-nums">
                            {item.aspectRating}/5 ({RATING_LABELS[item.aspectRating] || 'Baik'})
                          </span>
                        </p>
                      </div>

                      {isSuperAdmin && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 border border-red-300 rounded-lg hover:bg-red-50 transition-colors self-start whitespace-nowrap shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hapus</span>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                      <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5">
                        <p className="font-semibold text-slate-900">Usulan Pengembangan Sekolah</p>
                        <p className="text-slate-700 leading-relaxed whitespace-pre-line">
                          {item.suggestion}
                        </p>
                      </div>
                      <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5">
                        <p className="font-semibold text-slate-900">Masukan / Evaluasi untuk Sekolah</p>
                        <p className="text-slate-700 leading-relaxed whitespace-pre-line">
                          {item.feedback}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Printable / PDF Modal */}
        {showPrintModal && (
          <div className="print-modal-root fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white border border-slate-200 rounded-2xl max-w-5xl w-full p-6 lg:p-8 space-y-6 max-h-[92vh] flex flex-col shadow-2xl print-scroll-reset print:shadow-none print:border-none print:p-0 print:max-w-none print:rounded-none">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4 no-print shrink-0">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Pratinjau Cetak & PDF — Hasil Litbang Orang Tua
                  </h2>
                  <p className="text-xs text-slate-500">
                    Menampilkan {filteredSubmissions.length} usulan & masukan orang tua.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleDownloadExcel}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1B365D] bg-white border border-[#1B365D] rounded-xl hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Excel</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1B365D] rounded-xl hover:bg-[#142847] whitespace-nowrap"
                  >
                    <Printer className="w-4 h-4" />
                    <span>Cetak / Simpan PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPrintModal(false)}
                    aria-label="Tutup pratinjau cetak"
                    className="p-2 text-slate-500 hover:text-slate-800 rounded-xl hover:bg-slate-100"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto bg-slate-100 p-4 sm:p-6 rounded-xl border border-slate-200 print-scroll-reset print:p-0 print:bg-white print:border-none">
                <div className="bg-white max-w-4xl mx-auto p-6 sm:p-8 rounded-xl shadow-sm border border-slate-200 print:shadow-none print:border-none print:p-0 print:max-w-none space-y-6">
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
                        LAPORAN LITBANG — USULAN & MASUKAN ORANG TUA KEPADA SEKOLAH
                      </h2>
                      <p className="text-xs text-slate-700 mt-1">
                        Semester:{' '}
                        <span className="font-semibold">
                          {semesterFilter === 'ALL'
                            ? 'Semua Semester'
                            : semesterOptions.find((s) => s.key === semesterFilter)?.label ||
                              semesterFilter}
                        </span>
                        {' · '}
                        Kelas:{' '}
                        <span className="font-semibold">
                          {classFilter === 'ALL' ? 'Semua Kelas' : `Kelas ${classFilter}`}
                        </span>
                        {' · '}
                        Total Masukan:{' '}
                        <span className="font-semibold">{filteredSubmissions.length}</span>
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3 text-xs">
                    <div className="p-3 bg-slate-50 border border-slate-300 rounded-lg">
                      <p className="text-slate-600">Total Masukan</p>
                      <p className="text-lg font-bold font-mono text-slate-900 mt-0.5 tabular-nums">
                        {viewerStats.total}
                      </p>
                    </div>
                    <div className="p-3 bg-slate-50 border border-slate-300 rounded-lg">
                      <p className="text-slate-600">Rata-rata Skor Layanan</p>
                      <p className="text-lg font-bold font-mono text-[#1B365D] mt-0.5 tabular-nums">
                        {viewerStats.avgRating > 0 ? `${viewerStats.avgRating} / 5` : '—'}
                      </p>
                    </div>
                    <div className="p-3 bg-slate-50 border border-slate-300 rounded-lg">
                      <p className="text-slate-600">Kelas Terwakili</p>
                      <p className="text-lg font-bold font-mono text-slate-900 mt-0.5 tabular-nums">
                        {viewerStats.representedClasses} Kelas
                      </p>
                    </div>
                  </div>

                  <table className="w-full text-left border-collapse text-[11px]">
                    <thead>
                      <tr className="bg-[#1B365D] text-white font-semibold">
                        <th className="py-2 px-2 w-8 text-center border border-[#1B365D]">No.</th>
                        <th className="py-2 px-2.5 w-32 border border-[#1B365D]">
                          Orang Tua & Siswa
                        </th>
                        <th className="py-2 px-2 w-24 border border-[#1B365D]">
                          Semester & Bidang
                        </th>
                        <th className="py-2 px-2.5 border border-[#1B365D]">
                          Usulan Pengembangan
                        </th>
                        <th className="py-2 px-2.5 border border-[#1B365D]">
                          Masukan / Evaluasi
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredSubmissions.map((item, idx) => (
                        <tr key={item.id || idx}>
                          <td className="py-2 px-2 text-center font-mono border border-slate-300 tabular-nums align-top">
                            {idx + 1}
                          </td>
                          <td className="py-2 px-2.5 border border-slate-300 align-top">
                            <p className="font-semibold text-slate-900">{item.parentName}</p>
                            <p className="text-slate-600">
                              {item.studentName || '—'} ({item.classId || '—'})
                            </p>
                            <p className="font-mono text-[10px] text-slate-500 mt-0.5 tabular-nums">
                              Skor: {item.aspectRating}/5
                            </p>
                          </td>
                          <td className="py-2 px-2 border border-slate-300 align-top">
                            <p className="font-medium text-slate-800">{item.semesterKey}</p>
                            <p className="text-slate-600 mt-0.5">
                              {getLitbangCategoryLabel(item.category)}
                            </p>
                          </td>
                          <td className="py-2 px-2.5 border border-slate-300 text-slate-800 whitespace-pre-line align-top">
                            {item.suggestion}
                          </td>
                          <td className="py-2 px-2.5 border border-slate-300 text-slate-800 whitespace-pre-line align-top">
                            {item.feedback}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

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
                        {isSuperAdmin ? 'Superadmin Sistem,' : 'Kepala Sekolah,'}
                      </p>
                      <p className="font-semibold text-slate-900">({profile.fullName})</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Confirm Delete Dialog for Superadmin */}
        {deleteTarget && (
          <div className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4 no-print">
            <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
              <div className="flex items-start gap-3">
                <ShieldAlert className="w-6 h-6 text-red-700 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h3 className="text-base font-bold text-slate-900">Hapus Entri Litbang?</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Masukan Litbang dari <strong>{deleteTarget.parentName}</strong> ({deleteTarget.semesterLabel}) akan dihapus permanen.
                  </p>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setDeleteTarget(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleConfirmDelete}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-700 rounded-lg hover:bg-red-800 disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{deleting ? 'Menghapus...' : 'Hapus Permanen'}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // VIEW 2: ORANG TUA (ISI USULAN & MASUKAN — DIBATASI 1 KALI TIAP SEMESTER)
  return (
    <div className="space-y-6">
      {portalNavHeader}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
          <span>Usulan & Masukan Orang Tua</span>
          <span aria-hidden="true">·</span>
          <span className="font-semibold text-[#1B365D]">{currentSemester.label}</span>
          <span aria-hidden="true">·</span>
          <span>{currentSemester.periodMonthsLabel}</span>
        </div>
        <h2 className="text-lg font-bold text-slate-900">
          Usulan & Masukan Orang Tua kepada Sekolah
        </h2>
        <p className="text-xs text-slate-500">
          Sampaikan ide pengembangan, saran kurikulum, fasilitas, atau masukan layanan untuk kemajuan sekolah. Pengisian dibatasi <strong>1 (satu) kali setiap semester</strong>.
        </p>
      </div>

      {submitSuccess && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-medium text-emerald-800 flex items-center gap-2.5">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{submitSuccess}</span>
        </div>
      )}

      {currentSemesterSubmission ? (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex items-start gap-3 border-b border-slate-200 pb-4">
            <div className="p-2 bg-emerald-50 text-emerald-700 rounded-lg border border-emerald-200 shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Anda Sudah Mengisi Litbang pada {currentSemester.label}
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Pengisian Litbang dibatasi satu kali setiap semester. Anda dapat mengisi kembali pada semester berikutnya. Data di bawah ini telah diterima oleh Kepala Sekolah dan Superadmin.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs bg-slate-50 border border-slate-200 rounded-lg p-4">
            <div>
              <p className="text-slate-500">Bidang / Kategori</p>
              <p className="font-semibold text-slate-900 mt-0.5">
                {getLitbangCategoryLabel(currentSemesterSubmission.category)}
              </p>
            </div>
            <div>
              <p className="text-slate-500">Penilaian Layanan Sekolah</p>
              <p className="font-mono font-semibold text-[#1B365D] mt-0.5 tabular-nums">
                {currentSemesterSubmission.aspectRating} / 5 ({RATING_LABELS[currentSemesterSubmission.aspectRating] || 'Baik'})
              </p>
            </div>
            <div>
              <p className="text-slate-500">Waktu Pengiriman</p>
              <p className="font-mono text-slate-800 mt-0.5 tabular-nums">
                {currentSemesterSubmission.createdAt?.toDate
                  ? currentSemesterSubmission.createdAt.toDate().toLocaleString('id-ID')
                  : 'Baru saja'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="p-4 border border-slate-200 rounded-lg space-y-1.5">
              <p className="font-semibold text-slate-900">Usulan Pengembangan Sekolah</p>
              <p className="text-slate-700 leading-relaxed whitespace-pre-line">
                {currentSemesterSubmission.suggestion}
              </p>
            </div>
            <div className="p-4 border border-slate-200 rounded-lg space-y-1.5">
              <p className="font-semibold text-slate-900">Masukan / Evaluasi untuk Sekolah</p>
              <p className="text-slate-700 leading-relaxed whitespace-pre-line">
                {currentSemesterSubmission.feedback}
              </p>
            </div>
          </div>
        </div>
      ) : (
        <form
          onSubmit={handleOpenConfirmSubmit}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
        >
          <div className="border-b border-slate-200 pb-4">
            <h2 className="text-base font-bold text-slate-900">
              Formulir Usulan & Masukan — {currentSemester.label}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Pengisi: <span className="font-semibold text-slate-800">{profile.fullName}</span>
              {activeStudent ? (
                <>
                  {' · '}Siswa: <span className="font-semibold text-slate-800">{activeStudent.studentName}</span> (Kelas {activeStudent.classId})
                </>
              ) : null}
            </p>
          </div>

          {formError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
              {formError}
            </div>
          )}

          {students.length > 1 && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Terkait Murid
              </label>
              <select
                value={activeStudent?.id || ''}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                className="w-full px-3 py-2 text-xs font-medium border border-slate-300 rounded-lg bg-white"
              >
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.studentName} (Kelas {s.classId})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Bidang Usulan / Masukan
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as LitbangCategory)}
                className="w-full px-3 py-2.5 text-xs font-medium border border-slate-300 rounded-lg bg-white"
              >
                {LITBANG_CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Penilaian Layanan & Pembinaan Sekolah Semester Ini (1–5)
              </label>
              <div className="grid grid-cols-5 gap-1.5">
                {[1, 2, 3, 4, 5].map((score) => {
                  const active = aspectRating === score;
                  return (
                    <button
                      key={score}
                      type="button"
                      onClick={() => setAspectRating(score)}
                      className={`py-2 px-1 rounded-lg border text-center transition-colors ${
                        active
                          ? 'bg-[#1B365D] text-white border-[#1B365D]'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-center gap-0.5 text-xs font-bold font-mono tabular-nums">
                        <Star className="w-3 h-3" />
                        <span>{score}</span>
                      </div>
                      <p className={`text-[10px] mt-0.5 ${active ? 'text-slate-100' : 'text-slate-500'}`}>
                        {RATING_LABELS[score]}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-slate-700">
                Usulan / Ide Pengembangan untuk Sekolah <span className="text-red-600">*</span>
              </label>
              <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                {suggestion.length}/{VALIDATION_LIMITS.LITBANG_TEXT_MAX}
              </span>
            </div>
            <textarea
              rows={4}
              value={suggestion}
              maxLength={VALIDATION_LIMITS.LITBANG_TEXT_MAX}
              onChange={(e) => setSuggestion(e.target.value)}
              placeholder="Tuliskan usulan program, kegiatan, inovasi pembelajaran, atau perbaikan fasilitas yang diharapkan untuk kemajuan SD BOPKRI Gondolayu..."
              className="w-full px-3.5 py-2.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-[#1B365D]"
              required
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-slate-700">
                Masukan / Evaluasi Pelaksanaan Sekolah Semester Ini <span className="text-red-600">*</span>
              </label>
              <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                {feedback.length}/{VALIDATION_LIMITS.LITBANG_TEXT_MAX}
              </span>
            </div>
            <textarea
              rows={4}
              value={feedback}
              maxLength={VALIDATION_LIMITS.LITBANG_TEXT_MAX}
              onChange={(e) => setFeedback(e.target.value)}
              placeholder="Tuliskan masukan, apresiasi, maupun hal-hal yang perlu ditingkatkan oleh pihak sekolah..."
              className="w-full px-3.5 py-2.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-[#1B365D]"
              required
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-200">
            <p className="text-[11px] text-slate-500">
              Catatan: Setelah dikirim, isian untuk <strong>{currentSemester.label}</strong> terkunci dan tidak dapat dikirim ulang hingga semester berikutnya.
            </p>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#1B365D] rounded-lg hover:bg-[#142847] transition-colors whitespace-nowrap shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Kirim Usulan & Masukan</span>
            </button>
          </div>
        </form>
      )}

      {/* Previous Semesters History */}
      {submissions.filter((s) => s.semesterKey !== currentSemester.semesterKey).length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-sm font-bold text-slate-900">
              Riwayat Litbang Semester Sebelumnya
            </h2>
          </div>
          <div className="divide-y divide-slate-200">
            {submissions
              .filter((s) => s.semesterKey !== currentSemester.semesterKey)
              .map((item, idx) => (
                <div key={item.id || idx} className="p-5 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2 text-slate-500">
                    <span className="font-semibold text-slate-800">
                      {item.semesterLabel} · {getLitbangCategoryLabel(item.category)}
                    </span>
                    <span className="font-mono tabular-nums">Skor: {item.aspectRating}/5</span>
                  </div>
                  <p className="text-slate-700">
                    <strong>Usulan:</strong> {item.suggestion}
                  </p>
                  <p className="text-slate-700">
                    <strong>Masukan:</strong> {item.feedback}
                  </p>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Confirm Submission Modal */}
      {confirmSubmitOpen && (
        <div className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="space-y-1.5">
              <h3 className="text-base font-bold text-slate-900">
                Kirim Usulan & Masukan Litbang?
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Pengisian Litbang untuk <strong>{currentSemester.label}</strong> hanya dapat dilakukan <strong>satu kali</strong>. Pastikan usulan dan masukan Anda sudah sesuai sebelum dikirim ke Kepala Sekolah & Superadmin.
              </p>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmSubmitOpen(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Periksa Kembali
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmSubmit}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1B365D] rounded-lg hover:bg-[#142847] disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{submitting ? 'Mengirim...' : 'Ya, Kirim Sekarang'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
