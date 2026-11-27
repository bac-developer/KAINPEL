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
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  DEFAULT_CATEGORIES,
  DEFAULT_CLASSES,
  DEFAULT_INDICATORS,
  DEFAULT_INSTRUCTIONS,
  DEFAULT_REFLECTION_PROMPTS,
  getIsoWeekNumber,
} from '../constants/rubricDefaults';
import {
  ActivityLog,
  ActivitySeverity,
  ClassRoom,
  DailyAssessment,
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
  if (!user.email || user.email !== BOOTSTRAPPED_ADMIN_EMAIL) return;
  try {
    const adminRef = doc(db, 'admins', user.uid);
    const adminSnap = await getDoc(adminRef);
    if (!adminSnap.exists()) {
      await setDoc(adminRef, {
        uid: user.uid,
        email: clampStr(user.email, VALIDATION_LIMITS.EMAIL_MAX),
        displayName: clampStr(user.displayName || 'Administrator Sekolah', VALIDATION_LIMITS.NAME_MAX),
        createdAt: serverTimestamp(),
      });
    }

    const userRef = doc(db, 'users', user.uid);
    const userSnap = await getDoc(userRef);
    if (!userSnap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        email: clampStr(user.email, VALIDATION_LIMITS.EMAIL_MAX),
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
    }

    await seedInitialSchoolData(user.uid);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
  }
}

export async function seedInitialSchoolData(adminUid: string) {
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
    }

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
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'rubric_config/default');
  }
}

export async function registerUserProfile(params: {
  uid: string;
  email: string;
  fullName: string;
  requestedRole: 'orangtua' | 'guru';
  requestedClass: string;
  requestedStudentName: string;
  relationship: string;
  nipOrId: string;
  isResubmit?: boolean;
}) {
  const path = `users/${params.uid}`;
  try {
    const ref = doc(db, 'users', params.uid);
    if (params.isResubmit) {
      await updateDoc(ref, {
        fullName: clampStr(params.fullName, VALIDATION_LIMITS.NAME_MAX),
        requestedRole: params.requestedRole,
        requestedClass: clampStr(params.requestedClass, VALIDATION_LIMITS.CLASS_ID_MAX),
        requestedStudentName: clampStr(params.requestedStudentName, VALIDATION_LIMITS.NAME_MAX),
        relationship: clampStr(params.relationship, VALIDATION_LIMITS.RELATIONSHIP_MAX),
        nipOrId: clampStr(params.nipOrId, VALIDATION_LIMITS.NIP_MAX),
        status: 'pending',
        rejectionReason: '',
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid: params.uid,
        email: clampStr(params.email, VALIDATION_LIMITS.EMAIL_MAX),
        fullName: clampStr(params.fullName, VALIDATION_LIMITS.NAME_MAX),
        role: 'pending',
        requestedRole: params.requestedRole,
        status: 'pending',
        assignedClasses: [],
        requestedClass: clampStr(params.requestedClass, VALIDATION_LIMITS.CLASS_ID_MAX),
        requestedStudentName: clampStr(params.requestedStudentName, VALIDATION_LIMITS.NAME_MAX),
        relationship: clampStr(params.relationship, VALIDATION_LIMITS.RELATIONSHIP_MAX),
        nipOrId: clampStr(params.nipOrId, VALIDATION_LIMITS.NIP_MAX),
        rejectionReason: '',
        verifiedBy: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await logActivity({
      actorUid: params.uid,
      actorName: params.fullName,
      actorRole: 'pending',
      actorClass: params.requestedClass,
      actionType: 'REGISTER_REQUEST',
      targetType: 'user',
      targetId: params.uid,
      summary: `Pengajuan registrasi sebagai ${params.requestedRole === 'guru' ? 'Guru Kelas' : 'Orang Tua'} untuk kelas ${params.requestedClass}${params.requestedStudentName ? ` (Siswa: ${params.requestedStudentName})` : ''}.`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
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

    const batch = writeBatch(db);
    for (const [cid, info] of Object.entries(classTeacherMap)) {
      const def = DEFAULT_CLASSES.find((c) => c.id === cid);
      batch.set(
        doc(db, 'classes', cid),
        {
          id: cid,
          name: def ? def.name : `Kelas ${cid}`,
          grade: def ? def.grade : Number(cid.replace(/\D/g, '')) || 1,
          teacherUids: info.uids,
          teacherNames: info.names,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }

    const studentsSnap = await getDocs(collection(db, 'students'));
    studentsSnap.forEach((sDoc) => {
      const sData = sDoc.data() as Student;
      const teacherUids = classTeacherMap[sData.classId]?.uids || [];
      batch.update(sDoc.ref, { teacherUids, updatedAt: serverTimestamp() });
    });

    const assessmentsSnap = await getDocs(collection(db, 'daily_assessments'));
    assessmentsSnap.forEach((aDoc) => {
      const aData = aDoc.data() as DailyAssessment;
      const teacherUids = classTeacherMap[aData.classId]?.uids || [];
      batch.update(aDoc.ref, { teacherUids, updatedAt: serverTimestamp() });
    });

    const reflectionsSnap = await getDocs(collection(db, 'weekly_reflections'));
    reflectionsSnap.forEach((rDoc) => {
      const rData = rDoc.data() as WeeklyReflection;
      const teacherUids = classTeacherMap[rData.classId]?.uids || [];
      batch.update(rDoc.ref, { teacherUids, updatedAt: serverTimestamp() });
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'classes');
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
  newStudentName: string;
  newRelationship: string;
  newNipOrId: string;
  rejectionReason: string;
  allUsers: UserProfile[];
  existingStudents: Student[];
}) {
  const path = `users/${params.targetUser.uid}`;
  try {
    const cleanClasses = params.newAssignedClasses.slice(0, 12);
    await updateDoc(doc(db, 'users', params.targetUser.uid), {
      fullName: clampStr(params.newFullName, VALIDATION_LIMITS.NAME_MAX),
      role: params.newRole,
      status: params.newStatus,
      assignedClasses: cleanClasses,
      requestedClass: cleanClasses[0] || params.targetUser.requestedClass,
      requestedStudentName: clampStr(params.newStudentName, VALIDATION_LIMITS.NAME_MAX),
      relationship: clampStr(params.newRelationship, VALIDATION_LIMITS.RELATIONSHIP_MAX),
      nipOrId: clampStr(params.newNipOrId, VALIDATION_LIMITS.NIP_MAX),
      rejectionReason: clampStr(params.rejectionReason, VALIDATION_LIMITS.REASON_MAX),
      verifiedBy: params.newStatus === 'verified' ? params.adminUid : params.targetUser.verifiedBy,
      updatedAt: serverTimestamp(),
    });

    if (params.newRole === 'admin' && params.newStatus === 'verified') {
      await setDoc(doc(db, 'admins', params.targetUser.uid), {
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

    if (params.newRole === 'orangtua' && params.newStatus === 'verified') {
      const targetClassId = cleanClasses[0] || params.targetUser.requestedClass || '1A';
      const teacherUids = updatedUsersList
        .filter((u) => u.role === 'guru' && u.status === 'verified' && u.assignedClasses.includes(targetClassId))
        .map((u) => u.uid)
        .slice(0, 10);

      const linkedStudent = params.existingStudents.find((s) => s.parentUid === params.targetUser.uid);
      const stuName = clampStr(params.newStudentName || params.targetUser.requestedStudentName || 'Siswa Baru', VALIDATION_LIMITS.NAME_MAX);

      if (linkedStudent) {
        await updateDoc(doc(db, 'students', linkedStudent.id), {
          studentName: stuName,
          classId: targetClassId,
          parentName: clampStr(params.newFullName, VALIDATION_LIMITS.NAME_MAX),
          relationship: clampStr(params.newRelationship || 'Orang Tua/Wali', VALIDATION_LIMITS.RELATIONSHIP_MAX),
          teacherUids,
          updatedAt: serverTimestamp(),
        });
      } else {
        const studentId = sanitizeId(`stu_${params.targetUser.uid.slice(0, 16)}_${Date.now().toString(36)}`);
        await setDoc(doc(db, 'students', studentId), {
          id: studentId,
          studentName: stuName,
          studentNumber: '',
          classId: targetClassId,
          parentUid: params.targetUser.uid,
          parentName: clampStr(params.newFullName, VALIDATION_LIMITS.NAME_MAX),
          relationship: clampStr(params.newRelationship || 'Orang Tua/Wali', VALIDATION_LIMITS.RELATIONSHIP_MAX),
          teacherUids,
          active: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    await syncClassTeacherAssignments(updatedUsersList);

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

export async function adminSaveStudent(params: {
  adminUid: string;
  adminName: string;
  studentId?: string;
  studentName: string;
  studentNumber: string;
  classId: string;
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
    if (existingSnap.exists()) {
      await updateDoc(doc(db, 'students', id), {
        studentName: clampStr(params.studentName, VALIDATION_LIMITS.NAME_MAX),
        studentNumber: clampStr(params.studentNumber, VALIDATION_LIMITS.STUDENT_NUM_MAX),
        classId: clampStr(params.classId, VALIDATION_LIMITS.CLASS_ID_MAX),
        parentUid: clampStr(params.parentUid, VALIDATION_LIMITS.ID_MAX),
        parentName: clampStr(params.parentName, VALIDATION_LIMITS.NAME_MAX),
        relationship: clampStr(params.relationship || 'Orang Tua/Wali', VALIDATION_LIMITS.RELATIONSHIP_MAX),
        teacherUids,
        active: params.active,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'students', id), {
        id,
        studentName: clampStr(params.studentName, VALIDATION_LIMITS.NAME_MAX),
        studentNumber: clampStr(params.studentNumber, VALIDATION_LIMITS.STUDENT_NUM_MAX),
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

export async function adminDeleteStudent(params: {
  adminUid: string;
  adminName: string;
  student: Student;
}) {
  const path = `students/${params.student.id}`;
  try {
    await deleteDoc(doc(db, 'students', params.student.id));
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

export async function saveDailyAssessment(params: {
  actorUid: string;
  actorName: string;
  actorRole: 'orangtua' | 'guru' | 'admin';
  student: Student;
  date: string;
  existing?: DailyAssessment;
  parentChecks?: Record<string, boolean>;
  parentNotes?: Record<string, string>;
  teacherChecks?: Record<string, boolean>;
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

    const sanitizedParentNotes: Record<string, string> = {};
    if (params.parentNotes) {
      for (const [k, v] of Object.entries(params.parentNotes)) {
        sanitizedParentNotes[k] = clampStr(v, VALIDATION_LIMITS.NOTE_MAX);
      }
    }

    const sanitizedTeacherNotes: Record<string, string> = {};
    if (params.teacherNotes) {
      for (const [k, v] of Object.entries(params.teacherNotes)) {
        sanitizedTeacherNotes[k] = clampStr(v, VALIDATION_LIMITS.NOTE_MAX);
      }
    }

    if (!snap.exists()) {
      await setDoc(ref, {
        studentId: params.student.id,
        studentName: clampStr(params.student.studentName, VALIDATION_LIMITS.NAME_MAX),
        parentUid: params.student.parentUid,
        parentName: clampStr(params.student.parentName, VALIDATION_LIMITS.NAME_MAX),
        classId: params.student.classId,
        teacherUids: params.student.teacherUids,
        date: params.date,
        weekNumber: getIsoWeekNumber(params.date),
        parentChecks: params.actorRole === 'orangtua' || params.actorRole === 'admin' ? params.parentChecks || {} : {},
        parentNotes: params.actorRole === 'orangtua' || params.actorRole === 'admin' ? sanitizedParentNotes : {},
        teacherChecks: params.actorRole === 'guru' || params.actorRole === 'admin' ? params.teacherChecks || {} : {},
        teacherNotes: params.actorRole === 'guru' || params.actorRole === 'admin' ? sanitizedTeacherNotes : {},
        integrityFlag: params.actorRole === 'admin' ? Boolean(params.integrityFlag) : false,
        adminNote: params.actorRole === 'admin' ? clampStr(params.adminNote, VALIDATION_LIMITS.ADMIN_NOTE_MAX) : '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (params.actorRole === 'orangtua') {
      await updateDoc(ref, {
        parentChecks: params.parentChecks || {},
        parentNotes: sanitizedParentNotes,
        updatedAt: serverTimestamp(),
      });
    } else if (params.actorRole === 'guru') {
      await updateDoc(ref, {
        teacherChecks: params.teacherChecks || {},
        teacherNotes: sanitizedTeacherNotes,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        parentChecks: params.parentChecks ?? snap.data().parentChecks ?? {},
        parentNotes: params.parentNotes ? sanitizedParentNotes : snap.data().parentNotes ?? {},
        teacherChecks: params.teacherChecks ?? snap.data().teacherChecks ?? {},
        teacherNotes: params.teacherNotes ? sanitizedTeacherNotes : snap.data().teacherNotes ?? {},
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
  needsGuidance?: string;
  appreciation?: string;
  parentSignatureDate?: string;
  teacherFeedback?: string;
  integrityFlag?: boolean;
  adminNote?: string;
}) {
  const docId = sanitizeId(`${params.student.id}_W${params.weekNumber}`);
  const path = `weekly_reflections/${docId}`;
  try {
    const ref = doc(db, 'weekly_reflections', docId);
    const snap = await getDoc(ref);

    if (!snap.exists()) {
      await setDoc(ref, {
        studentId: params.student.id,
        studentName: clampStr(params.student.studentName, VALIDATION_LIMITS.NAME_MAX),
        parentUid: params.student.parentUid,
        parentName: clampStr(params.student.parentName, VALIDATION_LIMITS.NAME_MAX),
        classId: params.student.classId,
        teacherUids: params.student.teacherUids,
        weekNumber: params.weekNumber,
        goodBehavior: params.actorRole === 'orangtua' || params.actorRole === 'admin' ? clampStr(params.goodBehavior, VALIDATION_LIMITS.REFLECTION_MAX) : '',
        needsGuidance: params.actorRole === 'orangtua' || params.actorRole === 'admin' ? clampStr(params.needsGuidance, VALIDATION_LIMITS.REFLECTION_MAX) : '',
        appreciation: params.actorRole === 'orangtua' || params.actorRole === 'admin' ? clampStr(params.appreciation, VALIDATION_LIMITS.REFLECTION_MAX) : '',
        parentSignatureDate: params.actorRole === 'orangtua' || params.actorRole === 'admin' ? clampStr(params.parentSignatureDate, 40) : '',
        teacherFeedback: params.actorRole === 'guru' || params.actorRole === 'admin' ? clampStr(params.teacherFeedback, VALIDATION_LIMITS.REFLECTION_MAX) : '',
        integrityFlag: params.actorRole === 'admin' ? Boolean(params.integrityFlag) : false,
        adminNote: params.actorRole === 'admin' ? clampStr(params.adminNote, VALIDATION_LIMITS.ADMIN_NOTE_MAX) : '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (params.actorRole === 'orangtua') {
      await updateDoc(ref, {
        goodBehavior: clampStr(params.goodBehavior, VALIDATION_LIMITS.REFLECTION_MAX),
        needsGuidance: clampStr(params.needsGuidance, VALIDATION_LIMITS.REFLECTION_MAX),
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
        needsGuidance: params.needsGuidance !== undefined ? clampStr(params.needsGuidance, VALIDATION_LIMITS.REFLECTION_MAX) : snap.data().needsGuidance ?? '',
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
      summary: `${params.actorRole === 'guru' ? 'Guru' : params.actorRole === 'admin' ? 'Admin' : 'Orang Tua'} menyimpan refleksi Minggu ke-${params.weekNumber} untuk ${params.student.studentName}.`,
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
        cb(snap.data() as RubricConfig);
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
  if (role === 'admin') {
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
  if (role === 'admin') {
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
  if (role === 'admin') {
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
