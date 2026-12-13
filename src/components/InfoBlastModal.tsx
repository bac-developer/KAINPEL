import React, { useEffect } from 'react';
import { AlertTriangle, Bell, CheckCircle2, Info, Megaphone, X } from 'lucide-react';
import { Announcement, AnnouncementPriority, AnnouncementTargetRole } from '../types';

interface InfoBlastModalProps {
  isOpen: boolean;
  announcements: Announcement[];
  unreadKeys: Set<string>;
  userRole: AnnouncementTargetRole;
  onAcknowledgeAndClose: () => void;
}

export function getAnnouncementVersionKey(item: Announcement): string {
  const ts = item.updatedAt?.toMillis?.() || item.createdAt?.toMillis?.() || 0;
  return `${item.id || item.title}::${ts}`;
}

function getPriorityMeta(priority: AnnouncementPriority) {
  if (priority === 'urgent') {
    return {
      label: 'Mendesak',
      textClass: 'text-red-700',
      surfaceClass: 'bg-red-50/70 border-red-200',
      Icon: AlertTriangle,
    };
  }
  if (priority === 'important') {
    return {
      label: 'Penting',
      textClass: 'text-amber-700',
      surfaceClass: 'bg-amber-50/70 border-amber-200',
      Icon: Bell,
    };
  }
  return {
    label: 'Informasi Sekolah',
    textClass: 'text-[#1B365D]',
    surfaceClass: 'bg-slate-50 border-slate-200',
    Icon: Info,
  };
}

export const InfoBlastModal: React.FC<InfoBlastModalProps> = ({
  isOpen,
  announcements,
  unreadKeys,
  userRole,
  onAcknowledgeAndClose,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onAcknowledgeAndClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onAcknowledgeAndClose]);

  if (!isOpen || announcements.length === 0) return null;

  const roleLabel = userRole === 'orangtua' ? 'Orang Tua / Wali' : 'Guru Kelas';
  const unreadCount = announcements.filter((a) => unreadKeys.has(getAnnouncementVersionKey(a))).length;

  return (
    <div
      className="fixed inset-0 bg-slate-900/55 z-50 flex items-center justify-center p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="info-blast-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full max-h-[88vh] flex flex-col overflow-hidden shadow-xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4 bg-white">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-[#1B365D] text-white shrink-0 mt-0.5">
              <Megaphone className="w-4 h-4" />
            </div>
            <div>
              <h2 id="info-blast-modal-title" className="text-base font-bold text-slate-900">
                Pengumuman Resmi SD BOPKRI Gondolayu
              </h2>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-0.5">
                <span>Untuk {roleLabel}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{announcements.length} pengumuman aktif</span>
                {unreadCount > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-[#1B365D] tabular-nums">
                      {unreadCount} informasi baru
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onAcknowledgeAndClose}
            aria-label="Tutup pengumuman"
            className="p-2 text-slate-500 hover:text-slate-800 rounded-lg hover:bg-slate-100 transition-colors focus-visible:outline-2 focus-visible:outline-[#1B365D]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-4">
          {announcements.map((item) => {
            const meta = getPriorityMeta(item.priority);
            const PriorityIcon = meta.Icon;
            const isUnread = unreadKeys.has(getAnnouncementVersionKey(item));
            const targetText =
              item.targetRoles.length === 2
                ? 'Orang Tua & Guru'
                : item.targetRoles[0] === 'orangtua'
                ? 'Orang Tua / Wali'
                : 'Guru Kelas';
            const timeText = item.updatedAt?.toDate
              ? item.updatedAt.toDate().toLocaleString('id-ID', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : 'Baru saja';

            return (
              <article
                key={item.id || item.title}
                className={`border rounded-xl p-5 space-y-2.5 ${meta.surfaceClass}`}
              >
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className={`inline-flex items-center gap-1.5 font-semibold ${meta.textClass}`}>
                    <PriorityIcon className="w-3.5 h-3.5 shrink-0" />
                    <span>{meta.label}</span>
                  </span>
                  <span className="text-slate-400" aria-hidden="true">·</span>
                  <span className="text-slate-600">Sasaran: {targetText}</span>
                  <span className="text-slate-400" aria-hidden="true">·</span>
                  <span className="font-mono text-slate-500 tabular-nums">{timeText}</span>
                  {isUnread && (
                    <>
                      <span className="text-slate-400" aria-hidden="true">·</span>
                      <span className="font-semibold text-[#1B365D]">Baru</span>
                    </>
                  )}
                </div>

                <h3 className="text-base font-bold text-slate-900 leading-snug">
                  {item.title}
                </h3>

                <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                  {item.message}
                </p>

                <p className="text-xs text-slate-500 pt-1">
                  Dikirim oleh {item.senderName}
                </p>
              </article>
            );
          })}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-slate-500">
            Anda dapat membuka ulang pengumuman aktif kapan saja melalui menu <strong>Info Sekolah</strong> di bagian atas.
          </p>
          <button
            type="button"
            onClick={onAcknowledgeAndClose}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#1B365D] rounded-lg hover:bg-[#142847] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#1B365D]"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Saya Mengerti &amp; Tutup</span>
          </button>
        </div>
      </div>
    </div>
  );
};
