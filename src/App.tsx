import { useEffect, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  sendEmailVerification,
  signInWithPopup,
  signOut,
  User as FirebaseUser,
} from 'firebase/auth';
import { BookOpen, LayoutDashboard, LogOut, Megaphone, MessageSquarePlus, UserCog } from 'lucide-react';
import { auth, ensureLocalAuthPersistence, googleProvider } from './firebase';
import {
  BOOTSTRAPPED_PRINCIPAL_EMAIL,
  DEFAULT_CATEGORIES,
  DEFAULT_INDICATORS,
  DEFAULT_INSTRUCTIONS,
  DEFAULT_REFLECTION_PROMPTS,
  isBootstrappedAdminEmail,
  SCHOOL_CONTACT_LINE,
} from './constants/rubricDefaults';
import {
  checkAndClaimEmailInvite,
  ensureAdminBootstrap,
  ensurePrincipalBootstrap,
  logActivity,
  subscribeActivityLogs,
  subscribeActiveAnnouncementsForRole,
  subscribeAllAnnouncements,
  subscribeAllLitbangSubmissions,
  subscribeAllUsers,
  subscribeAssessmentsByRole,
  subscribeClasses,
  subscribeLitbangForParent,
  subscribeLitbangPolls,
  subscribeMyLitbangPollVotes,
  subscribeMyProfile,
  subscribeReflectionsByRole,
  subscribeRubric,
  subscribeStudentsByRole,
} from './services/firestoreService';
import {
  ActivityLog,
  Announcement,
  ClassRoom,
  DailyAssessment,
  LitbangPoll,
  LitbangPollVote,
  LitbangSubmission,
  RubricConfig,
  Student,
  UserProfile,
  WeeklyReflection,
} from './types';
import { AdminDashboard } from './components/AdminDashboard';
import { AuthPortal } from './components/AuthPortal';
import { EditProfileModal } from './components/EditProfileModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { getAnnouncementVersionKey, InfoBlastModal } from './components/InfoBlastModal';
import { LitbangPollingSection } from './components/LitbangPollingSection';
import { LitbangPortal } from './components/LitbangPortal';
import { ManualBook, ManualRoleTab } from './components/ManualBook';
import { ParentDashboard } from './components/ParentDashboard';
import { PrincipalDashboard } from './components/PrincipalDashboard';
import { TeacherDashboard } from './components/TeacherDashboard';
import bogotaLogo from './assets/images/logo_bogota.png';

function MainApp() {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [activePage, setActivePage] = useState<'dashboard' | 'manual' | 'litbang'>('dashboard');

  const [classes, setClasses] = useState<ClassRoom[]>([]);
  const [rubric, setRubric] = useState<RubricConfig>({
    title: 'LEMBAR PEMANTAUAN PENERAPAN NILAI-NILAI KEBOPKRIAN',
    subtitle: 'Pembiasaan Karakter Siswa di Lingkungan Rumah & Sekolah — SD BOPKRI Gondolayu',
    instructions: DEFAULT_INSTRUCTIONS,
    reflectionPrompts: DEFAULT_REFLECTION_PROMPTS,
    indicators: DEFAULT_INDICATORS,
    categories: DEFAULT_CATEGORIES,
    updatedBy: 'system',
    updatedAt: null,
  });

  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [assessments, setAssessments] = useState<DailyAssessment[]>([]);
  const [reflections, setReflections] = useState<WeeklyReflection[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [litbangSubmissions, setLitbangSubmissions] = useState<LitbangSubmission[]>([]);
  const [litbangPolls, setLitbangPolls] = useState<LitbangPoll[]>([]);
  const [myPollVotes, setMyPollVotes] = useState<LitbangPollVote[]>([]);
  const [litbangInitialTab, setLitbangInitialTab] = useState<'feedback' | 'polling'>('feedback');
  const [ackAnnKeys, setAckAnnKeys] = useState<string[]>([]);
  const [infoModalOpen, setInfoModalOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const claimedAttemptedUidRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    let unsub: (() => void) | undefined;

    ensureLocalAuthPersistence().finally(() => {
      if (!active) return;
      unsub = onAuthStateChanged(auth, async (user) => {
        setFirebaseUser(user);
        setAuthReady(true);
        if (user && user.emailVerified) {
          const lowerEmail = (user.email || '').trim().toLowerCase();
          if (isBootstrappedAdminEmail(lowerEmail)) {
            await ensureAdminBootstrap({
              uid: user.uid,
              email: user.email,
              displayName: user.displayName,
            });
          } else if (lowerEmail === BOOTSTRAPPED_PRINCIPAL_EMAIL.toLowerCase()) {
            await ensurePrincipalBootstrap({
              uid: user.uid,
              email: user.email,
              displayName: user.displayName,
            });
          }
        }
        if (!user) {
          claimedAttemptedUidRef.current = null;
          setUserProfile(null);
          setProfileModalOpen(false);
          setLogoutConfirmOpen(false);
          setProfileLoading(false);
        }
      });
    });

    return () => {
      active = false;
      if (unsub) unsub();
    };
  }, []);

  // Subscribe to public/authenticated metadata + own profile
  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    if (!firebaseUser.emailVerified) {
      setUserProfile(null);
      setProfileLoading(false);
      return;
    }

    setProfileLoading(true);
    const unsubProfile = subscribeMyProfile(firebaseUser.uid, async (prof) => {
      if (
        !prof &&
        firebaseUser.email &&
        firebaseUser.emailVerified &&
        claimedAttemptedUidRef.current !== firebaseUser.uid
      ) {
        claimedAttemptedUidRef.current = firebaseUser.uid;
        try {
          const claimed = await checkAndClaimEmailInvite({
            uid: firebaseUser.uid,
            email: firebaseUser.email,
            emailVerified: firebaseUser.emailVerified,
            displayName: firebaseUser.displayName,
          });
          if (claimed) {
            return;
          }
        } catch (err) {
          console.warn('Invite claim check failed:', err);
        }
      }
      setUserProfile(prof);
      setProfileLoading(false);
    });
    const unsubClasses = subscribeClasses(setClasses);
    const unsubRubric = subscribeRubric(setRubric);

    return () => {
      unsubProfile();
      unsubClasses();
      unsubRubric();
    };
  }, [authReady, firebaseUser]);

  // Subscribe to role-scoped collections once verified
  useEffect(() => {
    if (
      !authReady ||
      !firebaseUser ||
      !firebaseUser.emailVerified ||
      !userProfile ||
      userProfile.status !== 'verified'
    ) {
      setAllUsers([]);
      setStudents([]);
      setAssessments([]);
      setReflections([]);
      setActivityLogs([]);
      setAnnouncements([]);
      setLitbangSubmissions([]);
      setLitbangPolls([]);
      setMyPollVotes([]);
      setAckAnnKeys([]);
      setInfoModalOpen(false);
      return;
    }

    const role = userProfile.role;
    const isSuperAdminUser = role === 'admin' && isBootstrappedAdminEmail(userProfile.email);
    const unsubs: Array<() => void> = [];

    if (role === 'admin' || role === 'kepala_sekolah' || role === 'guru' || role === 'orangtua') {
      unsubs.push(subscribeStudentsByRole(firebaseUser.uid, role, setStudents));
      unsubs.push(subscribeAssessmentsByRole(firebaseUser.uid, role, setAssessments));
      unsubs.push(subscribeReflectionsByRole(firebaseUser.uid, role, setReflections));
      unsubs.push(subscribeLitbangPolls(setLitbangPolls));
    }

    if (role === 'kepala_sekolah' || isSuperAdminUser) {
      unsubs.push(subscribeAllLitbangSubmissions(setLitbangSubmissions));
    } else if (role === 'orangtua') {
      unsubs.push(subscribeLitbangForParent(firebaseUser.uid, setLitbangSubmissions));
    } else {
      setLitbangSubmissions([]);
    }

    if (role === 'orangtua') {
      unsubs.push(subscribeMyLitbangPollVotes(firebaseUser.uid, setMyPollVotes));
    } else {
      setMyPollVotes([]);
    }

    if (role === 'admin') {
      unsubs.push(subscribeAllUsers(setAllUsers));
      unsubs.push(subscribeActivityLogs(setActivityLogs));
      unsubs.push(subscribeAllAnnouncements(setAnnouncements));
    } else if (role === 'orangtua' || role === 'guru') {
      try {
        const stored = window.localStorage.getItem(`kebopkrian_ack_ann_${firebaseUser.uid}`);
        const parsed = stored ? JSON.parse(stored) : [];
        setAckAnnKeys(Array.isArray(parsed) ? parsed : []);
      } catch {
        setAckAnnKeys([]);
      }
      unsubs.push(subscribeActiveAnnouncementsForRole(role, setAnnouncements));
    } else {
      setAnnouncements([]);
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [authReady, firebaseUser, userProfile]);

  useEffect(() => {
    if (!userProfile || userProfile.status !== 'verified') return;
    if (userProfile.role !== 'orangtua' && userProfile.role !== 'guru') return;
    if (announcements.length === 0) {
      setInfoModalOpen(false);
      return;
    }
    const ackSet = new Set(ackAnnKeys);
    const hasUnread = announcements.some((item) => !ackSet.has(getAnnouncementVersionKey(item)));
    if (hasUnread) {
      setInfoModalOpen(true);
    }
  }, [announcements, ackAnnKeys, userProfile]);

  const handleAcknowledgeAnnouncements = () => {
    const uid = firebaseUser?.uid;
    const nextKeys = Array.from(
      new Set([...ackAnnKeys, ...announcements.map((item) => getAnnouncementVersionKey(item))])
    ).slice(-100);
    setAckAnnKeys(nextKeys);
    if (uid) {
      try {
        window.localStorage.setItem(`kebopkrian_ack_ann_${uid}`, JSON.stringify(nextKeys));
      } catch {
        // Ignore storage errors
      }
    }
    setInfoModalOpen(false);
  };

  const mapAuthErrorMessage = (err: unknown): string => {
    const code = (err as { code?: string })?.code;
    if (code === 'auth/unauthorized-domain') {
      const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';
      return `Domain "${currentHost}" belum masuk daftar Authorized Domains di Firebase Console. Admin sekolah perlu menambahkan domain ini pada menu Firebase Console > Authentication > Settings > Authorized domains.`;
    }
    if (code === 'auth/too-many-requests') {
      return 'Terlalu banyak percobaan login gagal. Silakan tunggu beberapa saat lalu coba lagi.';
    }
    return err instanceof Error ? err.message : String(err);
  };

  const handleAfterSignIn = async (user: FirebaseUser) => {
    if (!user.emailVerified) return;
    const lowerEmail = (user.email || '').trim().toLowerCase();
    const isBootAdmin = isBootstrappedAdminEmail(lowerEmail);
    const isBootPrincipal = lowerEmail === BOOTSTRAPPED_PRINCIPAL_EMAIL.toLowerCase();

    if (isBootAdmin) {
      await ensureAdminBootstrap({
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
      });
    } else if (isBootPrincipal) {
      await ensurePrincipalBootstrap({
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
      });
    }

    await logActivity({
      actorUid: user.uid,
      actorName: user.displayName || user.email || 'Pengguna',
      actorRole: isBootAdmin ? 'admin' : isBootPrincipal ? 'kepala_sekolah' : 'pending',
      actorClass: '',
      actionType: 'LOGIN',
      targetType: 'auth',
      targetId: user.uid,
      summary: `${user.displayName || user.email} masuk ke aplikasi.`,
    });
  };

  const handleGoogleLogin = async (): Promise<FirebaseUser | null> => {
    setAuthError('');
    setAuthLoading(true);
    try {
      await ensureLocalAuthPersistence();
      const cred = await signInWithPopup(auth, googleProvider);
      await handleAfterSignIn(cred.user);
      return cred.user;
    } catch (err: unknown) {
      setAuthError(mapAuthErrorMessage(err));
      return null;
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSendVerificationEmail = async () => {
    if (!auth.currentUser) return;
    await sendEmailVerification(auth.currentUser);
  };

  const handleReloadVerification = async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    await auth.currentUser.reload();
    await auth.currentUser.getIdToken(true);
    const refreshed = auth.currentUser;
    if (refreshed.emailVerified) {
      setFirebaseUser(refreshed);
      await handleAfterSignIn(refreshed);
      return true;
    }
    return false;
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      setActivePage('dashboard');
      setProfileModalOpen(false);
      setLogoutConfirmOpen(false);
      await signOut(auth);
    } finally {
      setLoggingOut(false);
    }
  };

  if (!authReady || (firebaseUser && profileLoading)) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <p className="font-display text-lg font-bold text-[#1B365D]">SD BOPKRI Gondolayu</p>
          <p className="text-sm text-slate-500">Memuat data pemantauan Kebopkrian...</p>
        </div>
      </div>
    );
  }

  if (!firebaseUser || !firebaseUser.emailVerified || !userProfile || userProfile.status !== 'verified') {
    return (
      <AuthPortal
        firebaseUser={firebaseUser}
        userProfile={userProfile}
        classes={classes}
        authLoading={authLoading}
        authError={authError}
        onGoogleLogin={handleGoogleLogin}
        onSendVerificationEmail={handleSendVerificationEmail}
        onReloadVerification={handleReloadVerification}
        onLogout={handleLogout}
      />
    );
  }

  const roleDisplay =
    userProfile.role === 'admin'
      ? 'Admin Sekolah'
      : userProfile.role === 'kepala_sekolah'
      ? 'Kepala Sekolah'
      : userProfile.role === 'guru'
      ? `Guru Kelas (${userProfile.assignedClasses.join(', ') || '-'})`
      : `Orang Tua/Wali (${userProfile.assignedClasses[0] || '-'})`;

  const defaultManualRole: ManualRoleTab =
    userProfile.role === 'guru'
      ? 'guru'
      : userProfile.role === 'kepala_sekolah'
      ? 'kepala_sekolah'
      : 'orangtua';

  const isParentOrTeacher = userProfile.role === 'orangtua' || userProfile.role === 'guru';
  const isSuperAdmin =
    userProfile.role === 'admin' && isBootstrappedAdminEmail(userProfile.email);
  const canViewAllLitbang = userProfile.role === 'kepala_sekolah' || isSuperAdmin;
  const canAccessFeedbackSection = userProfile.role === 'orangtua' || canViewAllLitbang;
  const canAccessLitbang = true;
  const activePollsCount = litbangPolls.filter((p) => p.active).length;
  const ackSet = new Set(ackAnnKeys);
  const unreadAnnKeys = new Set(
    announcements
      .map((item) => getAnnouncementVersionKey(item))
      .filter((key) => !ackSet.has(key))
  );

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Bar Contract: 3 zones */}
      <header className="bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-10 py-3.5 flex items-center justify-between gap-4 no-print">
        <div className="flex items-center gap-2.5 shrink-0">
          <img
            src={bogotaLogo}
            alt="Logo SD BOPKRI Gondolayu"
            referrerPolicy="no-referrer"
            className="w-8 h-8 rounded-full bg-white p-0.5 border border-slate-200 object-contain shrink-0"
          />
          <span className="font-display text-lg font-bold tracking-tight text-[#1B365D] whitespace-nowrap shrink-0">
            SD BOPKRI Gondolayu
          </span>
        </div>

        <button
          type="button"
          onClick={() => setProfileModalOpen(true)}
          title="Klik untuk mengedit profil Anda"
          className="hidden xl:flex items-center gap-2.5 text-xs text-slate-600 truncate rounded-lg px-2.5 py-1.5 hover:bg-slate-100 transition-colors focus-visible:outline-2 focus-visible:outline-[#1B365D]"
        >
          <span className="font-semibold text-slate-900 truncate">{userProfile.fullName}</span>
          <span aria-hidden="true">·</span>
          <span className="whitespace-nowrap">{roleDisplay}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono text-slate-500 truncate">{userProfile.email}</span>
        </button>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <nav
            aria-label="Menu Utama"
            className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg"
          >
            <button
              type="button"
              onClick={() => setActivePage('dashboard')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activePage === 'dashboard'
                  ? 'bg-white text-[#1B365D] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              <span>Dasbor</span>
            </button>
            <button
              type="button"
              onClick={() => setActivePage('manual')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activePage === 'manual'
                  ? 'bg-white text-[#1B365D] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Manual Book</span>
            </button>
          </nav>

          {isParentOrTeacher && announcements.length > 0 && (
            <button
              type="button"
              onClick={() => setInfoModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1B365D] bg-white border border-[#1B365D]/30 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Megaphone className="w-3.5 h-3.5" />
              <span>Info Sekolah ({announcements.length})</span>
            </button>
          )}

          {canAccessLitbang && (
            <button
              type="button"
              onClick={() => {
                if (activePage === 'litbang') {
                  setActivePage('dashboard');
                } else {
                  setLitbangInitialTab(canAccessFeedbackSection ? 'feedback' : 'polling');
                  setActivePage('litbang');
                }
              }}
              aria-label="Litbang Sekolah"
              title="Litbang — Usulan, Masukan & Polling Sekolah"
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#1B365D] ${
                activePage === 'litbang'
                  ? 'bg-[#1B365D] text-white border-[#1B365D]'
                  : 'text-slate-700 bg-white border-slate-300 hover:bg-slate-50'
              }`}
            >
              <MessageSquarePlus
                className={`w-3.5 h-3.5 ${
                  activePage === 'litbang' ? 'text-white' : 'text-[#1B365D]'
                }`}
              />
              <span className="hidden sm:inline">
                Litbang{activePollsCount > 0 ? ` · ${activePollsCount}` : ''}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setProfileModalOpen(true)}
            aria-label="Edit Profil"
            title="Edit Profil Akun"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#1B365D]"
          >
            <UserCog className="w-3.5 h-3.5 text-[#1B365D]" />
            <span className="hidden sm:inline">Edit Profil</span>
          </button>

          <button
            type="button"
            onClick={() => setLogoutConfirmOpen(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Keluar</span>
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-10 py-6 lg:py-8">
        {activePage === 'manual' ? (
          <ManualBook
            defaultRole={defaultManualRole}
            rubric={rubric}
            onBack={() => setActivePage('dashboard')}
          />
        ) : activePage === 'litbang' && canAccessLitbang ? (
          <LitbangPortal
            profile={userProfile}
            isSuperAdmin={isSuperAdmin}
            isViewerOnly={canViewAllLitbang}
            canAccessFeedbackSection={canAccessFeedbackSection}
            students={students}
            classes={classes}
            submissions={litbangSubmissions}
            polls={litbangPolls}
            myVotes={myPollVotes}
            initialSubTab={litbangInitialTab}
            onBack={() => setActivePage('dashboard')}
          />
        ) : (
          <div className="space-y-8">
            {userProfile.role === 'admin' && (
              <AdminDashboard
                adminProfile={userProfile}
                users={allUsers}
                classes={classes}
                students={students}
                assessments={assessments}
                reflections={reflections}
                rubric={rubric}
                activityLogs={activityLogs}
                announcements={announcements}
              />
            )}
            {userProfile.role === 'kepala_sekolah' && (
              <PrincipalDashboard
                profile={userProfile}
                classes={classes}
                students={students}
                assessments={assessments}
                reflections={reflections}
                rubric={rubric}
              />
            )}
            {userProfile.role === 'guru' && (
              <TeacherDashboard
                profile={userProfile}
                students={students}
                assessments={assessments}
                reflections={reflections}
                rubric={rubric}
              />
            )}
            {userProfile.role === 'orangtua' && (
              <ParentDashboard
                profile={userProfile}
                students={students}
                assessments={assessments}
                reflections={reflections}
                rubric={rubric}
              />
            )}

            <LitbangPollingSection
              profile={userProfile}
              isSuperAdmin={isSuperAdmin}
              polls={litbangPolls}
              myVotes={myPollVotes}
              compact
              onOpenFullLitbang={() => {
                setLitbangInitialTab('polling');
                setActivePage('litbang');
              }}
            />
          </div>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white px-6 lg:px-10 py-4 text-xs text-slate-500 no-print">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
          <span>SD BOPKRI Gondolayu · {SCHOOL_CONTACT_LINE}</span>
          <span>Pemantauan Nilai-Nilai Kebopkrian</span>
        </div>
      </footer>

      {isParentOrTeacher && (
        <InfoBlastModal
          isOpen={infoModalOpen}
          announcements={announcements}
          unreadKeys={unreadAnnKeys}
          userRole={userProfile.role as 'orangtua' | 'guru'}
          onAcknowledgeAndClose={handleAcknowledgeAnnouncements}
        />
      )}

      <EditProfileModal
        isOpen={profileModalOpen}
        profile={userProfile}
        linkedStudents={userProfile.role === 'orangtua' ? students : []}
        onClose={() => setProfileModalOpen(false)}
      />

      {logoutConfirmOpen && (
        <div
          className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4 no-print"
          role="dialog"
          aria-modal="true"
          aria-labelledby="logout-confirm-title"
        >
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-slate-100 text-[#1B365D] shrink-0">
                <LogOut className="w-5 h-5" />
              </div>
              <div className="space-y-1.5">
                <h2 id="logout-confirm-title" className="text-base font-bold text-slate-900">
                  Keluar dari Perangkat Ini?
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Akun Anda tetap login secara permanen di perangkat ini selama Anda tidak memilih keluar. Jika Anda hanya ingin membuka aplikasi di perangkat lain, cukup login di perangkat tersebut tanpa keluar dari sini.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                disabled={loggingOut}
                onClick={() => setLogoutConfirmOpen(false)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50"
              >
                Tetap Login
              </button>
              <button
                type="button"
                disabled={loggingOut}
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1B365D] rounded-lg hover:bg-[#142847] disabled:opacity-50"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{loggingOut ? 'Keluar...' : 'Ya, Keluar'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
