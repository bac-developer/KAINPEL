import { Timestamp } from 'firebase/firestore';

export type UserRole = 'pending' | 'orangtua' | 'guru' | 'kepala_sekolah' | 'admin';
export type RequestedRole = 'orangtua' | 'guru' | 'kepala_sekolah' | 'admin';
export type VerificationStatus = 'pending' | 'verified' | 'rejected';
export type ActivitySeverity = 'info' | 'warning' | 'violation';

export const VALIDATION_LIMITS = {
  ID_MAX: 128,
  ID_PATTERN: /^[a-zA-Z0-9_\-]+$/,
  DATE_PATTERN: /^\d{4}-\d{2}-\d{2}$/,
  EMAIL_MAX: 120,
  NAME_MAX: 120,
  CLASS_ID_MAX: 20,
  STUDENT_NUM_MAX: 30,
  RELATIONSHIP_MAX: 40,
  NIP_MAX: 40,
  PHONE_MAX: 30,
  REASON_MAX: 300,
  NOTE_MAX: 300,
  REFLECTION_MAX: 1000,
  ADMIN_NOTE_MAX: 500,
  SUMMARY_MAX: 400,
  RUBRIC_TITLE_MAX: 150,
  RUBRIC_SUBTITLE_MAX: 200,
  ANNOUNCEMENT_TITLE_MAX: 150,
  ANNOUNCEMENT_MESSAGE_MAX: 2000,
  LITBANG_TEXT_MAX: 2000,
  LITBANG_SEMESTER_KEY_MAX: 16,
  LITBANG_SEMESTER_LABEL_MAX: 80,
  POLL_TITLE_MAX: 160,
  POLL_DESC_MAX: 600,
  POLL_OPTION_MAX: 120,
} as const;

export interface UserProfile {
  uid: string;
  email: string;
  fullName: string;
  role: UserRole;
  requestedRole: RequestedRole;
  status: VerificationStatus;
  assignedClasses: string[];
  requestedClass: string;
  requestedStudentId?: string;
  requestedStudentName: string;
  relationship: string;
  nipOrId: string;
  phone?: string;
  rejectionReason: string;
  verifiedBy: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface EmailInvite {
  inviteKey: string;
  email: string;
  preUserId: string;
  fullName: string;
  role: UserRole;
  requestedRole: RequestedRole;
  status: VerificationStatus;
  assignedClasses: string[];
  requestedClass: string;
  requestedStudentId?: string;
  requestedStudentName: string;
  relationship: string;
  nipOrId: string;
  linkedStudentId: string;
  linkedStudentIds: string[];
  createdBy: string;
  claimedUid: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ClassRoom {
  id: string;
  name: string;
  grade: number;
  teacherUids: string[];
  teacherNames: string[];
  updatedAt: Timestamp | null;
}

export interface ClassRosterEntry {
  id: string;
  studentName: string;
  studentNumber: string;
  linked: boolean;
}

export interface ClassRoster {
  classId: string;
  students: ClassRosterEntry[];
  updatedAt: Timestamp | null;
}

export interface Student {
  id: string;
  studentName: string;
  studentNumber: string;
  nisn?: string;
  classId: string;
  parentUid: string;
  parentName: string;
  relationship: string;
  teacherUids: string[];
  active: boolean;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface RubricIndicator {
  id: string;
  order: number;
  valueName: string;
  description: string;
  homeContext: string;
  schoolContext: string;
}

export interface RubricCategory {
  minPct: number;
  maxPct: number;
  label: string;
  description: string;
}

export interface RubricConfig {
  title: string;
  subtitle: string;
  instructions: string[];
  reflectionPrompts: string[];
  indicators: RubricIndicator[];
  categories: RubricCategory[];
  updatedBy: string;
  updatedAt: Timestamp | null;
}

export type ChecklistStatus =
  | 'selalu_dilakukan'
  | 'sering'
  | 'kadang_kadang'
  | 'belum_dilakukan'
  | 'tidak_teramati';
export type CheckValue = ChecklistStatus | boolean | number | 'dilakukan' | 'sering_dilakukan';

export interface DailyAssessment {
  id?: string;
  studentId: string;
  studentName: string;
  parentUid: string;
  parentName: string;
  classId: string;
  teacherUids: string[];
  date: string;
  weekNumber: number;
  parentChecks: Record<string, CheckValue>;
  parentNotes: Record<string, string>;
  teacherChecks: Record<string, CheckValue>;
  teacherNotes: Record<string, string>;
  integrityFlag: boolean;
  adminNote: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface WeeklyReflection {
  id?: string;
  studentId: string;
  studentName: string;
  parentUid: string;
  parentName: string;
  classId: string;
  teacherUids: string[];
  weekNumber: number;
  goodBehavior: string;
  characterGrowth?: string;
  needsGuidance: string;
  specialExperience?: string;
  parentSuggestions?: string;
  appreciation: string;
  parentSignatureDate: string;
  teacherFeedback: string;
  integrityFlag: boolean;
  adminNote: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ActivityLog {
  id?: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole;
  actorClass: string;
  actionType: string;
  targetType: string;
  targetId: string;
  summary: string;
  severity: ActivitySeverity;
  createdAt: Timestamp | null;
}

export type AnnouncementPriority = 'info' | 'important' | 'urgent';
export type AnnouncementTargetRole = 'orangtua' | 'guru';

export interface Announcement {
  id?: string;
  title: string;
  message: string;
  targetRoles: AnnouncementTargetRole[];
  priority: AnnouncementPriority;
  active: boolean;
  senderUid: string;
  senderName: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type LitbangCategory =
  | 'kurikulum_pembelajaran'
  | 'karakter_kebopkrian'
  | 'sarana_prasarana'
  | 'layanan_komunikasi'
  | 'kegiatan_ekstrakurikuler'
  | 'lainnya';

export interface LitbangSubmission {
  id?: string;
  parentUid: string;
  parentName: string;
  studentId: string;
  studentName: string;
  classId: string;
  semesterKey: string;
  semesterLabel: string;
  category: LitbangCategory;
  aspectRating: number;
  suggestion: string;
  feedback: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface LitbangPoll {
  id: string;
  title: string;
  description: string;
  options: string[];
  voteCounts: number[];
  totalVotes: number;
  active: boolean;
  createdByUid: string;
  createdByName: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface LitbangPollVote {
  id?: string;
  pollId: string;
  parentUid: string;
  optionIndex: number;
  optionLabel: string;
  createdAt: Timestamp | null;
}
