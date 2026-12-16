import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { updateProfile } from 'firebase/auth';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  BOOTSTRAPPED_PRINCIPAL_EMAIL,
  DEFAULT_CATEGORIES,
  DEFAULT_CLASSES,
  DEFAULT_INDICATORS,
  DEFAULT_INSTRUCTIONS,
  DEFAULT_REFLECTION_PROMPTS,
  getCurrentSemesterInfo,
  getIsoWeekNumber,
  isBootstrappedAdminEmail,
  isLegacyInstructions,
  isLegacyNineIndicatorRubric,
  isLegacyThreeReflectionPrompts,
  LEGACY_CLASS_ID_MAP,
  mapLegacyClassId,
  normalizeCheckValue,
} from '../constants/rubricDefaults';
import {
  ActivityLog,
  ActivitySeverity,
  Announcement,
  AnnouncementPriority,
  AnnouncementTargetRole,
  ChecklistStatus,
  CheckValue,
  ClassRoom,
  ClassRoster,
  ClassRosterEntry,
  DailyAssessment,
  EmailInvite,
  LitbangCategory,
  LitbangPoll,
  LitbangPollVote,
  LitbangSubmission,
  RubricConfig,
  Student,
  UserProfile,
  UserRole,
  VALIDATION_LIMITS,
  VerificationStatus,
  WeeklyReflection,
} from '../types';

function clampStr(val: string | undefined | null, maxLen: number): string {
  return (val || '').trim().slice(0, maxLen);
}

function sanitizeId(id: string): string {
  const cleaned = id.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, VALIDATION_LIMITS.ID_MAX);
  return cleaned || `id_${Date.now()}`;
}

function sanitizeClassDocId(classId: string): string {
  const mapped = mapLegacyClassId(classId);
  if (/^[0-9]+\.[0-9]+$/.test(mapped)) {
    return mapped.slice(0, VALIDATION_LIMITS.CLASS_ID_MAX);
  }
  const cleaned = (classId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_.\-]/g, '_')
    .replace(/\.{2,}/g, '_')
    .slice(0, VALIDATION_LIMITS.CLASS_ID_MAX);
  return cleaned || '1.1';
}

export function emailToInviteKey(email: string): string {
  const cleaned = email
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '_')
    .slice(0, VALIDATION_LIMITS.ID_MAX);
  return cleaned || `invite_${Date.now()}`;
}

export function normalizeClassId(raw: string): string {
  return mapLegacyClassId(raw).slice(0, VALIDATION_LIMITS.CLASS_ID_MAX);
}

export function normalizeStudentNameForClaim(name: string): string {
  return (name || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function buildStudentNameClaimId(classId: string, studentName: string): string {
  const safeClass = sanitizeClassDocId(classId).replace(/[^a-zA-Z0-9_-]/g, '_');
  const normName = normalizeStudentNameForClaim(studentName).replace(/\s+/g, '_');
  return sanitizeId(`nm_${safeClass}__${normName || 'siswa'}`);
}

export function buildStudentIdClaimId(studentId: string): string {
  return sanitizeId(`sid_${sanitizeId(studentId)}`);
}

async function syncStudentClaimForStudent(student: {
  id: string;
  classId: string;
  studentName: string;
  parentUid: string;
}) {
  try {
    const cleanId = sanitizeId(student.id);
    const cleanClass = sanitizeClassDocId(student.classId);
    const normName =
      clampStr(normalizeStudentNameForClaim(student.studentName), VALIDATION_LIMITS.NAME_MAX) || 'siswa';
    const idClaimId = buildStudentIdClaimId(cleanId);
    const nameClaimId = buildStudentNameClaimId(cleanClass, student.studentName);
    const claimIds = Array.from(new Set([idClaimId, nameClaimId]));

    if (!student.parentUid || student.parentUid.trim() === '') {
      for (const cid of claimIds) {
        const ref = doc(db, 'student_claims', cid);
        const snap = await getDoc(ref);
        if (snap.exists() && (snap.data()?.studentId === cleanId || cid === idClaimId)) {
          await deleteDoc(ref);
        }
      }
      return;
    }

    const claimedByUid = sanitizeId(student.parentUid);
    for (const cid of claimIds) {
      await setDoc(doc(db, 'student_claims', cid), {
        claimId: cid,
        studentId: cleanId,
        classId: cleanClass,
        normalizedName: normName,
        claimedByUid,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    console.warn('Student claim sync warning:', err);
  }
}

async function backfillStudentClaimsIfEmpty() {
  try {
    const existingClaims = await getDocs(query(collection(db, 'student_claims'), limit(1)));
    if (!existingClaims.empty) return;
    const studentsSnap = await getDocs(collection(db, 'students'));
    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
    for (const sDoc of studentsSnap.docs) {
      const sData = sDoc.data() as Student;
      if (!sData.parentUid || sData.parentUid.trim() === '') continue;
      const cleanId = sanitizeId(sData.id || sDoc.id);
      const cleanClass = sanitizeClassDocId(sData.classId);
      const normName =
        clampStr(normalizeStudentNameForClaim(sData.studentName), VALIDATION_LIMITS.NAME_MAX) || 'siswa';
      const claimedByUid = sanitizeId(sData.parentUid);
      const claimIds = Array.from(
        new Set([buildStudentIdClaimId(cleanId), buildStudentNameClaimId(cleanClass, sData.studentName)])
      );
      for (const cid of claimIds) {
        ops.push((batch) => {
          batch.set(doc(db, 'student_claims', cid), {
            claimId: cid,
            studentId: cleanId,
            classId: cleanClass,
            normalizedName: normName,
            claimedByUid,
            updatedAt: serverTimestamp(),
          });
        });
      }
    }
    if (ops.length > 0) {
      await commitBatchOps(ops);
    }
  } catch (err) {
    console.warn('Student claims backfill skipped:', err);
  }
}

async function commitBatchOps(
  ops: Array<(batch: ReturnType<typeof writeBatch>) => void>
) {
  const CHUNK_SIZE = 400;
  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const batch = writeBatch(db);
    const slice = ops.slice(i, i + CHUNK_SIZE);
    for (const op of slice) {
      op(batch);
    }
    await batch.commit();
  }
}

export function buildRosterEntriesForClass(students: Student[], classId: string): ClassRosterEntry[] {
  return students
    .filter((s) => s.classId === classId && s.active !== false)
    .sort((a, b) => a.studentName.localeCompare(b.studentName))
    .slice(0, 100)
    .map((s) => ({
      id: sanitizeId(s.id),
      studentName: clampStr(s.studentName, VALIDATION_LIMITS.NAME_MAX) || 'Siswa',
      studentNumber: clampStr(s.studentNumber, VALIDATION_LIMITS.STUDENT_NUM_MAX),
      linked: Boolean(s.parentUid && s.parentUid.trim() !== ''),
    }));
}

export async function syncClassRosterFromStudents(classId: string, allStudents?: Student[]) {
  const cleanClassId = sanitizeClassDocId(classId);
  const path = `class_rosters/${cleanClassId}`;
  try {
    let classStudents: Student[];
    if (allStudents) {
      classStudents = allStudents.filter((s) => s.classId === cleanClassId || s.classId === classId);
    } else {
      const snap = await getDocs(query(collection(db, 'students'), where('classId', '==', cleanClassId)));
      classStudents = snap.docs.map((d) => d.data() as Student);
    }
    const entries = buildRosterEntriesForClass(classStudents, cleanClassId);
    await setDoc(doc(db, 'class_rosters', cleanClassId), {
      classId: cleanClassId,
      students: entries,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function syncAllClassRosters(allStudents: Student[]) {
  try {
    const classIds = new Set<string>(DEFAULT_CLASSES.map((c) => c.id));
    for (const s of allStudents) {
      if (s.classId) classIds.add(sanitizeClassDocId(s.classId));
    }
    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
    for (const cid of classIds) {
      const cleanCid = sanitizeClassDocId(cid);
      const entries = buildRosterEntriesForClass(allStudents, cleanCid);
      ops.push((batch) => {
        batch.set(doc(db, 'class_rosters', cleanCid), {
          classId: cleanCid,
          students: entries,
          updatedAt: serverTimestamp(),
        });
      });
    }
    await commitBatchOps(ops);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'class_rosters');
  }
}

export async function logActivity(params: {
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  actorClass: string;
  actionType: string;
  targetType: string;
  targetId: string;
  summary: string;
  severity?: ActivitySeverity;
}) {
  try {
    await addDoc(collection(db, 'activity_logs'), {
      actorUid: sanitizeId(params.actorUid),
      actorName: clampStr(params.actorName, VALIDATION_LIMITS.NAME_MAX) || 'Pengguna',
      actorRole: params.actorRole,
      actorClass: clampStr(params.actorClass, VALIDATION_LIMITS.CLASS_ID_MAX),
      actionType: clampStr(params.actionType, 50),
      targetType: clampStr(params.targetType, 50),
      targetId: clampStr(params.targetId, VALIDATION_LIMITS.ID_MAX),
      summary: clampStr(params.summary, VALIDATION_LIMITS.SUMMARY_MAX),
      severity: params.severity || 'info',
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.warn('Activity log skipped:', err);
  }
}

export async function ensureAdminBootstrap(user: {
  uid: string;
  email: string | null;
  displayName: string | null;
}) {
  if (!isBootstrappedAdminEmail(user.email)) return;
  const normalizedEmail = (user.email || '').trim().toLowerCase();
  try {
    const adminRef = doc(db, 'admins', user.uid);
    const adminSnap = await getDoc(adminRef);
    if (!adminSnap.exists()) {
      await setDoc(adminRef, {
        uid: user.uid,
        email: clampStr(normalizedEmail, VALIDATION_LIMITS.EMAIL_MAX),
        displayName: clampStr(user.displayName || 'Administrator Sekolah', VALIDATION_LIMITS.NAME_MAX),
        createdAt: serverTimestamp(),
      });
    }

    const userRef = doc(db, 'users', user.uid);
    const userSnap = await getDoc(userRef);
    if (!userSnap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        email: clampStr(normalizedEmail, VALIDATION_LIMITS.EMAIL_MAX),
        fullName: clampStr(user.displayName || 'Admin SD BOPKRI Gondolayu', VALIDATION_LIMITS.NAME_MAX),
        role: 'admin',
        requestedRole: 'admin',
        status: 'verified',
        assignedClasses: [],
        requestedClass: '',
        requestedStudentName: '',
        relationship: '',
        nipOrId: 'ADMIN',
        rejectionReason: '',
        verifiedBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existingData = userSnap.data() as Partial<UserProfile>;
      if (existingData.role !== 'admin' || existingData.status !== 'verified') {
        await updateDoc(userRef, {
          role: 'admin',
          requestedRole: 'admin',
          status: 'verified',
          assignedClasses: [],
          rejectionReason: '',
          verifiedBy: user.uid,
          updatedAt: serverTimestamp(),
        });
      }
    }

    await seedInitialSchoolData(user.uid);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
  }
}

export async function ensurePrincipalBootstrap(user: {
  uid: string;
  email: string | null;
  displayName: string | null;
}) {
  if (!user.email || user.email.trim().toLowerCase() !== BOOTSTRAPPED_PRINCIPAL_EMAIL) return;
  const normalizedEmail = user.email.trim().toLowerCase();
  try {
    const principalRef = doc(db, 'principals', user.uid);
    const principalSnap = await getDoc(principalRef);
    if (!principalSnap.exists()) {
      await setDoc(principalRef, {
        uid: user.uid,
        email: clampStr(normalizedEmail, VALIDATION_LIMITS.EMAIL_MAX),
        displayName: clampStr(
          user.displayName || 'Fransiscus Xaverius (Kepala Sekolah)',
          VALIDATION_LIMITS.NAME_MAX
        ),
        createdAt: serverTimestamp(),
      });
    }

    const userRef = doc(db, 'users', user.uid);
    const userSnap = await getDoc(userRef);
    if (!userSnap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        email: clampStr(normalizedEmail, VALIDATION_LIMITS.EMAIL_MAX),
        fullName: clampStr(
          user.displayName || 'Fransiscus Xaverius (Kepala Sekolah)',
          VALIDATION_LIMITS.NAME_MAX
        ),
        role: 'kepala_sekolah',
        requestedRole: 'kepala_sekolah',
        status: 'verified',
        assignedClasses: [],
        requestedClass: '',
        requestedStudentName: '',
        relationship: '',
        nipOrId: 'KEPALA_SEKOLAH',
        rejectionReason: '',
        verifiedBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
  }
}

export async function ensureLatestDefaultRubric(adminUid: string) {
  try {
    const rubricRef = doc(db, 'rubric_config', 'default');
    const rubricSnap = await getDoc(rubricRef);
    if (!rubricSnap.exists()) {
      await setDoc(rubricRef, {
        title: 'LEMBAR PEMANTAUAN PENERAPAN NILAI-NILAI KEBOPKRIAN',
        subtitle: 'Pembiasaan Karakter Siswa di Lingkungan Rumah & Sekolah — SD BOPKRI Gondolayu',
        instructions: DEFAULT_INSTRUCTIONS,
        reflectionPrompts: DEFAULT_REFLECTION_PROMPTS,
        indicators: DEFAULT_INDICATORS,
        categories: DEFAULT_CATEGORIES,
        updatedBy: adminUid,
        updatedAt: serverTimestamp(),
      });
      return;
    }

    const existing = rubricSnap.data() as RubricConfig;
    const needsIndicatorsUpgrade = isLegacyNineIndicatorRubric(existing.indicators);
    const needsPromptsUpgrade = isLegacyThreeReflectionPrompts(existing.reflectionPrompts);
    const needsInstructionsUpgrade = isLegacyInstructions(existing.instructions);

    if (needsIndicatorsUpgrade || needsPromptsUpgrade || needsInstructionsUpgrade) {
      await setDoc(rubricRef, {
        title: existing.title || 'LEMBAR PEMANTAUAN PENERAPAN NILAI-NILAI KEBOPKRIAN',
        subtitle:
          existing.subtitle ||
          'Pembiasaan Karakter Siswa di Lingkungan Rumah & Sekolah — SD BOPKRI Gondolayu',
        instructions: needsInstructionsUpgrade
          ? DEFAULT_INSTRUCTIONS
          : Array.isArray(existing.instructions) && existing.instructions.length > 0
          ? existing.instructions
          : DEFAULT_INSTRUCTIONS,
        reflectionPrompts: needsPromptsUpgrade
          ? DEFAULT_REFLECTION_PROMPTS
          : Array.isArray(existing.reflectionPrompts) && existing.reflectionPrompts.length > 0
          ? existing.reflectionPrompts
          : DEFAULT_REFLECTION_PROMPTS,
        indicators: needsIndicatorsUpgrade ? DEFAULT_INDICATORS : existing.indicators,
        categories:
          Array.isArray(existing.categories) && existing.categories.length > 0
            ? existing.categories
            : DEFAULT_CATEGORIES,
        updatedBy: adminUid,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'rubric_config/default');
  }
}

export async function seedInitialSchoolData(adminUid: string) {
  try {
    await ensureLatestDefaultRubric(adminUid);

    const classesSnap = await getDocs(collection(db, 'classes'));
    if (classesSnap.empty) {
      const batch = writeBatch(db);
      for (const cls of DEFAULT_CLASSES) {
        batch.set(doc(db, 'classes', cls.id), {
          id: cls.id,
          name: cls.name,
          grade: cls.grade,
          teacherUids: [],
          teacherNames: [],
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } else {
      await migrateLegacyClassNamesIfNeeded(adminUid);
    }
    await backfillStudentClaimsIfEmpty();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'rubric_config/default');
  }
}

export async function migrateLegacyClassNamesIfNeeded(adminUid: string) {
  try {
    const classesSnap = await getDocs(collection(db, 'classes'));
    const existingIds = new Set(classesSnap.docs.map((d) => d.id));
    const hasLegacyClassDocs = classesSnap.docs.some((d) => Boolean(LEGACY_CLASS_ID_MAP[d.id]));
    const missingNewClassDocs = DEFAULT_CLASSES.some((c) => !existingIds.has(c.id));

    if (!hasLegacyClassDocs && !missingNewClassDocs) {
      return;
    }

    const mapClassValue = (val: string | undefined): string => {
      if (!val) return '';
      return LEGACY_CLASS_ID_MAP[val.trim().toUpperCase()] || val.trim();
    };

    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

    // 1. Migrate users (assignedClasses & requestedClass)
    const usersSnap = await getDocs(collection(db, 'users'));
    const updatedUsers: UserProfile[] = [];
    usersSnap.forEach((uDoc) => {
      const uData = uDoc.data() as UserProfile;
      const mappedAssigned = (uData.assignedClasses || []).map((c) => mapClassValue(c));
      const mappedRequested = mapClassValue(uData.requestedClass);
      const changed =
        JSON.stringify(mappedAssigned) !== JSON.stringify(uData.assignedClasses || []) ||
        mappedRequested !== (uData.requestedClass || '');
      if (changed) {
        ops.push((batch) =>
          batch.update(uDoc.ref, {
            assignedClasses: mappedAssigned,
            requestedClass: mappedRequested,
            updatedAt: serverTimestamp(),
          })
        );
      }
      updatedUsers.push({
        ...uData,
        assignedClasses: mappedAssigned,
        requestedClass: mappedRequested,
      });
    });

    // 2. Migrate unclaimed/existing email_invites
    const invitesSnap = await getDocs(collection(db, 'email_invites'));
    invitesSnap.forEach((iDoc) => {
      const iData = iDoc.data() as EmailInvite;
      const mappedAssigned = (iData.assignedClasses || []).map((c) => mapClassValue(c));
      const mappedRequested = mapClassValue(iData.requestedClass);
      if (
        JSON.stringify(mappedAssigned) !== JSON.stringify(iData.assignedClasses || []) ||
        mappedRequested !== (iData.requestedClass || '')
      ) {
        ops.push((batch) =>
          batch.update(iDoc.ref, {
            assignedClasses: mappedAssigned,
            requestedClass: mappedRequested,
            updatedAt: serverTimestamp(),
          })
        );
      }
    });

    // 3. Migrate students & compute synced teacher UIDs per new class
    const teacherMap: Record<string, { uids: string[]; names: string[] }> = {};
    for (const cls of DEFAULT_CLASSES) {
      teacherMap[cls.id] = { uids: [], names: [] };
    }
    for (const u of updatedUsers) {
      if (u.role === 'guru' && u.status === 'verified') {
        for (const cid of u.assignedClasses) {
          if (!teacherMap[cid]) teacherMap[cid] = { uids: [], names: [] };
          if (teacherMap[cid].uids.length < 10 && !teacherMap[cid].uids.includes(u.uid)) {
            teacherMap[cid].uids.push(u.uid);
            teacherMap[cid].names.push(u.fullName);
          }
        }
      }
    }

    const studentsSnap = await getDocs(collection(db, 'students'));
    const migratedStudents: Student[] = [];
    studentsSnap.forEach((sDoc) => {
      const sData = sDoc.data() as Student;
      const nextClassId = mapClassValue(sData.classId) || '1.1';
      const nextTeachers = teacherMap[nextClassId]?.uids || sData.teacherUids || [];
      if (
        nextClassId !== sData.classId ||
        JSON.stringify(nextTeachers) !== JSON.stringify(sData.teacherUids || [])
      ) {
        ops.push((batch) =>
          batch.update(sDoc.ref, {
            classId: nextClassId,
            teacherUids: nextTeachers,
            updatedAt: serverTimestamp(),
          })
        );
      }
      migratedStudents.push({ ...sData, classId: nextClassId, teacherUids: nextTeachers });
    });

    // 4. Migrate daily_assessments
    const assessSnap = await getDocs(collection(db, 'daily_assessments'));
    assessSnap.forEach((aDoc) => {
      const aData = aDoc.data() as DailyAssessment;
      const nextClassId = mapClassValue(aData.classId) || aData.classId;
      if (nextClassId !== aData.classId) {
        ops.push((batch) =>
          batch.update(aDoc.ref, {
            classId: nextClassId,
            updatedAt: serverTimestamp(),
          })
        );
      }
    });

    // 5. Migrate weekly_reflections
    const reflectSnap = await getDocs(collection(db, 'weekly_reflections'));
    reflectSnap.forEach((rDoc) => {
      const rData = rDoc.data() as WeeklyReflection;
      const nextClassId = mapClassValue(rData.classId) || rData.classId;
      if (nextClassId !== rData.classId) {
        ops.push((batch) =>
          batch.update(rDoc.ref, {
            classId: nextClassId,
            updatedAt: serverTimestamp(),
          })
        );
      }
    });

    // 6. Write new 1.1..6.2 classes and rebuild class_rosters
    for (const cls of DEFAULT_CLASSES) {
      const info = teacherMap[cls.id] || { uids: [], names: [] };
      ops.push((batch) =>
        batch.set(doc(db, 'classes', cls.id), {
          id: cls.id,
          name: cls.name,
          grade: cls.grade,
          teacherUids: info.uids,
          teacherNames: info.names,
          updatedAt: serverTimestamp(),
        })
      );
      const entries = buildRosterEntriesForClass(migratedStudents, cls.id);
      ops.push((batch) =>
        batch.set(doc(db, 'class_rosters', cls.id), {
          classId: cls.id,
          students: entries,
          updatedAt: serverTimestamp(),
        })
      );
    }

    // 7. Remove legacy 1A..6B class & roster docs
    for (const legacyId of Object.keys(LEGACY_CLASS_ID_MAP)) {
      if (existingIds.has(legacyId)) {
        ops.push((batch) => batch.delete(doc(db, 'classes', legacyId)));
      }
      ops.push((batch) => batch.delete(doc(db, 'class_rosters', legacyId)));
    }

    if (ops.length > 0) {
      await commitBatchOps(ops);
      await logActivity({
        actorUid: adminUid,
        actorName: 'Sistem',
        actorRole: 'admin',
        actorClass: '',
        actionType: 'CLASS_NAMES_MIGRATED',
        targetType: 'classes',
        targetId: '1.1-6.2',
        summary: 'Migrasi otomatis nama kelas dari format 1A–6B menjadi 1.1–6.2.',
      });
    }
  } catch (err) {
    console.warn('Legacy class migration skipped/deferred:', err);
  }
}

export async function registerUserProfile(params: {
  uid: string;
  email: string;
  fullName: string;
  requestedRole: 'orangtua' | 'guru';
  requestedClass: string;
  requestedStudentId?: string;
  requestedStudentName: string;
  relationship: string;
  nipOrId: string;
  isResubmit?: boolean;
}): Promise<{ autoRejected: boolean; rejectionReason?: string }> {
  const path = `users/${params.uid}`;
  const cleanClass = clampStr(params.requestedClass, VALIDATION_LIMITS.CLASS_ID_MAX) || '1.1';
  const cleanName = clampStr(params.fullName, VALIDATION_LIMITS.NAME_MAX);
  const cleanStudentName = clampStr(params.requestedStudentName, VALIDATION_LIMITS.NAME_MAX);
  const cleanRel = clampStr(
    params.relationship || (params.requestedRole === 'orangtua' ? 'Orang Tua/Wali' : 'Guru Kelas'),
    VALIDATION_LIMITS.RELATIONSHIP_MAX
  );
  const cleanNip = clampStr(params.nipOrId, VALIDATION_LIMITS.NIP_MAX);
  const selectedStudentId = params.requestedStudentId ? sanitizeId(params.requestedStudentId) : '';

  const performAutoRejectRegistration = async (studentLabel: string): Promise<string> => {
    const displayStudent = clampStr(studentLabel || cleanStudentName || 'Siswa', VALIDATION_LIMITS.NAME_MAX);
    const rejectionReason = clampStr(
      `Ditolak otomatis oleh sistem: Murid "${displayStudent}" (Kelas ${cleanClass}) sudah terdaftar dengan akun lain. Pilih murid lain yang belum terdaftar atau masuk menggunakan akun yang sudah terhubung.`,
      VALIDATION_LIMITS.REASON_MAX
    );

    const userRef = doc(db, 'users', params.uid);
    const existingSnap = await getDoc(userRef);

    if (existingSnap.exists()) {
      await updateDoc(userRef, {
        fullName: cleanName,
        role: 'pending',
        requestedRole: 'orangtua',
        status: 'rejected',
        assignedClasses: [],
        requestedClass: cleanClass,
        requestedStudentId: selectedStudentId,
        requestedStudentName: displayStudent,
        relationship: cleanRel,
        nipOrId: cleanNip,
        rejectionReason,
        verifiedBy: 'auto_system',
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(userRef, {
        uid: params.uid,
        email: clampStr(params.email, VALIDATION_LIMITS.EMAIL_MAX),
        fullName: cleanName,
        role: 'pending',
        requestedRole: 'orangtua',
        status: 'rejected',
        assignedClasses: [],
        requestedClass: cleanClass,
        requestedStudentId: selectedStudentId,
        requestedStudentName: displayStudent,
        relationship: cleanRel,
        nipOrId: cleanNip,
        rejectionReason,
        verifiedBy: 'auto_system',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await logActivity({
      actorUid: params.uid,
      actorName: cleanName,
      actorRole: 'pending',
      actorClass: cleanClass,
      actionType: 'AUTO_REGISTRATION_REJECTED',
      targetType: 'user',
      targetId: params.uid,
      summary: `Sistem menolak otomatis pendaftaran ${cleanName} (${params.email}) karena murid "${displayStudent}" di Kelas ${cleanClass} sudah terdaftar dengan akun lain.`,
      severity: 'warning',
    });

    return rejectionReason;
  };

  try {
    if (params.requestedRole === 'orangtua') {
      const normalizedInputName = normalizeStudentNameForClaim(cleanStudentName);
      let effectiveSelectedStudentId = selectedStudentId;
      let resolvedStudentName = cleanStudentName;

      // 1. Check class roster (catches already-linked roster students by ID or by typed name)
      const rosterSnap = await getDoc(doc(db, 'class_rosters', sanitizeClassDocId(cleanClass)));
      if (rosterSnap.exists()) {
        const rosterData = rosterSnap.data() as ClassRoster;
        const rosterList = Array.isArray(rosterData.students) ? rosterData.students : [];

        if (selectedStudentId) {
          const matchedById = rosterList.find((s) => s.id === selectedStudentId);
          if (matchedById) {
            resolvedStudentName = resolvedStudentName || matchedById.studentName;
            if (matchedById.linked) {
              const reason = await performAutoRejectRegistration(matchedById.studentName);
              return { autoRejected: true, rejectionReason: reason };
            }
          }
        }

        if (normalizedInputName) {
          const matchedByName = rosterList.find(
            (s) => normalizeStudentNameForClaim(s.studentName) === normalizedInputName
          );
          if (matchedByName) {
            resolvedStudentName = matchedByName.studentName;
            if (matchedByName.linked) {
              const reason = await performAutoRejectRegistration(matchedByName.studentName);
              return { autoRejected: true, rejectionReason: reason };
            }
            if (!effectiveSelectedStudentId) {
              effectiveSelectedStudentId = sanitizeId(matchedByName.id);
            }
          }
        }
      }

      // 2. Check non-PII student_claims locks (catches self-registered duplicates even before admin sync)
      const normNameForClaim =
        clampStr(normalizeStudentNameForClaim(resolvedStudentName || cleanStudentName), VALIDATION_LIMITS.NAME_MAX) ||
        'siswa';
      const nameClaimId = buildStudentNameClaimId(cleanClass, resolvedStudentName || cleanStudentName);
      const nameClaimSnap = await getDoc(doc(db, 'student_claims', nameClaimId));
      if (nameClaimSnap.exists()) {
        const claimData = nameClaimSnap.data();
        if (claimData?.claimedByUid && claimData.claimedByUid !== params.uid) {
          const reason = await performAutoRejectRegistration(resolvedStudentName || cleanStudentName);
          return { autoRejected: true, rejectionReason: reason };
        }
      }

      const idClaimId = effectiveSelectedStudentId ? buildStudentIdClaimId(effectiveSelectedStudentId) : '';
      const idClaimSnap = idClaimId ? await getDoc(doc(db, 'student_claims', idClaimId)) : null;
      if (idClaimSnap?.exists()) {
        const claimData = idClaimSnap.data();
        if (claimData?.claimedByUid && claimData.claimedByUid !== params.uid) {
          const reason = await performAutoRejectRegistration(resolvedStudentName || cleanStudentName);
          return { autoRejected: true, rejectionReason: reason };
        }
      }

      const targetStudentId =
        effectiveSelectedStudentId ||
        sanitizeId(`stu_${params.uid.slice(0, 16)}_${Date.now().toString(36)}`);
      const isLinkingExisting = Boolean(effectiveSelectedStudentId);

      let teacherUids: string[] = [];
      if (!isLinkingExisting) {
        const classSnap = await getDoc(doc(db, 'classes', cleanClass));
        if (classSnap.exists()) {
          const cData = classSnap.data() as ClassRoom;
          teacherUids = Array.isArray(cData.teacherUids) ? cData.teacherUids.slice(0, 10) : [];
        }
      }

      const batch = writeBatch(db);
      const userRef = doc(db, 'users', params.uid);
      const stuRef = doc(db, 'students', targetStudentId);
      const finalStudentName = clampStr(resolvedStudentName || cleanStudentName || `Siswa (${cleanName})`, VALIDATION_LIMITS.NAME_MAX);

      if (params.isResubmit) {
        batch.update(userRef, {
          fullName: cleanName,
          role: 'orangtua',
          requestedRole: 'orangtua',
          status: 'verified',
          assignedClasses: [cleanClass],
          requestedClass: cleanClass,
          requestedStudentId: targetStudentId,
          requestedStudentName: finalStudentName,
          relationship: cleanRel,
          nipOrId: cleanNip,
          rejectionReason: '',
          verifiedBy: 'auto_parent',
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(userRef, {
          uid: params.uid,
          email: clampStr(params.email, VALIDATION_LIMITS.EMAIL_MAX),
          fullName: cleanName,
          role: 'orangtua',
          requestedRole: 'orangtua',
          status: 'verified',
          assignedClasses: [cleanClass],
          requestedClass: cleanClass,
          requestedStudentId: targetStudentId,
          requestedStudentName: finalStudentName,
          relationship: cleanRel,
          nipOrId: cleanNip,
          rejectionReason: '',
          verifiedBy: 'auto_parent',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (isLinkingExisting) {
        batch.update(stuRef, {
          parentUid: params.uid,
          parentName: cleanName,
          relationship: cleanRel,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(stuRef, {
          id: targetStudentId,
          studentName: finalStudentName,
          studentNumber: '',
          classId: cleanClass,
          parentUid: params.uid,
          parentName: cleanName,
          relationship: cleanRel,
          teacherUids,
          active: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const targetIdClaimId = buildStudentIdClaimId(targetStudentId);
      const claimIdsToWrite = Array.from(new Set([targetIdClaimId, nameClaimId]));
      for (const cid of claimIdsToWrite) {
        const claimRef = doc(db, 'student_claims', cid);
        const existingClaimSnap =
          cid === nameClaimId ? nameClaimSnap : cid === idClaimId ? idClaimSnap : null;
        if (existingClaimSnap?.exists() && existingClaimSnap.data()?.claimedByUid === params.uid) {
          batch.update(claimRef, {
            classId: cleanClass,
            normalizedName: normNameForClaim,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(claimRef, {
            claimId: cid,
            studentId: targetStudentId,
            classId: cleanClass,
            normalizedName: normNameForClaim,
            claimedByUid: params.uid,
            updatedAt: serverTimestamp(),
          });
        }
      }

      try {
        await batch.commit();
      } catch (commitErr) {
        const rawCommitMsg =
          commitErr instanceof Error ? commitErr.message.toLowerCase() : String(commitErr).toLowerCase();
        if (
          rawCommitMsg.includes('permission') ||
          rawCommitMsg.includes('already-exists') ||
          rawCommitMsg.includes('failed-precondition') ||
          rawCommitMsg.includes('not-found') ||
          rawCommitMsg.includes('no document to update')
        ) {
          const reason = await performAutoRejectRegistration(finalStudentName);
          return { autoRejected: true, rejectionReason: reason };
        }
        throw commitErr;
      }

      await logActivity({
        actorUid: params.uid,
        actorName: cleanName,
        actorRole: 'orangtua',
        actorClass: cleanClass,
        actionType: 'PARENT_AUTO_VERIFIED',
        targetType: 'user',
        targetId: params.uid,
        summary: `Orang Tua/Wali ${cleanName} mendaftar untuk kelas ${cleanClass}${finalStudentName ? ` (Siswa: ${finalStudentName})` : ''} dan langsung aktif tanpa persetujuan admin.`,
      });
      return { autoRejected: false };
    }

    const ref = doc(db, 'users', params.uid);
    if (params.isResubmit) {
      await updateDoc(ref, {
        fullName: cleanName,
        requestedRole: params.requestedRole,
        requestedClass: cleanClass,
        requestedStudentId: '',
        requestedStudentName: '',
        relationship: cleanRel,
        nipOrId: cleanNip,
        status: 'pending',
        rejectionReason: '',
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid: params.uid,
        email: clampStr(params.email, VALIDATION_LIMITS.EMAIL_MAX),
        fullName: cleanName,
        role: 'pending',
        requestedRole: params.requestedRole,
        status: 'pending',
        assignedClasses: [],
        requestedClass: cleanClass,
        requestedStudentId: '',
        requestedStudentName: '',
        relationship: cleanRel,
        nipOrId: cleanNip,
        rejectionReason: '',
        verifiedBy: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await logActivity({
      actorUid: params.uid,
      actorName: cleanName,
      actorRole: 'pending',
      actorClass: cleanClass,
      actionType: 'REGISTER_REQUEST',
      targetType: 'user',
      targetId: params.uid,
      summary: `Pengajuan registrasi sebagai Guru Kelas untuk kelas ${cleanClass}.`,
    });
    return { autoRejected: false };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    return { autoRejected: false };
  }
}

export async function syncClassTeacherAssignments(allUsers: UserProfile[]) {
  try {
    const verifiedTeachers = allUsers.filter((u) => u.role === 'guru' && u.status === 'verified');
    const classTeacherMap: Record<string, { uids: string[]; names: string[] }> = {};

    for (const cls of DEFAULT_CLASSES) {
      classTeacherMap[cls.id] = { uids: [], names: [] };
    }

    for (const t of verifiedTeachers) {
      for (const cid of t.assignedClasses) {
        if (!classTeacherMap[cid]) {
          classTeacherMap[cid] = { uids: [], names: [] };
        }
        if (classTeacherMap[cid].uids.length < 10 && !classTeacherMap[cid].uids.includes(t.uid)) {
          classTeacherMap[cid].uids.push(t.uid);
          classTeacherMap[cid].names.push(t.fullName);
        }
      }
    }

    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];

    for (const [cid, info] of Object.entries(classTeacherMap)) {
      const def = DEFAULT_CLASSES.find((c) => c.id === cid);
      ops.push((batch) => {
        batch.set(
          doc(db, 'classes', cid),
          {
            id: cid,
            name: def ? def.name : `Kelas ${cid}`,
            grade: def ? def.grade : Number(cid.split('.')[0]) || Number(cid.replace(/\D/g, '').charAt(0)) || 1,
            teacherUids: info.uids,
            teacherNames: info.names,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      });
    }

    const studentsSnap = await getDocs(collection(db, 'students'));
    studentsSnap.forEach((sDoc) => {
      const sData = sDoc.data() as Student;
      const teacherUids = classTeacherMap[sData.classId]?.uids || [];
      ops.push((batch) => batch.update(sDoc.ref, { teacherUids, updatedAt: serverTimestamp() }));
    });

    const assessmentsSnap = await getDocs(collection(db, 'daily_assessments'));
    assessmentsSnap.forEach((aDoc) => {
      const aData = aDoc.data() as DailyAssessment;
      const teacherUids = classTeacherMap[aData.classId]?.uids || [];
      ops.push((batch) => batch.update(aDoc.ref, { teacherUids, updatedAt: serverTimestamp() }));
    });

    const reflectionsSnap = await getDocs(collection(db, 'weekly_reflections'));
    reflectionsSnap.forEach((rDoc) => {
      const rData = rDoc.data() as WeeklyReflection;
      const teacherUids = classTeacherMap[rData.classId]?.uids || [];
      ops.push((batch) => batch.update(rDoc.ref, { teacherUids, updatedAt: serverTimestamp() }));
    });

    await commitBatchOps(ops);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'classes');
  }
}

async function syncStudentParentUidOnRecords(studentId: string, parentUid: string, parentName: string) {
  const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
  const assessSnap = await getDocs(query(collection(db, 'daily_assessments'), where('studentId', '==', studentId)));
  assessSnap.forEach((d) => {
    ops.push((batch) =>
      batch.update(d.ref, {
        parentUid,
        parentName,
        updatedAt: serverTimestamp(),
      })
    );
  });
  const refSnap = await getDocs(query(collection(db, 'weekly_reflections'), where('studentId', '==', studentId)));
  refSnap.forEach((d) => {
    ops.push((batch) =>
      batch.update(d.ref, {
        parentUid,
        parentName,
        updatedAt: serverTimestamp(),
      })
    );
  });
  if (ops.length > 0) {
    await commitBatchOps(ops);
  }
}

export async function adminVerifyOrUpdateUser(params: {
  adminUid: string;
  adminName: string;
  targetUser: UserProfile;
  newFullName: string;
  newRole: UserRole;
  newStatus: VerificationStatus;
  newAssignedClasses: string[];
  targetStudentId?: string;
  newStudentName: string;
  newRelationship: string;
  newNipOrId: string;
  newPhone?: string;
  rejectionReason: string;
  allUsers: UserProfile[];
  existingStudents: Student[];
}) {
  const path = `users/${params.targetUser.uid}`;
  try {
    const cleanClasses = params.newAssignedClasses.slice(0, 12);
    const chosenStudentId = params.targetStudentId
      ? sanitizeId(params.targetStudentId)
      : params.targetUser.requestedStudentId || '';

    const updatePayload: Record<string, unknown> = {
      fullName: clampStr(params.newFullName, VALIDATION_LIMITS.NAME_MAX),
      role: params.newRole,
      status: params.newStatus,
      assignedClasses: cleanClasses,
      requestedClass: cleanClasses[0] || params.targetUser.requestedClass,
      requestedStudentId: params.newRole === 'orangtua' ? chosenStudentId : '',
      requestedStudentName: clampStr(params.newStudentName, VALIDATION_LIMITS.NAME_MAX),
      relationship: clampStr(params.newRelationship, VALIDATION_LIMITS.RELATIONSHIP_MAX),
      nipOrId: clampStr(params.newNipOrId, VALIDATION_LIMITS.NIP_MAX),
      rejectionReason: clampStr(params.rejectionReason, VALIDATION_LIMITS.REASON_MAX),
      verifiedBy: params.newStatus === 'verified' ? params.adminUid : params.targetUser.verifiedBy,
      updatedAt: serverTimestamp(),
    };
    if (params.newPhone !== undefined) {
      updatePayload.phone = clampStr(params.newPhone, VALIDATION_LIMITS.PHONE_MAX);
    }

    await updateDoc(doc(db, 'users', params.targetUser.uid), updatePayload);

    if (params.newRole === 'admin' && params.newStatus === 'verified') {
      await setDoc(doc(db, 'admins', params.targetUser.uid), {
        uid: params.targetUser.uid,
        email: params.targetUser.email,
        displayName: clampStr(params.newFullName, VALIDATION_LIMITS.NAME_MAX),
        createdAt: serverTimestamp(),
      });
    } else if (params.newRole === 'kepala_sekolah' && params.newStatus === 'verified') {
      await setDoc(doc(db, 'principals', params.targetUser.uid), {
        uid: params.targetUser.uid,
        email: params.targetUser.email,
        displayName: clampStr(params.newFullName, VALIDATION_LIMITS.NAME_MAX),
        createdAt: serverTimestamp(),
      });
    }

    const updatedUsersList = params.allUsers.map((u) =>
      u.uid === params.targetUser.uid
        ? {
            ...u,
            fullName: params.newFullName,
            role: params.newRole,
            status: params.newStatus,
            assignedClasses: cleanClasses,
          }
        : u
    );

    let linkedStudentIdForInvite = '';
    const affectedClasses = new Set<string>();

    if (params.newRole === 'orangtua' && params.newStatus === 'verified') {
      const targetClassId = cleanClasses[0] || params.targetUser.requestedClass || '1.1';
      affectedClasses.add(targetClassId);

      const teacherUids = updatedUsersList
        .filter((u) => u.role === 'guru' && u.status === 'verified' && u.assignedClasses.includes(targetClassId))
        .map((u) => u.uid)
        .slice(0, 10);

      const stuName = clampStr(
        params.newStudentName || params.targetUser.requestedStudentName || 'Siswa Baru',
        VALIDATION_LIMITS.NAME_MAX
      );
      const cleanParentName = clampStr(params.newFullName, VALIDATION_LIMITS.NAME_MAX);
      const cleanRel = clampStr(params.newRelationship || 'Orang Tua/Wali', VALIDATION_LIMITS.RELATIONSHIP_MAX);

      // Prefer explicit targetStudentId -> already linked to this parent -> unlinked student matching name & class
      const byTargetId = chosenStudentId
        ? params.existingStudents.find((s) => s.id === chosenStudentId)
        : undefined;
      const byParent = params.existingStudents.find((s) => s.parentUid === params.targetUser.uid);
      const byNameMatch = params.existingStudents.find(
        (s) =>
          s.classId === targetClassId &&
          !s.parentUid &&
          s.studentName.trim().toLowerCase() === stuName.trim().toLowerCase()
      );

      const studentToUpdate = byTargetId || byParent || byNameMatch;

      if (studentToUpdate) {
        affectedClasses.add(studentToUpdate.classId);
        linkedStudentIdForInvite = studentToUpdate.id;
        const nextStuName = byTargetId ? studentToUpdate.studentName : stuName;
        const nextClassId = byTargetId ? studentToUpdate.classId : targetClassId;
        await updateDoc(doc(db, 'students', studentToUpdate.id), {
          studentName: nextStuName,
          classId: nextClassId,
          parentUid: params.targetUser.uid,
          parentName: cleanParentName,
          relationship: cleanRel,
          teacherUids,
          updatedAt: serverTimestamp(),
        });
        await syncStudentParentUidOnRecords(studentToUpdate.id, params.targetUser.uid, cleanParentName);
        await syncStudentClaimForStudent({
          id: studentToUpdate.id,
          classId: nextClassId,
          studentName: nextStuName,
          parentUid: params.targetUser.uid,
        });
      } else {
        const studentId = sanitizeId(`stu_${params.targetUser.uid.slice(0, 16)}_${Date.now().toString(36)}`);
        linkedStudentIdForInvite = studentId;
        await setDoc(doc(db, 'students', studentId), {
          id: studentId,
          studentName: stuName,
          studentNumber: '',
          classId: targetClassId,
          parentUid: params.targetUser.uid,
          parentName: cleanParentName,
          relationship: cleanRel,
          teacherUids,
          active: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await syncStudentClaimForStudent({
          id: studentId,
          classId: targetClassId,
          studentName: stuName,
          parentUid: params.targetUser.uid,
        });
      }
    }

    if (params.targetUser.uid.startsWith('pre_')) {
      const inviteKey = emailToInviteKey(params.targetUser.email);
      const inviteRef = doc(db, 'email_invites', inviteKey);
      const inviteSnap = await getDoc(inviteRef);
      if (inviteSnap.exists()) {
        const inviteData = inviteSnap.data() as EmailInvite;
        if (!inviteData.claimedUid) {
          const linkedIds =
            params.newRole === 'orangtua' && linkedStudentIdForInvite
              ? [linkedStudentIdForInvite]
              : params.newRole === 'guru' && params.newStatus === 'verified'
              ? params.existingStudents
                  .filter((s) => cleanClasses.includes(s.classId))
                  .map((s) => s.id)
                  .slice(0, 100)
              : [];
          await updateDoc(inviteRef, {
            fullName: clampStr(params.newFullName, VALIDATION_LIMITS.NAME_MAX),
            role: params.newRole,
            requestedRole: params.newRole === 'pending' ? params.targetUser.requestedRole : params.newRole,
            status: params.newStatus,
            assignedClasses: cleanClasses,
            requestedClass: cleanClasses[0] || params.targetUser.requestedClass,
            requestedStudentId: params.newRole === 'orangtua' ? chosenStudentId : '',
            requestedStudentName: clampStr(params.newStudentName, VALIDATION_LIMITS.NAME_MAX),
            relationship: clampStr(params.newRelationship, VALIDATION_LIMITS.RELATIONSHIP_MAX),
            nipOrId: clampStr(params.newNipOrId, VALIDATION_LIMITS.NIP_MAX),
            linkedStudentId: linkedStudentIdForInvite || inviteData.linkedStudentId,
            linkedStudentIds: linkedIds,
            updatedAt: serverTimestamp(),
          });
        }
      }
    }

    await syncClassTeacherAssignments(updatedUsersList);
    for (const cid of affectedClasses) {
      await syncClassRosterFromStudents(cid);
    }

    await logActivity({
      actorUid: params.adminUid,
      actorName: params.adminName,
      actorRole: 'admin',
      actorClass: cleanClasses.join(', '),
      actionType: params.newStatus === 'verified' ? 'USER_VERIFIED' : 'USER_UPDATED',
      targetType: 'user',
      targetId: params.targetUser.uid,
      summary: `Admin memperbarui akun ${params.newFullName} (${params.newRole}, status: ${params.newStatus}, kelas: ${cleanClasses.join(', ') || '-'}).`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function adminCreateUser(params: {
  adminUid: string;
  adminName: string;
  email: string;
  fullName: string;
  role: 'orangtua' | 'guru' | 'kepala_sekolah' | 'admin';
  status: VerificationStatus;
  assignedClasses: string[];
  existingStudentId?: string;
  studentName: string;
  relationship: string;
  nipOrId: string;
  phone?: string;
  allUsers: UserProfile[];
  existingStudents: Student[];
}) {
  const normalizedEmail = clampStr(params.email, VALIDATION_LIMITS.EMAIL_MAX).toLowerCase();
  if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    throw new Error('Masukkan alamat email Google yang valid.');
  }
  const cleanName = clampStr(params.fullName, VALIDATION_LIMITS.NAME_MAX);
  if (cleanName.length < 2) {
    throw new Error('Nama lengkap minimal 2 karakter.');
  }
  if (params.allUsers.some((u) => u.email.trim().toLowerCase() === normalizedEmail)) {
    throw new Error('Email tersebut sudah terdaftar pada daftar pengguna.');
  }

  const preUserId = sanitizeId(`pre_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`);
  const inviteKey = emailToInviteKey(normalizedEmail);
  const path = `users/${preUserId}`;

  const cleanClasses =
    params.role === 'orangtua'
      ? [params.assignedClasses[0] || '1.1']
      : params.role === 'guru'
      ? params.assignedClasses.length > 0
        ? params.assignedClasses.slice(0, 12)
        : ['1.1']
      : [];
  const effectiveRole: UserRole = params.status === 'verified' ? params.role : 'pending';
  const targetClassId = cleanClasses[0] || '1.1';
  const existingStu = params.existingStudentId
    ? params.existingStudents.find((s) => s.id === params.existingStudentId)
    : undefined;
  const cleanStudentName =
    params.role === 'orangtua'
      ? clampStr(existingStu ? existingStu.studentName : params.studentName, VALIDATION_LIMITS.NAME_MAX)
      : '';
  const cleanStudentId = params.role === 'orangtua' && existingStu ? existingStu.id : '';
  const cleanRelationship =
    params.role === 'orangtua'
      ? clampStr(params.relationship || 'Orang Tua/Wali', VALIDATION_LIMITS.RELATIONSHIP_MAX)
      : '';
  const cleanNip =
    params.role === 'guru'
      ? clampStr(params.nipOrId, VALIDATION_LIMITS.NIP_MAX)
      : params.role === 'kepala_sekolah'
      ? clampStr(params.nipOrId || 'KEPALA_SEKOLAH', VALIDATION_LIMITS.NIP_MAX)
      : params.role === 'admin'
      ? clampStr(params.nipOrId || 'ADMIN', VALIDATION_LIMITS.NIP_MAX)
      : '';
  const cleanPhone = clampStr(params.phone || '', VALIDATION_LIMITS.PHONE_MAX);

  try {
    const newUserPayload = {
      uid: preUserId,
      email: normalizedEmail,
      fullName: cleanName,
      role: effectiveRole,
      requestedRole: params.role,
      status: params.status,
      assignedClasses: cleanClasses,
      requestedClass: params.role === 'admin' || params.role === 'kepala_sekolah' ? '' : targetClassId,
      requestedStudentId: cleanStudentId,
      requestedStudentName: cleanStudentName,
      relationship: cleanRelationship,
      nipOrId: cleanNip,
      phone: cleanPhone,
      rejectionReason: '',
      verifiedBy: params.status === 'verified' ? params.adminUid : '',
    };

    await setDoc(doc(db, 'users', preUserId), {
      ...newUserPayload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const updatedUsersList: UserProfile[] = [
      ...params.allUsers,
      {
        ...newUserPayload,
        createdAt: null,
        updatedAt: null,
      },
    ];

    let linkedStudentId = '';
    let linkedStudentIds: string[] = [];

    if (effectiveRole === 'orangtua' && params.status === 'verified') {
      const teacherUids = updatedUsersList
        .filter((u) => u.role === 'guru' && u.status === 'verified' && u.assignedClasses.includes(targetClassId))
        .map((u) => u.uid)
        .slice(0, 10);

      const unlinkedMatch =
        existingStu ||
        params.existingStudents.find(
          (s) =>
            s.classId === targetClassId &&
            !s.parentUid &&
            cleanStudentName &&
            s.studentName.trim().toLowerCase() === cleanStudentName.toLowerCase()
        );

      if (unlinkedMatch) {
        await updateDoc(doc(db, 'students', unlinkedMatch.id), {
          parentUid: preUserId,
          parentName: cleanName,
          relationship: cleanRelationship || 'Orang Tua/Wali',
          teacherUids,
          updatedAt: serverTimestamp(),
        });
        await syncStudentParentUidOnRecords(unlinkedMatch.id, preUserId, cleanName);
        await syncStudentClaimForStudent({
          id: unlinkedMatch.id,
          classId: unlinkedMatch.classId || targetClassId,
          studentName: unlinkedMatch.studentName,
          parentUid: preUserId,
        });
        linkedStudentId = unlinkedMatch.id;
        linkedStudentIds = [unlinkedMatch.id];
      } else {
        const studentId = sanitizeId(`stu_${preUserId.slice(0, 16)}_${Date.now().toString(36)}`);
        const stuName = cleanStudentName || `Siswa (${cleanName})`;

        await setDoc(doc(db, 'students', studentId), {
          id: studentId,
          studentName: stuName,
          studentNumber: '',
          classId: targetClassId,
          parentUid: preUserId,
          parentName: cleanName,
          relationship: cleanRelationship || 'Orang Tua/Wali',
          teacherUids,
          active: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await syncStudentClaimForStudent({
          id: studentId,
          classId: targetClassId,
          studentName: stuName,
          parentUid: preUserId,
        });

        linkedStudentId = studentId;
        linkedStudentIds = [studentId];
      }

      // Keep unclaimed guru invites for this class up to date with the studentId
      const preTeachers = updatedUsersList.filter(
        (u) => u.uid.startsWith('pre_') && u.role === 'guru' && u.status === 'verified' && u.assignedClasses.includes(targetClassId)
      );
      for (const preGuru of preTeachers) {
        const gInviteRef = doc(db, 'email_invites', emailToInviteKey(preGuru.email));
        const gInviteSnap = await getDoc(gInviteRef);
        if (gInviteSnap.exists()) {
          const gData = gInviteSnap.data() as EmailInvite;
          if (!gData.claimedUid && !gData.linkedStudentIds.includes(linkedStudentId) && gData.linkedStudentIds.length < 100) {
            await updateDoc(gInviteRef, {
              linkedStudentIds: [...gData.linkedStudentIds, linkedStudentId],
              updatedAt: serverTimestamp(),
            });
          }
        }
      }

      await syncClassRosterFromStudents(targetClassId);
    } else if (effectiveRole === 'guru' && params.status === 'verified') {
      linkedStudentIds = params.existingStudents
        .filter((s) => cleanClasses.includes(s.classId))
        .map((s) => s.id)
        .slice(0, 100);
    }

    await setDoc(doc(db, 'email_invites', inviteKey), {
      inviteKey,
      email: normalizedEmail,
      preUserId,
      fullName: cleanName,
      role: effectiveRole,
      requestedRole: params.role,
      status: params.status,
      assignedClasses: cleanClasses,
      requestedClass: params.role === 'admin' || params.role === 'kepala_sekolah' ? '' : targetClassId,
      requestedStudentId: cleanStudentId,
      requestedStudentName: cleanStudentName,
      relationship: cleanRelationship,
      nipOrId: cleanNip,
      linkedStudentId,
      linkedStudentIds,
      createdBy: params.adminUid,
      claimedUid: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (effectiveRole === 'guru' && params.status === 'verified') {
      await syncClassTeacherAssignments(updatedUsersList);
    }

    await logActivity({
      actorUid: params.adminUid,
      actorName: params.adminName,
      actorRole: 'admin',
      actorClass: cleanClasses.join(', '),
      actionType: 'USER_CREATED_BY_ADMIN',
      targetType: 'user',
      targetId: preUserId,
      summary: `Admin menambahkan pengguna baru ${cleanName} (${normalizedEmail}) sebagai ${params.role} (${params.status}) untuk kelas ${cleanClasses.join(', ') || '-'}.`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function superAdminDeleteUser(params: {
  adminUid: string;
  adminEmail: string;
  adminName: string;
  targetUser: UserProfile;
  reason?: string;
  allUsers: UserProfile[];
}) {
  if (!isBootstrappedAdminEmail(params.adminEmail)) {
    throw new Error('Hanya Superadmin yang memiliki hak akses untuk menghapus pengguna.');
  }

  const normalizedTargetEmail = (params.targetUser.email || '').trim().toLowerCase();
  if (
    params.targetUser.uid === params.adminUid ||
    isBootstrappedAdminEmail(normalizedTargetEmail)
  ) {
    throw new Error('Akun Superadmin utama tidak dapat dihapus.');
  }

  const path = `users/${params.targetUser.uid}`;
  try {
    const adminRef = doc(db, 'admins', params.targetUser.uid);
    const adminSnap = await getDoc(adminRef);
    if (adminSnap.exists()) {
      await deleteDoc(adminRef);
    }

    const principalRef = doc(db, 'principals', params.targetUser.uid);
    const principalSnap = await getDoc(principalRef);
    if (principalSnap.exists()) {
      await deleteDoc(principalRef);
    }

    const linkedStudentsSnap = await getDocs(
      query(collection(db, 'students'), where('parentUid', '==', params.targetUser.uid))
    );
    const affectedClasses = new Set<string>();
    for (const sDoc of linkedStudentsSnap.docs) {
      const sData = sDoc.data() as Student;
      await updateDoc(sDoc.ref, {
        parentUid: '',
        parentName: 'Belum Terhubung',
        relationship: 'Orang Tua/Wali',
        updatedAt: serverTimestamp(),
      });
      await syncStudentParentUidOnRecords(sDoc.id, '', 'Belum Terhubung');
      await syncStudentClaimForStudent({
        id: sDoc.id,
        classId: sData.classId,
        studentName: sData.studentName,
        parentUid: '',
      });
      if (sData.classId) {
        affectedClasses.add(sData.classId);
      }
    }

    for (const cid of affectedClasses) {
      await syncClassRosterFromStudents(cid);
    }

    const remainingUsers = params.allUsers.filter((u) => u.uid !== params.targetUser.uid);
    if (
      params.targetUser.role === 'guru' ||
      (params.targetUser.assignedClasses && params.targetUser.assignedClasses.length > 0)
    ) {
      await syncClassTeacherAssignments(remainingUsers);
    }

    if (normalizedTargetEmail) {
      const inviteKey = emailToInviteKey(normalizedTargetEmail);
      const inviteRef = doc(db, 'email_invites', inviteKey);
      const inviteSnap = await getDoc(inviteRef);
      if (inviteSnap.exists()) {
        await deleteDoc(inviteRef);
      }
    }

    await deleteDoc(doc(db, 'users', params.targetUser.uid));

    const cleanReason = clampStr(params.reason, VALIDATION_LIMITS.REASON_MAX);
    await logActivity({
      actorUid: params.adminUid,
      actorName: params.adminName,
      actorRole: 'admin',
      actorClass: params.targetUser.assignedClasses.join(', '),
      actionType: 'USER_DELETED_BY_SUPERADMIN',
      targetType: 'user',
      targetId: params.targetUser.uid,
      summary: `Superadmin menghapus akun ${params.targetUser.fullName} (${params.targetUser.email}, peran: ${params.targetUser.role}).${
        cleanReason ? ` Alasan: ${cleanReason}` : ''
      }`,
      severity: 'warning',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function checkAndClaimEmailInvite(firebaseUser: {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  displayName: string | null;
}): Promise<boolean> {
  if (!firebaseUser.email || !firebaseUser.emailVerified) return false;
  const inviteKey = emailToInviteKey(firebaseUser.email);
  const invitePath = `email_invites/${inviteKey}`;

  try {
    const inviteRef = doc(db, 'email_invites', inviteKey);
    const inviteSnap = await getDoc(inviteRef);
    if (!inviteSnap.exists()) return false;

    const invite = inviteSnap.data() as EmailInvite;
    if (invite.claimedUid && invite.claimedUid !== '') return false;

    const batch = writeBatch(db);

    batch.set(doc(db, 'users', firebaseUser.uid), {
      uid: firebaseUser.uid,
      email: invite.email,
      fullName: invite.fullName,
      role: invite.role,
      requestedRole: invite.requestedRole,
      status: invite.status,
      assignedClasses: invite.assignedClasses,
      requestedClass: invite.requestedClass,
      requestedStudentName: invite.requestedStudentName,
      relationship: invite.relationship,
      nipOrId: invite.nipOrId,
      rejectionReason: '',
      verifiedBy: invite.createdBy,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.update(inviteRef, {
      claimedUid: firebaseUser.uid,
      updatedAt: serverTimestamp(),
    });

    if (invite.preUserId.startsWith('pre_')) {
      batch.delete(doc(db, 'users', invite.preUserId));
    }

    if (invite.role === 'admin' && invite.status === 'verified') {
      batch.set(doc(db, 'admins', firebaseUser.uid), {
        uid: firebaseUser.uid,
        email: invite.email,
        displayName: invite.fullName,
        createdAt: serverTimestamp(),
      });
    } else if (invite.role === 'kepala_sekolah' && invite.status === 'verified') {
      batch.set(doc(db, 'principals', firebaseUser.uid), {
        uid: firebaseUser.uid,
        email: invite.email,
        displayName: invite.fullName,
        createdAt: serverTimestamp(),
      });
    }

    if (invite.role === 'orangtua' && invite.linkedStudentId) {
      const stuRef = doc(db, 'students', invite.linkedStudentId);
      const stuSnap = await getDoc(stuRef);
      if (stuSnap.exists()) {
        const stuData = stuSnap.data() as Student;
        if (stuData.parentUid === invite.preUserId) {
          batch.update(stuRef, {
            parentUid: firebaseUser.uid,
            updatedAt: serverTimestamp(),
          });
          const claimIds = Array.from(
            new Set([
              buildStudentIdClaimId(invite.linkedStudentId),
              buildStudentNameClaimId(stuData.classId, stuData.studentName),
            ])
          );
          for (const cid of claimIds) {
            const cRef = doc(db, 'student_claims', cid);
            const cSnap = await getDoc(cRef);
            if (cSnap.exists() && cSnap.data()?.claimedByUid === invite.preUserId) {
              batch.update(cRef, {
                claimedByUid: firebaseUser.uid,
                updatedAt: serverTimestamp(),
              });
            }
          }
        }
      }
    }

    if (invite.role === 'guru' && invite.status === 'verified') {
      for (const classId of invite.assignedClasses) {
        const classRef = doc(db, 'classes', classId);
        const classSnap = await getDoc(classRef);
        if (classSnap.exists()) {
          const cData = classSnap.data() as ClassRoom;
          const nextTeacherUids = [
            ...cData.teacherUids.filter((id) => id !== invite.preUserId && id !== firebaseUser.uid),
            firebaseUser.uid,
          ].slice(0, 10);
          batch.update(classRef, {
            teacherUids: nextTeacherUids,
            updatedAt: serverTimestamp(),
          });
        }
      }

      for (const stuId of invite.linkedStudentIds) {
        const stuRef = doc(db, 'students', stuId);
        const stuSnap = await getDoc(stuRef);
        if (stuSnap.exists()) {
          const sData = stuSnap.data() as Student;
          if (invite.assignedClasses.includes(sData.classId)) {
            const nextTeacherUids = [
              ...sData.teacherUids.filter((id) => id !== invite.preUserId && id !== firebaseUser.uid),
              firebaseUser.uid,
            ].slice(0, 10);
            batch.update(stuRef, {
              teacherUids: nextTeacherUids,
              updatedAt: serverTimestamp(),
            });
          }
        }
      }
    }

    await batch.commit();

    await logActivity({
      actorUid: firebaseUser.uid,
      actorName: invite.fullName,
      actorRole: invite.role,
      actorClass: invite.assignedClasses.join(', '),
      actionType: 'INVITE_CLAIMED',
      targetType: 'user',
      targetId: firebaseUser.uid,
      summary: `${invite.fullName} (${invite.email}) masuk pertama kali dan menautkan akun yang ditambahkan Admin.`,
    });

    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, invitePath);
    return false;
  }
}

export async function adminSaveStudent(params: {
  adminUid: string;
  adminName: string;
  studentId?: string;
  studentName: string;
  studentNumber: string;
  nisn?: string;
  classId: string;
  previousClassId?: string;
  parentUid: string;
  parentName: string;
  relationship: string;
  active: boolean;
  allUsers: UserProfile[];
}) {
  const id = params.studentId ? sanitizeId(params.studentId) : sanitizeId(`stu_${Date.now().toString(36)}`);
  const path = `students/${id}`;
  try {
    const teacherUids = params.allUsers
      .filter((u) => u.role === 'guru' && u.status === 'verified' && u.assignedClasses.includes(params.classId))
      .map((u) => u.uid)
      .slice(0, 10);

    const existingSnap = await getDoc(doc(db, 'students', id));
    const prevClassId = existingSnap.exists()
      ? ((existingSnap.data() as Student).classId || params.previousClassId)
      : params.previousClassId;

    const cleanNisn = clampStr(params.nisn || '', VALIDATION_LIMITS.STUDENT_NUM_MAX);

    if (existingSnap.exists()) {
      const prevStudent = existingSnap.data() as Student;
      await updateDoc(doc(db, 'students', id), {
        studentName: clampStr(params.studentName, VALIDATION_LIMITS.NAME_MAX),
        studentNumber: clampStr(params.studentNumber, VALIDATION_LIMITS.STUDENT_NUM_MAX),
        nisn: cleanNisn,
        classId: clampStr(params.classId, VALIDATION_LIMITS.CLASS_ID_MAX),
        parentUid: clampStr(params.parentUid, VALIDATION_LIMITS.ID_MAX),
        parentName: clampStr(params.parentName, VALIDATION_LIMITS.NAME_MAX),
        relationship: clampStr(params.relationship || 'Orang Tua/Wali', VALIDATION_LIMITS.RELATIONSHIP_MAX),
        teacherUids,
        active: params.active,
        updatedAt: serverTimestamp(),
      });
      if (
        prevStudent.classId !== params.classId ||
        normalizeStudentNameForClaim(prevStudent.studentName) !== normalizeStudentNameForClaim(params.studentName)
      ) {
        await syncStudentClaimForStudent({
          id,
          classId: prevStudent.classId,
          studentName: prevStudent.studentName,
          parentUid: '',
        });
      }
    } else {
      await setDoc(doc(db, 'students', id), {
        id,
        studentName: clampStr(params.studentName, VALIDATION_LIMITS.NAME_MAX),
        studentNumber: clampStr(params.studentNumber, VALIDATION_LIMITS.STUDENT_NUM_MAX),
        nisn: cleanNisn,
        classId: clampStr(params.classId, VALIDATION_LIMITS.CLASS_ID_MAX),
        parentUid: clampStr(params.parentUid, VALIDATION_LIMITS.ID_MAX),
        parentName: clampStr(params.parentName, VALIDATION_LIMITS.NAME_MAX),
        relationship: clampStr(params.relationship || 'Orang Tua/Wali', VALIDATION_LIMITS.RELATIONSHIP_MAX),
        teacherUids,
        active: params.active,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await syncStudentClaimForStudent({
      id,
      classId: params.classId,
      studentName: params.studentName,
      parentUid: params.parentUid,
    });

    // Keep unclaimed guru invites for this class synced with the student ID
    const preTeachers = params.allUsers.filter(
      (u) => u.uid.startsWith('pre_') && u.role === 'guru' && u.status === 'verified' && u.assignedClasses.includes(params.classId)
    );
    for (const preGuru of preTeachers) {
      const gInviteRef = doc(db, 'email_invites', emailToInviteKey(preGuru.email));
      const gInviteSnap = await getDoc(gInviteRef);
      if (gInviteSnap.exists()) {
        const gData = gInviteSnap.data() as EmailInvite;
        if (!gData.claimedUid && !gData.linkedStudentIds.includes(id) && gData.linkedStudentIds.length < 100) {
          await updateDoc(gInviteRef, {
            linkedStudentIds: [...gData.linkedStudentIds, id],
            updatedAt: serverTimestamp(),
          });
        }
      }
    }

    await syncClassRosterFromStudents(params.classId);
    if (prevClassId && prevClassId !== params.classId) {
      await syncClassRosterFromStudents(prevClassId);
    }

    await logActivity({
      actorUid: params.adminUid,
      actorName: params.adminName,
      actorRole: 'admin',
      actorClass: params.classId,
      actionType: existingSnap.exists() ? 'STUDENT_UPDATED' : 'STUDENT_CREATED',
      targetType: 'student',
      targetId: id,
      summary: `Admin menyimpan data siswa ${params.studentName} (Kelas ${params.classId}, Orang Tua: ${params.parentName}).`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export interface BulkImportStudentRow {
  studentName: string;
  studentNumber: string;
  nisn?: string;
  classId: string;
  parentName: string;
  relationship: string;
}

export async function adminBulkImportStudents(params: {
  adminUid: string;
  adminName: string;
  rows: BulkImportStudentRow[];
  updateExisting: boolean;
  allUsers: UserProfile[];
  existingStudents: Student[];
}): Promise<{ createdCount: number; updatedCount: number; skippedCount: number }> {
  try {
    const teacherUidsByClass: Record<string, string[]> = {};
    for (const u of params.allUsers) {
      if (u.role === 'guru' && u.status === 'verified') {
        for (const cid of u.assignedClasses) {
          if (!teacherUidsByClass[cid]) teacherUidsByClass[cid] = [];
          if (teacherUidsByClass[cid].length < 10 && !teacherUidsByClass[cid].includes(u.uid)) {
            teacherUidsByClass[cid].push(u.uid);
          }
        }
      }
    }

    const workingStudents = [...params.existingStudents];
    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
    const affectedClasses = new Set<string>();
    const newStudentIdsByClass: Record<string, string[]> = {};

    let createdCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;

    for (let idx = 0; idx < params.rows.length; idx++) {
      const row = params.rows[idx];
      const cleanName = clampStr(row.studentName, VALIDATION_LIMITS.NAME_MAX);
      const cleanClass = normalizeClassId(row.classId);
      const cleanNum = clampStr(row.studentNumber, VALIDATION_LIMITS.STUDENT_NUM_MAX);
      const cleanNisn = clampStr(row.nisn || '', VALIDATION_LIMITS.STUDENT_NUM_MAX);
      const cleanParentName = clampStr(row.parentName, VALIDATION_LIMITS.NAME_MAX);
      const cleanRel = clampStr(row.relationship || 'Orang Tua/Wali', VALIDATION_LIMITS.RELATIONSHIP_MAX);

      if (cleanName.length < 2 || !cleanClass) {
        skippedCount++;
        continue;
      }

      const teacherUids = teacherUidsByClass[cleanClass] || [];
      const existingIdx = workingStudents.findIndex(
        (s) =>
          s.classId === cleanClass &&
          (s.studentName.trim().toLowerCase() === cleanName.toLowerCase() ||
            (cleanNum && s.studentNumber && s.studentNumber.trim().toLowerCase() === cleanNum.toLowerCase()))
      );

      if (existingIdx >= 0) {
        const existingStu = workingStudents[existingIdx];
        if (!params.updateExisting) {
          skippedCount++;
          continue;
        }
        const nextParentName = cleanParentName || existingStu.parentName || 'Belum Terhubung';
        const nextRel = row.relationship ? cleanRel : existingStu.relationship || 'Orang Tua/Wali';
        const nextNum = cleanNum || existingStu.studentNumber || '';
        const nextNisn = cleanNisn || existingStu.nisn || '';

        ops.push((batch) => {
          batch.update(doc(db, 'students', existingStu.id), {
            studentName: cleanName,
            studentNumber: nextNum,
            nisn: nextNisn,
            classId: cleanClass,
            parentName: nextParentName,
            relationship: nextRel,
            teacherUids,
            active: true,
            updatedAt: serverTimestamp(),
          });
        });

        workingStudents[existingIdx] = {
          ...existingStu,
          studentName: cleanName,
          studentNumber: nextNum,
          nisn: nextNisn,
          parentName: nextParentName,
          relationship: nextRel,
          teacherUids,
          active: true,
        };
        affectedClasses.add(cleanClass);
        updatedCount++;
      } else {
        const newId = sanitizeId(
          `stu_${cleanClass}_${Date.now().toString(36)}_${idx}_${Math.random().toString(36).slice(2, 5)}`
        );
        const finalParentName = cleanParentName || 'Belum Terhubung';

        ops.push((batch) => {
          batch.set(doc(db, 'students', newId), {
            id: newId,
            studentName: cleanName,
            studentNumber: cleanNum,
            nisn: cleanNisn,
            classId: cleanClass,
            parentUid: '',
            parentName: finalParentName,
            relationship: cleanRel,
            teacherUids,
            active: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });

        workingStudents.push({
          id: newId,
          studentName: cleanName,
          studentNumber: cleanNum,
          nisn: cleanNisn,
          classId: cleanClass,
          parentUid: '',
          parentName: finalParentName,
          relationship: cleanRel,
          teacherUids,
          active: true,
          createdAt: null,
          updatedAt: null,
        });

        affectedClasses.add(cleanClass);
        if (!newStudentIdsByClass[cleanClass]) newStudentIdsByClass[cleanClass] = [];
        newStudentIdsByClass[cleanClass].push(newId);
        createdCount++;
      }
    }

    // Build updated class_rosters for every affected class in the same batched pipeline
    for (const cid of affectedClasses) {
      const cleanCid = sanitizeClassDocId(cid);
      const entries = buildRosterEntriesForClass(workingStudents, cleanCid);
      ops.push((batch) => {
        batch.set(doc(db, 'class_rosters', cleanCid), {
          classId: cleanCid,
          students: entries,
          updatedAt: serverTimestamp(),
        });
      });
    }

    if (ops.length > 0) {
      await commitBatchOps(ops);
    }

    // Keep unclaimed guru email invites synced with newly imported student IDs
    const preTeachers = params.allUsers.filter(
      (u) => u.uid.startsWith('pre_') && u.role === 'guru' && u.status === 'verified'
    );
    for (const preGuru of preTeachers) {
      const additions = preGuru.assignedClasses.flatMap((cid) => newStudentIdsByClass[cid] || []);
      if (additions.length === 0) continue;
      const gInviteRef = doc(db, 'email_invites', emailToInviteKey(preGuru.email));
      const gInviteSnap = await getDoc(gInviteRef);
      if (gInviteSnap.exists()) {
        const gData = gInviteSnap.data() as EmailInvite;
        if (!gData.claimedUid) {
          const merged = Array.from(new Set([...gData.linkedStudentIds, ...additions])).slice(0, 100);
          await updateDoc(gInviteRef, {
            linkedStudentIds: merged,
            updatedAt: serverTimestamp(),
          });
        }
      }
    }

    if (createdCount > 0 || updatedCount > 0) {
      await logActivity({
        actorUid: params.adminUid,
        actorName: params.adminName,
        actorRole: 'admin',
        actorClass: Array.from(affectedClasses).slice(0, 4).join(', '),
        actionType: 'STUDENTS_EXCEL_IMPORTED',
        targetType: 'student',
        targetId: 'bulk_excel',
        summary: `Admin mengimpor daftar siswa via Excel: ${createdCount} ditambahkan, ${updatedCount} diperbarui, ${skippedCount} dilewati (Kelas: ${Array.from(affectedClasses).join(', ')}).`,
      });
    }

    return { createdCount, updatedCount, skippedCount };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'students');
    return { createdCount: 0, updatedCount: 0, skippedCount: params.rows.length };
  }
}

export async function adminDeleteStudent(params: {
  adminUid: string;
  adminName: string;
  student: Student;
}) {
  const path = `students/${params.student.id}`;
  try {
    await deleteDoc(doc(db, 'students', params.student.id));
    await syncStudentClaimForStudent({
      id: params.student.id,
      classId: params.student.classId,
      studentName: params.student.studentName,
      parentUid: '',
    });
    await syncClassRosterFromStudents(params.student.classId);
    await logActivity({
      actorUid: params.adminUid,
      actorName: params.adminName,
      actorRole: 'admin',
      actorClass: params.student.classId,
      actionType: 'STUDENT_DELETED',
      targetType: 'student',
      targetId: params.student.id,
      summary: `Admin menghapus data siswa ${params.student.studentName} dari Kelas ${params.student.classId}.`,
      severity: 'warning',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

function sanitizeCheckMap(input?: Record<string, CheckValue>): Record<string, ChecklistStatus> {
  const out: Record<string, ChecklistStatus> = {};
  if (!input) return out;
  for (const [k, v] of Object.entries(input).slice(0, 30)) {
    out[k] = normalizeCheckValue(v);
  }
  return out;
}

function sanitizeNoteMap(input?: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  if (!input) return out;
  for (const [k, v] of Object.entries(input).slice(0, 30)) {
    out[k] = clampStr(v, VALIDATION_LIMITS.NOTE_MAX);
  }
  return out;
}

export async function saveDailyAssessment(params: {
  actorUid: string;
  actorName: string;
  actorRole: 'orangtua' | 'guru' | 'admin';
  student: Student;
  date: string;
  existing?: DailyAssessment;
  parentChecks?: Record<string, CheckValue>;
  parentNotes?: Record<string, string>;
  teacherChecks?: Record<string, CheckValue>;
  teacherNotes?: Record<string, string>;
  integrityFlag?: boolean;
  adminNote?: string;
  summaryText: string;
}) {
  const docId = sanitizeId(`${params.student.id}_${params.date}`);
  const path = `daily_assessments/${docId}`;
  try {
    const ref = doc(db, 'daily_assessments', docId);
    const snap = await getDoc(ref);

    const sanitizedParentChecks = sanitizeCheckMap(params.parentChecks);
    const sanitizedTeacherChecks = sanitizeCheckMap(params.teacherChecks);
    const sanitizedParentNotes = sanitizeNoteMap(params.parentNotes);
    const sanitizedTeacherNotes = sanitizeNoteMap(params.teacherNotes);

    if (!snap.exists()) {
      const studentSnap = await getDoc(doc(db, 'students', params.student.id));
      const liveStudent = studentSnap.exists() ? (studentSnap.data() as Student) : params.student;
      const teacherUids = Array.isArray(liveStudent.teacherUids) ? liveStudent.teacherUids : [];

      await setDoc(ref, {
        studentId: params.student.id,
        studentName: clampStr(liveStudent.studentName, VALIDATION_LIMITS.NAME_MAX) || 'Siswa',
        parentUid: liveStudent.parentUid || '',
        parentName: clampStr(liveStudent.parentName, VALIDATION_LIMITS.NAME_MAX) || 'Orang Tua/Wali',
        classId: liveStudent.classId,
        teacherUids,
        date: params.date,
        weekNumber: getIsoWeekNumber(params.date),
        parentChecks:
          params.actorRole === 'orangtua' || params.actorRole === 'admin' ? sanitizedParentChecks : {},
        parentNotes:
          params.actorRole === 'orangtua' || params.actorRole === 'admin' ? sanitizedParentNotes : {},
        teacherChecks:
          params.actorRole === 'guru' || params.actorRole === 'admin' ? sanitizedTeacherChecks : {},
        teacherNotes:
          params.actorRole === 'guru' || params.actorRole === 'admin' ? sanitizedTeacherNotes : {},
        integrityFlag: params.actorRole === 'admin' ? Boolean(params.integrityFlag) : false,
        adminNote:
          params.actorRole === 'admin' ? clampStr(params.adminNote, VALIDATION_LIMITS.ADMIN_NOTE_MAX) : '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (params.actorRole === 'orangtua') {
      await updateDoc(ref, {
        parentChecks: sanitizedParentChecks,
        parentNotes: sanitizedParentNotes,
        updatedAt: serverTimestamp(),
      });
    } else if (params.actorRole === 'guru') {
      await updateDoc(ref, {
        teacherChecks: sanitizedTeacherChecks,
        teacherNotes: sanitizedTeacherNotes,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        parentChecks: params.parentChecks ? sanitizedParentChecks : sanitizeCheckMap(snap.data().parentChecks),
        parentNotes: params.parentNotes ? sanitizedParentNotes : sanitizeNoteMap(snap.data().parentNotes),
        teacherChecks: params.teacherChecks ? sanitizedTeacherChecks : sanitizeCheckMap(snap.data().teacherChecks),
        teacherNotes: params.teacherNotes ? sanitizedTeacherNotes : sanitizeNoteMap(snap.data().teacherNotes),
        integrityFlag: params.integrityFlag ?? snap.data().integrityFlag ?? false,
        adminNote:
          params.adminNote !== undefined
            ? clampStr(params.adminNote, VALIDATION_LIMITS.ADMIN_NOTE_MAX)
            : snap.data().adminNote ?? '',
        updatedAt: serverTimestamp(),
      });
    }

    await logActivity({
      actorUid: params.actorUid,
      actorName: params.actorName,
      actorRole: params.actorRole,
      actorClass: params.student.classId,
      actionType:
        params.actorRole === 'admin'
          ? 'ADMIN_ASSESSMENT_MODERATED'
          : params.actorRole === 'guru'
          ? 'ASSESSMENT_TEACHER_UPDATED'
          : 'ASSESSMENT_PARENT_UPDATED',
      targetType: 'daily_assessment',
      targetId: docId,
      summary: params.summaryText,
      severity: params.integrityFlag ? 'violation' : 'info',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function adminDeleteDailyAssessment(params: {
  adminUid: string;
  adminName: string;
  assessment: DailyAssessment;
  reason: string;
}) {
  const docId = params.assessment.id || sanitizeId(`${params.assessment.studentId}_${params.assessment.date}`);
  const path = `daily_assessments/${docId}`;
  try {
    await deleteDoc(doc(db, 'daily_assessments', docId));
    await logActivity({
      actorUid: params.adminUid,
      actorName: params.adminName,
      actorRole: 'admin',
      actorClass: params.assessment.classId,
      actionType: 'ADMIN_ASSESSMENT_DELETED',
      targetType: 'daily_assessment',
      targetId: docId,
      summary: `Admin menghapus penilaian ${params.assessment.studentName} (${params.assessment.date}). Alasan: ${params.reason || 'Ketidaksesuaian / pelanggaran integritas'}.`,
      severity: 'violation',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveWeeklyReflection(params: {
  actorUid: string;
  actorName: string;
  actorRole: 'orangtua' | 'guru' | 'admin';
  student: Student;
  weekNumber: number;
  goodBehavior?: string;
  characterGrowth?: string;
  needsGuidance?: string;
  specialExperience?: string;
  parentSuggestions?: string;
  appreciation?: string;
  parentSignatureDate?: string;
  teacherFeedback?: string;
  integrityFlag?: boolean;
  adminNote?: string;
}) {
  const clampedWeek = Math.min(53, Math.max(1, Math.trunc(params.weekNumber || 1)));
  const docId = sanitizeId(`${params.student.id}_W${clampedWeek}`);
  const path = `weekly_reflections/${docId}`;
  try {
    const ref = doc(db, 'weekly_reflections', docId);
    const snap = await getDoc(ref);

    if (!snap.exists()) {
      const studentSnap = await getDoc(doc(db, 'students', params.student.id));
      const liveStudent = studentSnap.exists() ? (studentSnap.data() as Student) : params.student;
      const teacherUids = Array.isArray(liveStudent.teacherUids) ? liveStudent.teacherUids : [];
      const canWriteParentFields = params.actorRole === 'orangtua' || params.actorRole === 'admin';

      await setDoc(ref, {
        studentId: params.student.id,
        studentName: clampStr(liveStudent.studentName, VALIDATION_LIMITS.NAME_MAX) || 'Siswa',
        parentUid: liveStudent.parentUid || '',
        parentName: clampStr(liveStudent.parentName, VALIDATION_LIMITS.NAME_MAX) || 'Orang Tua/Wali',
        classId: liveStudent.classId,
        teacherUids,
        weekNumber: clampedWeek,
        goodBehavior: canWriteParentFields ? clampStr(params.goodBehavior, VALIDATION_LIMITS.REFLECTION_MAX) : '',
        characterGrowth: canWriteParentFields ? clampStr(params.characterGrowth, VALIDATION_LIMITS.REFLECTION_MAX) : '',
        needsGuidance: canWriteParentFields ? clampStr(params.needsGuidance, VALIDATION_LIMITS.REFLECTION_MAX) : '',
        specialExperience: canWriteParentFields ? clampStr(params.specialExperience, VALIDATION_LIMITS.REFLECTION_MAX) : '',
        parentSuggestions: canWriteParentFields ? clampStr(params.parentSuggestions, VALIDATION_LIMITS.REFLECTION_MAX) : '',
        appreciation: canWriteParentFields ? clampStr(params.appreciation, VALIDATION_LIMITS.REFLECTION_MAX) : '',
        parentSignatureDate: canWriteParentFields ? clampStr(params.parentSignatureDate, 40) : '',
        teacherFeedback: params.actorRole === 'guru' || params.actorRole === 'admin' ? clampStr(params.teacherFeedback, VALIDATION_LIMITS.REFLECTION_MAX) : '',
        integrityFlag: params.actorRole === 'admin' ? Boolean(params.integrityFlag) : false,
        adminNote: params.actorRole === 'admin' ? clampStr(params.adminNote, VALIDATION_LIMITS.ADMIN_NOTE_MAX) : '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (params.actorRole === 'orangtua') {
      await updateDoc(ref, {
        goodBehavior: clampStr(params.goodBehavior, VALIDATION_LIMITS.REFLECTION_MAX),
        characterGrowth: clampStr(params.characterGrowth, VALIDATION_LIMITS.REFLECTION_MAX),
        needsGuidance: clampStr(params.needsGuidance, VALIDATION_LIMITS.REFLECTION_MAX),
        specialExperience: clampStr(params.specialExperience, VALIDATION_LIMITS.REFLECTION_MAX),
        parentSuggestions: clampStr(params.parentSuggestions, VALIDATION_LIMITS.REFLECTION_MAX),
        appreciation: clampStr(params.appreciation, VALIDATION_LIMITS.REFLECTION_MAX),
        parentSignatureDate: clampStr(params.parentSignatureDate, 40),
        updatedAt: serverTimestamp(),
      });
    } else if (params.actorRole === 'guru') {
      await updateDoc(ref, {
        teacherFeedback: clampStr(params.teacherFeedback, VALIDATION_LIMITS.REFLECTION_MAX),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        goodBehavior: params.goodBehavior !== undefined ? clampStr(params.goodBehavior, VALIDATION_LIMITS.REFLECTION_MAX) : snap.data().goodBehavior ?? '',
        characterGrowth: params.characterGrowth !== undefined ? clampStr(params.characterGrowth, VALIDATION_LIMITS.REFLECTION_MAX) : snap.data().characterGrowth ?? '',
        needsGuidance: params.needsGuidance !== undefined ? clampStr(params.needsGuidance, VALIDATION_LIMITS.REFLECTION_MAX) : snap.data().needsGuidance ?? '',
        specialExperience: params.specialExperience !== undefined ? clampStr(params.specialExperience, VALIDATION_LIMITS.REFLECTION_MAX) : snap.data().specialExperience ?? '',
        parentSuggestions: params.parentSuggestions !== undefined ? clampStr(params.parentSuggestions, VALIDATION_LIMITS.REFLECTION_MAX) : snap.data().parentSuggestions ?? '',
        appreciation: params.appreciation !== undefined ? clampStr(params.appreciation, VALIDATION_LIMITS.REFLECTION_MAX) : snap.data().appreciation ?? '',
        parentSignatureDate: params.parentSignatureDate !== undefined ? clampStr(params.parentSignatureDate, 40) : snap.data().parentSignatureDate ?? '',
        teacherFeedback: params.teacherFeedback !== undefined ? clampStr(params.teacherFeedback, VALIDATION_LIMITS.REFLECTION_MAX) : snap.data().teacherFeedback ?? '',
        integrityFlag: params.integrityFlag ?? snap.data().integrityFlag ?? false,
        adminNote: params.adminNote !== undefined ? clampStr(params.adminNote, VALIDATION_LIMITS.ADMIN_NOTE_MAX) : snap.data().adminNote ?? '',
        updatedAt: serverTimestamp(),
      });
    }

    await logActivity({
      actorUid: params.actorUid,
      actorName: params.actorName,
      actorRole: params.actorRole,
      actorClass: params.student.classId,
      actionType: 'REFLECTION_SAVED',
      targetType: 'weekly_reflection',
      targetId: docId,
      summary: `${params.actorRole === 'guru' ? 'Guru' : params.actorRole === 'admin' ? 'Admin' : 'Orang Tua'} menyimpan refleksi Minggu ke-${clampedWeek} untuk ${params.student.studentName}.`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function adminSaveRubricConfig(params: {
  adminUid: string;
  adminName: string;
  config: Omit<RubricConfig, 'updatedBy' | 'updatedAt'>;
}) {
  const path = 'rubric_config/default';
  try {
    await setDoc(doc(db, 'rubric_config', 'default'), {
      title: clampStr(params.config.title, VALIDATION_LIMITS.RUBRIC_TITLE_MAX),
      subtitle: clampStr(params.config.subtitle, VALIDATION_LIMITS.RUBRIC_SUBTITLE_MAX),
      instructions: params.config.instructions.slice(0, 15).map((s) => clampStr(s, 400)).filter(Boolean),
      reflectionPrompts: params.config.reflectionPrompts.slice(0, 10).map((s) => clampStr(s, 300)).filter(Boolean),
      indicators: params.config.indicators.slice(0, 30),
      categories: params.config.categories.slice(0, 10),
      updatedBy: params.adminUid,
      updatedAt: serverTimestamp(),
    });

    await logActivity({
      actorUid: params.adminUid,
      actorName: params.adminName,
      actorRole: 'admin',
      actorClass: '',
      actionType: 'ADMIN_RUBRIC_UPDATED',
      targetType: 'rubric_config',
      targetId: 'default',
      summary: `Admin memperbarui isi & bentuk instrumen rubrik Kebopkrian (${params.config.indicators.length} indikator).`,
      severity: 'warning',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

// Real-time subscription helpers
export function subscribeMyProfile(uid: string, cb: (profile: UserProfile | null) => void) {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      cb(snap.exists() ? (snap.data() as UserProfile) : null);
    },
    (err) => handleFirestoreError(err, OperationType.GET, path)
  );
}

export function subscribeClasses(cb: (classes: ClassRoom[]) => void) {
  return onSnapshot(
    collection(db, 'classes'),
    (snap) => {
      const list = snap.docs.map((d) => d.data() as ClassRoom);
      list.sort((a, b) => a.grade - b.grade || a.id.localeCompare(b.id));
      cb(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'classes')
  );
}

export function subscribeRubric(cb: (rubric: RubricConfig) => void) {
  return onSnapshot(
    doc(db, 'rubric_config', 'default'),
    (snap) => {
      if (snap.exists()) {
        const data = snap.data() as RubricConfig;
        const needsIndicatorsUpgrade = isLegacyNineIndicatorRubric(data.indicators);
        const needsPromptsUpgrade = isLegacyThreeReflectionPrompts(data.reflectionPrompts);
        const needsInstructionsUpgrade = isLegacyInstructions(data.instructions);
        if (needsIndicatorsUpgrade || needsPromptsUpgrade || needsInstructionsUpgrade) {
          cb({
            ...data,
            instructions: needsInstructionsUpgrade ? DEFAULT_INSTRUCTIONS : data.instructions,
            indicators: needsIndicatorsUpgrade ? DEFAULT_INDICATORS : data.indicators,
            reflectionPrompts: needsPromptsUpgrade
              ? DEFAULT_REFLECTION_PROMPTS
              : data.reflectionPrompts,
          });
        } else {
          cb(data);
        }
      } else {
        cb({
          title: 'LEMBAR PEMANTAUAN PENERAPAN NILAI-NILAI KEBOPKRIAN',
          subtitle: 'Pembiasaan Karakter Siswa di Lingkungan Rumah & Sekolah — SD BOPKRI Gondolayu',
          instructions: DEFAULT_INSTRUCTIONS,
          reflectionPrompts: DEFAULT_REFLECTION_PROMPTS,
          indicators: DEFAULT_INDICATORS,
          categories: DEFAULT_CATEGORIES,
          updatedBy: 'system',
          updatedAt: null,
        });
      }
    },
    (err) => handleFirestoreError(err, OperationType.GET, 'rubric_config/default')
  );
}

export function subscribeAllUsers(cb: (users: UserProfile[]) => void) {
  return onSnapshot(
    collection(db, 'users'),
    (snap) => {
      const list = snap.docs.map((d) => d.data() as UserProfile);
      cb(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'users')
  );
}

export function subscribeStudentsByRole(uid: string, role: UserRole, cb: (students: Student[]) => void) {
  if (role === 'admin' || role === 'kepala_sekolah') {
    return onSnapshot(
      collection(db, 'students'),
      (snap) => cb(snap.docs.map((d) => d.data() as Student)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'students')
    );
  }
  const q =
    role === 'guru'
      ? query(collection(db, 'students'), where('teacherUids', 'array-contains', uid))
      : query(collection(db, 'students'), where('parentUid', '==', uid));
  return onSnapshot(
    q,
    (snap) => cb(snap.docs.map((d) => d.data() as Student)),
    (err) => handleFirestoreError(err, OperationType.LIST, 'students')
  );
}

export function subscribeAssessmentsByRole(uid: string, role: UserRole, cb: (items: DailyAssessment[]) => void) {
  if (role === 'admin' || role === 'kepala_sekolah') {
    return onSnapshot(
      collection(db, 'daily_assessments'),
      (snap) => cb(snap.docs.map((d) => ({ ...(d.data() as DailyAssessment), id: d.id }))),
      (err) => handleFirestoreError(err, OperationType.LIST, 'daily_assessments')
    );
  }
  const q =
    role === 'guru'
      ? query(collection(db, 'daily_assessments'), where('teacherUids', 'array-contains', uid))
      : query(collection(db, 'daily_assessments'), where('parentUid', '==', uid));
  return onSnapshot(
    q,
    (snap) => cb(snap.docs.map((d) => ({ ...(d.data() as DailyAssessment), id: d.id }))),
    (err) => handleFirestoreError(err, OperationType.LIST, 'daily_assessments')
  );
}

export function subscribeReflectionsByRole(uid: string, role: UserRole, cb: (items: WeeklyReflection[]) => void) {
  if (role === 'admin' || role === 'kepala_sekolah') {
    return onSnapshot(
      collection(db, 'weekly_reflections'),
      (snap) => cb(snap.docs.map((d) => ({ ...(d.data() as WeeklyReflection), id: d.id }))),
      (err) => handleFirestoreError(err, OperationType.LIST, 'weekly_reflections')
    );
  }
  const q =
    role === 'guru'
      ? query(collection(db, 'weekly_reflections'), where('teacherUids', 'array-contains', uid))
      : query(collection(db, 'weekly_reflections'), where('parentUid', '==', uid));
  return onSnapshot(
    q,
    (snap) => cb(snap.docs.map((d) => ({ ...(d.data() as WeeklyReflection), id: d.id }))),
    (err) => handleFirestoreError(err, OperationType.LIST, 'weekly_reflections')
  );
}

export function subscribeActivityLogs(cb: (logs: ActivityLog[]) => void) {
  const q = query(collection(db, 'activity_logs'), orderBy('createdAt', 'desc'), limit(80));
  return onSnapshot(
    q,
    (snap) => cb(snap.docs.map((d) => ({ ...(d.data() as ActivityLog), id: d.id }))),
    (err) => handleFirestoreError(err, OperationType.LIST, 'activity_logs')
  );
}

export function subscribeClassRoster(
  classId: string,
  cb: (roster: ClassRoster | null) => void,
  onError?: (err: unknown) => void
) {
  const cleanClassId = sanitizeClassDocId(classId);
  const path = `class_rosters/${cleanClassId}`;
  return onSnapshot(
    doc(db, 'class_rosters', cleanClassId),
    (snap) => {
      cb(snap.exists() ? (snap.data() as ClassRoster) : null);
    },
    (err) => {
      if (onError) {
        onError(err);
      } else {
        handleFirestoreError(err, OperationType.GET, path);
      }
    }
  );
}

// Info Blast (Announcements)
export async function adminCreateAnnouncement(params: {
  adminUid: string;
  adminName: string;
  title: string;
  message: string;
  targetRoles: AnnouncementTargetRole[];
  priority: AnnouncementPriority;
}) {
  const cleanTitle = clampStr(params.title, VALIDATION_LIMITS.ANNOUNCEMENT_TITLE_MAX);
  const cleanMessage = clampStr(params.message, VALIDATION_LIMITS.ANNOUNCEMENT_MESSAGE_MAX);
  const uniqueTargets = Array.from(
    new Set(params.targetRoles.filter((r): r is AnnouncementTargetRole => r === 'orangtua' || r === 'guru'))
  ).slice(0, 2);

  if (cleanTitle.length < 2) {
    throw new Error('Judul pengumuman minimal 2 karakter.');
  }
  if (cleanMessage.length < 2) {
    throw new Error('Isi pengumuman minimal 2 karakter.');
  }
  if (uniqueTargets.length === 0) {
    throw new Error('Pilih minimal satu sasaran penerima (Orang Tua atau Guru).');
  }

  const id = sanitizeId(`ann_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`);
  const path = `announcements/${id}`;

  try {
    await setDoc(doc(db, 'announcements', id), {
      title: cleanTitle,
      message: cleanMessage,
      targetRoles: uniqueTargets,
      priority: params.priority,
      active: true,
      senderUid: sanitizeId(params.adminUid),
      senderName: clampStr(params.adminName, VALIDATION_LIMITS.NAME_MAX) || 'Admin Sekolah',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await logActivity({
      actorUid: params.adminUid,
      actorName: params.adminName,
      actorRole: 'admin',
      actorClass: '',
      actionType: 'INFO_BLAST_SENT',
      targetType: 'announcement',
      targetId: id,
      summary: `Admin mengirim Info Blast "${cleanTitle}" kepada ${uniqueTargets
        .map((r) => (r === 'orangtua' ? 'Orang Tua/Wali' : 'Guru Kelas'))
        .join(' & ')}.`,
      severity: params.priority === 'urgent' ? 'warning' : 'info',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function adminUpdateAnnouncement(params: {
  adminUid: string;
  adminName: string;
  announcementId: string;
  title: string;
  message: string;
  targetRoles: AnnouncementTargetRole[];
  priority: AnnouncementPriority;
  active: boolean;
}) {
  const id = sanitizeId(params.announcementId);
  const path = `announcements/${id}`;
  const cleanTitle = clampStr(params.title, VALIDATION_LIMITS.ANNOUNCEMENT_TITLE_MAX);
  const cleanMessage = clampStr(params.message, VALIDATION_LIMITS.ANNOUNCEMENT_MESSAGE_MAX);
  const uniqueTargets = Array.from(
    new Set(params.targetRoles.filter((r): r is AnnouncementTargetRole => r === 'orangtua' || r === 'guru'))
  ).slice(0, 2);

  if (cleanTitle.length < 2) {
    throw new Error('Judul pengumuman minimal 2 karakter.');
  }
  if (cleanMessage.length < 2) {
    throw new Error('Isi pengumuman minimal 2 karakter.');
  }
  if (uniqueTargets.length === 0) {
    throw new Error('Pilih minimal satu sasaran penerima.');
  }

  try {
    await updateDoc(doc(db, 'announcements', id), {
      title: cleanTitle,
      message: cleanMessage,
      targetRoles: uniqueTargets,
      priority: params.priority,
      active: params.active,
      updatedAt: serverTimestamp(),
    });

    await logActivity({
      actorUid: params.adminUid,
      actorName: params.adminName,
      actorRole: 'admin',
      actorClass: '',
      actionType: 'INFO_BLAST_UPDATED',
      targetType: 'announcement',
      targetId: id,
      summary: `Admin memperbarui Info Blast "${cleanTitle}" (status: ${params.active ? 'Aktif' : 'Nonaktif'}).`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function adminResendAnnouncement(params: {
  adminUid: string;
  adminName: string;
  announcement: Announcement;
}) {
  if (!params.announcement.id) return;
  const id = sanitizeId(params.announcement.id);
  const path = `announcements/${id}`;
  try {
    await updateDoc(doc(db, 'announcements', id), {
      active: true,
      updatedAt: serverTimestamp(),
    });

    await logActivity({
      actorUid: params.adminUid,
      actorName: params.adminName,
      actorRole: 'admin',
      actorClass: '',
      actionType: 'INFO_BLAST_RESENT',
      targetType: 'announcement',
      targetId: id,
      summary: `Admin mengirim ulang popup Info Blast "${params.announcement.title}".`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function adminDeleteAnnouncement(params: {
  adminUid: string;
  adminName: string;
  announcement: Announcement;
}) {
  if (!params.announcement.id) return;
  const id = sanitizeId(params.announcement.id);
  const path = `announcements/${id}`;
  try {
    await deleteDoc(doc(db, 'announcements', id));
    await logActivity({
      actorUid: params.adminUid,
      actorName: params.adminName,
      actorRole: 'admin',
      actorClass: '',
      actionType: 'INFO_BLAST_DELETED',
      targetType: 'announcement',
      targetId: id,
      summary: `Admin menghapus Info Blast "${params.announcement.title}".`,
      severity: 'warning',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export function subscribeAllAnnouncements(cb: (items: Announcement[]) => void) {
  const q = query(collection(db, 'announcements'), orderBy('createdAt', 'desc'), limit(50));
  return onSnapshot(
    q,
    (snap) => cb(snap.docs.map((d) => ({ ...(d.data() as Announcement), id: d.id }))),
    (err) => handleFirestoreError(err, OperationType.LIST, 'announcements')
  );
}

export function subscribeActiveAnnouncementsForRole(
  role: AnnouncementTargetRole,
  cb: (items: Announcement[]) => void
) {
  const q = query(
    collection(db, 'announcements'),
    where('active', '==', true),
    where('targetRoles', 'array-contains', role),
    limit(20)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ ...(d.data() as Announcement), id: d.id }));
      list.sort((a, b) => {
        const aTime = a.updatedAt?.toMillis?.() || a.createdAt?.toMillis?.() || 0;
        const bTime = b.updatedAt?.toMillis?.() || b.createdAt?.toMillis?.() || 0;
        return bTime - aTime;
      });
      cb(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'announcements')
  );
}

// Self-service profile editing for all users
export async function updateOwnProfile(params: {
  profile: UserProfile;
  fullName: string;
  relationship?: string;
  nipOrId?: string;
  phone?: string;
}) {
  const cleanName = clampStr(params.fullName, VALIDATION_LIMITS.NAME_MAX);
  if (cleanName.length < 2) {
    throw new Error('Nama lengkap minimal 2 karakter.');
  }

  const isParent =
    params.profile.role === 'orangtua' ||
    (params.profile.role === 'pending' && params.profile.requestedRole === 'orangtua');

  const cleanRelationship = isParent
    ? clampStr(params.relationship, VALIDATION_LIMITS.RELATIONSHIP_MAX) || 'Orang Tua/Wali'
    : params.profile.relationship;
  const cleanNipOrId = isParent
    ? params.profile.nipOrId
    : clampStr(params.nipOrId, VALIDATION_LIMITS.NIP_MAX);
  const cleanPhone = clampStr(params.phone, VALIDATION_LIMITS.PHONE_MAX);

  const uid = params.profile.uid;
  const path = `users/${uid}`;

  try {
    await updateDoc(doc(db, 'users', uid), {
      fullName: cleanName,
      relationship: cleanRelationship,
      nipOrId: cleanNipOrId,
      phone: cleanPhone,
      updatedAt: serverTimestamp(),
    });

    if (params.profile.role === 'admin' && cleanName !== params.profile.fullName) {
      const adminRef = doc(db, 'admins', uid);
      const adminSnap = await getDoc(adminRef);
      if (adminSnap.exists()) {
        await updateDoc(adminRef, { displayName: cleanName });
      }
    } else if (params.profile.role === 'kepala_sekolah' && cleanName !== params.profile.fullName) {
      const principalRef = doc(db, 'principals', uid);
      const principalSnap = await getDoc(principalRef);
      if (principalSnap.exists()) {
        await updateDoc(principalRef, { displayName: cleanName });
      }
    } else if (params.profile.role === 'orangtua' && params.profile.status === 'verified') {
      const linkedSnap = await getDocs(
        query(collection(db, 'students'), where('parentUid', '==', uid))
      );
      if (!linkedSnap.empty) {
        const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
        linkedSnap.forEach((sDoc) => {
          ops.push((batch) =>
            batch.update(sDoc.ref, {
              parentName: cleanName,
              relationship: cleanRelationship,
              updatedAt: serverTimestamp(),
            })
          );
        });
        await commitBatchOps(ops);
      }
    } else if (
      params.profile.role === 'guru' &&
      params.profile.status === 'verified' &&
      cleanName !== params.profile.fullName
    ) {
      for (const cid of params.profile.assignedClasses) {
        const cleanCid = sanitizeClassDocId(cid);
        const classRef = doc(db, 'classes', cleanCid);
        const classSnap = await getDoc(classRef);
        if (classSnap.exists()) {
          const cData = classSnap.data() as ClassRoom;
          const uids = Array.isArray(cData.teacherUids) ? cData.teacherUids : [];
          const idx = uids.indexOf(uid);
          if (idx >= 0) {
            const existingNames = Array.isArray(cData.teacherNames) ? cData.teacherNames : [];
            const nextNames = uids.map((_, i) =>
              i === idx ? cleanName : existingNames[i] || 'Guru Kelas'
            );
            await updateDoc(classRef, {
              teacherNames: nextNames,
              updatedAt: serverTimestamp(),
            });
          }
        }
      }
    }

    if (auth.currentUser && auth.currentUser.uid === uid && auth.currentUser.displayName !== cleanName) {
      try {
        await updateProfile(auth.currentUser, { displayName: cleanName });
      } catch {
        // Non-blocking Auth displayName sync
      }
    }

    await logActivity({
      actorUid: uid,
      actorName: cleanName,
      actorRole: params.profile.role,
      actorClass: params.profile.assignedClasses.join(', ') || params.profile.requestedClass,
      actionType: 'PROFILE_UPDATED',
      targetType: 'user',
      targetId: uid,
      summary: `${cleanName} memperbarui data profil akun.`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

// Litbang (Usulan & Masukan Orang Tua — dibatasi 1 kali tiap semester)
export async function submitLitbangFeedback(params: {
  profile: UserProfile;
  student: Student | null;
  category: LitbangCategory;
  aspectRating: number;
  suggestion: string;
  feedback: string;
}) {
  if (params.profile.role !== 'orangtua' || params.profile.status !== 'verified') {
    throw new Error('Hanya akun Orang Tua/Wali yang terverifikasi yang dapat mengisi Litbang.');
  }

  const cleanSuggestion = clampStr(params.suggestion, VALIDATION_LIMITS.LITBANG_TEXT_MAX);
  const cleanFeedback = clampStr(params.feedback, VALIDATION_LIMITS.LITBANG_TEXT_MAX);

  if (cleanSuggestion.length < 5) {
    throw new Error('Usulan untuk sekolah minimal 5 karakter.');
  }
  if (cleanFeedback.length < 5) {
    throw new Error('Masukan/evaluasi untuk sekolah minimal 5 karakter.');
  }

  const rating = Math.min(5, Math.max(1, Math.round(Number(params.aspectRating) || 5)));
  const semester = getCurrentSemesterInfo();
  const cleanUid = sanitizeId(params.profile.uid);
  const docId = sanitizeId(`${cleanUid}_${semester.semesterKey}`);
  const path = `litbang_submissions/${docId}`;

  try {
    const docRef = doc(db, 'litbang_submissions', docId);
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      throw new Error(
        `Anda sudah mengirimkan usulan & masukan Litbang untuk ${semester.label}. Pengisian dibatasi satu kali tiap semester.`
      );
    }

    const studentId = params.student?.id ? sanitizeId(params.student.id) : '';
    const studentName = clampStr(
      params.student?.studentName || params.profile.requestedStudentName,
      VALIDATION_LIMITS.NAME_MAX
    );
    const classId = params.student?.classId
      ? sanitizeClassDocId(params.student.classId)
      : params.profile.assignedClasses[0]
      ? sanitizeClassDocId(params.profile.assignedClasses[0])
      : '';

    await setDoc(docRef, {
      parentUid: cleanUid,
      parentName: clampStr(params.profile.fullName, VALIDATION_LIMITS.NAME_MAX) || 'Orang Tua/Wali',
      studentId,
      studentName,
      classId,
      semesterKey: semester.semesterKey,
      semesterLabel: clampStr(semester.label, VALIDATION_LIMITS.LITBANG_SEMESTER_LABEL_MAX),
      category: params.category,
      aspectRating: rating,
      suggestion: cleanSuggestion,
      feedback: cleanFeedback,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await logActivity({
      actorUid: cleanUid,
      actorName: params.profile.fullName,
      actorRole: 'orangtua',
      actorClass: classId,
      actionType: 'LITBANG_SUBMITTED',
      targetType: 'litbang_submission',
      targetId: docId,
      summary: `${params.profile.fullName} mengirim usulan & masukan Litbang (${semester.label}).`,
    });
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('sudah mengirimkan') ||
        err.message.includes('minimal 5') ||
        err.message.includes('Hanya akun'))
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export function subscribeLitbangForParent(
  parentUid: string,
  cb: (items: LitbangSubmission[]) => void
) {
  const q = query(
    collection(db, 'litbang_submissions'),
    where('parentUid', '==', parentUid),
    limit(20)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ ...(d.data() as LitbangSubmission), id: d.id }));
      list.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
      cb(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'litbang_submissions')
  );
}

export function subscribeAllLitbangSubmissions(cb: (items: LitbangSubmission[]) => void) {
  const q = query(
    collection(db, 'litbang_submissions'),
    orderBy('createdAt', 'desc'),
    limit(500)
  );
  return onSnapshot(
    q,
    (snap) => {
      cb(snap.docs.map((d) => ({ ...(d.data() as LitbangSubmission), id: d.id })));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'litbang_submissions')
  );
}

export async function superAdminDeleteLitbangSubmission(params: {
  adminUid: string;
  adminName: string;
  submission: LitbangSubmission;
}) {
  if (!params.submission.id) return;
  const docId = sanitizeId(params.submission.id);
  const path = `litbang_submissions/${docId}`;
  try {
    await deleteDoc(doc(db, 'litbang_submissions', docId));
    await logActivity({
      actorUid: params.adminUid,
      actorName: params.adminName,
      actorRole: 'admin',
      actorClass: params.submission.classId || '',
      actionType: 'SUPERADMIN_LITBANG_DELETED',
      targetType: 'litbang_submission',
      targetId: docId,
      summary: `Superadmin menghapus entri Litbang dari ${params.submission.parentName} (${params.submission.semesterLabel}).`,
      severity: 'warning',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// Litbang Polling (Created by Superadmin, Voted by Orang Tua, Chart Visible to All Users)
export async function superAdminCreateLitbangPoll(params: {
  adminProfile: UserProfile;
  title: string;
  description?: string;
  options: string[];
}) {
  if (!isBootstrappedAdminEmail(params.adminProfile.email)) {
    throw new Error('Hanya Superadmin yang dapat membuat polling Litbang.');
  }
  const cleanTitle = clampStr(params.title, VALIDATION_LIMITS.POLL_TITLE_MAX);
  const cleanDesc = clampStr(params.description, VALIDATION_LIMITS.POLL_DESC_MAX);
  const cleanOptions = params.options
    .map((opt) => clampStr(opt, VALIDATION_LIMITS.POLL_OPTION_MAX))
    .filter(Boolean)
    .slice(0, 8);

  if (cleanTitle.length < 3) {
    throw new Error('Judul/pertanyaan polling minimal 3 karakter.');
  }
  if (cleanOptions.length < 2) {
    throw new Error('Polling wajib memiliki minimal 2 pilihan jawaban.');
  }

  const pollId = sanitizeId(`poll_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`);
  const path = `litbang_polls/${pollId}`;
  const zeroCounts = cleanOptions.map(() => 0);

  try {
    await setDoc(doc(db, 'litbang_polls', pollId), {
      id: pollId,
      title: cleanTitle,
      description: cleanDesc,
      options: cleanOptions,
      voteCounts: zeroCounts,
      totalVotes: 0,
      active: true,
      createdByUid: sanitizeId(params.adminProfile.uid),
      createdByName:
        clampStr(params.adminProfile.fullName, VALIDATION_LIMITS.NAME_MAX) || 'Superadmin Sekolah',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await logActivity({
      actorUid: params.adminProfile.uid,
      actorName: params.adminProfile.fullName,
      actorRole: 'admin',
      actorClass: '',
      actionType: 'LITBANG_POLL_CREATED',
      targetType: 'litbang_poll',
      targetId: pollId,
      summary: `Superadmin membuat polling Litbang "${cleanTitle}" (${cleanOptions.length} pilihan).`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function superAdminToggleLitbangPollActive(params: {
  adminProfile: UserProfile;
  poll: LitbangPoll;
  active: boolean;
}) {
  if (!isBootstrappedAdminEmail(params.adminProfile.email)) {
    throw new Error('Hanya Superadmin yang dapat mengubah status polling.');
  }
  const pollId = sanitizeId(params.poll.id);
  const path = `litbang_polls/${pollId}`;
  try {
    await updateDoc(doc(db, 'litbang_polls', pollId), {
      active: params.active,
      updatedAt: serverTimestamp(),
    });

    await logActivity({
      actorUid: params.adminProfile.uid,
      actorName: params.adminProfile.fullName,
      actorRole: 'admin',
      actorClass: '',
      actionType: params.active ? 'LITBANG_POLL_REOPENED' : 'LITBANG_POLL_CLOSED',
      targetType: 'litbang_poll',
      targetId: pollId,
      summary: `Superadmin ${params.active ? 'membuka kembali' : 'menutup'} polling "${params.poll.title}".`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function superAdminDeleteLitbangPoll(params: {
  adminProfile: UserProfile;
  poll: LitbangPoll;
}) {
  if (!isBootstrappedAdminEmail(params.adminProfile.email)) {
    throw new Error('Hanya Superadmin yang dapat menghapus polling.');
  }
  const pollId = sanitizeId(params.poll.id);
  const path = `litbang_polls/${pollId}`;
  try {
    const votesSnap = await getDocs(
      query(collection(db, 'litbang_poll_votes'), where('pollId', '==', pollId))
    );
    const ops: Array<(batch: ReturnType<typeof writeBatch>) => void> = [];
    votesSnap.forEach((vDoc) => {
      ops.push((batch) => batch.delete(vDoc.ref));
    });
    ops.push((batch) => batch.delete(doc(db, 'litbang_polls', pollId)));
    await commitBatchOps(ops);

    await logActivity({
      actorUid: params.adminProfile.uid,
      actorName: params.adminProfile.fullName,
      actorRole: 'admin',
      actorClass: '',
      actionType: 'LITBANG_POLL_DELETED',
      targetType: 'litbang_poll',
      targetId: pollId,
      summary: `Superadmin menghapus polling "${params.poll.title}".`,
      severity: 'warning',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function castLitbangPollVote(params: {
  profile: UserProfile;
  pollId: string;
  optionIndex: number;
}) {
  if (params.profile.role !== 'orangtua' || params.profile.status !== 'verified') {
    throw new Error('Hanya akun Orang Tua/Wali yang terverifikasi yang dapat memilih polling.');
  }
  const cleanPollId = sanitizeId(params.pollId);
  const cleanUid = sanitizeId(params.profile.uid);
  const voteId = sanitizeId(`${cleanPollId}_${cleanUid}`);
  const pollRef = doc(db, 'litbang_polls', cleanPollId);
  const voteRef = doc(db, 'litbang_poll_votes', voteId);

  let chosenOptionLabel = '';
  let pollTitle = '';

  try {
    await runTransaction(db, async (tx) => {
      const [pollSnap, existingVoteSnap] = await Promise.all([
        tx.get(pollRef),
        tx.get(voteRef),
      ]);

      if (!pollSnap.exists()) {
        throw new Error('Polling tidak ditemukan atau sudah dihapus.');
      }
      if (existingVoteSnap.exists()) {
        throw new Error('Anda sudah memberikan suara pada polling ini.');
      }

      const pollData = pollSnap.data() as LitbangPoll;
      if (!pollData.active) {
        throw new Error('Polling ini sudah ditutup oleh Superadmin.');
      }
      if (
        !Number.isInteger(params.optionIndex) ||
        params.optionIndex < 0 ||
        params.optionIndex >= pollData.options.length
      ) {
        throw new Error('Pilihan polling tidak valid.');
      }

      chosenOptionLabel = clampStr(
        pollData.options[params.optionIndex],
        VALIDATION_LIMITS.POLL_OPTION_MAX
      );
      pollTitle = pollData.title;

      const currentCounts = Array.isArray(pollData.voteCounts)
        ? pollData.voteCounts.map((c) => Number(c) || 0)
        : pollData.options.map(() => 0);
      const nextCounts = currentCounts.map((count, idx) =>
        idx === params.optionIndex ? count + 1 : count
      );
      const nextTotal = (Number(pollData.totalVotes) || 0) + 1;

      tx.set(voteRef, {
        pollId: cleanPollId,
        parentUid: cleanUid,
        optionIndex: params.optionIndex,
        optionLabel: chosenOptionLabel,
        createdAt: serverTimestamp(),
      });

      tx.update(pollRef, {
        voteCounts: nextCounts,
        totalVotes: nextTotal,
        updatedAt: serverTimestamp(),
      });
    });

    await logActivity({
      actorUid: cleanUid,
      actorName: params.profile.fullName,
      actorRole: 'orangtua',
      actorClass: params.profile.assignedClasses[0] || '',
      actionType: 'LITBANG_POLL_VOTED',
      targetType: 'litbang_poll',
      targetId: cleanPollId,
      summary: `${params.profile.fullName} berpartisipasi pada polling "${pollTitle}" (${chosenOptionLabel}).`,
    });
  } catch (err) {
    if (
      err instanceof Error &&
      (err.message.includes('sudah memberikan suara') ||
        err.message.includes('sudah ditutup') ||
        err.message.includes('tidak ditemukan') ||
        err.message.includes('tidak valid') ||
        err.message.includes('Hanya akun'))
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `litbang_polls/${cleanPollId}`);
  }
}

export function subscribeLitbangPolls(cb: (polls: LitbangPoll[]) => void) {
  const q = query(collection(db, 'litbang_polls'), orderBy('createdAt', 'desc'), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      cb(snap.docs.map((d) => ({ ...(d.data() as LitbangPoll), id: d.id })));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'litbang_polls')
  );
}

export function subscribeMyLitbangPollVotes(
  parentUid: string,
  cb: (votes: LitbangPollVote[]) => void
) {
  const q = query(
    collection(db, 'litbang_poll_votes'),
    where('parentUid', '==', parentUid),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      cb(snap.docs.map((d) => ({ ...(d.data() as LitbangPollVote), id: d.id })));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'litbang_poll_votes')
  );
}



