import { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User as FirebaseUser } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { LogOut } from 'lucide-react';
import { auth, db, googleProvider, signInAnonymously } from './firebase';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  DEFAULT_CATEGORIES,
  DEFAULT_CLASSES,
  DEFAULT_INDICATORS,
  DEFAULT_INSTRUCTIONS,
  DEFAULT_REFLECTION_PROMPTS,
} from './constants/rubricDefaults';
import {
  checkAndClaimEmailInvite,
  ensureAdminBootstrap,
  logActivity,
  subscribeActivityLogs,
  subscribeAllUsers,
  subscribeAssessmentsByRole,
  subscribeClasses,
  subscribeMyProfile,
  subscribeReflectionsByRole,
  subscribeRubric,
  subscribeStudentsByRole,
} from './services/firestoreService';
import {
  ActivityLog,
  ClassRoom,
  DailyAssessment,
  RubricConfig,
  Student,
  UserProfile,
  WeeklyReflection,
} from './types';
import { AdminDashboard } from './components/AdminDashboard';
import { AuthPortal } from './components/AuthPortal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ParentDashboard } from './components/ParentDashboard';
import { TeacherDashboard } from './components/TeacherDashboard';

function MainApp() {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);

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
  const claimedAttemptedUidRef = useRef<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user && user.email === BOOTSTRAPPED_ADMIN_EMAIL && user.emailVerified) {
        await ensureAdminBootstrap({
          uid: user.uid,
          email: user.email,
          displayName: user.displayName,
        });
      }
      if (!user) {
        claimedAttemptedUidRef.current = null;
        setUserProfile(null);
        setProfileLoading(false);
      }
    });
    return () => unsub();
  }, []);

  // Subscribe to public/authenticated metadata + own profile
  useEffect(() => {
    if (!authReady || !firebaseUser) return;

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
    if (!authReady || !firebaseUser || !userProfile || userProfile.status !== 'verified') {
      setAllUsers([]);
      setStudents([]);
      setAssessments([]);
      setReflections([]);
      setActivityLogs([]);
      return;
    }

    const role = userProfile.role;
    const unsubs: Array<() => void> = [];

    if (role === 'admin' || role === 'guru' || role === 'orangtua') {
      unsubs.push(subscribeStudentsByRole(firebaseUser.uid, role, setStudents));
      unsubs.push(subscribeAssessmentsByRole(firebaseUser.uid, role, setAssessments));
      unsubs.push(subscribeReflectionsByRole(firebaseUser.uid, role, setReflections));
    }

    if (role === 'admin') {
      unsubs.push(subscribeAllUsers(setAllUsers));
      unsubs.push(subscribeActivityLogs(setActivityLogs));
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [authReady, firebaseUser, userProfile]);

  const handleGoogleLogin = async (): Promise<FirebaseUser | null> => {
    setAuthError('');
    setAuthLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (cred.user.email === BOOTSTRAPPED_ADMIN_EMAIL && cred.user.emailVerified) {
        await ensureAdminBootstrap({
          uid: cred.user.uid,
          email: cred.user.email,
          displayName: cred.user.displayName,
        });
      }
      await logActivity({
        actorUid: cred.user.uid,
        actorName: cred.user.displayName || cred.user.email || 'Pengguna',
        actorRole: cred.user.email === BOOTSTRAPPED_ADMIN_EMAIL ? 'admin' : 'pending',
        actorClass: '',
        actionType: 'LOGIN',
        targetType: 'auth',
        targetId: cred.user.uid,
        summary: `${cred.user.displayName || cred.user.email} masuk ke aplikasi.`,
      });
      return cred.user;
    } catch (err: any) {
      let msg = err instanceof Error ? err.message : String(err);
      if (err?.code === 'auth/unauthorized-domain') {
        msg = `Galat Firebase: (auth/unauthorized-domain). Domain pratinjau saat ini belum diotorisasi di Firebase Console. Untuk mengatasinya, tambahkan domain ini ke Firebase Console > Authentication > Settings > Authorized domains. Sebagai alternatif instan tanpa konfigurasi, gunakan tombol "Akses Cepat Mode Demo" di bawah untuk menguji aplikasi secara langsung!`;
      }
      setAuthError(msg);
      return null;
    } finally {
      setAuthLoading(false);
    }
  };

  const handleDemoLogin = async (demoRole: 'admin' | 'guru' | 'orangtua') => {
    setAuthError('');
    setAuthLoading(true);
    try {
      const cred = await signInAnonymously(auth);
      const uid = cred.user.uid;
      const email =
        demoRole === 'admin'
          ? BOOTSTRAPPED_ADMIN_EMAIL
          : demoRole === 'guru'
          ? 'guru.demo@bopkri.sch.id'
          : 'ortu.demo@bopkri.sch.id';
      const fullName =
        demoRole === 'admin'
          ? 'Administrator Sekolah (Demo)'
          : demoRole === 'guru'
          ? 'Ibu Maria Susanti, S.Pd. (Demo)'
          : 'Bapak Budi Santoso (Demo)';

      const userRef = doc(db, 'users', uid);
      const userSnap = await getDoc(userRef);
      if (!userSnap.exists()) {
        await setDoc(userRef, {
          uid,
          email,
          fullName,
          role: demoRole,
          requestedRole: demoRole === 'admin' ? 'admin' : demoRole === 'guru' ? 'guru' : 'orangtua',
          status: 'verified',
          assignedClasses: demoRole === 'guru' ? ['3A', '3B'] : demoRole === 'orangtua' ? ['3A'] : [],
          requestedClass: '3A',
          requestedStudentName: demoRole === 'orangtua' ? 'Yohanes Pratama' : '',
          relationship: demoRole === 'orangtua' ? 'Ayah' : '',
          nipOrId: demoRole === 'guru' ? 'G-3A-DEMO' : '',
          rejectionReason: '',
          verifiedBy: 'system',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (demoRole === 'admin') {
        await ensureAdminBootstrap({ uid, email, displayName: fullName });
      }

      await logActivity({
        actorUid: uid,
        actorName: fullName,
        actorRole: demoRole,
        actorClass: '3A',
        actionType: 'DEMO_LOGIN',
        targetType: 'auth',
        targetId: uid,
        summary: `${fullName} masuk menggunakan Mode Akses Cepat (${demoRole}).`,
      });
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Gagal masuk mode demo.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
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

  if (!firebaseUser || !userProfile || userProfile.status !== 'verified') {
    return (
      <AuthPortal
        firebaseUser={firebaseUser}
        userProfile={userProfile}
        classes={classes}
        authLoading={authLoading}
        authError={authError}
        onGoogleLogin={handleGoogleLogin}
        onDemoLogin={handleDemoLogin}
        onLogout={handleLogout}
      />
    );
  }

  const roleDisplay =
    userProfile.role === 'admin'
      ? 'Admin Sekolah'
      : userProfile.role === 'guru'
      ? `Guru Kelas (${userProfile.assignedClasses.join(', ') || '-'})`
      : `Orang Tua/Wali (${userProfile.assignedClasses[0] || '-'})`;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Bar Contract: 3 zones */}
      <header className="bg-white border-b border-slate-200 px-6 lg:px-10 py-3.5 flex items-center justify-between gap-8 no-print">
        <span className="font-display text-lg font-bold tracking-tight text-[#1B365D] whitespace-nowrap shrink-0">
          SD BOPKRI Gondolayu
        </span>

        <div className="hidden md:flex items-center gap-4 text-xs text-slate-600 truncate">
          <span className="font-semibold text-slate-900 truncate">{userProfile.fullName}</span>
          <span aria-hidden="true">·</span>
          <span className="whitespace-nowrap">{roleDisplay}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono text-slate-500 truncate">{userProfile.email}</span>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            Keluar
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-10 py-6 lg:py-8">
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
      </main>

      <footer className="border-t border-slate-200 bg-white px-6 lg:px-10 py-4 text-xs text-slate-500 no-print">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
          <span>SD BOPKRI Gondolayu · Pemantauan Nilai-Nilai Kebopkrian</span>
          <span>Sinkronisasi Real-Time Berbasis Kelas & Peran</span>
        </div>
      </footer>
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
