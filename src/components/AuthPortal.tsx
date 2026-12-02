import React, { useEffect, useState } from 'react';
import { User as FirebaseUser } from 'firebase/auth';
import {
  Clock,
  Eye,
  EyeOff,
  LogOut,
  MailCheck,
  RefreshCw,
  UserPlus,
  XCircle,
} from 'lucide-react';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  BOOTSTRAPPED_PRINCIPAL_EMAIL,
  DEFAULT_CLASSES,
} from '../constants/rubricDefaults';
import { registerUserProfile, subscribeClassRoster } from '../services/firestoreService';
import { ClassRoom, ClassRoster, UserProfile } from '../types';
import schoolFrontImg from '../assets/images/sd_bopkri_gondolayu_tampak_depan.png';

interface AuthPortalProps {
  firebaseUser: FirebaseUser | null;
  userProfile: UserProfile | null;
  classes: ClassRoom[];
  authLoading: boolean;
  authError: string;
  onGoogleLogin: () => Promise<FirebaseUser | null>;
  onEmailLogin: (email: string, password: string) => Promise<FirebaseUser | null>;
  onSendVerificationEmail: () => Promise<void>;
  onReloadVerification: () => Promise<boolean>;
  onLogout: () => Promise<void>;
}

export const AuthPortal: React.FC<AuthPortalProps> = ({
  firebaseUser,
  userProfile,
  classes,
  authLoading,
  authError,
  onGoogleLogin,
  onEmailLogin,
  onSendVerificationEmail,
  onReloadVerification,
  onLogout,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [verifyNotice, setVerifyNotice] = useState('');
  const [verifyError, setVerifyError] = useState('');
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [requestedRole, setRequestedRole] = useState<'orangtua' | 'guru'>('orangtua');
  const [fullName, setFullName] = useState(firebaseUser?.displayName || '');
  const [requestedClass, setRequestedClass] = useState('1A');
  const [requestedStudentId, setRequestedStudentId] = useState('');
  const [requestedStudentName, setRequestedStudentName] = useState('');
  const [manualStudentMode, setManualStudentMode] = useState(false);
  const [classRoster, setClassRoster] = useState<ClassRoster | null>(null);
  const [rosterLoading, setRosterLoading] = useState(false);
  const [relationship, setRelationship] = useState('Orang Tua/Wali');
  const [nipOrId, setNipOrId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [imgFailed, setImgFailed] = useState(false);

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
    if (!firebaseUser || !firebaseUser.emailVerified || requestedRole !== 'orangtua' || !requestedClass) {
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
        lowerEmail === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() ||
        lowerEmail === BOOTSTRAPPED_PRINCIPAL_EMAIL.toLowerCase()
      ) {
        return;
      }

      await registerUserProfile({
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
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal mengirim pendaftaran.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleEmailPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!loginEmail.trim() || !loginPassword) {
      setFormError('Masukkan email dan kata sandi Anda.');
      return;
    }
    await onEmailLogin(loginEmail, loginPassword);
  };

  // Email verification guard when signed in with Email/Password before verification
  if (firebaseUser && !firebaseUser.emailVerified) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <header className="bg-white border-b border-slate-200 px-6 lg:px-10 py-4 flex items-center justify-between gap-8">
          <span className="font-display text-lg font-bold tracking-tight text-[#1B365D] whitespace-nowrap shrink-0">
            SD BOPKRI Gondolayu
          </span>
          <button
            onClick={onLogout}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="w-4 h-4" />
            Keluar
          </button>
        </header>

        <main className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-8 space-y-5">
            <div className="flex items-start gap-4">
              <MailCheck className="w-7 h-7 text-[#1B365D] shrink-0 mt-0.5" />
              <div>
                <h1 className="text-xl font-bold text-slate-900">
                  Verifikasi Email Diperlukan
                </h1>
                <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                  Anda masuk sebagai <span className="font-mono text-slate-900">{firebaseUser.email}</span>, namun alamat email ini belum diverifikasi di Firebase Authentication. Klik tombol di bawah untuk mengirim tautan verifikasi ke kotak masuk Anda.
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
                className="flex-1 py-2.5 px-4 bg-[#1B365D] text-white text-xs font-semibold rounded-lg hover:bg-[#142847] disabled:opacity-50"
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

    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        <header className="bg-white border-b border-slate-200 px-6 lg:px-10 py-4 flex items-center justify-between gap-8">
          <span className="font-display text-lg font-bold tracking-tight text-[#1B365D] whitespace-nowrap shrink-0">
            SD BOPKRI Gondolayu
          </span>
          <button
            onClick={onLogout}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="w-4 h-4" />
            Keluar
          </button>
        </header>

        <main className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-xl w-full bg-white border border-slate-200 rounded-xl p-8">
            <div className="flex items-start gap-4 mb-6">
              {isRejected ? (
                <XCircle className="w-7 h-7 text-red-600 shrink-0 mt-0.5" />
              ) : (
                <Clock className="w-7 h-7 text-amber-600 shrink-0 mt-0.5" />
              )}
              <div>
                <h1 className="text-xl font-bold text-slate-900">
                  {isRejected
                    ? 'Pendaftaran Akun Memerlukan Perbaikan'
                    : 'Menunggu Verifikasi Admin Sekolah'}
                </h1>
                <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                  {isRejected
                    ? 'Admin telah meninjau pendaftaran Anda dan meminta penyesuaian data sebelum akses diaktifkan.'
                    : 'Akun Anda telah tercatat dalam antrean verifikasi sistematis. Halaman ini akan terbuka otomatis secara real-time setelah Admin menyetujui peran dan kelas Anda.'}
                </p>
              </div>
            </div>

            {isRejected && userProfile.rejectionReason && (
              <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800">
                <span className="font-semibold">Catatan Admin: </span>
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
                  {isRejected ? 'Ditolak / Perlu Revisi' : 'Menunggu Persetujuan'}
                </span>
              </div>
            </div>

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
                            const isTaken = stu.linked && userProfile?.requestedStudentId !== stu.id;
                            return (
                              <option key={stu.id} value={stu.id} disabled={isTaken}>
                                {stu.studentName}
                                {stu.studentNumber ? ` (#${stu.studentNumber})` : ''}
                                {isTaken ? ' (Sudah terhubung akun)' : ''}
                              </option>
                            );
                          })}
                          <option value="__manual__">
                            -- Nama murid belum ada di daftar (ketik manual) --
                          </option>
                        </select>
                      ) : null}
                    </div>
                    {(!hasRosterEntries || manualStudentMode) && (
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Nama Lengkap Siswa
                        </label>
                        <input
                          type="text"
                          value={requestedStudentName}
                          onChange={(e) => setRequestedStudentName(e.target.value)}
                          placeholder="Nama putra/putri Anda"
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                          required
                        />
                      </div>
                    )}
                  </div>
                )}
                {formError && <p className="text-xs text-red-700">{formError}</p>}
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 bg-[#1B365D] text-white text-sm font-medium rounded-lg hover:bg-[#142847] disabled:opacity-50 transition-colors"
                >
                  {submitting ? 'Mengirim ulang...' : 'Kirim Ulang Pengajuan Verifikasi'}
                </button>
              </form>
            )}
          </div>
        </main>
      </div>
    );
  }

  const showRegistrationForm = mode === 'register' || (firebaseUser && !userProfile);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Bar Contract: 3 zones */}
      <header className="bg-white border-b border-slate-200 px-6 lg:px-12 py-4 flex items-center justify-between gap-8">
        <a
          href="#beranda"
          className="font-display text-lg font-bold tracking-tight text-[#1B365D] whitespace-nowrap shrink-0"
        >
          SD BOPKRI Gondolayu
        </a>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          <a href="#nilai" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
            Nilai Kebopkrian
          </a>
          <a href="#alur" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
            Alur Pemantauan
          </a>
          <a href="#akses" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
            Hak Akses
          </a>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          {firebaseUser ? (
            <button
              onClick={onLogout}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              Ganti Akun
            </button>
          ) : (
            <button
              onClick={onGoogleLogin}
              disabled={authLoading}
              className="px-4 py-2 text-xs font-medium text-white bg-[#1B365D] rounded-lg hover:bg-[#142847] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              Masuk Sistem
            </button>
          )}
        </div>
      </header>

      {/* Main Split Workspace */}
      <main id="beranda" className="flex-1 max-w-6xl w-full mx-auto px-6 py-10 lg:py-14 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
        {/* Left: Editorial School Context */}
        <section className="lg:col-span-7 flex flex-col justify-between space-y-8">
          <div className="space-y-4">
            <p className="text-xs font-medium text-[#1B365D] tracking-wide">
              Yogyakarta · Pembiasaan Karakter Siswa
            </p>
            <h1 className="text-3xl lg:text-4xl font-bold text-slate-900 leading-tight text-balance">
              Pemantauan Penerapan Nilai-Nilai Kebopkrian SD BOPKRI Gondolayu
            </h1>
            <p className="text-base text-slate-600 leading-relaxed max-w-2xl">
              Platform kolaborasi harian antara orang tua dan guru kelas untuk mendampingi pertumbuhan karakter siswa pada nilai{' '}
              <span className="font-semibold text-slate-900">Kasih</span>,{' '}
              <span className="font-semibold text-slate-900">Integritas</span>, dan{' '}
              <span className="font-semibold text-slate-900">Pelayanan yang Tulus</span> secara jujur, objektif, dan tersinkronisasi real-time.
            </p>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            {!imgFailed ? (
              <img
                src={schoolFrontImg}
                alt="Tampak depan gedung SD BOPKRI Gondolayu, Jl. Jenderal Sudirman No. 24 Yogyakarta"
                onError={() => setImgFailed(true)}
                className="w-full h-64 lg:h-72 object-cover object-center brightness-110 contrast-105"
              />
            ) : (
              <div className="w-full h-64 lg:h-72 bg-slate-100 flex items-center justify-center text-slate-500 text-sm">
                SD BOPKRI Gondolayu · Yogyakarta
              </div>
            )}
          </div>

          <div id="nilai" className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-2 border-t border-slate-200">
            <div>
              <h2 className="text-sm font-bold text-[#1B365D] mb-1">01. Kasih</h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Ramah, bertutur kata sopan, peduli, dan menghargai perasaan sesama.
              </p>
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#1B365D] mb-1">02. Integritas</h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Berkata jujur, menepati janji, dan bertanggung jawab atas tugas.
              </p>
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#1B365D] mb-1">03. Pelayanan yang Tulus</h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Membantu dengan sukarela dan mendahulukan kepentingan bersama.
              </p>
            </div>
          </div>
        </section>

        {/* Right: Login & Register Panel */}
        <section className="lg:col-span-5 flex flex-col">
          <div className="bg-white border border-slate-200 rounded-xl p-7 flex-1 flex flex-col justify-between">
            <div>
              {!firebaseUser && (
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg mb-6">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setFormError('');
                    }}
                    className={`flex-1 py-2 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                      mode === 'login'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Masuk Akun
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setFormError('');
                    }}
                    className={`flex-1 py-2 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                      mode === 'register'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Daftar Pengguna Baru
                  </button>
                </div>
              )}

              {firebaseUser && !userProfile && (
                <div className="mb-5 pb-4 border-b border-slate-200">
                  <p className="text-xs font-medium text-[#1B365D]">Langkah Terakhir Registrasi</p>
                  <h2 className="text-lg font-bold text-slate-900 mt-0.5">
                    Lengkapi Profil & Peran Anda
                  </h2>
                  <p className="text-xs text-slate-600 mt-1">
                    Masuk sebagai <span className="font-mono text-slate-800">{firebaseUser.email}</span>. Pilih peran dan kelas agar Admin dapat memverifikasi akses Anda.
                  </p>
                </div>
              )}

              {!showRegistrationForm ? (
                <div className="space-y-5">
                  <div>
                    <h2 className="text-xl font-bold text-slate-900">Masuk ke Portal Kebopkrian</h2>
                    <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                      Masuk menggunakan akun Google sekolah/pribadi atau email & kata sandi yang terdaftar di SD BOPKRI Gondolayu.
                    </p>
                  </div>

                  {(authError || formError) && (
                    <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 leading-relaxed">
                      {formError || authError}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={onGoogleLogin}
                    disabled={authLoading}
                    className="w-full py-3 px-4 bg-[#1B365D] text-white text-sm font-semibold rounded-lg hover:bg-[#142847] transition-colors flex items-center justify-center gap-2.5 disabled:opacity-50"
                  >
                    <span>{authLoading ? 'Menghubungkan...' : 'Masuk dengan Google'}</span>
                  </button>

                  <div className="relative flex items-center py-1">
                    <div className="flex-grow border-t border-slate-200" />
                    <span className="shrink mx-3 text-xs text-slate-400">
                      atau masuk dengan Email & Kata Sandi
                    </span>
                    <div className="flex-grow border-t border-slate-200" />
                  </div>

                  <form onSubmit={handleEmailPasswordSubmit} className="space-y-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Email
                      </label>
                      <input
                        type="email"
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder="nama@admin.sd.belajar.id"
                        className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B365D]/20 focus:border-[#1B365D]"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Kata Sandi
                      </label>
                      <div className="relative">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          placeholder="Masukkan kata sandi"
                          className="w-full pl-3 pr-10 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B365D]/20 focus:border-[#1B365D]"
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                        >
                          {showPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={authLoading}
                      className="w-full py-2.5 px-4 bg-white text-[#1B365D] border border-[#1B365D] text-sm font-semibold rounded-lg hover:bg-slate-50 transition-colors disabled:opacity-50"
                    >
                      {authLoading ? 'Memverifikasi...' : 'Masuk dengan Email'}
                    </button>
                  </form>

                  <p className="text-xs text-slate-500 text-center">
                    Belum terdaftar?{' '}
                    <button
                      type="button"
                      onClick={() => setMode('register')}
                      className="font-semibold text-[#1B365D] hover:underline"
                    >
                      Ajukan registrasi akun baru
                    </button>
                  </p>
                </div>
              ) : !firebaseUser ? (
                <div className="space-y-5">
                  <div>
                    <p className="text-xs font-semibold text-[#1B365D]">Langkah 1 dari 2</p>
                    <h2 className="text-lg font-bold text-slate-900 mt-0.5">
                      Registrasi Pengguna Baru
                    </h2>
                    <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                      Hubungkan akun Google Anda terlebih dahulu untuk memilih peran, kelas, dan nama murid dari daftar resmi sekolah sebelum diverifikasi Admin.
                    </p>
                  </div>

                  {authError && (
                    <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
                      {authError}
                    </div>
                  )}

                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg space-y-2 text-xs text-slate-600">
                    <p className="font-semibold text-slate-800">Alur Pendaftaran Orang Tua & Guru:</p>
                    <p>1. Hubungkan akun Google Anda (email terverifikasi otomatis).</p>
                    <p>2. Pilih peran (Orang Tua / Guru), kelas, dan pilih nama murid dari daftar kelas.</p>
                    <p>3. Tunggu konfirmasi Admin untuk membuka dasbor kelas.</p>
                  </div>

                  <button
                    type="button"
                    onClick={onGoogleLogin}
                    disabled={authLoading}
                    className="w-full py-3 px-4 bg-[#1B365D] text-white text-sm font-semibold rounded-lg hover:bg-[#142847] transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>{authLoading ? 'Menghubungkan...' : 'Hubungkan Akun Google'}</span>
                  </button>
                </div>
              ) : (
                <form onSubmit={handleCompleteRegistration} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Daftar Sebagai
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setRequestedRole('orangtua')}
                        className={`py-2 px-3 text-xs font-semibold rounded-lg border transition-colors ${
                          requestedRole === 'orangtua'
                            ? 'bg-[#1B365D] text-white border-[#1B365D]'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        Orang Tua / Wali
                      </button>
                      <button
                        type="button"
                        onClick={() => setRequestedRole('guru')}
                        className={`py-2 px-3 text-xs font-semibold rounded-lg border transition-colors ${
                          requestedRole === 'guru'
                            ? 'bg-[#1B365D] text-white border-[#1B365D]'
                            : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        Guru Kelas
                      </button>
                    </div>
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
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B365D]/20 focus:border-[#1B365D]"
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
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#1B365D]/20 focus:border-[#1B365D]"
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
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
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
                          placeholder="Contoh: G-3A-01"
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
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
                          <div className="px-3 py-2 text-xs text-slate-500 border border-slate-200 rounded-lg bg-slate-50">
                            Memuat daftar murid Kelas {requestedClass}...
                          </div>
                        ) : hasRosterEntries ? (
                          <select
                            value={manualStudentMode ? '__manual__' : requestedStudentId}
                            onChange={(e) => handleStudentDropdownChange(e.target.value)}
                            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#1B365D]/20 focus:border-[#1B365D]"
                            required={!manualStudentMode}
                          >
                            <option value="">-- Pilih Nama Murid --</option>
                            {rosterStudents.map((stu) => {
                              const isTaken = stu.linked;
                              return (
                                <option key={stu.id} value={stu.id} disabled={isTaken}>
                                  {stu.studentName}
                                  {stu.studentNumber ? ` (#${stu.studentNumber})` : ''}
                                  {isTaken ? ' (Sudah terhubung akun)' : ''}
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
                            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1B365D]/20 focus:border-[#1B365D]"
                            required
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {(formError || authError) && (
                    <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
                      {formError || authError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting || authLoading}
                    className="w-full py-2.5 px-4 bg-[#1B365D] text-white text-sm font-semibold rounded-lg hover:bg-[#142847] transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>
                      {submitting ? 'Menyimpan Pendaftaran...' : 'Kirim Pengajuan Verifikasi'}
                    </span>
                  </button>
                </form>
              )}
            </div>

            <div id="alur" className="mt-6 pt-4 border-t border-slate-200 text-xs text-slate-500 flex items-center justify-between gap-2">
              <span>SD BOPKRI Gondolayu · Yogyakarta</span>
              <span>Terhubung Real-Time</span>
            </div>
          </div>
        </section>
      </main>

      <footer id="akses" className="border-t border-slate-200 bg-white px-6 lg:px-12 py-5 text-xs text-slate-500">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <span>
            SD BOPKRI Gondolayu — Pemantauan Nilai-Nilai Kebopkrian (Kasih, Integritas, Pelayanan yang Tulus)
          </span>
          <span>Akses Data Terisolasi Per Kelas & Peran</span>
        </div>
      </footer>
    </div>
  );
};
