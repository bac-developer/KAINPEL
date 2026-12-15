import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  BarChart3,
  CheckCircle2,
  FileSpreadsheet,
  Lock,
  Plus,
  Printer,
  Send,
  ShieldAlert,
  Trash2,
  Unlock,
  Vote,
  X,
} from 'lucide-react';
import { SCHOOL_CONTACT_LINE } from '../constants/rubricDefaults';
import {
  castLitbangPollVote,
  superAdminCreateLitbangPoll,
  superAdminDeleteLitbangPoll,
  superAdminToggleLitbangPollActive,
} from '../services/firestoreService';
import { LitbangPoll, LitbangPollVote, UserProfile, VALIDATION_LIMITS } from '../types';

const POLL_COLORS = [
  '#1B365D',
  '#2563EB',
  '#0D9488',
  '#D97706',
  '#7C3AED',
  '#DB2777',
  '#059669',
  '#475569',
];

interface PollDonutDiagramProps {
  options: string[];
  voteCounts: number[];
  totalVotes: number;
}

const PollDonutDiagram: React.FC<PollDonutDiagramProps> = ({
  options,
  voteCounts,
  totalVotes,
}) => {
  const radius = 54;
  const circumference = 2 * Math.PI * radius;

  const segments = useMemo(() => {
    if (totalVotes <= 0) return [];
    let offset = 0;
    return options.map((label, idx) => {
      const count = Number(voteCounts[idx]) || 0;
      const fraction = count / totalVotes;
      const length = fraction * circumference;
      const seg = {
        idx,
        label,
        count,
        pct: Math.round(fraction * 1000) / 10,
        color: POLL_COLORS[idx % POLL_COLORS.length],
        length,
        offset,
      };
      offset += length;
      return seg;
    });
  }, [options, voteCounts, totalVotes, circumference]);

  return (
    <div className="flex flex-col sm:flex-row items-center gap-5">
      <div className="relative w-40 h-40 shrink-0">
        <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90" role="img" aria-label="Diagram lingkaran hasil polling">
          <circle
            cx="70"
            cy="70"
            r={radius}
            fill="none"
            stroke="#E2E8F0"
            strokeWidth="20"
          />
          {segments.map((seg) =>
            seg.count > 0 ? (
              <circle
                key={seg.idx}
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                stroke={seg.color}
                strokeWidth="20"
                strokeDasharray={`${seg.length} ${circumference}`}
                strokeDashoffset={-seg.offset}
                className="transition-all duration-300"
              />
            ) : null
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
          <span className="text-xl font-bold font-mono text-slate-900 tabular-nums">
            {totalVotes}
          </span>
          <span className="text-[11px] font-medium text-slate-500">Total Suara</span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-2">
        {options.map((label, idx) => {
          const count = Number(voteCounts[idx]) || 0;
          const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 1000) / 10 : 0;
          const color = POLL_COLORS[idx % POLL_COLORS.length];
          return (
            <div key={idx} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: color }}
                    aria-hidden="true"
                  />
                  <span className="font-medium text-slate-800 truncate">{label}</span>
                </div>
                <span className="font-mono font-semibold text-slate-900 tabular-nums shrink-0">
                  {count} ({pct}%)
                </span>
              </div>
              <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${pct}%`,
                    backgroundColor: color,
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface LitbangPollingSectionProps {
  profile: UserProfile;
  isSuperAdmin: boolean;
  polls: LitbangPoll[];
  myVotes: LitbangPollVote[];
  compact?: boolean;
  onOpenFullLitbang?: () => void;
}

export const LitbangPollingSection: React.FC<LitbangPollingSectionProps> = ({
  profile,
  isSuperAdmin,
  polls,
  myVotes,
  compact = false,
  onOpenFullLitbang,
}) => {
  // Superadmin create poll form state
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [options, setOptions] = useState<string[]>(['', '']);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [createSuccess, setCreateSuccess] = useState('');

  // Parent voting state
  const [selectedChoices, setSelectedChoices] = useState<Record<string, number>>({});
  const [votingPollId, setVotingPollId] = useState<string | null>(null);
  const [voteError, setVoteError] = useState<Record<string, string>>({});

  // Superadmin delete confirmation state
  const [deletePollTarget, setDeletePollTarget] = useState<LitbangPoll | null>(null);
  const [deletingPoll, setDeletingPoll] = useState(false);
  const [showPrintModal, setShowPrintModal] = useState(false);

  const isParent = profile.role === 'orangtua' && profile.status === 'verified';
  const canExport = isSuperAdmin || profile.role === 'kepala_sekolah';

  const myVoteByPollId = useMemo(() => {
    const map = new Map<string, LitbangPollVote>();
    for (const v of myVotes) {
      map.set(v.pollId, v);
    }
    return map;
  }, [myVotes]);

  const displayedPolls = useMemo(() => {
    if (compact) {
      const activeOnly = polls.filter((p) => p.active);
      return activeOnly.length > 0 ? activeOnly.slice(0, 3) : polls.slice(0, 1);
    }
    return polls;
  }, [polls, compact]);

  const handleAddOption = () => {
    if (options.length >= 8) return;
    setOptions((prev) => [...prev, '']);
  };

  const handleRemoveOption = (idx: number) => {
    if (options.length <= 2) return;
    setOptions((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleChangeOption = (idx: number, val: string) => {
    setOptions((prev) => prev.map((item, i) => (i === idx ? val : item)));
  };

  const handleCreatePoll = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError('');
    setCreateSuccess('');
    const cleaned = options.map((o) => o.trim()).filter(Boolean);
    if (title.trim().length < 3) {
      setCreateError('Judul/pertanyaan polling minimal 3 karakter.');
      return;
    }
    if (cleaned.length < 2) {
      setCreateError('Isi minimal 2 pilihan jawaban polling.');
      return;
    }
    setCreating(true);
    try {
      await superAdminCreateLitbangPoll({
        adminProfile: profile,
        title,
        description,
        options: cleaned,
      });
      setTitle('');
      setDescription('');
      setOptions(['', '']);
      setCreateSuccess('Polling berhasil diterbitkan dan langsung muncul di seluruh pengguna.');
    } catch (err: unknown) {
      setCreateError(err instanceof Error ? err.message : String(err));
    } finally {
      setCreating(false);
    }
  };

  const handleCastVote = async (pollId: string) => {
    const choiceIdx = selectedChoices[pollId];
    if (choiceIdx === undefined) {
      setVoteError((prev) => ({ ...prev, [pollId]: 'Pilih salah satu opsi terlebih dahulu.' }));
      return;
    }
    setVoteError((prev) => ({ ...prev, [pollId]: '' }));
    setVotingPollId(pollId);
    try {
      await castLitbangPollVote({
        profile,
        pollId,
        optionIndex: choiceIdx,
      });
    } catch (err: unknown) {
      setVoteError((prev) => ({
        ...prev,
        [pollId]: err instanceof Error ? err.message : String(err),
      }));
    } finally {
      setVotingPollId(null);
    }
  };

  const handleToggleActive = async (poll: LitbangPoll) => {
    await superAdminToggleLitbangPollActive({
      adminProfile: profile,
      poll,
      active: !poll.active,
    });
  };

  const handleConfirmDeletePoll = async () => {
    if (!deletePollTarget) return;
    setDeletingPoll(true);
    try {
      await superAdminDeleteLitbangPoll({
        adminProfile: profile,
        poll: deletePollTarget,
      });
      setDeletePollTarget(null);
    } finally {
      setDeletingPoll(false);
    }
  };

  const handleDownloadPollsExcel = () => {
    const rows: Array<Record<string, string | number>> = [];
    polls.forEach((poll, pIdx) => {
      poll.options.forEach((opt, oIdx) => {
        const count = Number(poll.voteCounts?.[oIdx]) || 0;
        const pct =
          poll.totalVotes > 0 ? Math.round((count / poll.totalVotes) * 1000) / 10 : 0;
        rows.push({
          'No. Polling': pIdx + 1,
          'Pertanyaan Polling': poll.title,
          Status: poll.active ? 'Aktif' : 'Ditutup',
          'Pilihan Jawaban': opt,
          'Jumlah Suara': count,
          'Persentase (%)': pct,
          'Total Partisipan': poll.totalVotes,
        });
      });
    });

    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [
      { wch: 12 },
      { wch: 42 },
      { wch: 10 },
      { wch: 32 },
      { wch: 14 },
      { wch: 14 },
      { wch: 16 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Hasil Polling Litbang');
    XLSX.writeFile(wb, `Hasil_Polling_Litbang_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  if (compact && displayedPolls.length === 0) {
    return null;
  }

  return (
    <div className="space-y-6">
      {/* Compact Header Banner when embedded on Dashboard */}
      {compact ? (
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-[#1B365D]/10 text-[#1B365D] rounded-lg shrink-0">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Polling Litbang Sekolah
              </h2>
              <p className="text-xs text-slate-500">
                {isParent
                  ? 'Berikan suara Anda pada polling aktif dan pantau diagram hasilnya secara langsung.'
                  : 'Hasil diagram polling orang tua terkini di SD BOPKRI Gondolayu.'}
              </p>
            </div>
          </div>
          {onOpenFullLitbang && (
            <button
              type="button"
              onClick={onOpenFullLitbang}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1B365D] border border-[#1B365D] rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap self-start sm:self-auto"
            >
              <Vote className="w-3.5 h-3.5" />
              <span>Buka Halaman Litbang</span>
            </button>
          )}
        </div>
      ) : (
        /* Full Polling Sub-Tab Header */
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span>Sub-Fitur Litbang</span>
              <span aria-hidden="true">·</span>
              <span>Hasil Diagram Langsung untuk Seluruh Pengguna</span>
            </div>
            <h2 className="text-lg font-bold text-slate-900 mt-0.5">
              Polling Sekolah & Visualisasi Diagram Hasil
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isSuperAdmin
                ? 'Buat polling untuk orang tua. Setelah diterbitkan, polling otomatis tampil dan diagram hasilnya terlihat oleh seluruh pengguna.'
                : isParent
                ? 'Pilih jawaban pada polling aktif yang diterbitkan sekolah. Diagram hasil langsung diperbarui dan tampil untuk semua pengguna.'
                : 'Pantau hasil polling orang tua dalam bentuk grafik batang dan diagram lingkaran secara langsung.'}
            </p>
          </div>

          {canExport && polls.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleDownloadPollsExcel}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1B365D] bg-white border border-[#1B365D] rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Download Excel</span>
              </button>
              <button
                type="button"
                onClick={() => setShowPrintModal(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1B365D] rounded-lg hover:bg-[#142847] whitespace-nowrap"
              >
                <Printer className="w-4 h-4" />
                <span>Cetak / PDF Grafik</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Superadmin Create Poll Form (only in full Litbang -> Polling tab) */}
      {!compact && isSuperAdmin && (
        <form
          onSubmit={handleCreatePoll}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 no-print"
        >
          <div className="border-b border-slate-200 pb-3">
            <h3 className="text-base font-bold text-slate-900">
              Buat Polling Baru untuk Orang Tua
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Polling yang diterbitkan otomatis muncul di akun seluruh orang tua untuk dipilih dan diagram hasilnya tampil di semua user.
            </p>
          </div>

          {createError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
              {createError}
            </div>
          )}
          {createSuccess && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{createSuccess}</span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Pertanyaan / Judul Polling <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  value={title}
                  maxLength={VALIDATION_LIMITS.POLL_TITLE_MAX}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Contoh: Jadwal Kegiatan Parenting Semester Genap"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-[#1B365D]"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Keterangan Singkat (Opsional)
                </label>
                <textarea
                  rows={3}
                  value={description}
                  maxLength={VALIDATION_LIMITS.POLL_DESC_MAX}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Penjelasan singkat tujuan polling bagi orang tua..."
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-[#1B365D]"
                />
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-700">
                  Pilihan Jawaban ({options.length}/8)
                </label>
                {options.length < 8 && (
                  <button
                    type="button"
                    onClick={handleAddOption}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#1B365D] hover:underline"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah Pilihan</span>
                  </button>
                )}
              </div>
              <div className="space-y-2">
                {options.map((opt, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <span className="w-6 text-center text-xs font-mono text-slate-500 tabular-nums">
                      {idx + 1}.
                    </span>
                    <input
                      type="text"
                      value={opt}
                      maxLength={VALIDATION_LIMITS.POLL_OPTION_MAX}
                      onChange={(e) => handleChangeOption(idx, e.target.value)}
                      placeholder={`Pilihan ${idx + 1}`}
                      className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-[#1B365D]"
                      required
                    />
                    {options.length > 2 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveOption(idx)}
                        aria-label={`Hapus pilihan ${idx + 1}`}
                        className="p-2 text-slate-400 hover:text-red-700 rounded-lg hover:bg-red-50"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t border-slate-200">
            <button
              type="submit"
              disabled={creating}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#1B365D] rounded-lg hover:bg-[#142847] transition-colors disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{creating ? 'Menerbitkan...' : 'Terbitkan Polling Sekarang'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Polls List & Live Charts */}
      {displayedPolls.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2 no-print">
          <BarChart3 className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm font-semibold text-slate-700">Belum Ada Polling Litbang</p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {isSuperAdmin
              ? 'Gunakan formulir di atas untuk menerbitkan polling pertama bagi orang tua murid.'
              : 'Superadmin belum menerbitkan polling saat ini. Polling baru akan otomatis muncul di sini.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 no-print">
          {displayedPolls.map((poll) => {
            const myVote = myVoteByPollId.get(poll.id);
            const selectedIdx = selectedChoices[poll.id];
            const canParentVoteNow = isParent && poll.active && !myVote;
            const createdStr = poll.createdAt?.toDate
              ? poll.createdAt.toDate().toLocaleDateString('id-ID', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })
              : 'Baru saja';

            return (
              <div
                key={poll.id}
                className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
              >
                {/* Poll Header */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-slate-200 pb-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`inline-flex items-center gap-1 font-semibold ${
                          poll.active ? 'text-emerald-700' : 'text-slate-500'
                        }`}
                      >
                        {poll.active ? (
                          <Unlock className="w-3.5 h-3.5" />
                        ) : (
                          <Lock className="w-3.5 h-3.5" />
                        )}
                        <span>{poll.active ? 'Polling Aktif' : 'Polling Ditutup'}</span>
                      </span>
                      <span className="text-slate-400" aria-hidden="true">·</span>
                      <span className="font-mono text-slate-600 tabular-nums">
                        {poll.totalVotes} Suara Masuk
                      </span>
                      <span className="text-slate-400" aria-hidden="true">·</span>
                      <span className="text-slate-500">{createdStr}</span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900">{poll.title}</h3>
                    {poll.description && (
                      <p className="text-xs text-slate-600 leading-relaxed">{poll.description}</p>
                    )}
                  </div>

                  {!compact && isSuperAdmin && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleActive(poll)}
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                      >
                        {poll.active ? 'Tutup Polling' : 'Buka Kembali'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletePollTarget(poll)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-red-700 border border-red-300 rounded-lg hover:bg-red-50 whitespace-nowrap"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Hapus</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Body: Voting Panel (for Parents) + Live Diagram (for ALL Users) */}
                <div
                  className={`grid grid-cols-1 ${
                    isParent ? 'lg:grid-cols-12 gap-6 items-start' : ''
                  }`}
                >
                  {isParent && (
                    <div className="lg:col-span-5 space-y-3 bg-slate-50 border border-slate-200 rounded-xl p-4">
                      {myVote ? (
                        <div className="space-y-2">
                          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                            <span>Anda Sudah Memilih pada Polling Ini</span>
                          </div>
                          <p className="text-xs text-slate-700 bg-white border border-slate-200 rounded-lg p-3">
                            Pilihan Anda: <strong className="text-[#1B365D]">{myVote.optionLabel}</strong>
                          </p>
                        </div>
                      ) : !poll.active ? (
                        <div className="flex items-center gap-2 text-xs text-slate-600">
                          <Lock className="w-4 h-4 shrink-0" />
                          <span>Polling telah ditutup oleh Superadmin.</span>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <p className="text-xs font-semibold text-slate-900">
                            Pilih Jawaban Anda (1 suara per orang tua):
                          </p>
                          {voteError[poll.id] && (
                            <div className="p-2.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
                              {voteError[poll.id]}
                            </div>
                          )}
                          <div className="space-y-2">
                            {poll.options.map((opt, idx) => {
                              const isChosen = selectedIdx === idx;
                              return (
                                <button
                                  key={idx}
                                  type="button"
                                  disabled={!canParentVoteNow || votingPollId === poll.id}
                                  onClick={() =>
                                    setSelectedChoices((prev) => ({ ...prev, [poll.id]: idx }))
                                  }
                                  className={`w-full text-left px-3.5 py-2.5 text-xs rounded-lg border transition-colors flex items-center justify-between gap-2 ${
                                    isChosen
                                      ? 'bg-[#1B365D] text-white border-[#1B365D] font-semibold'
                                      : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-100'
                                  }`}
                                >
                                  <span>{opt}</span>
                                  <span
                                    className={`w-4 h-4 rounded-full border shrink-0 flex items-center justify-center ${
                                      isChosen ? 'border-white bg-white' : 'border-slate-400'
                                    }`}
                                  >
                                    {isChosen && (
                                      <span className="w-2 h-2 rounded-full bg-[#1B365D]" />
                                    )}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                          <button
                            type="button"
                            disabled={selectedIdx === undefined || votingPollId === poll.id}
                            onClick={() => handleCastVote(poll.id)}
                            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#1B365D] rounded-lg hover:bg-[#142847] transition-colors disabled:opacity-50"
                          >
                            <Vote className="w-3.5 h-3.5" />
                            <span>
                              {votingPollId === poll.id ? 'Menyimpan Pilihan...' : 'Kirim Pilihan Saya'}
                            </span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Live Diagram & Bar Chart (Visible to ALL Users) */}
                  <div className={isParent ? 'lg:col-span-7' : ''}>
                    <div className="p-4 border border-slate-200 rounded-xl bg-white space-y-3">
                      <p className="text-xs font-semibold text-slate-700">
                        Diagram & Grafik Hasil Polling
                      </p>
                      <PollDonutDiagram
                        options={poll.options}
                        voteCounts={poll.voteCounts || []}
                        totalVotes={poll.totalVotes || 0}
                      />
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Printable Poll Results Modal */}
      {showPrintModal && (
        <div className="print-modal-root fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-4xl w-full p-6 lg:p-8 space-y-6 max-h-[92vh] flex flex-col shadow-2xl print-scroll-reset print:shadow-none print:border-none print:p-0 print:max-w-none print:rounded-none">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4 no-print shrink-0">
              <h2 className="text-base font-bold text-slate-900">
                Pratinjau Cetak & PDF — Hasil Polling Litbang
              </h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1B365D] rounded-xl hover:bg-[#142847]"
                >
                  <Printer className="w-4 h-4" />
                  <span>Cetak / Simpan PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowPrintModal(false)}
                  aria-label="Tutup pratinjau cetak polling"
                  className="p-2 text-slate-500 hover:text-slate-800 rounded-xl hover:bg-slate-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto bg-slate-100 p-4 sm:p-6 rounded-xl border border-slate-200 print-scroll-reset print:p-0 print:bg-white print:border-none">
              <div className="bg-white max-w-3xl mx-auto p-6 sm:p-8 rounded-xl border border-slate-200 print:border-none print:p-0 space-y-6">
                <div className="text-center border-b-2 border-slate-900 pb-4 space-y-1">
                  <p className="text-[11px] font-bold tracking-widest text-slate-600 uppercase">
                    YAYASAN PERGURUAN TINGGI KRISTEN GADJAH MADA
                  </p>
                  <h1 className="text-xl font-bold text-[#1B365D]">
                    SD BOPKRI GONDOLAYU YOGYAKARTA
                  </h1>
                  <p className="text-xs text-slate-600">{SCHOOL_CONTACT_LINE}</p>
                  <h2 className="text-sm font-bold uppercase tracking-wide text-slate-900 pt-2">
                    LAPORAN HASIL POLLING LITBANG ORANG TUA
                  </h2>
                </div>

                <div className="space-y-6">
                  {polls.map((poll, pIdx) => (
                    <div
                      key={poll.id}
                      className="p-4 border border-slate-300 rounded-lg space-y-4 break-inside-avoid"
                    >
                      <div>
                        <p className="text-xs font-bold text-slate-900">
                          {pIdx + 1}. {poll.title}
                        </p>
                        <p className="text-[11px] text-slate-600 mt-0.5">
                          Status: {poll.active ? 'Aktif' : 'Ditutup'} · Total Suara:{' '}
                          {poll.totalVotes}
                        </p>
                      </div>
                      <PollDonutDiagram
                        options={poll.options}
                        voteCounts={poll.voteCounts || []}
                        totalVotes={poll.totalVotes || 0}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete Poll Modal */}
      {deletePollTarget && (
        <div className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4 no-print">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-6 h-6 text-red-700 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900">Hapus Polling Litbang?</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Polling <strong>{deletePollTarget.title}</strong> beserta seluruh catatan suaranya akan dihapus permanen.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                disabled={deletingPoll}
                onClick={() => setDeletePollTarget(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deletingPoll}
                onClick={handleConfirmDeletePoll}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-700 rounded-lg hover:bg-red-800 disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{deletingPoll ? 'Menghapus...' : 'Hapus Permanen'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
