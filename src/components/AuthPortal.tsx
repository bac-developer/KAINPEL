import React, { useEffect, useState } from 'react';
import { User as FirebaseUser } from 'firebase/auth';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  GraduationCap,
  LogIn,
  LogOut,
  MailCheck,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  UserCog,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import { EditProfileModal } from './EditProfileModal';
import { ManualBook } from './ManualBook';
import {
  BOOTSTRAPPED_PRINCIPAL_EMAIL,
  DEFAULT_CLASSES,
  isBootstrappedAdminEmail,
  SCHOOL_CONTACT_LINE,
} from '../constants/rubricDefaults';
import {
  normalizeStudentNameForClaim,
  registerUserProfile,
  subscribeClassRoster,
} from '../services/firestoreService';
import { ClassRoom, ClassRoster, UserProfile } from '../types';
import bogotaLogo from '../assets/images/logo_bogota.png';

interface AuthPortalProps {
  firebaseUser: FirebaseUser | null;
  userProfile: UserProfile | null;
  classes: ClassRoom[];
  authLoading: boolean;
  authError: string;
  onGoogleLogin: () => Promise<FirebaseUser | null>;
  onSendVerificationEmail: () => Promise<void>;
  onReloadVerification: () => Promise<boolean>;
  onLogout: () => Promise<void>;
}

type LandingRoleOption = 'orangtua' | 'guru' | 'kepala_sekolah' | 'admin';

const LANDING_ROLES: {
  id: LandingRoleOption;
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: 'orangtua',
    title: 'Orang Tua / Wali',
    subtitle: 'Isi ceklis harian di rumah & refleksi mingguan',
    icon: Users,
  },
  {
    id: 'guru',
    title: 'Guru Kelas',
    subtitle: 'Nilai observasi sekolah & unduh laporan PDF',
    icon: GraduationCap,
  },
  {
    id: 'kepala_sekolah',
    title: 'Kepala Sekolah',
    subtitle: 'Pantau rekap karakter seluruh kelas & siswa',
    icon: UserCheck,
  },
  {
    id: 'admin',
    title: 'Admin Sekolah',
    subtitle: 'Verifikasi guru, kelola siswa & audit rubrik',
    icon: ShieldCheck,
  },
];

export const AuthPortal: React.FC<AuthPortalProps> = ({
  firebaseUser,
  userProfile,
  classes,
  authLoading,
  authError,
  onGoogleLogin,
  onSendVerificationEmail,
  onReloadVerification,
  onLogout,
}) => {
  const [intendedRole, setIntendedRole] = useState<LandingRoleOption>('orangtua');
  const [verifyNotice, setVerifyNotice] = useState('');
  const [verifyError, setVerifyError] = useState('');
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [requestedRole, setRequestedRole] = useState<'orangtua' | 'guru'>('orangtua');
  const [fullName, setFullName] = useState(firebaseUser?.displayName || '');
  const [requestedClass, setRequestedClass] = useState('1.1');
  const [requestedStudentId, setRequestedStudentId] = useState('');
  const [requestedStudentName, setRequestedStudentName] = useState('');
  const [manualStudentMode, setManualStudentMode] = useState(false);
  const [classRoster, setClassRoster] = useState<ClassRoster | null>(null);
  const [rosterLoading, setRosterLoading] = useState(false);
  const [relationship, setRelationship] = useState('Orang Tua/Wali');
  const [nipOrId, setNipOrId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [logoFailed, setLogoFailed] = useState(false);
  const [showManualBook, setShowManualBook] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);

  useEffect(() => {
    if (firebaseUser?.displayName && !fullName) {
      setFullName(firebaseUser.displayName);
    }
  }, [firebaseUser, fullName]);

  useEffect(() => {
    if (userProfile && userProfile.status === 'rejected') {
      setRequestedRole(userProfile.requestedRole === 'guru' ? 'guru' : 'orangtua');
      if (userProfile.requestedClass) setRequestedClass(userProfile.requestedClass);
      if (userProfile.requestedStudentId) setRequestedStudentId(userProfile.requestedStudentId);
      if (userProfile.requestedStudentName) setRequestedStudentName(userProfile.requestedStudentName);
      if (userProfile.relationship) setRelationship(userProfile.relationship);
    }
  }, [userProfile]);

  useEffect(() => {
    if (
      !firebaseUser ||
      !firebaseUser.emailVerified ||
      requestedRole !== 'orangtua' ||
      !requestedClass
    ) {
      setClassRoster(null);
      setRosterLoading(false);
      return;
    }
    setRosterLoading(true);
    const unsub = subscribeClassRoster(
      requestedClass,
      (roster) => {
        setClassRoster(roster);
        setRosterLoading(false);
      },
      () => {
        setClassRoster(null);
        setRosterLoading(false);
      }
    );
    return () => unsub();
  }, [firebaseUser, requestedRole, requestedClass]);

  const classOptions = classes.length > 0 ? classes : DEFAULT_CLASSES;
  const rosterStudents = classRoster?.students || [];
  const hasRosterEntries = rosterStudents.length > 0;
  const selectedRosterStudent = requestedStudentId
    ? rosterStudents.find((s) => s.id === requestedStudentId)
    : undefined;
  const typedMatchedRosterStudent =
    !selectedRosterStudent && requestedStudentName.trim()
      ? rosterStudents.find(
          (s) =>
            normalizeStudentNameForClaim(s.studentName) ===
            normalizeStudentNameForClaim(requestedStudentName)
        )
      : undefined;
  const matchedTakenRosterStudent =
    (selectedRosterStudent?.linked ? selectedRosterStudent : undefined) ||
    (typedMatchedRosterStudent?.linked ? typedMatchedRosterStudent : undefined);

  const handleSelectLandingRole = (roleId: LandingRoleOption) => {
    setIntendedRole(roleId);
    if (roleId === 'orangtua' || roleId === 'guru') {
      setRequestedRole(roleId);
    }
    setFormError('');
  };

  const handleClassChange = (newClassId: string) => {
    setRequestedClass(newClassId);
    setRequestedStudentId('');
    setRequestedStudentName('');
    setManualStudentMode(false);
  };

  const handleStudentDropdownChange = (val: string) => {
    if (val === '__manual__') {
      setManualStudentMode(true);
      setRequestedStudentId('');
      setRequestedStudentName('');
    } else if (val === '') {
      setManualStudentMode(false);
      setRequestedStudentId('');
      setRequestedStudentName('');
    } else {
      setManualStudentMode(false);
      setRequestedStudentId(val);
      const found = rosterStudents.find((s) => s.id === val);
      setRequestedStudentName(found ? found.studentName : '');
    }
  };

  const handleCompleteRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const cleanName = fullName.trim() || firebaseUser?.displayName || '';
    if (cleanName.length < 2) {
      setFormError('Nama lengkap minimal 2 karakter.');
      return;
    }
    if (requestedRole === 'orangtua') {
      if (hasRosterEntries && !manualStudentMode && !requestedStudentId) {
        setFormError('Pilih nama murid dari daftar kelas atau pilih opsi ketik manual.');
        return;
      }
      if (requestedStudentName.trim().length < 2) {
        setFormError('Nama lengkap siswa wajib dipilih atau diisi untuk pendaftaran Orang Tua/Wali.');
        return;
      }
    }

    setSubmitting(true);
    try {
      let activeUser = firebaseUser;
      if (!activeUser) {
        activeUser = await onGoogleLogin();
        if (!activeUser) return;
      }

      const lowerEmail = (activeUser.email || '').trim().toLowerCase();
      if (
        isBootstrappedAdminEmail(lowerEmail) ||
        lowerEmail === BOOTSTRAPPED_PRINCIPAL_EMAIL.toLowerCase()
      ) {
        return;
      }

      const regResult = await registerUserProfile({
        uid: activeUser.uid,
        email: activeUser.email || '',
        fullName: cleanName,
        requestedRole,
        requestedClass,
        requestedStudentId: requestedRole === 'orangtua' && !manualStudentMode ? requestedStudentId : '',
        requestedStudentName: requestedRole === 'orangtua' ? requestedStudentName.trim() : '',
        relationship: requestedRole === 'orangtua' ? relationship : 'Guru Kelas',
        nipOrId: nipOrId.trim(),
        isResubmit: Boolean(userProfile && userProfile.status === 'rejected'),
      });
      if (regResult?.autoRejected && regResult.rejectionReason) {
        setFormError(regResult.rejectionReason);
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal mengirim pendaftaran.');
    } finally {
      setSubmitting(false);
    }
  };

  const renderBrandLogo = (sizeClass: string) => (
    <div
      className={`${sizeClass} rounded-full bg-white p-1.5 shadow-sm ring-1 ring-slate-200 flex items-center justify-center shrink-0 overflow-hidden`}
    >
      {logoFailed ? (
        <div className="w-full h-full rounded-full bg-slate-100 flex flex-col items-center justify-center text-[#0F2942]">
          <GraduationCap className="w-5 h-5 text-emerald-700" />
        </div>
      ) : (
        <img
          src={bogotaLogo}
          alt="Logo SD BOPKRI Gondolayu Yogyakarta"
          referrerPolicy="no-referrer"
          onError={() => setLogoFailed(true)}
          className="w-full h-full object-contain"
        />
      )}
    </div>
  );

  if (showManualBook) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
        <header className="bg-white border-b border-slate-200 px-6 lg:px-12 py-3.5 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-2.5 min-w-0">
            {renderBrandLogo('w-8 h-8')}
            <span className="font-display text-base sm:text-lg font-bold tracking-tight text-[#0F2942] whitespace-nowrap truncate">
              SD BOPKRI Gondolayu
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowManualBook(false)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F2942] rounded-lg hover:bg-[#133857] transition-colors whitespace-nowrap shrink-0"
          >
            Kembali ke Halaman Masuk
          </button>
        </header>
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-10 py-6 lg:py-8">
          <ManualBook
            defaultRole={
              userProfile?.requestedRole === 'guru'
                ? 'guru'
                : intendedRole === 'guru'
                ? 'guru'
                : intendedRole === 'kepala_sekolah'
                ? 'kepala_sekolah'
                : 'orangtua'
            }
            onBack={() => setShowManualBook(false)}
          />
        </main>
      </div>
    );
  }

  // Email verification guard
  if (firebaseUser && !firebaseUser.emailVerified) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
        <header className="bg-white border-b border-slate-200 px-6 lg:px-10 py-3.5 flex items-center justify-between gap-6">
          <div className="flex items-center gap-2.5">
            {renderBrandLogo('w-8 h-8')}
            <span className="font-display text-lg font-bold tracking-tight text-[#0F2942] whitespace-nowrap shrink-0">
              SD BOPKRI Gondolayu
            </span>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowManualBook(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F2942] bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              <BookOpen className="w-3.5 h-3.5" />
              Manual Book
            </button>
            <button
              onClick={onLogout}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-4 h-4" />
              Keluar
            </button>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-slate-200 rounded-2xl p-8 space-y-5 shadow-sm">
            <div className="flex items-start gap-4">
              <MailCheck className="w-7 h-7 text-[#0F2942] shrink-0 mt-0.5" />
              <div>
                <h1 className="text-xl font-bold text-slate-900">
                  Verifikasi Email Diperlukan
                </h1>
                <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                  Anda masuk sebagai <span className="font-mono text-slate-900">{firebaseUser.email}</span>, namun alamat email ini belum terverifikasi. Klik tombol di bawah untuk mengirim tautan verifikasi.
                </p>
              </div>
            </div>

            {verifyNotice && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800">
                {verifyNotice}
              </div>
            )}
            {verifyError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
                {verifyError}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button
                type="button"
                disabled={verifyBusy}
                onClick={async () => {
                  setVerifyNotice('');
                  setVerifyError('');
                  setVerifyBusy(true);
                  try {
                    await onSendVerificationEmail();
                    setVerifyNotice(
                      `Link verifikasi telah dikirim ke ${firebaseUser.email}. Buka email Anda lalu klik tautan tersebut.`
                    );
                  } catch (err) {
                    setVerifyError(
                      err instanceof Error ? err.message : 'Gagal mengirim email verifikasi.'
                    );
                  } finally {
                    setVerifyBusy(false);
                  }
                }}
                className="flex-1 py-2.5 px-4 bg-[#0F2942] text-white text-xs font-semibold rounded-lg hover:bg-[#133857] disabled:opacity-50"
              >
                Kirim Link Verifikasi Email
              </button>
              <button
                type="button"
                disabled={verifyBusy}
                onClick={async () => {
                  setVerifyNotice('');
                  setVerifyError('');
                  setVerifyBusy(true);
                  try {
                    const ok = await onReloadVerification();
                    if (!ok) {
                      setVerifyError(
                        'Status email masih belum terverifikasi. Pastikan Anda sudah mengeklik tautan di email.'
                      );
                    }
                  } catch (err) {
                    setVerifyError(
                      err instanceof Error ? err.message : 'Gagal memeriksa status verifikasi.'
                    );
                  } finally {
                    setVerifyBusy(false);
                  }
                }}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 px-4 border border-slate-300 bg-white text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-50 disabled:opacity-50"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Saya Sudah Verifikasi
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // Pending or Rejected Verification View
  if (firebaseUser && userProfile && userProfile.status !== 'verified') {
    const isRejected = userProfile.status === 'rejected';
    const isAutoRejected = isRejected && userProfile.verifiedBy === 'auto_system';

    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
        <header className="bg-white border-b border-slate-200 px-6 lg:px-10 py-3.5 flex items-center justify-between gap-6">
          <div className="flex items-center gap-2.5">
            {renderBrandLogo('w-8 h-8')}
            <span className="font-display text-lg font-bold tracking-tight text-[#0F2942] whitespace-nowrap shrink-0">
              SD BOPKRI Gondolayu
            </span>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowManualBook(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F2942] bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              <BookOpen className="w-3.5 h-3.5" />
              Manual Book
            </button>
            <button
              onClick={onLogout}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-4 h-4" />
              Keluar
            </button>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-xl w-full bg-white border border-slate-200 rounded-2xl p-8 shadow-sm">
            <div className="flex items-start gap-4 mb-6">
              {isRejected ? (
                <XCircle className="w-7 h-7 text-red-600 shrink-0 mt-0.5" />
              ) : (
                <Clock className="w-7 h-7 text-amber-600 shrink-0 mt-0.5" />
              )}
              <div>
                <h1 className="text-xl font-bold text-slate-900">
                  {isAutoRejected
                    ? 'Pendaftaran Ditolak Otomatis oleh Sistem'
                    : isRejected
                    ? 'Pendaftaran Akun Memerlukan Perbaikan'
                    : 'Menunggu Verifikasi Admin Sekolah'}
                </h1>
                <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                  {isAutoRejected
                    ? 'Sistem verifikasi otomatis menolak pendaftaran ini karena murid yang dipilih sudah terdaftar dengan akun lain. Silakan pilih murid lain atau masuk menggunakan akun yang sudah terhubung.'
                    : isRejected
                    ? 'Admin telah meninjau pendaftaran Anda dan meminta penyesuaian data sebelum akses diaktifkan.'
                    : 'Akun Anda telah tercatat dalam antrean verifikasi. Halaman ini akan terbuka otomatis secara real-time setelah Admin menyetujui peran dan kelas Anda.'}
                </p>
              </div>
            </div>

            {isRejected && userProfile.rejectionReason && (
              <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800">
                <span className="font-semibold">
                  {isAutoRejected ? 'Alasan Penolakan Sistem: ' : 'Catatan Admin: '}
                </span>
                {userProfile.rejectionReason}
              </div>
            )}

            <div className="border-t border-b border-slate-200 py-4 space-y-2.5 text-sm mb-6">
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Nama Terdaftar</span>
                <span className="font-medium text-slate-900 text-right">{userProfile.fullName}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Email Akun</span>
                <span className="font-mono text-xs text-slate-700 text-right">{userProfile.email}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Peran Diajukan</span>
                <span className="font-medium text-slate-900 text-right">
                  {userProfile.requestedRole === 'guru' ? 'Guru Kelas' : 'Orang Tua / Wali'}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Kelas</span>
                <span className="font-medium text-slate-900 text-right">
                  Kelas {userProfile.requestedClass || '-'}
                </span>
              </div>
              {userProfile.requestedStudentName && (
                <div className="flex justify-between gap-4">
                  <span className="text-slate-500">Nama Siswa</span>
                  <span className="font-medium text-slate-900 text-right">
                    {userProfile.requestedStudentName}
                  </span>
                </div>
              )}
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Status</span>
                <span
                  className={`font-semibold ${
                    isRejected ? 'text-red-700' : 'text-amber-700'
                  }`}
                >
                  {isAutoRejected
                    ? 'Ditolak Otomatis oleh Sistem'
                    : isRejected
                    ? 'Ditolak / Perlu Revisi'
                    : 'Menunggu Persetujuan'}
                </span>
              </div>
            </div>

            {!isRejected && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setProfileModalOpen(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#0F2942] bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
                >
                  <UserCog className="w-3.5 h-3.5" />
                  <span>Edit Profil Saya</span>
                </button>
              </div>
            )}

            <EditProfileModal
              isOpen={profileModalOpen}
              profile={userProfile}
              onClose={() => setProfileModalOpen(false)}
            />

            {isRejected && (
              <form onSubmit={handleCompleteRegistration} className="space-y-4">
                <h2 className="text-sm font-semibold text-slate-900">Ajukan Ulang Data Pendaftaran</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Peran</label>
                    <select
                      value={requestedRole}
                      onChange={(e) => setRequestedRole(e.target.value as 'orangtua' | 'guru')}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      <option value="orangtua">Orang Tua / Wali</option>
                      <option value="guru">Guru Kelas</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Kelas</label>
                    <select
                      value={requestedClass}
                      onChange={(e) => handleClassChange(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                    >
                      {classOptions.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Nama Lengkap</label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Nama lengkap Anda"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    required
                  />
                </div>
                {requestedRole === 'orangtua' && (
                  <div className="space-y-2.5">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Pilih Nama Murid (Kelas {requestedClass})
                      </label>
                      {rosterLoading ? (
                        <div className="px-3 py-2 text-xs text-slate-500 border border-slate-200 rounded-lg bg-slate-50">
                          Memuat daftar murid Kelas {requestedClass}...
                        </div>
                      ) : hasRosterEntries ? (
                        <select
                          value={manualStudentMode ? '__manual__' : requestedStudentId}
                          onChange={(e) => handleStudentDropdownChange(e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                          required={!manualStudentMode}
                        >
                          <option value="">-- Pilih Nama Murid --</option>
                          {rosterStudents.map((stu) => {
                            const isTaken = stu.linked;
                            return (
                              <option key={stu.id} value={stu.id}>
                                {stu.studentName}
                                {stu.studentNumber ? ` (#${stu.studentNumber})` : ''}
                                {isTaken ? ' (Sudah terdaftar akun lain)' : ''}
                              </option>
                            );
                          })}
                          <option value="__manual__">
                            -- Nama murid belum ada di daftar (ketik manual) --
                          </option>
                        </select>
                      ) : (
                        <input
                          type="text"
                          value={requestedStudentName}
                          onChange={(e) => setRequestedStudentName(e.target.value)}
                          placeholder="Ketik nama lengkap putra/putri Anda"
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                          required
                        />
                      )}
                    </div>
                    {hasRosterEntries && manualStudentMode && (
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Nama Lengkap Siswa (Ketik Manual)
                        </label>
                        <input
                          type="text"
                          value={requestedStudentName}
                          onChange={(e) => setRequestedStudentName(e.target.value)}
                          placeholder="Nama lengkap siswa"
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                          required
                        />
                      </div>
                    )}
                    {matchedTakenRosterStudent && (
                      <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900">
                        Perhatian: Murid <strong>{matchedTakenRosterStudent.studentName}</strong> sudah terdaftar dengan akun lain. Apabila Anda melanjutkan pendaftaran dengan murid ini, sistem akan menolak otomatis.
                      </div>
                    )}
                  </div>
                )}
                {formError && (
                  <p className="text-xs text-red-600">{formError}</p>
                )}
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 bg-emerald-700 text-white text-sm font-semibold rounded-xl hover:bg-emerald-800 disabled:opacity-50"
                >
                  {submitting
                    ? requestedRole === 'orangtua'
                      ? 'Mengaktifkan akun...'
                      : 'Mengirim ulang...'
                    : requestedRole === 'orangtua'
                    ? 'Simpan & Masuk Sekarang'
                    : 'Kirim Ulang Pengajuan Verifikasi'}
                </button>
              </form>
            )}
          </div>
        </main>
      </div>
    );
  }

  const activeRoleObj =
    LANDING_ROLES.find((r) => r.id === intendedRole) || LANDING_ROLES[0];
  const needsProfileCompletion = Boolean(firebaseUser && !userProfile);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex items-center justify-center p-4 sm:p-8 lg:p-12 relative overflow-hidden">
      {/* Subtle architectural dot backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] [background-size:24px_24px] opacity-40"
      />

      <main className="relative z-10 w-full max-w-5xl bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        {/* Left: Brand Medallion & School Identity */}
        <section className="lg:col-span-5 bg-gradient-to-br from-[#0F2942] via-[#133857] to-[#0B4F3C] text-white p-8 sm:p-10 lg:p-12 flex flex-col items-center justify-center text-center">
          <div className="w-32 h-32 sm:w-36 sm:h-36 rounded-full bg-white p-2.5 shadow-md ring-4 ring-white/15 flex items-center justify-center shrink-0 overflow-hidden">
            {logoFailed ? (
              <div className="w-full h-full rounded-full bg-emerald-50 flex flex-col items-center justify-center text-[#0F2942]">
                <GraduationCap className="w-10 h-10 text-emerald-700" />
                <span className="text-[11px] font-bold tracking-tight mt-1">BOGOTA</span>
              </div>
            ) : (
              <img
                src={bogotaLogo}
                alt="Logo SD BOPKRI Gondolayu Yogyakarta"
                referrerPolicy="no-referrer"
                onError={() => setLogoFailed(true)}
                className="w-full h-full object-contain"
              />
            )}
          </div>

          <h1 className="mt-7 text-2xl sm:text-3xl font-bold tracking-tight text-white text-balance">
            KEBOPKRIAN
          </h1>
          <p className="mt-2 text-sm font-semibold tracking-wide text-emerald-100">
            SD BOPKRI GONDOLAYU YOGYAKARTA
          </p>
          <p className="mt-3 text-xs text-slate-200/85 max-w-xs leading-relaxed">
            Pemantauan Pembiasaan Nilai Kasih, Integritas, dan Pelayanan yang Tulus
          </p>
          <p className="mt-2 text-[11px] text-slate-200/75 max-w-xs leading-relaxed">
            {SCHOOL_CONTACT_LINE}
          </p>

          <div className="mt-8 pt-6 border-t border-white/15 w-full max-w-xs flex flex-col items-center gap-3">
            <button
              type="button"
              onClick={() => setShowManualBook(true)}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-white/10 hover:bg-white/20 border border-white/20 rounded-xl transition-colors whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              <span>Manual Book Penggunaan</span>
            </button>
          </div>
        </section>

        {/* Right: Role-Guided Google Portal OR Step-2 Registration Form */}
        <section className="lg:col-span-7 p-6 sm:p-10 lg:p-12 flex flex-col justify-center">
          {!needsProfileCompletion ? (
            <>
              <div>
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 text-balance">
                  Masuk ke Portal Kebopkrian
                </h2>
                <p className="mt-1.5 text-sm text-slate-500">
                  Pilih peran akses masuk Anda, lalu lanjutkan dengan akun Google.
                </p>
              </div>

              <div className="mt-7">
                <div className="text-xs font-semibold text-slate-700 mb-3">
                  Pilih Peran Akses Masuk
                </div>
                <div
                  className="grid grid-cols-1 sm:grid-cols-2 gap-3"
                  role="radiogroup"
                  aria-label="Pilih Peran Akses Masuk"
                >
                  {LANDING_ROLES.map((roleItem) => {
                    const isSelected = intendedRole === roleItem.id;
                    const Icon = roleItem.icon;
                    return (
                      <button
                        key={roleItem.id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        onClick={() => handleSelectLandingRole(roleItem.id)}
                        className={`group text-left p-4 rounded-xl border transition-all duration-150 flex items-start gap-3 min-h-[76px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2 ${
                          isSelected
                            ? 'bg-emerald-50/70 border-emerald-700 text-slate-900'
                            : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:bg-slate-50/60'
                        }`}
                      >
                        <span
                          className={`mt-0.5 w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                            isSelected
                              ? 'bg-emerald-700 text-white'
                              : 'bg-slate-100 text-slate-500 group-hover:text-slate-700'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-slate-900 whitespace-nowrap truncate">
                              {roleItem.title}
                            </span>
                            {isSelected && (
                              <CheckCircle2
                                className="w-4 h-4 text-emerald-700 shrink-0"
                                aria-hidden="true"
                              />
                            )}
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5 leading-snug">
                            {roleItem.subtitle}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {authError && (
                <div
                  role="alert"
                  className="mt-5 p-3.5 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700"
                >
                  {authError}
                </div>
              )}

              <div className="mt-7 space-y-3">
                <button
                  type="button"
                  onClick={onGoogleLogin}
                  disabled={authLoading}
                  className="w-full h-12 px-6 inline-flex items-center justify-center gap-2.5 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 active:scale-[0.99] disabled:opacity-60 rounded-xl transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2 whitespace-nowrap"
                >
                  <LogIn className="w-4 h-4 shrink-0" />
                  <span>
                    {authLoading
                      ? 'Menghubungkan akun Google...'
                      : `Masuk dengan Google (${activeRoleObj.title})`}
                  </span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>

                <p className="text-xs text-slate-500 text-center leading-relaxed">
                  {intendedRole === 'orangtua'
                    ? 'Orang Tua / Wali baru langsung aktif otomatis setelah memilih kelas dan nama putra/putri.'
                    : intendedRole === 'guru'
                    ? 'Guru Kelas baru akan melalui tahap pemilihan kelas dan verifikasi Admin Sekolah.'
                    : 'Gunakan email Google resmi yang terdaftar untuk akses Kepala Sekolah atau Admin.'}
                </p>
                <p className="text-[11px] text-slate-400 text-center leading-relaxed">
                  Sesi login tersimpan permanen di perangkat ini hingga Anda memilih keluar. Untuk menggunakan perangkat lain, silakan login di perangkat tersebut.
                </p>
              </div>
            </>
          ) : (
            <form onSubmit={handleCompleteRegistration} className="space-y-4">
              <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
                <div>
                  <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900">
                    Lengkapi Data Pendaftaran
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Terhubung dengan <span className="font-mono text-slate-700">{firebaseUser?.email}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onLogout}
                  className="px-3 py-1.5 text-xs font-medium text-slate-600 border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  Ganti Akun
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Daftar Sebagai
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRequestedRole('orangtua')}
                    className={`py-2 px-3 text-xs font-semibold rounded-xl border transition-colors ${
                      requestedRole === 'orangtua'
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    Orang Tua / Wali
                  </button>
                  <button
                    type="button"
                    onClick={() => setRequestedRole('guru')}
                    className={`py-2 px-3 text-xs font-semibold rounded-xl border transition-colors ${
                      requestedRole === 'guru'
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    Guru Kelas
                  </button>
                </div>
                <p className="text-[11px] text-slate-500 mt-1.5">
                  {requestedRole === 'orangtua'
                    ? 'Akses Orang Tua / Wali langsung aktif otomatis tanpa menunggu persetujuan Admin.'
                    : 'Akses Guru Kelas memerlukan verifikasi Admin Sekolah terlebih dahulu.'}
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Lengkap {requestedRole === 'guru' ? 'Guru' : 'Orang Tua / Wali'}
                </label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={requestedRole === 'guru' ? 'Contoh: Ibu Maria Susanti, S.Pd.' : 'Contoh: Budi Santoso'}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {requestedRole === 'guru' ? 'Wali / Guru Kelas' : 'Kelas Siswa'}
                  </label>
                  <select
                    value={requestedClass}
                    onChange={(e) => handleClassChange(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                  >
                    {classOptions.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                {requestedRole === 'orangtua' ? (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Hubungan Keluarga
                    </label>
                    <select
                      value={relationship}
                      onChange={(e) => setRelationship(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
                    >
                      <option value="Orang Tua/Wali">Orang Tua / Wali</option>
                      <option value="Ibu">Ibu</option>
                      <option value="Ayah">Ayah</option>
                      <option value="Wali">Wali Murid</option>
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      NIP / Kode Guru (opsional)
                    </label>
                    <input
                      type="text"
                      value={nipOrId}
                      onChange={(e) => setNipOrId(e.target.value)}
                      placeholder="Contoh: G-3.1-01"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                    />
                  </div>
                )}
              </div>

              {requestedRole === 'orangtua' && (
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Nama Murid (Kelas {requestedClass})
                    </label>
                    {rosterLoading ? (
                      <div className="px-3 py-2 text-xs text-slate-500 border border-slate-200 rounded-xl bg-slate-50">
                        Memuat daftar murid Kelas {requestedClass}...
                      </div>
                    ) : hasRosterEntries ? (
                      <select
                        value={manualStudentMode ? '__manual__' : requestedStudentId}
                        onChange={(e) => handleStudentDropdownChange(e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                        required={!manualStudentMode}
                      >
                        <option value="">-- Pilih Nama Murid --</option>
                        {rosterStudents.map((stu) => {
                          const isTaken = stu.linked;
                          return (
                            <option key={stu.id} value={stu.id}>
                              {stu.studentName}
                              {stu.studentNumber ? ` (#${stu.studentNumber})` : ''}
                              {isTaken ? ' (Sudah terdaftar akun lain)' : ''}
                            </option>
                          );
                        })}
                        <option value="__manual__">
                          -- Nama murid belum ada di daftar (ketik manual) --
                        </option>
                      </select>
                    ) : (
                      <p className="text-[11px] text-slate-500 mb-1.5">
                        Daftar murid Kelas {requestedClass} belum diunggah oleh Admin. Silakan ketik nama putra/putri Anda di bawah ini.
                      </p>
                    )}
                  </div>

                  {(!hasRosterEntries || manualStudentMode) && (
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Nama Lengkap Siswa (Putra / Putri)
                      </label>
                      <input
                        type="text"
                        value={requestedStudentName}
                        onChange={(e) => setRequestedStudentName(e.target.value)}
                        placeholder="Contoh: Yohanes Pratama"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-700/20 focus:border-emerald-700"
                        required
                      />
                    </div>
                  )}

                  {matchedTakenRosterStudent && (
                    <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
                      Perhatian: Murid <strong>{matchedTakenRosterStudent.studentName}</strong> sudah terdaftar dengan akun lain. Apabila Anda tetap mendaftar dengan murid ini, sistem akan menolak pendaftaran secara otomatis.
                    </div>
                  )}
                </div>
              )}

              {(formError || authError) && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700">
                  {formError || authError}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || authLoading}
                className="w-full h-11 px-4 bg-emerald-700 text-white text-sm font-semibold rounded-xl hover:bg-emerald-800 transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <UserPlus className="w-4 h-4" />
                <span>
                  {submitting
                    ? requestedRole === 'orangtua'
                      ? 'Mengaktifkan Akun...'
                      : 'Menyimpan Pendaftaran...'
                    : requestedRole === 'orangtua'
                    ? 'Daftar & Masuk Sekarang'
                    : 'Kirim Pengajuan Verifikasi'}
                </span>
              </button>
            </form>
          )}
        </section>
      </main>
    </div>
  );
};
