import { RubricCategory, RubricIndicator } from '../types';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'bogotaacademiccenter@gmail.com';
export const BOOTSTRAPPED_PRINCIPAL_EMAIL = 'fransiscus.xaverius1420@admin.sd.belajar.id';

export const DEFAULT_CLASSES = [
  { id: '1A', name: 'Kelas 1A', grade: 1 },
  { id: '1B', name: 'Kelas 1B', grade: 1 },
  { id: '2A', name: 'Kelas 2A', grade: 2 },
  { id: '2B', name: 'Kelas 2B', grade: 2 },
  { id: '3A', name: 'Kelas 3A', grade: 3 },
  { id: '3B', name: 'Kelas 3B', grade: 3 },
  { id: '4A', name: 'Kelas 4A', grade: 4 },
  { id: '4B', name: 'Kelas 4B', grade: 4 },
  { id: '5A', name: 'Kelas 5A', grade: 5 },
  { id: '5B', name: 'Kelas 5B', grade: 5 },
  { id: '6A', name: 'Kelas 6A', grade: 6 },
  { id: '6B', name: 'Kelas 6B', grade: 6 },
];

export const DEFAULT_INSTRUCTIONS: string[] = [
  'Orang tua/wali dan guru kelas mengamati serta mendampingi kebiasaan anak setiap hari dan selama 1 (satu) minggu pemantauan.',
  'Centang (✓) kolom "Sudah dilakukan" apabila perilaku tersebut benar-benar dilakukan secara nyata dan konsisten.',
  'Jika belum dilakukan, biarkan kolom centang kosong. Isilah berdasarkan pengamatan yang jujur dan objektif.',
  'Gunakan hasil sebagai bahan percakapan, apresiasi, dan pembiasaan karakter; bukan untuk menghukum atau membandingkan anak.',
];

export const DEFAULT_REFLECTION_PROMPTS: string[] = [
  'Perilaku baik yang paling terlihat pada anak minggu ini:',
  'Hal yang masih perlu dibiasakan atau didampingi:',
  'Apresiasi atau dukungan yang diberikan kepada anak:',
];

export const DEFAULT_INDICATORS: RubricIndicator[] = [
  {
    id: 'kasih_1',
    order: 1,
    valueName: 'KASIH',
    description:
      'Menyapa anggota keluarga dengan ramah, berbicara sopan, dan menggunakan kata-kata yang baik.',
    homeContext: 'Menyapa orang tua/anggota keluarga dengan ramah & sopan di rumah',
    schoolContext: 'Menyapa guru dan teman dengan ramah & bertutur kata santun di sekolah',
  },
  {
    id: 'kasih_2',
    order: 2,
    valueName: 'KASIH',
    description:
      'Menunjukkan perhatian kepada anggota keluarga, misalnya menanyakan kabar atau membantu ketika ada yang membutuhkan.',
    homeContext: 'Menanyakan kabar dan peduli saat anggota keluarga membutuhkan bantuan',
    schoolContext: 'Menunjukkan kepedulian dan empati kepada teman sekelas yang kesulitan',
  },
  {
    id: 'kasih_3',
    order: 3,
    valueName: 'KASIH',
    description:
      'Menghargai perasaan dan pendapat anggota keluarga serta tidak mengejek atau menyakiti melalui perkataan maupun tindakan.',
    homeContext: 'Menghargai pendapat anggota keluarga tanpa mengejek atau menyakiti',
    schoolContext: 'Menghargai teman di kelas, tidak mengejek, dan menjaga kerukunan',
  },
  {
    id: 'integritas_1',
    order: 4,
    valueName: 'INTEGRITAS',
    description:
      'Berkata jujur kepada orang tua/wali dan anggota keluarga, termasuk ketika melakukan kesalahan.',
    homeContext: 'Berkata jujur kepada orang tua/wali dalam setiap keadaan',
    schoolContext: 'Bersikap jujur saat ulangan, tugas, maupun mengakui kesalahan di kelas',
  },
  {
    id: 'integritas_2',
    order: 5,
    valueName: 'INTEGRITAS',
    description:
      'Melaksanakan tugas dan tanggung jawab di rumah sesuai kesepakatan, tanpa harus selalu diingatkan.',
    homeContext: 'Menjalankan tugas & tanggung jawab harian di rumah secara mandiri',
    schoolContext: 'Mengumpulkan tugas tepat waktu dan menjaga tanggung jawab piket kelas',
  },
  {
    id: 'integritas_3',
    order: 6,
    valueName: 'INTEGRITAS',
    description: 'Menepati janji serta berani mengakui dan memperbaiki kesalahan.',
    homeContext: 'Menepati janji serta bersedia memperbaiki kesalahan di rumah',
    schoolContext: 'Menepati kesepakatan kelas dan berani bertanggung jawab atas perbuatan',
  },
  {
    id: 'pelayanan_1',
    order: 7,
    valueName: 'PELAYANAN YANG TULUS',
    description:
      'Membantu pekerjaan rumah sesuai kemampuan, seperti merapikan tempat tidur atau membereskan barang sendiri.',
    homeContext: 'Merapikan tempat tidur, alat belajar, dan membantu pekerjaan rumah',
    schoolContext: 'Menjaga kerapian meja, alat tulis, dan kebersihan ruang kelas',
  },
  {
    id: 'pelayanan_2',
    order: 8,
    valueName: 'PELAYANAN YANG TULUS',
    description:
      'Membantu anggota keluarga dengan sukarela tanpa selalu meminta imbalan atau pujian.',
    homeContext: 'Membantu dengan tulus tanpa mengharapkan imbalan atau pujian',
    schoolContext: 'Menolong teman dan guru dengan sukarela dan tulus hati',
  },
  {
    id: 'pelayanan_3',
    order: 9,
    valueName: 'PELAYANAN YANG TULUS',
    description:
      'Mendahulukan kepentingan bersama dalam hal sederhana, misalnya berbagi tugas atau membantu menyiapkan kebutuhan keluarga.',
    homeContext: 'Berbagi tugas dan mendahulukan kepentingan keluarga bersama',
    schoolContext: 'Mengutamakan kepentingan bersama saat kerja kelompok & aktivitas kelas',
  },
];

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

export function computeChecklistSummary(
  indicators: RubricIndicator[],
  checks: Record<string, boolean>,
  categories: RubricCategory[]
) {
  const total = indicators.length || 1;
  const checkedCount = indicators.filter((ind) => Boolean(checks[ind.id])).length;
  const percentage = Math.round((checkedCount / total) * 10000) / 100;

  const groupedNames = Array.from(new Set(indicators.map((i) => i.valueName)));
  const byValue = groupedNames.map((valueName) => {
    const items = indicators.filter((i) => i.valueName === valueName);
    const done = items.filter((i) => Boolean(checks[i.id])).length;
    const pct = items.length ? Math.round((done / items.length) * 10000) / 100 : 0;
    return { valueName, done, total: items.length, pct };
  });

  const roundedPct = Math.round(percentage);
  const category =
    categories.find((c) => roundedPct >= c.minPct && roundedPct <= c.maxPct) ||
    categories[categories.length - 1] || {
      minPct: 0,
      maxPct: 100,
      label: 'Dalam Pemantauan',
      description: '',
    };

  return { checkedCount, total: indicators.length, percentage, byValue, category };
}
