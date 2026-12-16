import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Activity,
  AlertTriangle,
  Bell,
  BookOpenCheck,
  CheckCircle2,
  Download,
  Edit3,
  FileCheck2,
  FileSpreadsheet,
  GraduationCap,
  Info,
  Megaphone,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  computeChecklistSummary,
  DEFAULT_CATEGORIES,
  DEFAULT_CLASSES,
  DEFAULT_INDICATORS,
  DEFAULT_INSTRUCTIONS,
  DEFAULT_REFLECTION_PROMPTS,
  getTodayIsoDate,
  isBootstrappedAdminEmail,
} from '../constants/rubricDefaults';
import {
  adminBulkImportStudents,
  adminCreateAnnouncement,
  adminCreateUser,
  adminDeleteAnnouncement,
  adminDeleteDailyAssessment,
  adminDeleteStudent,
  adminResendAnnouncement,
  adminSaveRubricConfig,
  adminSaveStudent,
  adminUpdateAnnouncement,
  adminVerifyOrUpdateUser,
  BulkImportStudentRow,
  ensureLatestDefaultRubric,
  migrateLegacyClassNamesIfNeeded,
  normalizeClassId,
  saveDailyAssessment,
  superAdminDeleteUser,
  syncAllClassRosters,
} from '../services/firestoreService';
import {
  ActivityLog,
  Announcement,
  AnnouncementPriority,
  AnnouncementTargetRole,
  ClassRoom,
  DailyAssessment,
  RubricConfig,
  RubricIndicator,
  Student,
  UserProfile,
  UserRole,
  VerificationStatus,
  WeeklyReflection,
} from '../types';
import { ChecklistTable } from './ChecklistTable';
import { SuperAdminChecklistReport } from './SuperAdminChecklistReport';

interface AdminDashboardProps {
  adminProfile: UserProfile;
  users: UserProfile[];
  classes: ClassRoom[];
  students: Student[];
  assessments: DailyAssessment[];
  reflections: WeeklyReflection[];
  rubric: RubricConfig;
  activityLogs: ActivityLog[];
  announcements: Announcement[];
}

type AdminTab =
  | 'monitoring'
  | 'parents'
  | 'teachers'
  | 'staff'
  | 'students'
  | 'assessments'
  | 'rubric'
  | 'announcements'
  | 'checklist_report';

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  adminProfile,
  users,
  classes,
  students,
  assessments,
  reflections,
  rubric,
  activityLogs,
  announcements,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('monitoring');
  const [toastMsg, setToastMsg] = useState('');

  // Monitoring filters
  const [logSearch, setLogSearch] = useState('');
  const [logSeverity, setLogSeverity] = useState<'all' | 'info' | 'warning' | 'violation'>('all');

  // Users tab state
  const [userSearch, setUserSearch] = useState('');
  const [userFilterStatus, setUserFilterStatus] = useState<'all' | VerificationStatus>('all');
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('orangtua');
  const [editStatus, setEditStatus] = useState<VerificationStatus>('verified');
  const [editClasses, setEditClasses] = useState<string[]>([]);
  const [editStudentId, setEditStudentId] = useState('');
  const [editStudentName, setEditStudentName] = useState('');
  const [editRelationship, setEditRelationship] = useState('');
  const [editNipOrId, setEditNipOrId] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editRejectionReason, setEditRejectionReason] = useState('');
  const [savingUser, setSavingUser] = useState(false);

  // Add new user modal state
  const [addUserModalOpen, setAddUserModalOpen] = useState(false);
  const [newFullName, setNewFullName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState<'orangtua' | 'guru' | 'kepala_sekolah' | 'admin'>('orangtua');
  const [newStatus, setNewStatus] = useState<VerificationStatus>('verified');
  const [newClasses, setNewClasses] = useState<string[]>(['1.1']);
  const [newStudentId, setNewStudentId] = useState('');
  const [newStudentName, setNewStudentName] = useState('');
  const [newRelationship, setNewRelationship] = useState('Orang Tua/Wali');
  const [newNipOrId, setNewNipOrId] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [addUserError, setAddUserError] = useState('');
  const [creatingUser, setCreatingUser] = useState(false);

  // Superadmin delete user modal state
  const isSuperAdmin = isBootstrappedAdminEmail(adminProfile.email);
  const [deleteUserTarget, setDeleteUserTarget] = useState<UserProfile | null>(null);
  const [deleteUserReason, setDeleteUserReason] = useState('');
  const [deleteUserError, setDeleteUserError] = useState('');
  const [deletingUser, setDeletingUser] = useState(false);

  // Students tab state
  const [studentClassFilter, setStudentClassFilter] = useState<string>('ALL');
  const [studentModalOpen, setStudentModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [stuName, setStuName] = useState('');
  const [stuNumber, setStuNumber] = useState('');
  const [stuNisn, setStuNisn] = useState('');
  const [stuClass, setStuClass] = useState('1.1');
  const [stuParentUid, setStuParentUid] = useState('');
  const [stuParentName, setStuParentName] = useState('');
  const [stuRel, setStuRel] = useState('Orang Tua/Wali');
  const [savingStudent, setSavingStudent] = useState(false);
  const [deleteStudentTarget, setDeleteStudentTarget] = useState<Student | null>(null);
  const [deletingStudent, setDeletingStudent] = useState(false);

  // Excel import modal state
  interface ParsedExcelPreviewRow extends BulkImportStudentRow {
    rowNumber: number;
    status: 'valid' | 'duplicate' | 'error';
    reason: string;
  }
  const [showExcelModal, setShowExcelModal] = useState(false);
  const [excelFileName, setExcelFileName] = useState('');
  const [excelRows, setExcelRows] = useState<ParsedExcelPreviewRow[]>([]);
  const [excelUpdateExisting, setExcelUpdateExisting] = useState(false);
  const [excelError, setExcelError] = useState('');
  const [importingExcel, setImportingExcel] = useState(false);
  const hasSyncedRostersRef = React.useRef(false);
  const hasCheckedRubricMigrationRef = React.useRef(false);

  // Assessments moderation state
  const [assessClassFilter, setAssessClassFilter] = useState<string>('ALL');
  const [assessDateFilter, setAssessDateFilter] = useState<string>('');
  const [moderatingAssessment, setModeratingAssessment] = useState<DailyAssessment | null>(null);
  const [adminFlagValue, setAdminFlagValue] = useState(false);
  const [adminNoteValue, setAdminNoteValue] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<DailyAssessment | null>(null);
  const [deleteReason, setDeleteReason] = useState('');

  // Rubric editor state
  const [rubricDraft, setRubricDraft] = useState<Omit<RubricConfig, 'updatedBy' | 'updatedAt'>>({
    title: rubric.title,
    subtitle: rubric.subtitle,
    instructions: [...rubric.instructions],
    reflectionPrompts: [...rubric.reflectionPrompts],
    indicators: rubric.indicators.map((i) => ({ ...i })),
    categories: rubric.categories.map((c) => ({ ...c })),
  });
  const [rubricLoadedFromProps, setRubricLoadedFromProps] = useState(false);
  const [savingRubric, setSavingRubric] = useState(false);
  const [deleteIndicatorTarget, setDeleteIndicatorTarget] = useState<{
    idx: number;
    indicator: RubricIndicator;
  } | null>(null);

  // Info Blast (Announcements) state
  const [editingAnnouncement, setEditingAnnouncement] = useState<Announcement | null>(null);
  const [annTitle, setAnnTitle] = useState('');
  const [annMessage, setAnnMessage] = useState('');
  const [annTargetPreset, setAnnTargetPreset] = useState<'both' | 'orangtua' | 'guru'>('both');
  const [annPriority, setAnnPriority] = useState<AnnouncementPriority>('info');
  const [annActive, setAnnActive] = useState(true);
  const [annError, setAnnError] = useState('');
  const [savingAnn, setSavingAnn] = useState(false);
  const [deleteAnnTarget, setDeleteAnnTarget] = useState<Announcement | null>(null);
  const [deletingAnn, setDeletingAnn] = useState(false);

  React.useEffect(() => {
    if (!hasCheckedRubricMigrationRef.current) {
      hasCheckedRubricMigrationRef.current = true;
      ensureLatestDefaultRubric(adminProfile.uid).catch(() => {
        // Non-blocking rubric migration check
      });
      migrateLegacyClassNamesIfNeeded(adminProfile.uid).catch(() => {
        // Non-blocking legacy class name migration (1A-6B -> 1.1-6.2)
      });
    }
  }, [adminProfile.uid]);

  React.useEffect(() => {
    if (!rubricLoadedFromProps || rubric.updatedAt) {
      setRubricDraft({
        title: rubric.title,
        subtitle: rubric.subtitle,
        instructions: [...rubric.instructions],
        reflectionPrompts: [...rubric.reflectionPrompts],
        indicators: rubric.indicators.map((i) => ({ ...i })),
        categories: rubric.categories.map((c) => ({ ...c })),
      });
      setRubricLoadedFromProps(true);
    }
  }, [rubric, rubricLoadedFromProps]);

  React.useEffect(() => {
    if (!hasSyncedRostersRef.current && students.length > 0) {
      hasSyncedRostersRef.current = true;
      syncAllClassRosters(students).catch(() => {
        // Non-blocking sync for existing student catalog
      });
    }
  }, [students]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3500);
  };

  const classList = classes.length > 0 ? classes : DEFAULT_CLASSES.map((c) => ({ ...c, teacherUids: [], teacherNames: [], updatedAt: null }));
  const todayStr = getTodayIsoDate();

  const isParentUser = (u: UserProfile) =>
    u.role === 'orangtua' || (u.role === 'pending' && u.requestedRole === 'orangtua');
  const isTeacherUser = (u: UserProfile) =>
    u.role === 'guru' || (u.role === 'pending' && u.requestedRole === 'guru');
  const isStaffUser = (u: UserProfile) => !isParentUser(u) && !isTeacherUser(u);

  const stats = useMemo(() => {
    const verifiedCount = users.filter((u) => u.status === 'verified').length;
    const pendingCount = users.filter((u) => u.status === 'pending').length;
    const pendingParentsCount = users.filter(
      (u) => isParentUser(u) && u.status === 'pending'
    ).length;
    const pendingTeachersCount = users.filter(
      (u) => isTeacherUser(u) && u.status === 'pending'
    ).length;
    const pendingStaffCount = users.filter(
      (u) => isStaffUser(u) && u.status === 'pending'
    ).length;
    const parentsCount = users.filter(isParentUser).length;
    const teachersCount = users.filter(isTeacherUser).length;
    const staffCount = users.filter(isStaffUser).length;
    const todayAssessments = assessments.filter((a) => a.date === todayStr).length;
    const flaggedCount =
      assessments.filter((a) => a.integrityFlag).length +
      activityLogs.filter((l) => l.severity === 'violation').length;
    return {
      verifiedCount,
      pendingCount,
      pendingParentsCount,
      pendingTeachersCount,
      pendingStaffCount,
      parentsCount,
      teachersCount,
      staffCount,
      todayAssessments,
      flaggedCount,
    };
  }, [users, assessments, activityLogs, todayStr]);

  const filteredLogs = useMemo(() => {
    return activityLogs.filter((l) => {
      if (logSeverity !== 'all' && l.severity !== logSeverity) return false;
      if (logSearch.trim()) {
        const q = logSearch.toLowerCase();
        return (
          l.actorName.toLowerCase().includes(q) ||
          l.summary.toLowerCase().includes(q) ||
          l.actorClass.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [activityLogs, logSeverity, logSearch]);

  const compareClassIds = (a: string, b: string): number => {
    const cleanA = a.trim().toUpperCase();
    const cleanB = b.trim().toUpperCase();
    if (!cleanA && !cleanB) return 0;
    if (!cleanA) return 1;
    if (!cleanB) return -1;

    const matchA = cleanA.match(/^(\d+)[.\s_-]*(.*)$/);
    const matchB = cleanB.match(/^(\d+)[.\s_-]*(.*)$/);
    if (matchA && matchB) {
      const gradeDiff = Number(matchA[1]) - Number(matchB[1]);
      if (gradeDiff !== 0) return gradeDiff;
      return matchA[2].localeCompare(matchB[2], 'id', { numeric: true });
    }
    if (matchA) return -1;
    if (matchB) return 1;
    return cleanA.localeCompare(cleanB, 'id', { numeric: true });
  };

  const getSortedUserClasses = (u: UserProfile): string[] => {
    const raw =
      u.assignedClasses.length > 0
        ? u.assignedClasses
        : u.requestedClass
        ? [u.requestedClass]
        : [];
    return [...raw].filter(Boolean).sort(compareClassIds);
  };

  const filterAndSortUsers = (
    predicate: (u: UserProfile) => boolean,
    sortByClassAsc = false
  ) => {
    return users
      .filter((u) => {
        if (!predicate(u)) return false;
        if (userFilterStatus !== 'all' && u.status !== userFilterStatus) return false;
        if (userSearch.trim()) {
          const q = userSearch.toLowerCase();
          return (
            u.fullName.toLowerCase().includes(q) ||
            u.email.toLowerCase().includes(q) ||
            u.requestedStudentName.toLowerCase().includes(q) ||
            u.requestedClass.toLowerCase().includes(q) ||
            u.assignedClasses.join(' ').toLowerCase().includes(q) ||
            (u.nipOrId || '').toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => {
        if (sortByClassAsc) {
          const classA = getSortedUserClasses(a)[0] || '';
          const classB = getSortedUserClasses(b)[0] || '';
          const classCmp = compareClassIds(classA, classB);
          if (classCmp !== 0) return classCmp;
        }
        if (a.status === 'pending' && b.status !== 'pending') return -1;
        if (b.status === 'pending' && a.status !== 'pending') return 1;
        return a.fullName.localeCompare(b.fullName, 'id');
      });
  };

  const filteredParents = useMemo(
    () => filterAndSortUsers(isParentUser),
    [users, userFilterStatus, userSearch]
  );
  const filteredTeachers = useMemo(
    () => filterAndSortUsers(isTeacherUser, true),
    [users, userFilterStatus, userSearch]
  );
  const filteredStaff = useMemo(
    () => filterAndSortUsers(isStaffUser),
    [users, userFilterStatus, userSearch]
  );

  const filteredStudents = useMemo(() => {
    return students
      .filter((s) => studentClassFilter === 'ALL' || s.classId === studentClassFilter)
      .sort(
        (a, b) =>
          compareClassIds(a.classId, b.classId) ||
          a.studentName.localeCompare(b.studentName, 'id')
      );
  }, [students, studentClassFilter]);

  const userByUidMap = useMemo(() => {
    const map = new Map<string, UserProfile>();
    for (const u of users) {
      map.set(u.uid, u);
    }
    return map;
  }, [users]);

  const findLinkedParentForStudent = (s: Student): UserProfile | undefined => {
    if (s.parentUid && userByUidMap.has(s.parentUid)) {
      return userByUidMap.get(s.parentUid);
    }
    return users.find((u) => isParentUser(u) && u.requestedStudentId === s.id);
  };

  const completeStudentExportSummary = useMemo(() => {
    let linkedParents = 0;
    let withNisOrNisn = 0;
    let withPhone = 0;
    for (const s of filteredStudents) {
      const parentUser =
        (s.parentUid && userByUidMap.get(s.parentUid)) ||
        users.find((u) => isParentUser(u) && u.requestedStudentId === s.id);
      if (parentUser || s.parentUid) linkedParents++;
      if ((s.studentNumber && s.studentNumber.trim()) || (s.nisn && s.nisn.trim())) {
        withNisOrNisn++;
      }
      if (parentUser?.phone && parentUser.phone.trim()) {
        withPhone++;
      }
    }
    return {
      total: filteredStudents.length,
      linkedParents,
      withNisOrNisn,
      withPhone,
    };
  }, [filteredStudents, userByUidMap, users]);

  const filteredAssessments = useMemo(() => {
    return assessments
      .filter((a) => (assessClassFilter === 'ALL' ? true : a.classId === assessClassFilter))
      .filter((a) => (assessDateFilter ? a.date === assessDateFilter : true))
      .sort((a, b) => b.date.localeCompare(a.date) || a.studentName.localeCompare(b.studentName));
  }, [assessments, assessClassFilter, assessDateFilter]);

  const openEditUserModal = (u: UserProfile) => {
    const initialClass =
      u.assignedClasses[0] || u.requestedClass || '1.1';
    const preLinkedStudent =
      (u.requestedStudentId && students.find((s) => s.id === u.requestedStudentId)) ||
      students.find((s) => s.parentUid === u.uid) ||
      students.find(
        (s) =>
          s.classId === initialClass &&
          !s.parentUid &&
          u.requestedStudentName &&
          s.studentName.trim().toLowerCase() === u.requestedStudentName.trim().toLowerCase()
      );

    setEditingUser(u);
    setEditFullName(u.fullName);
    setEditRole(u.role === 'pending' ? u.requestedRole : u.role);
    setEditStatus(u.status === 'pending' ? 'verified' : u.status);
    setEditClasses(
      u.assignedClasses.length > 0
        ? u.assignedClasses
        : u.requestedClass
        ? [u.requestedClass]
        : ['1.1']
    );
    setEditStudentId(preLinkedStudent?.id || '');
    setEditStudentName(preLinkedStudent?.studentName || u.requestedStudentName);
    setEditRelationship(u.relationship || 'Orang Tua/Wali');
    setEditNipOrId(u.nipOrId || '');
    setEditPhone(u.phone || '');
    setEditRejectionReason(u.rejectionReason || '');
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setSavingUser(true);
    try {
      const normalizedClasses =
        editRole === 'orangtua'
          ? [editClasses[0] || '1.1']
          : editRole === 'guru'
          ? editClasses.length > 0
            ? editClasses
            : ['1.1']
          : [];

      await adminVerifyOrUpdateUser({
        adminUid: adminProfile.uid,
        adminName: adminProfile.fullName,
        targetUser: editingUser,
        newFullName: editFullName,
        newRole: editStatus === 'verified' ? editRole : 'pending',
        newStatus: editStatus,
        newAssignedClasses: normalizedClasses,
        targetStudentId: editRole === 'orangtua' ? editStudentId : '',
        newStudentName: editStudentName,
        newRelationship: editRelationship,
        newNipOrId: editNipOrId,
        newPhone: editPhone,
        rejectionReason: editStatus === 'rejected' ? editRejectionReason : '',
        allUsers: users,
        existingStudents: students,
      });
      setEditingUser(null);
      showToast(`Akun ${editFullName} berhasil diperbarui dan disinkronkan.`);
    } finally {
      setSavingUser(false);
    }
  };

  const openAddUserModal = (
    defaultRole: 'orangtua' | 'guru' | 'kepala_sekolah' | 'admin' = 'orangtua'
  ) => {
    setNewFullName('');
    setNewEmail('');
    setNewRole(defaultRole);
    setNewStatus('verified');
    setNewClasses(defaultRole === 'orangtua' || defaultRole === 'guru' ? ['1.1'] : []);
    setNewStudentId('');
    setNewStudentName('');
    setNewRelationship('Orang Tua/Wali');
    setNewNipOrId('');
    setNewPhone('');
    setAddUserError('');
    setAddUserModalOpen(true);
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddUserError('');
    setCreatingUser(true);
    try {
      const normalizedClasses =
        newRole === 'orangtua'
          ? [newClasses[0] || '1.1']
          : newRole === 'guru'
          ? newClasses.length > 0
            ? newClasses
            : ['1.1']
          : [];

      await adminCreateUser({
        adminUid: adminProfile.uid,
        adminName: adminProfile.fullName,
        email: newEmail,
        fullName: newFullName,
        role: newRole,
        status: newStatus,
        assignedClasses: normalizedClasses,
        existingStudentId: newRole === 'orangtua' ? newStudentId : '',
        studentName: newStudentName,
        relationship: newRelationship,
        nipOrId: newNipOrId,
        phone: newPhone,
        allUsers: users,
        existingStudents: students,
      });
      setAddUserModalOpen(false);
      showToast(`Pengguna ${newFullName.trim()} (${newEmail.trim().toLowerCase()}) berhasil ditambahkan.`);
    } catch (err) {
      setAddUserError(err instanceof Error ? err.message : 'Gagal menambahkan pengguna baru.');
    } finally {
      setCreatingUser(false);
    }
  };

  const handleConfirmDeleteUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deleteUserTarget || !isSuperAdmin) return;
    setDeletingUser(true);
    setDeleteUserError('');
    try {
      await superAdminDeleteUser({
        adminUid: adminProfile.uid,
        adminEmail: adminProfile.email,
        adminName: adminProfile.fullName,
        targetUser: deleteUserTarget,
        reason: deleteUserReason,
        allUsers: users,
      });
      const deletedName = deleteUserTarget.fullName;
      setDeleteUserTarget(null);
      setDeleteUserReason('');
      showToast(`Akun pengguna ${deletedName} berhasil dihapus oleh Superadmin.`);
    } catch (err) {
      setDeleteUserError(
        err instanceof Error ? err.message : 'Gagal menghapus pengguna. Silakan coba lagi.'
      );
    } finally {
      setDeletingUser(false);
    }
  };

  const openStudentModal = (stu?: Student) => {
    setEditingStudent(stu || null);
    setStuName(stu?.studentName || '');
    setStuNumber(stu?.studentNumber || '');
    setStuNisn(stu?.nisn || '');
    setStuClass(stu?.classId || '1.1');
    setStuParentUid(stu?.parentUid || '');
    setStuParentName(stu?.parentName || '');
    setStuRel(stu?.relationship || 'Orang Tua/Wali');
    setStudentModalOpen(true);
  };

  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingStudent(true);
    try {
      await adminSaveStudent({
        adminUid: adminProfile.uid,
        adminName: adminProfile.fullName,
        studentId: editingStudent?.id,
        studentName: stuName,
        studentNumber: stuNumber,
        nisn: stuNisn,
        classId: stuClass,
        previousClassId: editingStudent?.classId,
        parentUid: stuParentUid,
        parentName: stuParentName || 'Belum Terhubung',
        relationship: stuRel,
        active: true,
        allUsers: users,
      });
      setStudentModalOpen(false);
      showToast(`Data siswa ${stuName} tersimpan.`);
    } finally {
      setSavingStudent(false);
    }
  };

  const handleConfirmDeleteStudent = async () => {
    if (!deleteStudentTarget) return;
    setDeletingStudent(true);
    try {
      await adminDeleteStudent({
        adminUid: adminProfile.uid,
        adminName: adminProfile.fullName,
        student: deleteStudentTarget,
      });
      const deletedName = deleteStudentTarget.studentName;
      setDeleteStudentTarget(null);
      showToast(`Data siswa ${deletedName} berhasil dihapus.`);
    } finally {
      setDeletingStudent(false);
    }
  };

  const buildCompleteStudentExportRows = () => {
    return filteredStudents.map((s, idx) => {
      const parentUser = findLinkedParentForStudent(s);
      const resolvedParentName =
        parentUser?.fullName?.trim() ||
        (s.parentName && s.parentName !== 'Belum Terhubung' ? s.parentName.trim() : '') ||
        '-';
      const resolvedEmail = parentUser?.email?.trim() || '-';
      const resolvedPhone = parentUser?.phone?.trim() || '-';
      return {
        No: idx + 1,
        Kelas: s.classId,
        'Nama Siswa': s.studentName,
        NIS: s.studentNumber?.trim() || '-',
        NISN: s.nisn?.trim() || '-',
        'Nama Orang Tua': resolvedParentName,
        'Email Orang Tua': resolvedEmail,
        'Nomor HP Orang Tua': resolvedPhone,
        Hubungan: s.relationship?.trim() || '-',
        'Status Akun Orang Tua': s.parentUid ? 'Terhubung' : 'Belum Terhubung',
      };
    });
  };

  const handleExportCompleteStudentsExcel = () => {
    const rows = buildCompleteStudentExportRows();
    if (rows.length === 0) return;

    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [
      { wch: 5 },
      { wch: 8 },
      { wch: 28 },
      { wch: 16 },
      { wch: 16 },
      { wch: 28 },
      { wch: 30 },
      { wch: 20 },
      { wch: 16 },
      { wch: 18 },
    ];

    // Preserve leading zeroes for NIS (col index 3), NISN (col index 4), and Nomor HP (col index 7)
    const textCols = [3, 4, 7];
    for (let r = 1; r <= rows.length; r++) {
      for (const c of textCols) {
        const ref = XLSX.utils.encode_cell({ r, c });
        if (ws[ref]) {
          ws[ref].t = 's';
          ws[ref].v = String(ws[ref].v ?? '-');
          ws[ref].z = '@';
        }
      }
    }

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Data Siswa Lengkap');
    const scopeTag =
      studentClassFilter === 'ALL' ? 'Semua_Kelas' : `Kelas_${studentClassFilter}`;
    const dateTag = getTodayIsoDate();
    XLSX.writeFile(wb, `Data_Siswa_Lengkap_${scopeTag}_${dateTag}.xlsx`);
    showToast(`Data siswa lengkap (${rows.length} siswa) berhasil diunduh dalam format Excel (.xlsx).`);
  };

  const handleExportCompleteStudentsCsv = () => {
    const rows = buildCompleteStudentExportRows();
    if (rows.length === 0) return;

    const headers = Object.keys(rows[0]) as Array<keyof (typeof rows)[0]>;
    const escapeCsv = (val: string | number): string => {
      const str = String(val ?? '');
      if (/[",\n\r]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const csvLines = [
      headers.map((h) => escapeCsv(h)).join(','),
      ...rows.map((row) => headers.map((h) => escapeCsv(row[h])).join(',')),
    ];
    const csvContent = `\uFEFF${csvLines.join('\r\n')}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const scopeTag =
      studentClassFilter === 'ALL' ? 'Semua_Kelas' : `Kelas_${studentClassFilter}`;
    const dateTag = getTodayIsoDate();
    link.href = url;
    link.setAttribute('download', `Data_Siswa_Lengkap_${scopeTag}_${dateTag}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast(`Data siswa lengkap (${rows.length} siswa) berhasil diunduh dalam format CSV (.csv).`);
  };

  const handleDownloadExcelTemplate = () => {
    const sampleRows = [
      {
        Kelas: '1.1',
        'Nama Siswa': 'Yohanes Pratama',
        NIS: '101',
        NISN: '0154829101',
        'Nama Orang Tua (Opsional)': 'Budi Santoso',
        'Hubungan (Opsional)': 'Ayah',
      },
      {
        Kelas: '1.1',
        'Nama Siswa': 'Maria Clarissa',
        NIS: '102',
        NISN: '0154829102',
        'Nama Orang Tua (Opsional)': '',
        'Hubungan (Opsional)': '',
      },
      {
        Kelas: '3.2',
        'Nama Siswa': 'Andreas Nugroho',
        NIS: '305',
        NISN: '0134829305',
        'Nama Orang Tua (Opsional)': 'Siti Rahayu',
        'Hubungan (Opsional)': 'Ibu',
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sampleRows);
    ws['!cols'] = [
      { wch: 10 },
      { wch: 28 },
      { wch: 14 },
      { wch: 16 },
      { wch: 26 },
      { wch: 20 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Daftar Siswa');
    XLSX.writeFile(wb, 'Template_Daftar_Siswa_SD_BOPKRI.xlsx');
  };

  const openExcelModal = () => {
    setExcelFileName('');
    setExcelRows([]);
    setExcelUpdateExisting(false);
    setExcelError('');
    setShowExcelModal(true);
  };

  const handleExcelFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setExcelError('');
    setExcelRows([]);
    if (!file) return;
    setExcelFileName(file.name);

    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const firstSheet = wb.SheetNames[0];
      if (!firstSheet) {
        setExcelError('File Excel tidak memiliki lembar kerja (sheet).');
        return;
      }
      const rawObjects = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[firstSheet], {
        defval: '',
      });
      if (rawObjects.length === 0) {
        setExcelError('Tidak ditemukan baris data siswa pada file yang diunggah.');
        return;
      }

      const validClassIds = new Set(classList.map((c) => c.id.toUpperCase()));
      const seenKeys = new Set<string>();
      const parsed: ParsedExcelPreviewRow[] = [];

      const pickCol = (row: Record<string, unknown>, matchers: RegExp[]): string => {
        for (const [key, val] of Object.entries(row)) {
          const normKey = key.trim().toLowerCase();
          if (matchers.some((rx) => rx.test(normKey))) {
            return String(val ?? '').trim().slice(0, 120);
          }
        }
        return '';
      };

      const capped = rawObjects.slice(0, 500);
      for (let i = 0; i < capped.length; i++) {
        const raw = capped[i];
        const rawClass = pickCol(raw, [/^kelas/i, /class/i, /rombel/i]);
        const rawName = pickCol(raw, [
          /nama\s*siswa/i,
          /nama\s*murid/i,
          /nama\s*lengkap/i,
          /nama\s*anak/i,
          /^nama$/i,
        ]);
        const rawNisn = pickCol(raw, [/^nisn$/i, /nisn/i]);
        const rawNum = pickCol(raw, [/^nis$/i, /no\.?\s*absen/i, /nis\s*\/\s*absen/i, /absen/i, /^no\.?$/i]);
        const rawParent = pickCol(raw, [/orang\s*tua/i, /ortu/i, /wali/i]);
        const rawRel = pickCol(raw, [/hubungan/i, /relasi/i]);

        const classId = normalizeClassId(rawClass);
        const studentName = rawName.trim().slice(0, 120);
        const studentNumber = rawNum.trim().slice(0, 30);
        const nisn = rawNisn.trim().slice(0, 30);
        const parentName = rawParent.trim().slice(0, 120);
        const relationship = rawRel.trim().slice(0, 40) || 'Orang Tua/Wali';

        if (!studentName && !classId) continue;

        let status: 'valid' | 'duplicate' | 'error' = 'valid';
        let reason = 'Siap diimpor';

        if (studentName.length < 2) {
          status = 'error';
          reason = 'Nama siswa kosong atau terlalu pendek';
        } else if (!classId || !validClassIds.has(classId)) {
          status = 'error';
          reason = classId ? `Kelas "${classId}" tidak tersedia` : 'Kolom Kelas kosong';
        } else {
          const dupKey = `${classId}::${studentName.toLowerCase()}`;
          const existsInDb = students.some(
            (s) =>
              s.classId === classId &&
              (s.studentName.trim().toLowerCase() === studentName.toLowerCase() ||
                (studentNumber && s.studentNumber && s.studentNumber.trim().toLowerCase() === studentNumber.toLowerCase()))
          );
          if (seenKeys.has(dupKey)) {
            status = 'error';
            reason = 'Duplikat di dalam file Excel';
          } else if (existsInDb) {
            status = 'duplicate';
            reason = 'Sudah ada di kelas ini';
          }
          seenKeys.add(dupKey);
        }

        parsed.push({
          rowNumber: i + 2,
          classId,
          studentName,
          studentNumber,
          nisn,
          parentName,
          relationship,
          status,
          reason,
        });
      }

      if (parsed.length === 0) {
        setExcelError(
          'Kolom tidak dikenali. Gunakan header "Kelas" dan "Nama Siswa" (atau unduh template terlebih dahulu).'
        );
        return;
      }

      setExcelRows(parsed);
    } catch {
      setExcelError('Gagal membaca file Excel. Pastikan format file adalah .xlsx, .xls, atau .csv yang valid.');
    }
  };

  const handleConfirmExcelImport = async () => {
    const actionable = excelRows.filter(
      (r) => r.status === 'valid' || (excelUpdateExisting && r.status === 'duplicate')
    );
    if (actionable.length === 0) {
      setExcelError('Tidak ada baris valid yang siap diimpor.');
      return;
    }

    setImportingExcel(true);
    setExcelError('');
    try {
      const res = await adminBulkImportStudents({
        adminUid: adminProfile.uid,
        adminName: adminProfile.fullName,
        rows: actionable,
        updateExisting: excelUpdateExisting,
        allUsers: users,
        existingStudents: students,
      });
      setShowExcelModal(false);
      showToast(
        `Impor Excel selesai: ${res.createdCount} siswa ditambahkan, ${res.updatedCount} diperbarui, ${res.skippedCount} dilewati. Daftar murid otomatis terhubung ke Guru Kelas & dropdown Orang Tua.`
      );
    } catch (err) {
      setExcelError(err instanceof Error ? err.message : 'Gagal mengimpor daftar siswa.');
    } finally {
      setImportingExcel(false);
    }
  };

  const handleSaveModerationMeta = async () => {
    if (!moderatingAssessment) return;
    const targetStudent = students.find((s) => s.id === moderatingAssessment.studentId);
    if (!targetStudent) return;
    await saveDailyAssessment({
      actorUid: adminProfile.uid,
      actorName: adminProfile.fullName,
      actorRole: 'admin',
      student: targetStudent,
      date: moderatingAssessment.date,
      existing: moderatingAssessment,
      integrityFlag: adminFlagValue,
      adminNote: adminNoteValue,
      summaryText: `Admin memperbarui status integritas penilaian ${targetStudent.studentName} (${moderatingAssessment.date}): ${
        adminFlagValue ? 'DITANDAI PELANGGARAN/KETIDAKSESUAIAN' : 'Normal'
      }.`,
    });
    setModeratingAssessment(null);
    showToast('Catatan audit & status integritas tersimpan.');
  };

  const handleConfirmDeleteAssessment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deleteTarget) return;
    await adminDeleteDailyAssessment({
      adminUid: adminProfile.uid,
      adminName: adminProfile.fullName,
      assessment: deleteTarget,
      reason: deleteReason,
    });
    setDeleteTarget(null);
    setDeleteReason('');
    showToast('Data penilaian telah dihapus dan tercatat pada log audit.');
  };

  const handleAddIndicator = () => {
    const newId = `ind_${Date.now().toString(36)}`;
    const next: RubricIndicator = {
      id: newId,
      order: rubricDraft.indicators.length + 1,
      valueName: 'KASIH',
      description: 'Tuliskan indikator perilaku baru...',
      homeContext: 'Konteks pembiasaan di rumah',
      schoolContext: 'Konteks pembiasaan di sekolah',
    };
    setRubricDraft((prev) => ({ ...prev, indicators: [...prev.indicators, next] }));
  };

  const handleConfirmDeleteIndicator = () => {
    if (!deleteIndicatorTarget) return;
    const { idx, indicator } = deleteIndicatorTarget;
    setRubricDraft((prev) => ({
      ...prev,
      indicators: prev.indicators.filter((_, i) => i !== idx),
    }));
    setDeleteIndicatorTarget(null);
    showToast(`Indikator #${idx + 1} (${indicator.valueName}) dihapus dari draf rubrik. Klik "Simpan Perubahan Rubrik" untuk menerapkan.`);
  };

  const handleSaveRubric = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRubric(true);
    try {
      const normalized = rubricDraft.indicators.map((ind, i) => ({ ...ind, order: i + 1 }));
      await adminSaveRubricConfig({
        adminUid: adminProfile.uid,
        adminName: adminProfile.fullName,
        config: { ...rubricDraft, indicators: normalized },
      });
      showToast('Bentuk dan isi rubrik Kebopkrian berhasil diperbarui untuk seluruh pengguna.');
    } finally {
      setSavingRubric(false);
    }
  };

  const handleResetRubricDefaults = () => {
    setRubricDraft({
      title: 'LEMBAR PEMANTAUAN PENERAPAN NILAI-NILAI KEBOPKRIAN',
      subtitle: 'Pembiasaan Karakter Siswa di Lingkungan Rumah & Sekolah — SD BOPKRI Gondolayu',
      instructions: [...DEFAULT_INSTRUCTIONS],
      reflectionPrompts: [...DEFAULT_REFLECTION_PROMPTS],
      indicators: DEFAULT_INDICATORS.map((i) => ({ ...i })),
      categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    });
  };

  const verifiedParents = users.filter((u) => u.role === 'orangtua' && u.status === 'verified');
  const activeAnnouncementsCount = announcements.filter((a) => a.active).length;

  const resetAnnForm = () => {
    setEditingAnnouncement(null);
    setAnnTitle('');
    setAnnMessage('');
    setAnnTargetPreset('both');
    setAnnPriority('info');
    setAnnActive(true);
    setAnnError('');
  };

  const startEditAnnouncement = (item: Announcement) => {
    setEditingAnnouncement(item);
    setAnnTitle(item.title);
    setAnnMessage(item.message);
    if (item.targetRoles.includes('orangtua') && item.targetRoles.includes('guru')) {
      setAnnTargetPreset('both');
    } else if (item.targetRoles.includes('guru')) {
      setAnnTargetPreset('guru');
    } else {
      setAnnTargetPreset('orangtua');
    }
    setAnnPriority(item.priority || 'info');
    setAnnActive(item.active);
    setAnnError('');
  };

  const handleSubmitAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setAnnError('');
    setSavingAnn(true);
    const targetRoles: AnnouncementTargetRole[] =
      annTargetPreset === 'both'
        ? ['orangtua', 'guru']
        : annTargetPreset === 'orangtua'
        ? ['orangtua']
        : ['guru'];

    try {
      if (editingAnnouncement?.id) {
        await adminUpdateAnnouncement({
          adminUid: adminProfile.uid,
          adminName: adminProfile.fullName,
          announcementId: editingAnnouncement.id,
          title: annTitle,
          message: annMessage,
          targetRoles,
          priority: annPriority,
          active: annActive,
        });
        showToast('Info Blast berhasil diperbarui.');
      } else {
        await adminCreateAnnouncement({
          adminUid: adminProfile.uid,
          adminName: adminProfile.fullName,
          title: annTitle,
          message: annMessage,
          targetRoles,
          priority: annPriority,
        });
        showToast('Info Blast berhasil dikirim dan tampil sebagai popup untuk penerima.');
      }
      resetAnnForm();
    } catch (err) {
      setAnnError(err instanceof Error ? err.message : 'Gagal mengirim Info Blast.');
    } finally {
      setSavingAnn(false);
    }
  };

  const handleToggleAnnouncementActive = async (item: Announcement) => {
    if (!item.id) return;
    await adminUpdateAnnouncement({
      adminUid: adminProfile.uid,
      adminName: adminProfile.fullName,
      announcementId: item.id,
      title: item.title,
      message: item.message,
      targetRoles: item.targetRoles,
      priority: item.priority,
      active: !item.active,
    });
    showToast(
      !item.active
        ? `Info Blast "${item.title}" diaktifkan kembali.`
        : `Info Blast "${item.title}" dinonaktifkan.`
    );
  };

  const handleResendAnnouncement = async (item: Announcement) => {
    await adminResendAnnouncement({
      adminUid: adminProfile.uid,
      adminName: adminProfile.fullName,
      announcement: item,
    });
    showToast(`Popup Info Blast "${item.title}" dikirim ulang ke seluruh penerima target.`);
  };

  const handleConfirmDeleteAnnouncement = async () => {
    if (!deleteAnnTarget) return;
    setDeletingAnn(true);
    try {
      await adminDeleteAnnouncement({
        adminUid: adminProfile.uid,
        adminName: adminProfile.fullName,
        announcement: deleteAnnTarget,
      });
      if (editingAnnouncement?.id === deleteAnnTarget.id) {
        resetAnnForm();
      }
      showToast(`Info Blast "${deleteAnnTarget.title}" berhasil dihapus.`);
      setDeleteAnnTarget(null);
    } finally {
      setDeletingAnn(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Navigation Tabs */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col gap-4 no-print">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>{isSuperAdmin ? 'Console Superadmin Sekolah' : 'Console Admin Sekolah'}</span>
            <span aria-hidden="true">·</span>
            <span>SD BOPKRI Gondolayu</span>
          </div>
          <h1 className="text-xl font-bold text-slate-900 mt-0.5">
            Pengelolaan Akses, Verifikasi & Audit Kebopkrian
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {[
            { id: 'monitoring', label: 'Monitoring Real-Time', icon: Activity },
            {
              id: 'parents',
              label: `Orang Tua (${stats.parentsCount})${
                stats.pendingParentsCount > 0 ? ` · ${stats.pendingParentsCount} Menunggu` : ''
              }`,
              icon: UserCheck,
            },
            {
              id: 'teachers',
              label: `Guru (${stats.teachersCount})${
                stats.pendingTeachersCount > 0 ? ` · ${stats.pendingTeachersCount} Verifikasi` : ''
              }`,
              icon: GraduationCap,
            },
            {
              id: 'staff',
              label: `Admin & Kepsek (${stats.staffCount})${
                stats.pendingStaffCount > 0 ? ` · ${stats.pendingStaffCount} Verifikasi` : ''
              }`,
              icon: ShieldCheck,
            },
            { id: 'students', label: 'Siswa & Kelas', icon: Users },
            { id: 'assessments', label: 'Audit Penilaian', icon: FileCheck2 },
            { id: 'rubric', label: 'Bentuk & Rubrik', icon: BookOpenCheck },
            {
              id: 'announcements',
              label: `Info Blast${activeAnnouncementsCount > 0 ? ` (${activeAnnouncementsCount})` : ''}`,
              icon: Megaphone,
            },
            ...(isSuperAdmin
              ? [
                  {
                    id: 'checklist_report',
                    label: 'Laporan Ceklis PDF',
                    icon: Printer,
                  },
                ]
              : []),
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id as AdminTab)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  active ? 'bg-white text-[#1B365D] shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {toastMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs font-medium text-emerald-800 flex items-center gap-2 no-print">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 no-print">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Pengguna Terverifikasi</p>
          <p className="text-2xl font-bold font-mono text-slate-900 mt-1 tabular-nums">
            {stats.verifiedCount}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Menunggu Verifikasi</p>
          <p className={`text-2xl font-bold font-mono mt-1 tabular-nums ${stats.pendingCount > 0 ? 'text-amber-700' : 'text-slate-900'}`}>
            {stats.pendingCount}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Penilaian Hari Ini ({todayStr})</p>
          <p className="text-2xl font-bold font-mono text-[#1B365D] mt-1 tabular-nums">
            {stats.todayAssessments}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Temuan / Pelanggaran Integritas</p>
          <p className={`text-2xl font-bold font-mono mt-1 tabular-nums ${stats.flaggedCount > 0 ? 'text-red-700' : 'text-slate-900'}`}>
            {stats.flaggedCount}
          </p>
        </div>
      </div>

      {/* TAB 1: REAL-TIME MONITORING */}
      {activeTab === 'monitoring' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Aliran Aktivitas Seluruh Pengguna (Real-Time)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Memantau login, pendaftaran baru, pengisian ceklis orang tua/guru, dan tindakan moderasi secara langsung.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  placeholder="Cari nama / aktivitas..."
                  className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-[#1B365D]"
                />
              </div>
              <select
                value={logSeverity}
                onChange={(e) => setLogSeverity(e.target.value as 'all' | 'info' | 'warning' | 'violation')}
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="all">Semua Tingkat</option>
                <option value="info">Normal</option>
                <option value="warning">Peringatan</option>
                <option value="violation">Pelanggaran Integritas</option>
              </select>
            </div>
          </div>

          {filteredLogs.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Belum ada aktivitas tercatat yang sesuai filter.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-2.5 px-4 w-44">Waktu</th>
                    <th className="py-2.5 px-4 w-48">Pengguna & Peran</th>
                    <th className="py-2.5 px-4 w-24">Kelas</th>
                    <th className="py-2.5 px-4">Ringkasan Aktivitas</th>
                    <th className="py-2.5 px-4 w-32">Kategori</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {filteredLogs.map((log) => {
                    const timeStr = log.createdAt?.toDate
                      ? log.createdAt.toDate().toLocaleString('id-ID')
                      : 'Baru saja';
                    return (
                      <tr key={log.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-mono text-slate-500 tabular-nums whitespace-nowrap">
                          {timeStr}
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-semibold text-slate-900">{log.actorName}</p>
                          <p className="text-slate-500 capitalize">{log.actorRole}</p>
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-700">
                          {log.actorClass || '—'}
                        </td>
                        <td className="py-3 px-4 text-slate-800 leading-relaxed">
                          {log.summary}
                        </td>
                        <td className="py-3 px-4 font-semibold whitespace-nowrap">
                          {log.severity === 'violation' ? (
                            <span className="inline-flex items-center gap-1 text-red-700">
                              <ShieldAlert className="w-3.5 h-3.5" />
                              Pelanggaran
                            </span>
                          ) : log.severity === 'warning' ? (
                            <span className="inline-flex items-center gap-1 text-amber-700">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              Peringatan
                            </span>
                          ) : (
                            <span className="text-slate-600">Normal</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2A/2B/2C: ORANG TUA, GURU, DAN ADMIN & KEPSEK */}
      {(activeTab === 'parents' || activeTab === 'teachers' || activeTab === 'staff') && (() => {
        const isParentTab = activeTab === 'parents';
        const isTeacherTab = activeTab === 'teachers';
        const list = isParentTab
          ? filteredParents
          : isTeacherTab
          ? filteredTeachers
          : filteredStaff;

        const heading = isParentTab
          ? 'Manajemen Akun Orang Tua / Wali'
          : isTeacherTab
          ? 'Verifikasi & Manajemen Akun Guru Kelas'
          : 'Manajemen Akun Admin & Kepala Sekolah';

        const subtitle = isParentTab
          ? isSuperAdmin
            ? 'Kelola akun orang tua/wali, kelas anak, penautan nama siswa, maupun penghapusan akun.'
            : 'Kelola akun orang tua/wali, kelas anak, dan penautan nama siswa.'
          : isTeacherTab
          ? isSuperAdmin
            ? 'Verifikasi pendaftaran guru baru, atur kelas yang diampu, kode guru, maupun hapus akun guru.'
            : 'Verifikasi pendaftaran guru baru, atur kelas yang diampu, serta perbarui data guru.'
          : isSuperAdmin
          ? 'Kelola hak akses Kepala Sekolah dan Admin pengelola Kebopkrian.'
          : 'Daftar akun Kepala Sekolah dan Admin pengelola Kebopkrian.';

        const addButtonLabel = isParentTab
          ? 'Tambah Orang Tua'
          : isTeacherTab
          ? 'Tambah Guru'
          : 'Tambah Admin / Kepsek';

        const defaultAddRole = isParentTab
          ? 'orangtua'
          : isTeacherTab
          ? 'guru'
          : 'kepala_sekolah';

        const searchPlaceholder = isParentTab
          ? 'Cari nama orang tua, siswa, kelas...'
          : isTeacherTab
          ? 'Cari nama guru, email, kelas, NIP...'
          : 'Cari nama admin / kepala sekolah...';

        const emptyText = isParentTab
          ? 'Belum ada data akun Orang Tua / Wali yang sesuai filter.'
          : isTeacherTab
          ? 'Belum ada data akun Guru Kelas yang sesuai filter.'
          : 'Belum ada data akun Admin atau Kepala Sekolah yang sesuai filter.';

        return (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">{heading}</h2>
                <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder={searchPlaceholder}
                    className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-[#1B365D]"
                  />
                </div>
                <select
                  value={userFilterStatus}
                  onChange={(e) => setUserFilterStatus(e.target.value as 'all' | VerificationStatus)}
                  className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="all">Semua Status</option>
                  <option value="pending">Menunggu Verifikasi</option>
                  <option value="verified">Terverifikasi</option>
                  <option value="rejected">Ditolak</option>
                </select>
                <button
                  type="button"
                  onClick={() => openAddUserModal(defaultAddRole)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#1B365D] rounded-lg hover:bg-[#142847] whitespace-nowrap shrink-0"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  {addButtonLabel}
                </button>
              </div>
            </div>

            {list.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">{emptyText}</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <th className="py-2.5 px-4">Nama & Email</th>
                      <th className="py-2.5 px-4">{isParentTab ? 'Hubungan' : 'Peran'}</th>
                      {activeTab !== 'staff' && (
                        <th className="py-2.5 px-4">
                          {isTeacherTab ? 'Kelas Diampu' : 'Kelas Anak'}
                        </th>
                      )}
                      <th className="py-2.5 px-4">
                        {isParentTab ? 'Nama Siswa' : 'NIP / Kode'}
                      </th>
                      <th className="py-2.5 px-4">Status Verifikasi</th>
                      <th className="py-2.5 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-xs">
                    {list.map((u) => (
                      <tr
                        key={u.uid}
                        className={u.status === 'pending' ? 'bg-amber-50/40' : 'hover:bg-slate-50'}
                      >
                        <td className="py-3 px-4">
                          <p className="font-semibold text-slate-900">{u.fullName}</p>
                          <p className="font-mono text-slate-500">{u.email}</p>
                          {u.phone && (
                            <p className="font-mono text-[11px] text-slate-500 mt-0.5 tabular-nums">
                              {u.phone}
                            </p>
                          )}
                          {u.uid.startsWith('pre_') && (
                            <p className="text-[11px] text-slate-400 mt-0.5">
                              Ditambahkan Admin · Menunggu login Google pertama
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-800">
                          {isParentTab
                            ? u.relationship || 'Orang Tua/Wali'
                            : u.role === 'pending'
                            ? `Pengajuan: ${
                                u.requestedRole === 'guru'
                                  ? 'Guru'
                                  : u.requestedRole === 'kepala_sekolah'
                                  ? 'Kepala Sekolah'
                                  : 'Admin'
                              }`
                            : u.role === 'guru'
                            ? 'Guru Kelas'
                            : u.role === 'kepala_sekolah'
                            ? 'Kepala Sekolah'
                            : isBootstrappedAdminEmail(u.email)
                            ? 'Superadmin'
                            : 'Admin'}
                        </td>
                        {activeTab !== 'staff' && (
                          <td className="py-3 px-4 font-mono text-slate-700">
                            {(() => {
                              const sortedClasses = getSortedUserClasses(u);
                              return sortedClasses.length > 0 ? sortedClasses.join(', ') : '—';
                            })()}
                          </td>
                        )}
                        <td className="py-3 px-4 text-slate-700">
                          {isParentTab
                            ? u.requestedStudentName || '—'
                            : u.nipOrId || '—'}
                        </td>
                        <td className="py-3 px-4 font-semibold">
                          {u.status === 'verified' ? (
                            <span className="text-emerald-700">Terverifikasi</span>
                          ) : u.status === 'pending' ? (
                            <span className="text-amber-700">Menunggu Verifikasi</span>
                          ) : u.verifiedBy === 'auto_system' ? (
                            <span className="text-red-700" title={u.rejectionReason || undefined}>
                              Ditolak Sistem
                            </span>
                          ) : (
                            <span className="text-red-700">Ditolak</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => openEditUserModal(u)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1B365D] rounded-md hover:bg-[#142847] whitespace-nowrap"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              {u.status === 'pending' ? 'Verifikasi / Edit' : 'Edit Pengguna'}
                            </button>
                            {isSuperAdmin &&
                              u.uid !== adminProfile.uid &&
                              !isBootstrappedAdminEmail(u.email) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDeleteUserTarget(u);
                                    setDeleteUserReason('');
                                    setDeleteUserError('');
                                  }}
                                  title="Hapus Pengguna (Hak Akses Superadmin)"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-red-700 bg-white border border-red-200 rounded-md hover:bg-red-50 whitespace-nowrap"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  Hapus
                                </button>
                              )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })()}

      {/* TAB 3: STUDENTS & CLASSES */}
      {activeTab === 'students' && (
        <div className="space-y-6">
          {isSuperAdmin && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span>Hak Akses Superadmin</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Filter:{' '}
                    <strong className="text-slate-800">
                      {studentClassFilter === 'ALL'
                        ? 'Semua Kelas'
                        : `Kelas ${studentClassFilter}`}
                    </strong>
                  </span>
                </div>
                <h2 className="text-base font-bold text-slate-900">
                  Unduh Data Siswa Lengkap
                </h2>
                <p className="text-xs text-slate-500">
                  Ekspor berisi <strong>Nama Siswa</strong>, <strong>NIS</strong>,{' '}
                  <strong>NISN</strong>, <strong>Nama Orang Tua</strong>,{' '}
                  <strong>Email Orang Tua</strong>, dan{' '}
                  <strong>Nomor HP Orang Tua</strong>.
                </p>
                <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-600">
                  <span>
                    Total Siswa:{' '}
                    <strong className="font-mono text-slate-900 tabular-nums">
                      {completeStudentExportSummary.total}
                    </strong>
                  </span>
                  <span>
                    Terhubung Akun Ortu:{' '}
                    <strong className="font-mono text-emerald-700 tabular-nums">
                      {completeStudentExportSummary.linkedParents}
                    </strong>
                  </span>
                  <span>
                    Kontak HP Terisi:{' '}
                    <strong className="font-mono text-[#1B365D] tabular-nums">
                      {completeStudentExportSummary.withPhone}
                    </strong>
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleExportCompleteStudentsExcel}
                  disabled={filteredStudents.length === 0}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#1B365D] rounded-lg hover:bg-[#142847] transition-colors disabled:opacity-45 whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>Download Excel (.xlsx)</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportCompleteStudentsCsv}
                  disabled={filteredStudents.length === 0}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#1B365D] bg-white border border-[#1B365D] rounded-lg hover:bg-slate-50 transition-colors disabled:opacity-45 whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  <span>Download CSV (.csv)</span>
                </button>
              </div>
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Daftar Siswa, Orang Tua & Guru Kelas Terhubung
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Nama siswa dan orang tua otomatis muncul pada dasbor guru sesuai pemilihan kelasnya.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={studentClassFilter}
                  onChange={(e) => setStudentClassFilter(e.target.value)}
                  className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="ALL">Semua Kelas</option>
                  {classList.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleDownloadExcelTemplate}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Template Excel
                </button>
                <button
                  type="button"
                  onClick={openExcelModal}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1B365D] bg-white border border-[#1B365D] rounded-lg hover:bg-slate-50 whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  Upload Excel Siswa
                </button>
                <button
                  type="button"
                  onClick={() => openStudentModal()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#1B365D] rounded-lg hover:bg-[#142847] whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Siswa
                </button>
              </div>
            </div>

            {filteredStudents.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Belum ada siswa pada filter kelas ini.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <th className="py-2.5 px-4">Kelas</th>
                      <th className="py-2.5 px-4">Nama Siswa · NIS / NISN</th>
                      <th className="py-2.5 px-4">Orang Tua / Wali & Kontak</th>
                      <th className="py-2.5 px-4">Guru Kelas Terhubung</th>
                      <th className="py-2.5 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-xs">
                    {filteredStudents.map((s) => {
                      const clsObj = classList.find((c) => c.id === s.classId);
                      const parentUser = findLinkedParentForStudent(s);
                      const displayParentName =
                        parentUser?.fullName?.trim() || s.parentName;
                      return (
                        <tr key={s.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4 font-mono font-semibold text-[#1B365D] whitespace-nowrap">
                            Kelas {s.classId}
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-semibold text-slate-900">{s.studentName}</p>
                            {(s.studentNumber || s.nisn) && (
                              <p className="text-[11px] font-mono text-slate-500 mt-0.5 tabular-nums">
                                {s.studentNumber ? `NIS: ${s.studentNumber}` : ''}
                                {s.studentNumber && s.nisn ? ' · ' : ''}
                                {s.nisn ? `NISN: ${s.nisn}` : ''}
                              </p>
                            )}
                          </td>
                          <td className="py-3 px-4 text-slate-700">
                            <p>
                              <span className="font-medium text-slate-900">
                                {displayParentName}
                              </span>{' '}
                              · <span className="text-slate-500">{s.relationship}</span>
                            </p>
                            {parentUser && (
                              <p className="text-[11px] font-mono text-slate-500 mt-0.5 tabular-nums">
                                {parentUser.email}
                                {parentUser.phone ? ` · ${parentUser.phone}` : ''}
                              </p>
                            )}
                          </td>
                          <td className="py-3 px-4 text-slate-600">
                            {clsObj && clsObj.teacherNames.length > 0
                              ? clsObj.teacherNames.join(', ')
                              : `${s.teacherUids.length} guru terhubung`}
                          </td>
                          <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => openStudentModal(s)}
                              className="px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-300 rounded hover:bg-slate-50"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteStudentTarget(s)}
                              className="px-2.5 py-1 text-xs font-medium text-red-700 border border-red-200 rounded hover:bg-red-50"
                            >
                              Hapus
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: AUDIT & MODERATION OF ASSESSMENTS */}
      {activeTab === 'assessments' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Audit & Moderasi Data Penilaian Harian
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Admin berhak menyunting, menandai pelanggaran integritas, atau menghapus data penilaian jika ditemukan ketidaksesuaian.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={assessClassFilter}
                  onChange={(e) => setAssessClassFilter(e.target.value)}
                  className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="ALL">Semua Kelas</option>
                  {classList.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  value={assessDateFilter}
                  onChange={(e) => setAssessDateFilter(e.target.value)}
                  className="px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                />
                {assessDateFilter && (
                  <button
                    type="button"
                    onClick={() => setAssessDateFilter('')}
                    className="px-2.5 py-1.5 text-xs text-slate-600 border border-slate-300 rounded-lg hover:bg-slate-50"
                  >
                    Reset Tanggal
                  </button>
                )}
              </div>
            </div>

            {filteredAssessments.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Belum ada data penilaian yang tercatat.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                      <th className="py-2.5 px-4">Tanggal</th>
                      <th className="py-2.5 px-4">Kelas</th>
                      <th className="py-2.5 px-4">Siswa & Orang Tua</th>
                      <th className="py-2.5 px-4 text-right">Ceklis Rumah</th>
                      <th className="py-2.5 px-4 text-right">Ceklis Sekolah</th>
                      <th className="py-2.5 px-4">Integritas</th>
                      <th className="py-2.5 px-4 text-right">Aksi Admin</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-xs">
                    {filteredAssessments.map((item) => {
                      const pSum = computeChecklistSummary(rubric.indicators, item.parentChecks || {}, rubric.categories);
                      const tSum = computeChecklistSummary(rubric.indicators, item.teacherChecks || {}, rubric.categories);
                      return (
                        <tr key={item.id || `${item.studentId}_${item.date}`} className={item.integrityFlag ? 'bg-red-50/50' : 'hover:bg-slate-50'}>
                          <td className="py-3 px-4 font-mono text-slate-700 tabular-nums whitespace-nowrap">
                            {item.date}
                          </td>
                          <td className="py-3 px-4 font-mono font-semibold text-[#1B365D]">
                            {item.classId}
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-semibold text-slate-900">{item.studentName}</p>
                            <p className="text-slate-500">{item.parentName}</p>
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums">
                            {pSum.score}/{pSum.maxScore} ({pSum.percentage}%)
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums">
                            {tSum.score}/{tSum.maxScore} ({tSum.percentage}%)
                          </td>
                          <td className="py-3 px-4 font-semibold">
                            {item.integrityFlag ? (
                              <span className="inline-flex items-center gap-1 text-red-700">
                                <ShieldAlert className="w-3.5 h-3.5" />
                                Ditandai
                              </span>
                            ) : (
                              <span className="text-emerald-700">Valid</span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => {
                                setModeratingAssessment(item);
                                setAdminFlagValue(item.integrityFlag);
                                setAdminNoteValue(item.adminNote || '');
                              }}
                              className="px-2.5 py-1 text-xs font-semibold text-white bg-[#1B365D] rounded hover:bg-[#142847]"
                            >
                              Audit / Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteTarget(item);
                                setDeleteReason('');
                              }}
                              className="px-2.5 py-1 text-xs font-semibold text-red-700 border border-red-200 rounded hover:bg-red-50"
                            >
                              Hapus
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {moderatingAssessment && (() => {
            const targetStu = students.find((s) => s.id === moderatingAssessment.studentId);
            if (!targetStu) return null;
            const weekItems = assessments.filter(
              (a) => a.studentId === targetStu.id && a.weekNumber === moderatingAssessment.weekNumber
            );
            const targetRef = reflections.find(
              (r) => r.studentId === targetStu.id && r.weekNumber === moderatingAssessment.weekNumber
            );
            return (
              <div className="bg-white border border-slate-300 rounded-xl p-6 space-y-5">
                <div className="flex items-center justify-between border-b border-slate-200 pb-4">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      Panel Moderasi Admin — {targetStu.studentName} ({moderatingAssessment.date})
                    </h3>
                    <p className="text-xs text-slate-500">
                      Tandai ketidaksesuaian integritas atau sunting ceklis penilaian secara langsung.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setModeratingAssessment(null)}
                    className="p-1.5 text-slate-500 hover:text-slate-800 rounded-lg border border-slate-200"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end bg-slate-50 p-4 rounded-lg border border-slate-200">
                  <div>
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={adminFlagValue}
                        onChange={(e) => setAdminFlagValue(e.target.checked)}
                        className="w-4 h-4 rounded border-slate-300"
                      />
                      Tandai Pelanggaran / Ketidaksesuaian Integritas
                    </label>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Catatan Audit Admin
                    </label>
                    <input
                      type="text"
                      value={adminNoteValue}
                      onChange={(e) => setAdminNoteValue(e.target.value)}
                      placeholder="Contoh: Perlu klarifikasi ketidaksesuaian laporan"
                      className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleSaveModerationMeta}
                      className="px-4 py-2 text-xs font-semibold text-white bg-[#1B365D] rounded-lg hover:bg-[#142847]"
                    >
                      Simpan Status Audit
                    </button>
                  </div>
                </div>

                <ChecklistTable
                  viewerRole="admin"
                  actorUid={adminProfile.uid}
                  actorName={adminProfile.fullName}
                  student={targetStu}
                  date={moderatingAssessment.date}
                  rubric={rubric}
                  assessment={moderatingAssessment}
                  weekAssessments={weekItems}
                  reflection={targetRef}
                />
              </div>
            );
          })()}
        </div>
      )}

      {/* TAB 5: RUBRIC & FORM EDITOR */}
      {activeTab === 'rubric' && (
        <form onSubmit={handleSaveRubric} className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Editor Bentuk, Isi & Indikator Pemantauan Kebopkrian
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Admin dapat mengubah redaksi indikator, nilai Kebopkrian, petunjuk pengisian, maupun menghapus item yang tidak sesuai.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleResetRubricDefaults}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Standar PDF
              </button>
              <button
                type="submit"
                disabled={savingRubric}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1B365D] rounded-lg hover:bg-[#142847] whitespace-nowrap disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                {savingRubric ? 'Menyimpan...' : 'Simpan Perubahan Rubrik'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Judul Lembar Pemantauan</label>
              <input
                type="text"
                value={rubricDraft.title}
                onChange={(e) => setRubricDraft((p) => ({ ...p, title: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Subjudul / Keterangan</label>
              <input
                type="text"
                value={rubricDraft.subtitle}
                onChange={(e) => setRubricDraft((p) => ({ ...p, subtitle: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                required
              />
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Daftar Indikator Perilaku ({rubricDraft.indicators.length})
              </h3>
              <button
                type="button"
                onClick={handleAddIndicator}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#1B365D] border border-[#1B365D] rounded-lg hover:bg-slate-50"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah Indikator
              </button>
            </div>

            <div className="space-y-3">
              {rubricDraft.indicators.map((ind, idx) => (
                <div
                  key={ind.id}
                  className="p-4 border border-slate-200 rounded-lg bg-slate-50/50 grid grid-cols-1 lg:grid-cols-12 gap-3 items-start"
                >
                  <div className="lg:col-span-2">
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      #{idx + 1} Nilai Kebopkrian
                    </label>
                    <select
                      value={ind.valueName}
                      onChange={(e) => {
                        const updated = [...rubricDraft.indicators];
                        updated[idx] = { ...ind, valueName: e.target.value };
                        setRubricDraft((p) => ({ ...p, indicators: updated }));
                      }}
                      className="w-full px-2.5 py-1.5 text-xs font-semibold border border-slate-300 rounded bg-white"
                    >
                      <option value="KASIH">KASIH</option>
                      <option value="INTEGRITAS">INTEGRITAS</option>
                      <option value="PELAYANAN YANG TULUS">PELAYANAN YANG TULUS</option>
                    </select>
                  </div>

                  <div className="lg:col-span-3">
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Indikator Perilaku Utama
                    </label>
                    <textarea
                      rows={2}
                      value={ind.description}
                      onChange={(e) => {
                        const updated = [...rubricDraft.indicators];
                        updated[idx] = { ...ind, description: e.target.value };
                        setRubricDraft((p) => ({ ...p, indicators: updated }));
                      }}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                    />
                  </div>

                  <div className="lg:col-span-3">
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Diamati di Rumah (Orang Tua)
                    </label>
                    <textarea
                      rows={2}
                      value={ind.homeContext}
                      onChange={(e) => {
                        const updated = [...rubricDraft.indicators];
                        updated[idx] = { ...ind, homeContext: e.target.value };
                        setRubricDraft((p) => ({ ...p, indicators: updated }));
                      }}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                    />
                  </div>

                  <div className="lg:col-span-3">
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Diamati di Sekolah (Guru)
                    </label>
                    <textarea
                      rows={2}
                      value={ind.schoolContext}
                      onChange={(e) => {
                        const updated = [...rubricDraft.indicators];
                        updated[idx] = { ...ind, schoolContext: e.target.value };
                        setRubricDraft((p) => ({ ...p, indicators: updated }));
                      }}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                    />
                  </div>

                  <div className="lg:col-span-1 flex lg:justify-end pt-5">
                    <button
                      type="button"
                      disabled={rubricDraft.indicators.length <= 1}
                      onClick={() =>
                        setDeleteIndicatorTarget({
                          idx,
                          indicator: ind,
                        })
                      }
                      title="Hapus Indikator"
                      className="p-2 text-red-600 hover:bg-red-50 rounded border border-red-200 disabled:opacity-30"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-3 pt-4 border-t border-slate-200">
              <h3 className="text-sm font-bold text-slate-900">
                Pertanyaan Refleksi dan Catatan Orang Tua ({rubricDraft.reflectionPrompts.length})
              </h3>
              <div className="space-y-2.5">
                {rubricDraft.reflectionPrompts.map((promptText, pIdx) => (
                  <div key={pIdx}>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Pertanyaan #{pIdx + 1}
                    </label>
                    <input
                      type="text"
                      value={promptText}
                      onChange={(e) => {
                        const updated = [...rubricDraft.reflectionPrompts];
                        updated[pIdx] = e.target.value;
                        setRubricDraft((p) => ({ ...p, reflectionPrompts: updated }));
                      }}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </form>
      )}

      {/* TAB 6: INFO BLAST (PENGUMUMAN POPUP KE ORANG TUA & GURU) */}
      {activeTab === 'announcements' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Form Composer */}
          <form
            onSubmit={handleSubmitAnnouncement}
            className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4 h-fit"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {editingAnnouncement ? 'Edit Info Blast' : 'Kirim Info Blast Baru'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Informasi langsung muncul sebagai popup resmi saat Orang Tua atau Guru membuka aplikasi.
                </p>
              </div>
              {editingAnnouncement && (
                <button
                  type="button"
                  onClick={resetAnnForm}
                  className="text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
                >
                  Batal Edit
                </button>
              )}
            </div>

            {annError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
                {annError}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Judul Pengumuman
              </label>
              <input
                type="text"
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                maxLength={150}
                placeholder="Contoh: Jadwal Pengisian Refleksi Mingguan"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#1B365D]"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Sasaran Penerima Popup
              </label>
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
                {(
                  [
                    { id: 'both', label: 'Semua (Ortu & Guru)' },
                    { id: 'orangtua', label: 'Orang Tua' },
                    { id: 'guru', label: 'Guru Kelas' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAnnTargetPreset(opt.id)}
                    className={`px-2 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap truncate ${
                      annTargetPreset === opt.id
                        ? 'bg-white text-[#1B365D] shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Tingkat Prioritas
              </label>
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
                {(
                  [
                    { id: 'info', label: 'Info Umum' },
                    { id: 'important', label: 'Penting' },
                    { id: 'urgent', label: 'Mendesak' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setAnnPriority(opt.id)}
                    className={`px-2 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                      annPriority === opt.id
                        ? 'bg-white text-[#1B365D] shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-medium text-slate-700">
                  Isi Pesan Pengumuman
                </label>
                <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                  {annMessage.length}/2000
                </span>
              </div>
              <textarea
                rows={5}
                value={annMessage}
                onChange={(e) => setAnnMessage(e.target.value)}
                maxLength={2000}
                placeholder="Tuliskan pengumuman lengkap yang akan dibaca oleh Orang Tua dan Guru..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#1B365D]"
                required
              />
            </div>

            {editingAnnouncement && (
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={annActive}
                  onChange={(e) => setAnnActive(e.target.checked)}
                />
                <span>Aktifkan dan tampilkan sebagai popup ke penerima</span>
              </label>
            )}

            <button
              type="submit"
              disabled={savingAnn}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#1B365D] rounded-lg hover:bg-[#142847] transition-colors disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>
                {savingAnn
                  ? 'Mengirim...'
                  : editingAnnouncement
                  ? 'Simpan Perubahan Info Blast'
                  : 'Kirim Info Blast Sekarang'}
              </span>
            </button>
          </form>

          {/* Sent Announcements History */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Riwayat Info Blast Sekolah ({announcements.length})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Kelola pengumuman aktif, kirim ulang popup untuk informasi penting, atau nonaktifkan info lama.
                </p>
              </div>
            </div>

            {announcements.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <Megaphone className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-sm font-semibold text-slate-700">Belum Ada Info Blast Terkirim</p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Gunakan formulir di sebelah kiri untuk mengirimkan pengumuman resmi yang akan muncul sebagai popup bagi Orang Tua dan Guru.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {announcements.map((item) => {
                  const targetLabel =
                    item.targetRoles.includes('orangtua') && item.targetRoles.includes('guru')
                      ? 'Orang Tua & Guru'
                      : item.targetRoles.includes('guru')
                      ? 'Guru Kelas'
                      : 'Orang Tua / Wali';
                  const priorityLabel =
                    item.priority === 'urgent'
                      ? 'Mendesak'
                      : item.priority === 'important'
                      ? 'Penting'
                      : 'Info Umum';
                  const PriorityIcon =
                    item.priority === 'urgent'
                      ? AlertTriangle
                      : item.priority === 'important'
                      ? Bell
                      : Info;
                  const priorityColor =
                    item.priority === 'urgent'
                      ? 'text-red-700'
                      : item.priority === 'important'
                      ? 'text-amber-700'
                      : 'text-[#1B365D]';
                  const updatedStr = item.updatedAt?.toDate
                    ? item.updatedAt.toDate().toLocaleString('id-ID', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : 'Baru saja';

                  return (
                    <div key={item.id} className="p-5 space-y-3 hover:bg-slate-50/50 transition-colors">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className={`inline-flex items-center gap-1 font-semibold ${priorityColor}`}>
                              <PriorityIcon className="w-3.5 h-3.5" />
                              <span>{priorityLabel}</span>
                            </span>
                            <span className="text-slate-400" aria-hidden="true">·</span>
                            <span className="text-slate-600">Sasaran: {targetLabel}</span>
                            <span className="text-slate-400" aria-hidden="true">·</span>
                            <span
                              className={`font-semibold ${
                                item.active ? 'text-emerald-700' : 'text-slate-500'
                              }`}
                            >
                              {item.active ? 'Aktif (Popup Tampil)' : 'Nonaktif'}
                            </span>
                          </div>
                          <h3 className="text-sm font-bold text-slate-900">{item.title}</h3>
                        </div>

                        <span className="text-[11px] font-mono text-slate-500 tabular-nums shrink-0">
                          {updatedStr}
                        </span>
                      </div>

                      <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                        {item.message}
                      </p>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span className="text-[11px] text-slate-500">
                          Pengirim: {item.senderName}
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleResendAnnouncement(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#1B365D] border border-[#1B365D] rounded-md hover:bg-slate-50 whitespace-nowrap"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>Kirim Ulang Popup</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleAnnouncementActive(item)}
                            className="px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap"
                          >
                            {item.active ? 'Nonaktifkan' : 'Aktifkan'}
                          </button>
                          <button
                            type="button"
                            onClick={() => startEditAnnouncement(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteAnnTarget(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-red-700 border border-red-300 rounded-md hover:bg-red-50 whitespace-nowrap"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Hapus</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 9 (SUPERADMIN ONLY): LAPORAN STATUS CEKLIS PDF */}
      {isSuperAdmin && activeTab === 'checklist_report' && (
        <SuperAdminChecklistReport
          adminProfile={adminProfile}
          students={students}
          classes={classes}
          assessments={assessments}
          rubric={rubric}
        />
      )}

      {/* MODAL: EDIT / VERIFY USER */}
      {editingUser && (
        <div className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Verifikasi & Edit Data Pengguna
              </h3>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="p-1 text-slate-500 hover:text-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveUser} className="space-y-4 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Email Terdaftar</label>
                <input
                  type="text"
                  value={editingUser.email}
                  disabled
                  className="w-full px-3 py-2 text-xs font-mono bg-slate-100 border border-slate-200 rounded-lg text-slate-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Nama Lengkap</label>
                <input
                  type="text"
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Peran Aktif</label>
                  <select
                    value={editRole}
                    onChange={(e) => setEditRole(e.target.value as UserRole)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="orangtua">Orang Tua / Wali</option>
                    <option value="guru">Guru Kelas</option>
                    <option value="kepala_sekolah">Kepala Sekolah</option>
                    <option value="admin">Admin Sekolah</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Status Verifikasi</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as VerificationStatus)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="verified">Terverifikasi (Aktif)</option>
                    <option value="pending">Menunggu Verifikasi</option>
                    <option value="rejected">Ditolak / Revisi</option>
                  </select>
                </div>
              </div>

              {editRole === 'guru' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Pilih Kelas yang Diampu Guru
                  </label>
                  <div className="grid grid-cols-4 gap-2 p-3 border border-slate-200 rounded-lg bg-slate-50">
                    {classList.map((c) => {
                      const checked = editClasses.includes(c.id);
                      return (
                        <label key={c.id} className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setEditClasses((prev) => [...prev, c.id]);
                              } else {
                                setEditClasses((prev) => prev.filter((id) => id !== c.id));
                              }
                            }}
                          />
                          <span>{c.id}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {editRole === 'orangtua' && (() => {
                const selectedClass = editClasses[0] || '1.1';
                const classStudentOptions = students
                  .filter(
                    (s) =>
                      s.classId === selectedClass &&
                      (!s.parentUid || s.parentUid === editingUser.uid || s.id === editStudentId)
                  )
                  .sort((a, b) => a.studentName.localeCompare(b.studentName));
                return (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Kelas Siswa</label>
                        <select
                          value={selectedClass}
                          onChange={(e) => {
                            setEditClasses([e.target.value]);
                            setEditStudentId('');
                          }}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                        >
                          {classList.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Hubungan</label>
                        <input
                          type="text"
                          value={editRelationship}
                          onChange={(e) => setEditRelationship(e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>
                    {classStudentOptions.length > 0 && (
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Tautkan ke Siswa Terdaftar (Kelas {selectedClass})
                        </label>
                        <select
                          value={editStudentId}
                          onChange={(e) => {
                            const sid = e.target.value;
                            setEditStudentId(sid);
                            const found = classStudentOptions.find((s) => s.id === sid);
                            if (found) setEditStudentName(found.studentName);
                          }}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                        >
                          <option value="">-- Buat data siswa baru / ketik manual --</option>
                          {classStudentOptions.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.studentName}
                              {s.studentNumber ? ` (#${s.studentNumber})` : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Nama Lengkap Siswa</label>
                      <input
                        type="text"
                        value={editStudentName}
                        onChange={(e) => {
                          setEditStudentName(e.target.value);
                          if (editStudentId) setEditStudentId('');
                        }}
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                      />
                    </div>
                  </>
                );
              })()}

              {editRole === 'guru' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">NIP / Kode Guru</label>
                  <input
                    type="text"
                    value={editNipOrId}
                    onChange={(e) => setEditNipOrId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nomor HP / WhatsApp (opsional)
                </label>
                <input
                  type="tel"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  maxLength={30}
                  placeholder="Contoh: 081234567890"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>

              {editStatus === 'rejected' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Alasan Penolakan / Catatan Perbaikan
                  </label>
                  <input
                    type="text"
                    value={editRejectionReason}
                    onChange={(e) => setEditRejectionReason(e.target.value)}
                    placeholder="Contoh: Nama siswa tidak sesuai daftar kelas"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingUser}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#1B365D] rounded-lg hover:bg-[#142847] disabled:opacity-50"
                >
                  {savingUser ? 'Menyimpan...' : 'Simpan & Sinkronkan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD NEW USER */}
      {addUserModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Tambah Pengguna Baru
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Akun akan otomatis tertaut saat pengguna masuk menggunakan email Google tersebut.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddUserModalOpen(false)}
                className="p-1 text-slate-500 hover:text-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {addUserError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
                {addUserError}
              </div>
            )}

            <form onSubmit={handleCreateUser} className="space-y-4 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  value={newFullName}
                  onChange={(e) => setNewFullName(e.target.value)}
                  placeholder="Contoh: Ibu Yohana Kristianti, S.Pd."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Alamat Email Google
                </label>
                <input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="nama@gmail.com"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Peran</label>
                  <select
                    value={newRole}
                    onChange={(e) => {
                      const roleVal = e.target.value as 'orangtua' | 'guru' | 'kepala_sekolah' | 'admin';
                      setNewRole(roleVal);
                      if (roleVal === 'orangtua' && newClasses.length === 0) {
                        setNewClasses(['1.1']);
                      } else if (roleVal === 'guru' && newClasses.length === 0) {
                        setNewClasses(['1.1']);
                      }
                    }}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="orangtua">Orang Tua / Wali</option>
                    <option value="guru">Guru Kelas</option>
                    <option value="kepala_sekolah">Kepala Sekolah</option>
                    <option value="admin">Admin Sekolah</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Status Awal</label>
                  <select
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value as VerificationStatus)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="verified">Terverifikasi (Langsung Aktif)</option>
                    <option value="pending">Menunggu Verifikasi</option>
                  </select>
                </div>
              </div>

              {newRole === 'guru' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Pilih Kelas yang Diampu Guru
                    </label>
                    <div className="grid grid-cols-4 gap-2 p-3 border border-slate-200 rounded-lg bg-slate-50">
                      {classList.map((c) => {
                        const checked = newClasses.includes(c.id);
                        return (
                          <label key={c.id} className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setNewClasses((prev) => [...prev, c.id]);
                                } else {
                                  setNewClasses((prev) => prev.filter((id) => id !== c.id));
                                }
                              }}
                            />
                            <span>{c.id}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      NIP / Kode Guru (opsional)
                    </label>
                    <input
                      type="text"
                      value={newNipOrId}
                      onChange={(e) => setNewNipOrId(e.target.value)}
                      placeholder="Contoh: G-3.1"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                </>
              )}

              {newRole === 'orangtua' && (() => {
                const selectedClass = newClasses[0] || '1.1';
                const availableStudents = students
                  .filter((s) => s.classId === selectedClass && !s.parentUid)
                  .sort((a, b) => a.studentName.localeCompare(b.studentName));
                return (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Kelas Siswa</label>
                        <select
                          value={selectedClass}
                          onChange={(e) => {
                            setNewClasses([e.target.value]);
                            setNewStudentId('');
                          }}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                        >
                          {classList.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Hubungan</label>
                        <input
                          type="text"
                          value={newRelationship}
                          onChange={(e) => setNewRelationship(e.target.value)}
                          placeholder="Ayah / Ibu / Wali"
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                        />
                      </div>
                    </div>
                    {availableStudents.length > 0 && (
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">
                          Pilih Siswa dari Daftar Kelas {selectedClass} (opsional)
                        </label>
                        <select
                          value={newStudentId}
                          onChange={(e) => {
                            const sid = e.target.value;
                            setNewStudentId(sid);
                            const found = availableStudents.find((s) => s.id === sid);
                            if (found) setNewStudentName(found.studentName);
                          }}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                        >
                          <option value="">-- Buat data siswa baru / ketik manual --</option>
                          {availableStudents.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.studentName}
                              {s.studentNumber ? ` (#${s.studentNumber})` : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Nama Lengkap Siswa {newStatus === 'verified' ? '(Otomatis terhubung ke kelas)' : '(opsional)'}
                      </label>
                      <input
                        type="text"
                        value={newStudentName}
                        onChange={(e) => {
                          setNewStudentName(e.target.value);
                          if (newStudentId) setNewStudentId('');
                        }}
                        placeholder="Contoh: Yohanes Pratama"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                        required={newStatus === 'verified' && !newStudentId}
                      />
                    </div>
                  </>
                );
              })()}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nomor HP / WhatsApp (opsional)
                </label>
                <input
                  type="tel"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  maxLength={30}
                  placeholder="Contoh: 081234567890"
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>

              {newRole === 'kepala_sekolah' && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-600">
                  Pengguna dengan peran Kepala Sekolah dapat memantau seluruh perkembangan nilai Kebopkrian setiap siswa per anak maupun per kelas secara real-time.
                </div>
              )}

              {newRole === 'admin' && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-600">
                  Pengguna dengan peran Admin memiliki akses penuh untuk memverifikasi akun, mengelola siswa, mengaudit penilaian, dan mengubah rubrik Kebopkrian.
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setAddUserModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={creatingUser}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#1B365D] rounded-lg hover:bg-[#142847] disabled:opacity-50"
                >
                  {creatingUser ? 'Menyimpan...' : 'Tambah Pengguna'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD / EDIT STUDENT */}
      {studentModalOpen && (
        <div className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {editingStudent ? 'Edit Data Siswa' : 'Tambah Siswa Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setStudentModalOpen(false)}
                className="p-1 text-slate-500 hover:text-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveStudent} className="space-y-3 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Nama Lengkap Siswa</label>
                <input
                  type="text"
                  value={stuName}
                  onChange={(e) => setStuName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  required
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Kelas</label>
                  <select
                    value={stuClass}
                    onChange={(e) => setStuClass(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    {classList.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">NIS / No. Absen</label>
                  <input
                    type="text"
                    value={stuNumber}
                    maxLength={30}
                    onChange={(e) => setStuNumber(e.target.value)}
                    placeholder="Contoh: 101"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">NISN (opsional)</label>
                  <input
                    type="text"
                    value={stuNisn}
                    maxLength={30}
                    onChange={(e) => setStuNisn(e.target.value)}
                    placeholder="Contoh: 0154829101"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Tautkan Akun Orang Tua (opsional)</label>
                <select
                  value={stuParentUid}
                  onChange={(e) => {
                    const uid = e.target.value;
                    setStuParentUid(uid);
                    const p = verifiedParents.find((u) => u.uid === uid);
                    if (p) setStuParentName(p.fullName);
                  }}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">-- Belum ditautkan ke akun Google --</option>
                  {verifiedParents.map((p) => (
                    <option key={p.uid} value={p.uid}>
                      {p.fullName} ({p.email})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Nama Orang Tua/Wali</label>
                  <input
                    type="text"
                    value={stuParentName}
                    onChange={(e) => setStuParentName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Hubungan</label>
                  <input
                    type="text"
                    value={stuRel}
                    onChange={(e) => setStuRel(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setStudentModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingStudent}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#1B365D] rounded-lg hover:bg-[#142847] disabled:opacity-50"
                >
                  {savingStudent ? 'Menyimpan...' : 'Simpan Data Siswa'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CONFIRM DELETE ASSESSMENT */}
      {deleteTarget && (
        <div className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-6 h-6 text-red-700 shrink-0" />
              <div>
                <h3 className="text-base font-bold text-slate-900">Hapus Data Penilaian?</h3>
                <p className="text-xs text-slate-600 mt-1">
                  Anda akan menghapus data penilaian harian milik <strong>{deleteTarget.studentName}</strong> tanggal <span className="font-mono">{deleteTarget.date}</span>. Tindakan ini dicatat dalam log audit integritas.
                </p>
              </div>
            </div>
            <form onSubmit={handleConfirmDeleteAssessment} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Alasan Penghapusan / Ketidaksesuaian
                </label>
                <input
                  type="text"
                  value={deleteReason}
                  onChange={(e) => setDeleteReason(e.target.value)}
                  placeholder="Contoh: Ditemukan ketidaksesuaian pengisian"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  required
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-red-700 rounded-lg hover:bg-red-800"
                >
                  Hapus Permanen
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CONFIRM DELETE USER (SUPERADMIN ONLY) */}
      {deleteUserTarget && isSuperAdmin && (
        <div className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-6 h-6 text-red-700 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900">Hapus Akun Pengguna?</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Anda akan menghapus akses akun <strong>{deleteUserTarget.fullName}</strong> (
                  <span className="font-mono">{deleteUserTarget.email}</span>) dengan peran{' '}
                  <strong>{deleteUserTarget.role}</strong>.
                </p>
              </div>
            </div>

            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-900 space-y-1">
              <p className="font-semibold">Dampak Penghapusan (Hak Akses Superadmin):</p>
              <ul className="list-disc pl-4 space-y-0.5">
                <li>Profil pengguna, hak akses peran, dan undangan email terkait dihapus permanen.</li>
                <li>Jika akun berstatus Guru Kelas, penugasan guru pada kelas dan siswa akan dilepas otomatis.</li>
                <li>Jika akun berstatus Orang Tua, tautan orang tua pada siswa dilepas (data siswa &amp; riwayat observasi tetap tersimpan).</li>
              </ul>
            </div>

            {deleteUserError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
                {deleteUserError}
              </div>
            )}

            <form onSubmit={handleConfirmDeleteUser} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Alasan Penghapusan (opsional)
                </label>
                <input
                  type="text"
                  value={deleteUserReason}
                  onChange={(e) => setDeleteUserReason(e.target.value)}
                  maxLength={300}
                  placeholder="Contoh: Akun ganda atau sudah tidak aktif"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  disabled={deletingUser}
                  onClick={() => setDeleteUserTarget(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={deletingUser}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-700 rounded-lg hover:bg-red-800 disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {deletingUser ? 'Menghapus...' : 'Hapus Pengguna Permanen'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: UPLOAD EXCEL DAFTAR SISWA */}
      {showExcelModal && (
        <div className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-4xl w-full p-6 space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between border-b border-slate-200 pb-3 gap-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Upload Daftar Siswa Menggunakan Excel
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Siswa yang diunggah otomatis masuk ke Guru Kelas sesuai kelasnya dan tersedia di pilihan nama murid saat Orang Tua mendaftar.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowExcelModal(false)}
                className="p-1 text-slate-500 hover:text-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-slate-600 space-y-1">
                <p className="font-semibold text-slate-800">
                  Format Kolom Excel (.xlsx, .xls, atau .csv):
                </p>
                <p>
                  Wajib memiliki kolom <span className="font-mono font-semibold text-slate-800">Kelas</span> (contoh: 1.1, 3.2) dan{' '}
                  <span className="font-mono font-semibold text-slate-800">Nama Siswa</span>. Kolom opsional:{' '}
                  <span className="font-mono">NIS</span>, <span className="font-mono">NISN</span>,{' '}
                  <span className="font-mono">Nama Orang Tua</span>,{' '}
                  <span className="font-mono">Hubungan</span>.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadExcelTemplate}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#1B365D] bg-white border border-[#1B365D] rounded-lg hover:bg-slate-100 whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                Unduh Template
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Pilih File Excel Daftar Siswa
              </label>
              <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-lg p-5 cursor-pointer hover:border-[#1B365D] hover:bg-slate-50 transition-colors">
                <Upload className="w-6 h-6 text-[#1B365D] mb-1.5" />
                <span className="text-xs font-semibold text-slate-800">
                  {excelFileName || 'Klik untuk memilih file .xlsx, .xls, atau .csv'}
                </span>
                <span className="text-[11px] text-slate-500 mt-0.5">Maksimal 500 baris per unggahan</span>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleExcelFileChange}
                  className="hidden"
                />
              </label>
            </div>

            {excelError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
                {excelError}
              </div>
            )}

            {excelRows.length > 0 && (() => {
              const validCount = excelRows.filter((r) => r.status === 'valid').length;
              const dupCount = excelRows.filter((r) => r.status === 'duplicate').length;
              const errCount = excelRows.filter((r) => r.status === 'error').length;
              const readyCount = validCount + (excelUpdateExisting ? dupCount : 0);

              return (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-lg p-3 text-xs">
                    <div className="flex flex-wrap items-center gap-4">
                      <span className="font-semibold text-emerald-700">
                        Baru & Siap Impor: <span className="font-mono tabular-nums">{validCount}</span>
                      </span>
                      <span className="font-semibold text-amber-700">
                        Sudah Terdaftar: <span className="font-mono tabular-nums">{dupCount}</span>
                      </span>
                      <span className="font-semibold text-red-700">
                        Tidak Valid: <span className="font-mono tabular-nums">{errCount}</span>
                      </span>
                    </div>
                    {dupCount > 0 && (
                      <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={excelUpdateExisting}
                          onChange={(e) => setExcelUpdateExisting(e.target.checked)}
                        />
                        <span>Perbarui data siswa yang sudah ada</span>
                      </label>
                    )}
                  </div>

                  <div className="border border-slate-200 rounded-lg overflow-hidden max-h-72 overflow-y-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                        <tr>
                          <th className="py-2 px-3">Baris</th>
                          <th className="py-2 px-3">Kelas</th>
                          <th className="py-2 px-3">Nama Siswa</th>
                          <th className="py-2 px-3">NIS / NISN</th>
                          <th className="py-2 px-3">Guru Kelas Otomatis</th>
                          <th className="py-2 px-3">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {excelRows.slice(0, 100).map((row) => {
                          const clsObj = classList.find((c) => c.id === row.classId);
                          const teacherLabel =
                            clsObj && clsObj.teacherNames.length > 0
                              ? clsObj.teacherNames.join(', ')
                              : 'Menunggu guru kelas';
                          return (
                            <tr
                              key={row.rowNumber}
                              className={
                                row.status === 'error'
                                  ? 'bg-red-50/50'
                                  : row.status === 'duplicate'
                                  ? 'bg-amber-50/40'
                                  : ''
                              }
                            >
                              <td className="py-2 px-3 font-mono text-slate-500">{row.rowNumber}</td>
                              <td className="py-2 px-3 font-mono font-semibold text-[#1B365D]">
                                {row.classId || '—'}
                              </td>
                              <td className="py-2 px-3 font-medium text-slate-900">
                                {row.studentName || '—'}
                              </td>
                              <td className="py-2 px-3 font-mono text-slate-600">
                                {row.studentNumber || '—'}
                                {row.nisn ? ` / ${row.nisn}` : ''}
                              </td>
                              <td className="py-2 px-3 text-slate-600">{teacherLabel}</td>
                              <td className="py-2 px-3 font-semibold">
                                {row.status === 'valid' ? (
                                  <span className="text-emerald-700">Siap Impor</span>
                                ) : row.status === 'duplicate' ? (
                                  <span className="text-amber-700">
                                    {excelUpdateExisting ? 'Akan Diperbarui' : 'Duplikat (Lewati)'}
                                  </span>
                                ) : (
                                  <span className="text-red-700">{row.reason}</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  {excelRows.length > 100 && (
                    <p className="text-[11px] text-slate-500">
                      Menampilkan 100 dari {excelRows.length} baris dalam pratinjau. Seluruh baris valid tetap akan diimpor.
                    </p>
                  )}

                  <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={() => setShowExcelModal(false)}
                      className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
                    >
                      Batal
                    </button>
                    <button
                      type="button"
                      disabled={importingExcel || readyCount === 0}
                      onClick={handleConfirmExcelImport}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1B365D] rounded-lg hover:bg-[#142847] disabled:opacity-50"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      {importingExcel
                        ? 'Mengimpor Data...'
                        : `Impor ${readyCount} Siswa ke Sistem`}
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}
      {/* MODAL: CONFIRM DELETE INFO BLAST */}
      {deleteAnnTarget && (
        <div className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-6 h-6 text-red-700 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900">Hapus Info Blast?</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Pengumuman <strong>{deleteAnnTarget.title}</strong> akan dihapus permanen dan tidak akan tampil lagi pada akun Orang Tua maupun Guru.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                disabled={deletingAnn}
                onClick={() => setDeleteAnnTarget(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deletingAnn}
                onClick={handleConfirmDeleteAnnouncement}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-700 rounded-lg hover:bg-red-800 disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {deletingAnn ? 'Menghapus...' : 'Hapus Permanen'}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* MODAL: CONFIRM DELETE STUDENT */}
      {deleteStudentTarget && (
        <div className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-6 h-6 text-red-700 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900">Hapus Data Siswa?</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Anda yakin ingin menghapus data siswa <strong>{deleteStudentTarget.studentName}</strong> (Kelas{' '}
                  <span className="font-mono">{deleteStudentTarget.classId}</span>)?
                  {deleteStudentTarget.parentUid ? (
                    <> Tautan akun orang tua ({deleteStudentTarget.parentName}) dan daftar siswa kelas akan ikut diperbarui.</>
                  ) : null}
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                disabled={deletingStudent}
                onClick={() => setDeleteStudentTarget(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deletingStudent}
                onClick={handleConfirmDeleteStudent}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-700 rounded-lg hover:bg-red-800 disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {deletingStudent ? 'Menghapus...' : 'Hapus Permanen'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CONFIRM DELETE RUBRIC INDICATOR */}
      {deleteIndicatorTarget && (
        <div className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-6 h-6 text-red-700 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900">Hapus Indikator Rubrik?</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Indikator <strong>#{deleteIndicatorTarget.idx + 1} ({deleteIndicatorTarget.indicator.valueName})</strong> akan dihapus dari daftar indikator:
                </p>
                <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-2.5 mt-1">
                  {deleteIndicatorTarget.indicator.description || '(Tanpa deskripsi)'}
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setDeleteIndicatorTarget(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteIndicator}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-700 rounded-lg hover:bg-red-800"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Hapus Indikator
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
