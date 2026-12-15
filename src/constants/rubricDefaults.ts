import {
  ChecklistStatus,
  CheckValue,
  DailyAssessment,
  LitbangCategory,
  RubricCategory,
  RubricIndicator,
} from '../types';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'bogotaacademiccenter@gmail.com';
export const BOOTSTRAPPED_ADMIN_EMAILS: readonly string[] = [
  'bogotaacademiccenter@gmail.com',
  'ppdb.sdbogota@gmail.com',
];

export function isBootstrappedAdminEmail(email?: string | null): boolean {
  const normalized = (email || '').trim().toLowerCase();
  return Boolean(normalized && BOOTSTRAPPED_ADMIN_EMAILS.includes(normalized));
}

export const BOOTSTRAPPED_PRINCIPAL_EMAIL = 'fransiscus.xaverius1420@admin.sd.belajar.id';

export const SCHOOL_ADDRESS = 'Jl. Jend Sudirman No. 24, Gowongan, Jetis, Yogyakarta';
export const SCHOOL_PHONE = '(0274) 523134';
export const SCHOOL_CONTACT_LINE =
  'Jl. Jend Sudirman No. 24, Gowongan, Jetis, Yogyakarta. No.Tlp. (0274) 523134';

export const MAX_CHECKLIST_WEIGHT = 4;

export const CHECKLIST_OPTIONS: {
  value: ChecklistStatus;
  label: string;
  shortLabel: string;
  weight: number;
}[] = [
  { value: 'selalu_dilakukan', label: 'Selalu dilakukan', shortLabel: 'Selalu', weight: 4 },
  { value: 'sering', label: 'Sering dilakukan', shortLabel: 'Sering', weight: 3 },
  { value: 'kadang_kadang', label: 'Kadang-kadang', shortLabel: 'Kadang', weight: 2 },
  { value: 'belum_dilakukan', label: 'Belum dilakukan', shortLabel: 'Belum', weight: 1 },
  { value: 'tidak_teramati', label: 'Tidak teramati', shortLabel: 'Tidak teramati', weight: 0 },
];

export const DEFAULT_CLASSES = [
  { id: '1.1', name: 'Kelas 1.1', grade: 1 },
  { id: '1.2', name: 'Kelas 1.2', grade: 1 },
  { id: '2.1', name: 'Kelas 2.1', grade: 2 },
  { id: '2.2', name: 'Kelas 2.2', grade: 2 },
  { id: '3.1', name: 'Kelas 3.1', grade: 3 },
  { id: '3.2', name: 'Kelas 3.2', grade: 3 },
  { id: '4.1', name: 'Kelas 4.1', grade: 4 },
  { id: '4.2', name: 'Kelas 4.2', grade: 4 },
  { id: '5.1', name: 'Kelas 5.1', grade: 5 },
  { id: '5.2', name: 'Kelas 5.2', grade: 5 },
  { id: '6.1', name: 'Kelas 6.1', grade: 6 },
  { id: '6.2', name: 'Kelas 6.2', grade: 6 },
];

export const LEGACY_CLASS_ID_MAP: Record<string, string> = {
  '1A': '1.1',
  '1B': '1.2',
  '2A': '2.1',
  '2B': '2.2',
  '3A': '3.1',
  '3B': '3.2',
  '4A': '4.1',
  '4B': '4.2',
  '5A': '5.1',
  '5B': '5.2',
  '6A': '6.1',
  '6B': '6.2',
};

export function mapLegacyClassId(raw: string): string {
  const upper = (raw || '').toUpperCase().replace(/KELAS/g, '').trim();
  if (!upper) return '';
  const compact = upper.replace(/[^0-9A-Z.]/g, '');
  if (LEGACY_CLASS_ID_MAP[compact]) {
    return LEGACY_CLASS_ID_MAP[compact];
  }
  const dottedMatch = upper.match(/^([1-6])\s*[.\-_\s]\s*([12])$/);
  if (dottedMatch) {
    return `${dottedMatch[1]}.${dottedMatch[2]}`;
  }
  const twoDigitsMatch = compact.match(/^([1-6])([12])$/);
  if (twoDigitsMatch) {
    return `${twoDigitsMatch[1]}.${twoDigitsMatch[2]}`;
  }
  return compact.replace(/[^0-9A-Z.]/g, '');
}

export const DEFAULT_INSTRUCTIONS: string[] = [
  'Orang tua/wali dan guru kelas mengamati serta mendampingi kebiasaan anak setiap hari dan selama 1 (satu) minggu pemantauan.',
  'Pilih salah satu status pada setiap indikator: Selalu dilakukan (bobot 4), Sering dilakukan (bobot 3), Kadang-kadang (bobot 2), Belum dilakukan (bobot 1), atau Tidak teramati (bobot 0).',
  'Isilah berdasarkan pengamatan yang jujur dan objektif sesuai intensitas perilaku anak sehari-hari di rumah maupun di sekolah.',
  'Gunakan hasil persentase pembobotan sebagai bahan percakapan, apresiasi, dan pembiasaan karakter; bukan untuk menghukum atau membandingkan anak.',
];

export const DEFAULT_REFLECTION_PROMPTS: string[] = [
  '1. Perilaku positif apa yang paling menonjol dari anak selama mengikuti kegiatan pembelajaran CI atau reguler?',
  '2. Perubahan atau perkembangan karakter apa yang mulai terlihat pada anak?',
  '3. Perilaku apa yang masih perlu ditingkatkan atau mendapatkan pendampingan?',
  '4. Apakah ada pengalaman khusus selama kegiatan CI/ pembelajaran reguler yang menunjukkan penerapan nilai kasih, integritas, atau pelayanan yang tulus?',
  '5. Apa saran atau masukan orang tua untuk pengembangan kegiatan CI atau pembelajaran reguler selanjutnya?',
];

export const DEFAULT_INDICATORS: RubricIndicator[] = [
  {
    id: 'ind_1',
    order: 1,
    valueName: 'KASIH',
    description: 'Toleransi: Menghargai perbedaan pendapat, kemampuan, dan karakter teman.',
    schoolContext: 'Menghargai perbedaan pendapat, kemampuan, dan karakter teman.',
    homeContext: 'Menghargai perbedaan pendapat, kebiasaan, dan pilihan anggota keluarga.',
  },
  {
    id: 'ind_2',
    order: 2,
    valueName: 'KASIH',
    description: 'Penuh perhatian: Memperhatikan kebutuhan, perasaan, dan kondisi orang lain.',
    schoolContext: 'Memperhatikan kebutuhan, perasaan, dan kondisi orang lain.',
    homeContext: 'Memperhatikan perasaan dan kebutuhan anggota keluarga, misalnya saat ada yang sakit atau membutuhkan bantuan.',
  },
  {
    id: 'ind_3',
    order: 3,
    valueName: 'KASIH',
    description: 'Lemah lembut: Berbicara dan bertindak dengan sikap yang baik serta tidak kasar.',
    schoolContext: 'Berbicara dan bertindak dengan sikap yang baik serta tidak kasar.',
    homeContext: 'Berbicara kepada orang tua dan anggota keluarga dengan lembut serta tidak membentak.',
  },
  {
    id: 'ind_4',
    order: 4,
    valueName: 'KASIH',
    description: 'Murah hati: Bersedia berbagi, membantu, dan memberikan sesuatu kepada teman dengan sukarela.',
    schoolContext: 'Bersedia berbagi, membantu, dan memberikan sesuatu kepada teman dengan sukarela.',
    homeContext: 'Bersedia berbagi makanan, mainan, atau barang dengan saudara dan anggota keluarga.',
  },
  {
    id: 'ind_5',
    order: 5,
    valueName: 'KASIH',
    description: 'Sabar: Mampu mengendalikan diri ketika menghadapi kesulitan, menunggu giliran, atau menghadapi perbedaan.',
    schoolContext: 'Mampu mengendalikan diri ketika menghadapi kesulitan, menunggu giliran, atau menghadapi perbedaan.',
    homeContext: 'Mau menunggu giliran, tidak mudah marah, dan mampu mengendalikan diri saat keinginannya belum terpenuhi.',
  },
  {
    id: 'ind_6',
    order: 6,
    valueName: 'INTEGRITAS',
    description: 'Jujur: Berkata dan bertindak sesuai kenyataan serta tidak menyontek atau berbohong.',
    schoolContext: 'Berkata dan bertindak sesuai kenyataan serta tidak menyontek atau berbohong.',
    homeContext: 'Mengakui kesalahan, berkata sesuai kenyataan, dan tidak berbohong kepada orang tua atau anggota keluarga.',
  },
  {
    id: 'ind_7',
    order: 7,
    valueName: 'INTEGRITAS',
    description: 'Disiplin: Mematuhi aturan, mengikuti kesepakatan, dan menggunakan waktu dengan baik.',
    schoolContext: 'Mematuhi aturan, mengikuti kesepakatan, dan menggunakan waktu dengan baik.',
    homeContext: 'Mematuhi aturan dan kesepakatan di rumah, seperti jadwal belajar, waktu bermain, dan waktu istirahat.',
  },
  {
    id: 'ind_8',
    order: 8,
    valueName: 'INTEGRITAS',
    description: 'Tanggung jawab: Menyelesaikan tugas serta bersedia menerima konsekuensi dari tindakannya.',
    schoolContext: 'Menyelesaikan tugas serta bersedia menerima konsekuensi dari tindakannya.',
    homeContext: 'Merapikan barang pribadi serta menyelesaikan tugas atau kewajiban di rumah.',
  },
  {
    id: 'ind_9',
    order: 9,
    valueName: 'INTEGRITAS',
    description: 'Mandiri: Berusaha melakukan tugas dan menyelesaikan permasalahan tanpa selalu bergantung pada orang lain.',
    schoolContext: 'Berusaha melakukan tugas dan menyelesaikan permasalahan tanpa selalu bergantung pada orang lain.',
    homeContext: 'Mengerjakan kegiatan pribadi, seperti mandi, berpakaian, dan menyiapkan perlengkapan sekolah, sesuai kemampuannya.',
  },
  {
    id: 'ind_10',
    order: 10,
    valueName: 'INTEGRITAS',
    description: 'Adil: Memperlakukan teman secara setara dan tidak membeda-bedakan.',
    schoolContext: 'Memperlakukan teman secara setara dan tidak membeda-bedakan.',
    homeContext: 'Membagi tugas atau menggunakan barang bersama secara adil serta tidak pilih kasih terhadap saudara.',
  },
  {
    id: 'ind_11',
    order: 11,
    valueName: 'PELAYANAN YANG TULUS',
    description: 'Tulus: Melakukan kebaikan dan membantu orang lain tanpa mengharapkan imbalan.',
    schoolContext: 'Melakukan kebaikan dan membantu orang lain tanpa mengharapkan imbalan.',
    homeContext: 'Membantu anggota keluarga dengan sukarela tanpa meminta hadiah atau imbalan.',
  },
  {
    id: 'ind_12',
    order: 12,
    valueName: 'PELAYANAN YANG TULUS',
    description: 'Ramah: Menyapa, tersenyum, dan berinteraksi dengan sikap bersahabat.',
    schoolContext: 'Menyapa, tersenyum, dan berinteraksi dengan sikap bersahabat.',
    homeContext: 'Menyapa anggota keluarga dengan ramah, tersenyum, dan menunjukkan sikap bersahabat.',
  },
  {
    id: 'ind_13',
    order: 13,
    valueName: 'PELAYANAN YANG TULUS',
    description: 'Inisiatif: Memiliki kemauan untuk melakukan hal positif tanpa harus selalu diminta.',
    schoolContext: 'Memiliki kemauan untuk melakukan hal positif tanpa harus selalu diminta.',
    homeContext: 'Berinisiatif melakukan hal positif, seperti merapikan mainan atau membantu pekerjaan ringan tanpa diminta.',
  },
  {
    id: 'ind_14',
    order: 14,
    valueName: 'PELAYANAN YANG TULUS',
    description: 'Antusias: Menunjukkan semangat dan keterlibatan aktif dalam kegiatan CI.',
    schoolContext: 'Menunjukkan semangat dan keterlibatan aktif dalam kegiatan CI.',
    homeContext: 'Menunjukkan semangat saat belajar, beribadah, atau mengikuti kegiatan keluarga di rumah.',
  },
  {
    id: 'ind_15',
    order: 15,
    valueName: 'PELAYANAN YANG TULUS',
    description: 'Santun: Menggunakan bahasa yang sopan serta menghormati guru, orang tua, dan teman.',
    schoolContext: 'Menggunakan bahasa yang sopan serta menghormati guru, orang tua, dan teman.',
    homeContext: 'Menggunakan kata-kata yang sopan, mengucapkan tolong, maaf, dan terima kasih, serta menghormati anggota keluarga.',
  },
];

const NEW_PDF_INDICATOR_PREFIXES = [
  'Toleransi:',
  'Penuh perhatian:',
  'Lemah lembut:',
  'Murah hati:',
  'Sabar:',
  'Jujur:',
  'Disiplin:',
  'Tanggung jawab:',
  'Mandiri:',
  'Adil:',
  'Tulus:',
  'Ramah:',
  'Inisiatif:',
  'Antusias:',
  'Santun:',
];

export function isLegacyNineIndicatorRubric(indicators: RubricIndicator[] | undefined): boolean {
  if (!Array.isArray(indicators) || indicators.length !== 9) return false;
  const hasNewIds = indicators.some((ind) =>
    ['ind_10', 'ind_11', 'ind_12', 'ind_13', 'ind_14', 'ind_15'].includes(ind.id)
  );
  if (hasNewIds) return false;
  const matchingNewPrefixes = indicators.filter((ind) =>
    NEW_PDF_INDICATOR_PREFIXES.some((prefix) => (ind.description || '').trim().startsWith(prefix))
  ).length;
  return matchingNewPrefixes < 5;
}

export function isLegacyThreeReflectionPrompts(prompts: string[] | undefined): boolean {
  if (!Array.isArray(prompts) || prompts.length === 0) return true;
  if (prompts.length >= 5) return false;
  return (
    prompts[0]?.trim() === 'Perilaku baik yang paling terlihat pada anak minggu ini:' ||
    !prompts.some((p) => p.includes('pembelajaran CI atau reguler'))
  );
}

export function isLegacyInstructions(instructions: string[] | undefined): boolean {
  if (!Array.isArray(instructions) || instructions.length === 0) return true;
  return !instructions.some((inst) => inst.includes('Selalu dilakukan (bobot 4)'));
}

export const DEFAULT_CATEGORIES: RubricCategory[] = [
  { minPct: 86, maxPct: 100, label: 'Sangat berkembang', description: 'Pembiasaan karakter sangat konsisten' },
  { minPct: 71, maxPct: 85, label: 'Berkembang sesuai harapan', description: 'Pembiasaan karakter berjalan baik' },
  { minPct: 56, maxPct: 70, label: 'Mulai berkembang', description: 'Perlu penguatan rutin bersama orang tua & guru' },
  { minPct: 0, maxPct: 55, label: 'Perlu pendampingan dan pembiasaan', description: 'Membutuhkan pendampingan intensif' },
];

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getIsoWeekNumber(dateStr: string): number {
  const date = new Date(`${dateStr}T12:00:00`);
  if (Number.isNaN(date.getTime())) return 1;
  const target = new Date(date.valueOf());
  const dayNr = (date.getDay() + 6) % 7;
  target.setDate(target.getDate() - dayNr + 3);
  const firstThursday = target.valueOf();
  target.setMonth(0, 1);
  if (target.getDay() !== 4) {
    target.setMonth(0, 1 + ((4 - target.getDay() + 7) % 7));
  }
  const week = 1 + Math.ceil((firstThursday - target.valueOf()) / 604800000);
  return Math.min(53, Math.max(1, Math.trunc(week)));
}

export function formatIndonesianDate(dateStr: string): string {
  const d = new Date(`${dateStr}T12:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function toIsoDateLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getIsoWeeksInYear(year: number): number {
  return getIsoWeekNumber(`${year}-12-28`);
}

export function getCurrentIsoWeekInfo(): { year: number; week: number } {
  const today = new Date();
  const temp = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12, 0, 0);
  const dayNr = (temp.getDay() + 6) % 7;
  temp.setDate(temp.getDate() - dayNr + 3);
  const isoYear = temp.getFullYear();
  const week = getIsoWeekNumber(toIsoDateLocal(today));
  return { year: isoYear, week };
}

export function getWeekDateRange(
  year: number,
  weekNumber: number
): {
  weekNumber: number;
  startIso: string;
  endIso: string;
  canonicalDate: string;
  labelRange: string;
} {
  const maxWeeks = getIsoWeeksInYear(year);
  const clampedWeek = Math.min(maxWeeks, Math.max(1, Math.trunc(weekNumber || 1)));
  const jan4 = new Date(year, 0, 4, 12, 0, 0);
  const jan4DayNr = (jan4.getDay() + 6) % 7;
  const week1Monday = new Date(jan4);
  week1Monday.setDate(jan4.getDate() - jan4DayNr);

  const start = new Date(week1Monday);
  start.setDate(week1Monday.getDate() + (clampedWeek - 1) * 7);

  const thursday = new Date(start);
  thursday.setDate(start.getDate() + 3);

  const end = new Date(start);
  end.setDate(start.getDate() + 6);

  const sameMonth = start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear();
  const sameYear = start.getFullYear() === end.getFullYear();
  const shortMonth = (d: Date) =>
    d.toLocaleDateString('id-ID', { month: 'short' });

  const labelRange = sameMonth
    ? `${start.getDate()}–${end.getDate()} ${shortMonth(end)} ${end.getFullYear()}`
    : sameYear
    ? `${start.getDate()} ${shortMonth(start)} – ${end.getDate()} ${shortMonth(end)} ${end.getFullYear()}`
    : `${start.getDate()} ${shortMonth(start)} ${start.getFullYear()} – ${end.getDate()} ${shortMonth(end)} ${end.getFullYear()}`;

  return {
    weekNumber: clampedWeek,
    startIso: toIsoDateLocal(start),
    endIso: toIsoDateLocal(end),
    canonicalDate: toIsoDateLocal(thursday),
    labelRange,
  };
}

export function findWeeklyAssessment(
  assessments: DailyAssessment[],
  studentId: string,
  weekNumber: number,
  canonicalDate?: string
): DailyAssessment | undefined {
  const matches = assessments.filter(
    (a) => a.studentId === studentId && a.weekNumber === weekNumber
  );
  if (matches.length === 0) return undefined;
  if (canonicalDate) {
    const exact = matches.find((a) => a.date === canonicalDate);
    if (exact) return exact;
  }
  return [...matches].sort((a, b) => {
    const aTime = a.updatedAt?.toMillis?.() || 0;
    const bTime = b.updatedAt?.toMillis?.() || 0;
    if (bTime !== aTime) return bTime - aTime;
    return b.date.localeCompare(a.date);
  })[0];
}

export const LITBANG_CATEGORY_OPTIONS: { value: LitbangCategory; label: string }[] = [
  { value: 'kurikulum_pembelajaran', label: 'Kurikulum & Pembelajaran' },
  { value: 'karakter_kebopkrian', label: 'Pembiasaan Karakter & Nilai Kebopkrian' },
  { value: 'sarana_prasarana', label: 'Sarana, Prasarana & Lingkungan Sekolah' },
  { value: 'layanan_komunikasi', label: 'Layanan Sekolah & Komunikasi Orang Tua' },
  { value: 'kegiatan_ekstrakurikuler', label: 'Kegiatan Siswa & Ekstrakurikuler' },
  { value: 'lainnya', label: 'Usulan & Masukan Lainnya' },
];

export function getLitbangCategoryLabel(category: LitbangCategory | string): string {
  return (
    LITBANG_CATEGORY_OPTIONS.find((opt) => opt.value === category)?.label ||
    'Usulan & Masukan Lainnya'
  );
}

export function formatSemesterLabel(semesterKey: string): string {
  const match = (semesterKey || '').match(/^(\d{4})_S([12])$/);
  if (!match) return semesterKey;
  const startYear = Number(match[1]);
  const sem = Number(match[2]);
  const endYear = startYear + 1;
  return sem === 1
    ? `Semester 1 (Ganjil) · TA ${startYear}/${endYear}`
    : `Semester 2 (Genap) · TA ${startYear}/${endYear}`;
}

export function getCurrentSemesterInfo(refDate: Date = new Date()): {
  semesterKey: string;
  semesterNumber: 1 | 2;
  academicYearLabel: string;
  label: string;
  periodMonthsLabel: string;
} {
  const year = refDate.getFullYear();
  const month = refDate.getMonth() + 1; // 1..12
  if (month >= 7) {
    const semesterKey = `${year}_S1`;
    return {
      semesterKey,
      semesterNumber: 1,
      academicYearLabel: `${year}/${year + 1}`,
      label: formatSemesterLabel(semesterKey),
      periodMonthsLabel: `Juli – Desember ${year}`,
    };
  }
  const startYear = year - 1;
  const semesterKey = `${startYear}_S2`;
  return {
    semesterKey,
    semesterNumber: 2,
    academicYearLabel: `${startYear}/${year}`,
    label: formatSemesterLabel(semesterKey),
    periodMonthsLabel: `Januari – Juni ${year}`,
  };
}

export function normalizeCheckValue(val: CheckValue | undefined): ChecklistStatus {
  if (val === 'selalu_dilakukan' || val === true || val === 4) return 'selalu_dilakukan';
  if (val === 'sering' || val === 'sering_dilakukan' || val === 'dilakukan' || val === 3) return 'sering';
  if (val === 'kadang_kadang' || val === 2) return 'kadang_kadang';
  if (val === 'belum_dilakukan' || val === 1) return 'belum_dilakukan';
  return 'tidak_teramati';
}

export function getCheckWeight(val: CheckValue | undefined): number {
  const status = normalizeCheckValue(val);
  switch (status) {
    case 'selalu_dilakukan':
      return 4;
    case 'sering':
      return 3;
    case 'kadang_kadang':
      return 2;
    case 'belum_dilakukan':
      return 1;
    default:
      return 0;
  }
}

export function getCheckOptionMeta(val: CheckValue | undefined) {
  const status = normalizeCheckValue(val);
  return (
    CHECKLIST_OPTIONS.find((opt) => opt.value === status) ||
    CHECKLIST_OPTIONS[CHECKLIST_OPTIONS.length - 1]
  );
}

export interface ValueChecklistSummary {
  valueName: string;
  done: number;
  total: number;
  score: number;
  maxScore: number;
  pct: number;
}

export interface ChecklistSummaryResult {
  checkedCount: number;
  total: number;
  score: number;
  maxScore: number;
  assessedDays: number;
  percentage: number;
  countsByStatus: Record<ChecklistStatus, number>;
  byValue: ValueChecklistSummary[];
  category: RubricCategory;
}

function findCategoryForPct(percentage: number, categories: RubricCategory[]): RubricCategory {
  const roundedPct = Math.round(percentage);
  return (
    categories.find((c) => roundedPct >= c.minPct && roundedPct <= c.maxPct) ||
    categories[categories.length - 1] || {
      minPct: 0,
      maxPct: 100,
      label: 'Dalam Pemantauan',
      description: '',
    }
  );
}

export function computeChecklistSummary(
  indicators: RubricIndicator[],
  checks: Record<string, CheckValue>,
  categories: RubricCategory[]
): ChecklistSummaryResult {
  const countsByStatus: Record<ChecklistStatus, number> = {
    selalu_dilakukan: 0,
    sering: 0,
    kadang_kadang: 0,
    belum_dilakukan: 0,
    tidak_teramati: 0,
  };

  let score = 0;
  let checkedCount = 0;

  for (const ind of indicators) {
    const status = normalizeCheckValue(checks[ind.id]);
    const weight = getCheckWeight(status);
    countsByStatus[status] += 1;
    score += weight;
    if (weight > 0) checkedCount += 1;
  }

  const maxScore = indicators.length * MAX_CHECKLIST_WEIGHT;
  const percentage = maxScore > 0 ? Math.round((score / maxScore) * 10000) / 100 : 0;

  const groupedNames = Array.from(new Set(indicators.map((i) => i.valueName)));
  const byValue: ValueChecklistSummary[] = groupedNames.map((valueName) => {
    const items = indicators.filter((i) => i.valueName === valueName);
    let valScore = 0;
    let done = 0;
    for (const item of items) {
      const w = getCheckWeight(checks[item.id]);
      valScore += w;
      if (w > 0) done += 1;
    }
    const valMax = items.length * MAX_CHECKLIST_WEIGHT;
    const pct = valMax > 0 ? Math.round((valScore / valMax) * 10000) / 100 : 0;
    return {
      valueName,
      done,
      total: items.length,
      score: valScore,
      maxScore: valMax,
      pct,
    };
  });

  return {
    checkedCount,
    total: indicators.length,
    score,
    maxScore,
    assessedDays: score > 0 || Object.keys(checks).length > 0 ? 1 : 0,
    percentage,
    countsByStatus,
    byValue,
    category: findCategoryForPct(percentage, categories),
  };
}

export function computePeriodChecklistSummary(
  indicators: RubricIndicator[],
  assessments: DailyAssessment[],
  side: 'parent' | 'teacher',
  categories: RubricCategory[]
): ChecklistSummaryResult {
  const relevantAssessments = assessments.filter((a) => {
    const checks = side === 'parent' ? a.parentChecks : a.teacherChecks;
    return checks && Object.keys(checks).length > 0;
  });

  const assessedDays = relevantAssessments.length;
  const countsByStatus: Record<ChecklistStatus, number> = {
    selalu_dilakukan: 0,
    sering: 0,
    kadang_kadang: 0,
    belum_dilakukan: 0,
    tidak_teramati: 0,
  };

  if (assessedDays === 0) {
    const groupedNames = Array.from(new Set(indicators.map((i) => i.valueName)));
    return {
      checkedCount: 0,
      total: indicators.length,
      score: 0,
      maxScore: 0,
      assessedDays: 0,
      percentage: 0,
      countsByStatus,
      byValue: groupedNames.map((valueName) => ({
        valueName,
        done: 0,
        total: indicators.filter((i) => i.valueName === valueName).length,
        score: 0,
        maxScore: 0,
        pct: 0,
      })),
      category: findCategoryForPct(0, categories),
    };
  }

  let totalScore = 0;
  const indicatorEverPositive = new Set<string>();

  for (const a of relevantAssessments) {
    const checks = (side === 'parent' ? a.parentChecks : a.teacherChecks) || {};
    for (const ind of indicators) {
      const status = normalizeCheckValue(checks[ind.id]);
      const w = getCheckWeight(status);
      countsByStatus[status] += 1;
      totalScore += w;
      if (w > 0) indicatorEverPositive.add(ind.id);
    }
  }

  const maxScore = assessedDays * indicators.length * MAX_CHECKLIST_WEIGHT;
  const percentage = maxScore > 0 ? Math.round((totalScore / maxScore) * 10000) / 100 : 0;

  const groupedNames = Array.from(new Set(indicators.map((i) => i.valueName)));
  const byValue: ValueChecklistSummary[] = groupedNames.map((valueName) => {
    const items = indicators.filter((i) => i.valueName === valueName);
    let valScore = 0;
    const itemEverPositive = new Set<string>();
    for (const a of relevantAssessments) {
      const checks = (side === 'parent' ? a.parentChecks : a.teacherChecks) || {};
      for (const item of items) {
        const w = getCheckWeight(checks[item.id]);
        valScore += w;
        if (w > 0) itemEverPositive.add(item.id);
      }
    }
    const valMax = assessedDays * items.length * MAX_CHECKLIST_WEIGHT;
    const pct = valMax > 0 ? Math.round((valScore / valMax) * 10000) / 100 : 0;
    return {
      valueName,
      done: itemEverPositive.size,
      total: items.length,
      score: valScore,
      maxScore: valMax,
      pct,
    };
  });

  return {
    checkedCount: indicatorEverPositive.size,
    total: indicators.length,
    score: totalScore,
    maxScore,
    assessedDays,
    percentage,
    countsByStatus,
    byValue,
    category: findCategoryForPct(percentage, categories),
  };
}
