import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Lock, Save, User, X } from 'lucide-react';
import { updateOwnProfile } from '../services/firestoreService';
import { Student, UserProfile, VALIDATION_LIMITS } from '../types';

interface EditProfileModalProps {
  isOpen: boolean;
  profile: UserProfile;
  linkedStudents?: Student[];
  onClose: () => void;
}

const RELATIONSHIP_OPTIONS = ['Orang Tua/Wali', 'Ibu', 'Ayah', 'Wali'];

function getRoleLabel(profile: UserProfile): string {
  const effectiveRole = profile.role === 'pending' ? profile.requestedRole : profile.role;
  if (effectiveRole === 'admin') return 'Admin Sekolah';
  if (effectiveRole === 'kepala_sekolah') return 'Kepala Sekolah';
  if (effectiveRole === 'guru') return 'Guru Kelas';
  return 'Orang Tua / Wali';
}

export const EditProfileModal: React.FC<EditProfileModalProps> = ({
  isOpen,
  profile,
  linkedStudents = [],
  onClose,
}) => {
  const [fullName, setFullName] = useState(profile.fullName || '');
  const [relationship, setRelationship] = useState(profile.relationship || 'Orang Tua/Wali');
  const [nipOrId, setNipOrId] = useState(profile.nipOrId || '');
  const [phone, setPhone] = useState(profile.phone || '');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setFullName(profile.fullName || '');
    setRelationship(profile.relationship || 'Orang Tua/Wali');
    setNipOrId(profile.nipOrId || '');
    setPhone(profile.phone || '');
    setErrorMsg('');
    setSuccessMsg('');
  }, [isOpen, profile]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, saving, onClose]);

  if (!isOpen) return null;

  const isParent =
    profile.role === 'orangtua' ||
    (profile.role === 'pending' && profile.requestedRole === 'orangtua');
  const isStaff =
    profile.role === 'guru' ||
    profile.role === 'kepala_sekolah' ||
    profile.role === 'admin' ||
    (profile.role === 'pending' && profile.requestedRole === 'guru');

  const roleLabel = getRoleLabel(profile);
  const classSummary =
    profile.assignedClasses.length > 0
      ? profile.assignedClasses.map((c) => `Kelas ${c}`).join(', ')
      : profile.requestedClass
      ? `Kelas ${profile.requestedClass}`
      : 'Semua Kelas / Manajemen Sekolah';

  const relationshipSelectValue = RELATIONSHIP_OPTIONS.includes(relationship)
    ? relationship
    : '__custom__';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const cleanName = fullName.trim();
    if (cleanName.length < 2) {
      setErrorMsg('Nama lengkap minimal 2 karakter.');
      return;
    }

    setSaving(true);
    try {
      await updateOwnProfile({
        profile,
        fullName: cleanName,
        relationship: isParent ? relationship.trim() || 'Orang Tua/Wali' : profile.relationship,
        nipOrId: isStaff ? nipOrId.trim() : profile.nipOrId,
        phone: phone.trim(),
      });
      setSuccessMsg('Profil Anda berhasil diperbarui.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal menyimpan perubahan profil. Silakan coba lagi.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-slate-900/55 z-50 flex items-center justify-center p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-profile-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-start justify-between gap-4 bg-white">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-[#1B365D] text-white shrink-0 mt-0.5">
              <User className="w-4 h-4" />
            </div>
            <div>
              <h2 id="edit-profile-modal-title" className="text-base font-bold text-slate-900">
                Edit Profil Akun
              </h2>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-0.5">
                <span>{roleLabel}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {profile.status === 'verified' ? 'Akun Terverifikasi' : 'Menunggu Verifikasi'}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Tutup modal edit profil"
            className="p-2 text-slate-500 hover:text-slate-800 rounded-lg hover:bg-slate-100 transition-colors disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#1B365D]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-5">
          {/* Read-only Identity Summary */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5 text-xs">
            <div className="flex items-center gap-1.5 text-slate-600 font-semibold">
              <Lock className="w-3.5 h-3.5 text-slate-400" />
              <span>Informasi Akun Tetap</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div>
                <div className="text-slate-500">Email Google</div>
                <div className="font-mono text-slate-900 mt-0.5 break-all">{profile.email}</div>
              </div>
              <div>
                <div className="text-slate-500">Peran &amp; Penugasan</div>
                <div className="font-medium text-slate-900 mt-0.5">
                  {roleLabel} · {classSummary}
                </div>
              </div>
            </div>

            {isParent && (linkedStudents.length > 0 || profile.requestedStudentName) && (
              <div className="pt-2 border-t border-slate-200">
                <span className="text-slate-500">Siswa Terhubung: </span>
                <span className="font-semibold text-slate-900">
                  {linkedStudents.length > 0
                    ? linkedStudents.map((s) => `${s.studentName} (Kelas ${s.classId})`).join(', ')
                    : profile.requestedStudentName}
                </span>
              </div>
            )}
          </div>

          {/* Editable Fields */}
          <div className="space-y-4">
            <div>
              <label
                htmlFor="edit-profile-full-name"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Nama Lengkap <span className="text-red-600">*</span>
              </label>
              <input
                id="edit-profile-full-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                maxLength={VALIDATION_LIMITS.NAME_MAX}
                placeholder="Masukkan nama lengkap Anda"
                required
                className="w-full h-10 px-3.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B365D]/20 focus:border-[#1B365D]"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                {profile.role === 'guru'
                  ? 'Perubahan nama juga akan otomatis diperbarui pada daftar wali kelas dan laporan.'
                  : profile.role === 'orangtua'
                  ? 'Perubahan nama akan otomatis diperbarui pada profil siswa yang terhubung.'
                  : 'Nama ini ditampilkan pada kepala halaman dan catatan aktivitas.'}
              </p>
            </div>

            {isParent ? (
              <div>
                <label
                  htmlFor="edit-profile-relationship"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Hubungan Keluarga dengan Siswa
                </label>
                <select
                  id="edit-profile-relationship"
                  value={relationshipSelectValue}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '__custom__') {
                      setRelationship('');
                    } else {
                      setRelationship(val);
                    }
                  }}
                  className="w-full h-10 px-3.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B365D]/20 focus:border-[#1B365D]"
                >
                  <option value="Orang Tua/Wali">Orang Tua / Wali</option>
                  <option value="Ibu">Ibu</option>
                  <option value="Ayah">Ayah</option>
                  <option value="Wali">Wali Murid</option>
                  <option value="__custom__">Lainnya (ketik manual)</option>
                </select>
                {relationshipSelectValue === '__custom__' && (
                  <input
                    type="text"
                    value={relationship}
                    onChange={(e) => setRelationship(e.target.value)}
                    maxLength={VALIDATION_LIMITS.RELATIONSHIP_MAX}
                    placeholder="Contoh: Kakek / Nenek / Kakak Wali"
                    className="mt-2 w-full h-10 px-3.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B365D]/20 focus:border-[#1B365D]"
                  />
                )}
              </div>
            ) : (
              <div>
                <label
                  htmlFor="edit-profile-nip"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  {profile.role === 'admin'
                    ? 'ID / Jabatan Admin Sekolah'
                    : profile.role === 'kepala_sekolah'
                    ? 'NIP / NUPTK Kepala Sekolah'
                    : 'NIP / NUPTK / Kode Guru'}
                </label>
                <input
                  id="edit-profile-nip"
                  type="text"
                  value={nipOrId}
                  onChange={(e) => setNipOrId(e.target.value)}
                  maxLength={VALIDATION_LIMITS.NIP_MAX}
                  placeholder={
                    profile.role === 'admin'
                      ? 'Contoh: ADMIN / Operator Sekolah'
                      : 'Contoh: 198501012010011001'
                  }
                  className="w-full h-10 px-3.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B365D]/20 focus:border-[#1B365D]"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="edit-profile-phone"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                Nomor HP / WhatsApp (opsional)
              </label>
              <input
                id="edit-profile-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                maxLength={VALIDATION_LIMITS.PHONE_MAX}
                placeholder="Contoh: 081234567890"
                className="w-full h-10 px-3.5 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B365D]/20 focus:border-[#1B365D]"
              />
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div
              role="status"
              className="flex items-start gap-2.5 p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Footer Actions */}
          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="h-10 px-4 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors disabled:opacity-50 whitespace-nowrap"
            >
              Tutup
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 h-10 px-5 text-xs font-semibold text-white bg-[#1B365D] rounded-lg hover:bg-[#142847] transition-colors disabled:opacity-50 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#1B365D]"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
