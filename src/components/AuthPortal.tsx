import React, { useState } from 'react';
import { User as FirebaseUser } from 'firebase/auth';
import {
  CheckCircle2,
  Clock,
  LogOut,
  ShieldCheck,
  UserPlus,
  XCircle,
  Zap,
} from 'lucide-react';
import { BOOTSTRAPPED_ADMIN_EMAIL, DEFAULT_CLASSES } from '../constants/rubricDefaults';
import { registerUserProfile } from '../services/firestoreService';
import { ClassRoom, UserProfile } from '../types';

interface AuthPortalProps {
  firebaseUser: FirebaseUser | null;
  userProfile: UserProfile | null;
  classes: ClassRoom[];
  authLoading: boolean;
  authError: string;
  onGoogleLogin: () => Promise<FirebaseUser | null>;
  onDemoLogin: (role: 'admin' | 'guru' | 'orangtua') => Promise<void>;
  onLogout: () => Promise<void>;
}

export const AuthPortal: React.FC<AuthPortalProps> = ({
  firebaseUser,
  userProfile,
  classes,
  authLoading,
  authError,
  onGoogleLogin,
  onDemoLogin,
  onLogout,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [requestedRole, setRequestedRole] = useState<'orangtua' | 'guru'>('orangtua');
  const [fullName, setFullName] = useState(firebaseUser?.displayName || '');
  const [requestedClass, setRequestedClass] = useState('1A');
  const [requestedStudentName, setRequestedStudentName] = useState('');
  const [relationship, setRelationship] = useState('Orang Tua/Wali');
  const [nipOrId, setNipOrId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [imgFailed, setImgFailed] = useState(false);

  const classOptions = classes.length > 0 ? classes : DEFAULT_CLASSES;

  const handleCompleteRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const cleanName = fullName.trim() || firebaseUser?.displayName || '';
    if (cleanName.length < 2) {
      setFormError('Nama lengkap minimal 2 karakter.');
      return;
    }
    if (requestedRole === 'orangtua' && requestedStudentName.trim().length < 2) {
      setFormError('Nama lengkap siswa wajib diisi untuk pendaftaran Orang Tua/Wali.');
      return;
    }

    setSubmitting(true);
    try {
      let activeUser = firebaseUser;
      if (!activeUser) {
        activeUser = await onGoogleLogin();
        if (!activeUser) return;
      }

      if (activeUser.email === BOOTSTRAPPED_ADMIN_EMAIL) {
        return;
      }

      await registerUserProfile({
        uid: activeUser.uid,
        email: activeUser.email || '',
        fullName: cleanName,
        requestedRole,
        requestedClass,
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
                      onChange={(e) => setRequestedClass(e.target.value)}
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
                src="/src/assets/images/bopkri_courtyard_scene_1795764330163.jpg"
                alt="Lingkungan belajar SD BOPKRI Gondolayu Yogyakarta"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-64 lg:h-72 object-cover"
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
                <div className="space-y-6">
                  <div>
                    <h2 className="text-xl font-bold text-slate-900">Masuk ke Portal Kebopkrian</h2>
                    <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                      Gunakan akun Google terdaftar atau masuk cepat mode demo untuk menguji dasbor Admin, Guru, atau Orang Tua.
                    </p>
                  </div>

                  {/* Quick Demo Access Bar (Bypasses auth/unauthorized-domain instantly) */}
                  <div className="p-4 bg-amber-50/70 border border-amber-200 rounded-xl space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                      <Zap className="w-4 h-4 text-amber-700" />
                      <span>Akses Cepat Mode Demo (Bypass Domain Auth)</span>
                    </div>
                    <p className="text-xs text-amber-800 leading-relaxed">
                      Jika terjadi galat <code className="font-mono bg-amber-100 px-1 py-0.5 rounded">auth/unauthorized-domain</code> pada pratinjau, klik salah satu peran di bawah untuk langsung mencoba aplikasi secara penuh:
                    </p>
                    <div className="grid grid-cols-3 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onDemoLogin('admin')}
                        disabled={authLoading}
                        className="py-2 px-2 bg-white border border-amber-300 text-xs font-semibold text-amber-900 rounded-lg hover:bg-amber-100 transition-colors text-center disabled:opacity-50"
                      >
                        Demo Admin
                      </button>
                      <button
                        type="button"
                        onClick={() => onDemoLogin('guru')}
                        disabled={authLoading}
                        className="py-2 px-2 bg-white border border-amber-300 text-xs font-semibold text-amber-900 rounded-lg hover:bg-amber-100 transition-colors text-center disabled:opacity-50"
                      >
                        Demo Guru (3A)
                      </button>
                      <button
                        type="button"
                        onClick={() => onDemoLogin('orangtua')}
                        disabled={authLoading}
                        className="py-2 px-2 bg-white border border-amber-300 text-xs font-semibold text-amber-900 rounded-lg hover:bg-amber-100 transition-colors text-center disabled:opacity-50"
                      >
                        Demo Ortu (3A)
                      </button>
                    </div>
                  </div>

                  {authError && (
                    <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 leading-relaxed">
                      {authError}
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
              ) : (
                <form onSubmit={handleCompleteRegistration} className="space-y-4">
                  {!firebaseUser && (
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">Registrasi Pengguna Baru</h2>
                      <p className="text-xs text-slate-600 mt-1">
                        Setiap pendaftaran diverifikasi secara sistematis oleh Admin sebelum data kelas dibuka.
                      </p>
                    </div>
                  )}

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
                        onChange={(e) => setRequestedClass(e.target.value)}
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
                      {submitting
                        ? 'Menyimpan Pendaftaran...'
                        : firebaseUser
                        ? 'Kirim Pengajuan Verifikasi'
                        : 'Hubungkan Google & Ajukan Verifikasi'}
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
