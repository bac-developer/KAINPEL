import React, { useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  GraduationCap,
  HelpCircle,
  Lock,
  MessageSquareText,
  Printer,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  CHECKLIST_OPTIONS,
  DEFAULT_INDICATORS,
  DEFAULT_REFLECTION_PROMPTS,
  SCHOOL_CONTACT_LINE,
} from '../constants/rubricDefaults';
import { RubricConfig } from '../types';

export type ManualRoleTab = 'orangtua' | 'guru' | 'kepala_sekolah';

interface ManualBookProps {
  defaultRole?: ManualRoleTab;
  rubric?: RubricConfig;
  onBack?: () => void;
}

interface GuideStep {
  step: string;
  title: string;
  summary: string;
  details: string[];
}

const PARENT_STEPS: GuideStep[] = [
  {
    step: '01',
    title: 'Masuk & Pendaftaran Mandiri dengan Akun Google',
    summary:
      'Orang Tua / Wali dapat langsung mengaktifkan akun secara mandiri tanpa menunggu persetujuan Admin Sekolah.',
    details: [
      'Buka halaman utama aplikasi, pilih tab "Daftar Pengguna Baru" lalu klik "Hubungkan Akun Google".',
      'Pilih peran "Orang Tua / Wali", lengkapi Nama Lengkap, pilih Kelas siswa (mis. 1.1–6.2), dan pilih Hubungan Keluarga (Ayah/Ibu/Wali).',
      'Pilih Nama Murid dari daftar kelas yang tersedia (atau pilih opsi ketik manual jika nama putra/putri belum tercantum), lalu klik "Daftar & Masuk Sekarang".',
      'Untuk kunjungan berikutnya, cukup klik "Masuk dengan Google" pada tab "Masuk Akun".',
    ],
  },
  {
    step: '02',
    title: 'Memilih Minggu Pemantauan & Putra/Putri',
    summary:
      'Setiap pengisian ceklis dan refleksi tersimpan per periode minggu (Minggu ke-1, Minggu ke-2, dan seterusnya).',
    details: [
      'Di bagian atas Dasbor Orang Tua, pastikan periode minggu yang dipilih (misalnya "Minggu ke-1", "Minggu ke-2", dan seterusnya) sudah sesuai dengan minggu pemantauan.',
      'Jika Anda memiliki lebih dari satu putra/putri di sekolah, gunakan dropdown pemilih nama siswa di sebelah pemilih minggu.',
      'Panel "Riwayat Pemantauan Mingguan" menampilkan daftar minggu yang sudah pernah diisi beserta perbandingan persentase Rumah dan Sekolah.',
    ],
  },
  {
    step: '03',
    title: 'Mengisi Ceklis Mingguan 15 Indikator Perilaku (Kolom Rumah)',
    summary:
      'Amati pembiasaan anak di rumah selama minggu berjalan dan pilih bobot nilai 0–4 melalui menu dropdown pada masing-masing indikator.',
    details: [
      'Tabel penilaian memuat 15 indikator pada 3 nilai Kebopkrian: Kasih (no. 1–5), Integritas (no. 6–10), dan Pelayanan yang Tulus (no. 11–15).',
      'Pada kolom "Orang Tua (Lingkungan Rumah)", klik menu dropdown di tiap baris lalu pilih skor 0 sampai 4 sesuai intensitas perilaku anak pada minggu tersebut.',
      'Data tersimpan otomatis secara real-time ke sistem sekolah dan dapat ditambahkan catatan singkat di tiap indikator jika diperlukan.',
      'Anda juga dapat melihat skor kolom "Guru (Lingkungan Sekolah)" secara langsung untuk menyelaraskan pendampingan karakter di rumah dan di sekolah.',
    ],
  },
  {
    step: '04',
    title: 'Mengisi 5 Pertanyaan Refleksi & Catatan Mingguan',
    summary:
      'Pada akhir minggu (atau selama minggu pemantauan), tuliskan refleksi karakter anak pada 5 kolom pertanyaan.',
    details: [
      'Gulir ke bagian "Refleksi dan Catatan Orang Tua" di bawah tabel indikator.',
      'Jawab ke-5 pertanyaan refleksi secara jujur dan konstruktif (perilaku positif menonjol, perkembangan karakter, perilaku yang perlu pendampingan, pengalaman khusus, dan saran kegiatan).',
      'Klik tombol "Simpan Refleksi Mingguan" agar catatan terbaca oleh Guru Kelas dan Kepala Sekolah.',
    ],
  },
  {
    step: '05',
    title: 'Melihat Umpan Balik Guru & Mencetak Laporan',
    summary:
      'Pantau tanggapan guru dan cetak lembar pemantauan mingguan sebagai dokumentasi keluarga.',
    details: [
      'Umpan balik dari Guru Kelas akan tampil langsung pada bagian bawah kartu Refleksi Mingguan.',
      'Klik tombol "Cetak / Simpan PDF" pada lembar ceklis apabila Anda ingin mencetak atau menyimpan laporan dalam format PDF.',
    ],
  },
];

const TEACHER_STEPS: GuideStep[] = [
  {
    step: '01',
    title: 'Pendaftaran & Verifikasi Akun Guru Kelas',
    summary:
      'Akun Guru memerlukan verifikasi Admin/Superadmin Sekolah untuk menjamin privasi data per kelas.',
    details: [
      'Pada halaman awal, pilih tab "Daftar Pengguna Baru" lalu klik "Hubungkan Akun Google".',
      'Pilih peran "Guru Kelas", isi Nama Lengkap beserta gelar, pilih kelas yang diampu, dan masukkan NIP/Kode Guru (opsional), lalu klik "Kirim Pengajuan Verifikasi".',
      'Setelah Admin Sekolah menyetujui akun dan menetapkan kelas yang diampu, Dasbor Guru akan terbuka otomatis.',
    ],
  },
  {
    step: '02',
    title: 'Memilih Kelas, Minggu Pemantauan & Memantau Statistik Mingguan',
    summary:
      'Dasbor Guru menampilkan ringkasan progres pengisian orang tua dan guru secara real-time per minggu khusus untuk kelas Anda.',
    details: [
      'Jika Anda mengampu lebih dari satu kelas, klik tombol segmen "Kelas ..." di toolbar atas untuk berpindah antar kelas.',
      'Pilih periode minggu pemantauan (Minggu ke-1, Minggu ke-2, dan seterusnya) melalui pemilih minggu di toolbar atas.',
      'Pantau 4 kartu ringkasan mingguan: Total Siswa Kelas, Orang Tua Mengisi, Guru Menilai, dan Rata-Rata Ceklis Sekolah.',
    ],
  },
  {
    step: '03',
    title: 'Memilih Siswa & Mengisi Observasi Mingguan Sekolah (Bobot 0–4)',
    summary:
      'Nilai perilaku siswa selama pembelajaran CI maupun reguler di sekolah pada minggu terpilih melalui dropdown skor 0–4.',
    details: [
      'Pada tabel "Daftar Siswa & Orang Tua", gunakan kotak pencarian atau klik salah satu baris siswa untuk membuka lembar ceklis mingguan.',
      'Pada kolom "Guru (Lingkungan Sekolah)", pilih bobot 0–4 melalui dropdown untuk ke-15 indikator (Kasih, Integritas, Pelayanan yang Tulus).',
      'Di sampingnya, Anda dapat membandingkan langsung isian Orang Tua dari rumah secara real-time untuk minggu yang sama.',
    ],
  },
  {
    step: '04',
    title: 'Meninjau Refleksi Orang Tua & Menulis Umpan Balik Guru',
    summary:
      'Berikan apresiasi dan rencana pendampingan tindak lanjut kepada orang tua pada akhir minggu.',
    details: [
      'Gulir ke bagian Refleksi Mingguan di bawah tabel indikator untuk membaca jawaban 5 pertanyaan dari Orang Tua/Wali.',
      'Tuliskan tanggapan pada kolom "Umpan Balik / Tindak Lanjut Guru" lalu klik tombol simpan.',
    ],
  },
  {
    step: '05',
    title: 'Mengunduh Laporan Bulanan Kelas (PDF)',
    summary:
      'Rekap seluruh siswa sekelas selama satu bulan dapat dicetak atau diunduh dalam satu dokumen PDF resmi.',
    details: [
      'Klik tombol "Unduh Laporan Bulanan (PDF)" di pojok kanan atas Dasbor Guru.',
      'Pilih bulan laporan yang diinginkan untuk melihat rata-rata nilai Rumah dan Sekolah per pilar (Kasih, Integritas, Pelayanan yang Tulus) untuk seluruh siswa di kelas.',
      'Klik tombol cetak/simpan PDF untuk mengarsipkan atau membagikan laporan.',
    ],
  },
];

const PRINCIPAL_STEPS: GuideStep[] = [
  {
    step: '01',
    title: 'Masuk ke Console Kepala Sekolah',
    summary:
      'Kepala Sekolah memiliki akses pemantauan menyeluruh lintas kelas (1.1–6.2) secara real-time.',
    details: [
      'Buka halaman utama aplikasi dan klik "Masuk dengan Google" menggunakan email Kepala Sekolah yang telah terdaftar.',
      'Setelah masuk, Console Kepala Sekolah menampilkan ringkasan capaian karakter seluruh sekolah pada periode bulan dan tanggal aktif.',
    ],
  },
  {
    step: '02',
    title: 'Mengatur Periode Bulan & Tanggal Pemantauan',
    summary:
      'Filter bulan dan tanggal di bagian atas dasbor otomatis memperbarui seluruh angka capaian sekolah dan kelas.',
    details: [
      'Pilih "Bulan Laporan" untuk melihat akumulasi rata-rata pembiasaan siswa selama satu bulan berjalan.',
      'Pilih "Tanggal Harian" untuk memantau jumlah penilaian yang masuk pada tanggal tertentu.',
      'Empat kartu KPI utama menampilkan Total Siswa Aktif, Kelas Aktif, Penilaian Hari Ini, dan Rata-Rata Ketercapaian Sekolah.',
    ],
  },
  {
    step: '03',
    title: 'Mode "Rekap Per Kelas" & Unduh PDF Per Kelas',
    summary:
      'Evaluasi perbandingan ketercapaian antara nilai Kasih, Integritas, dan Pelayanan yang Tulus di setiap rombongan belajar.',
    details: [
      'Pastikan tombol tampilan berada pada mode "Rekap Per Kelas".',
      'Tinjau tabel rekap seluruh kelas (1.1 sampai 6.2) beserta nama guru kelas, rata-rata Rumah vs Sekolah, skor tiap nilai Kebopkrian, dan kategori pembiasaan.',
      'Klik baris kelas tertentu untuk melihat daftar seluruh siswa di kelas tersebut, atau klik tombol "Laporan PDF" untuk mengunduh rekap bulanan kelas.',
    ],
  },
  {
    step: '04',
    title: 'Mode "Rincian Per Anak" & Supervisi Refleksi',
    summary:
      'Telusuri perkembangan karakter setiap individu siswa secara mendetail lengkap dengan refleksi orang tua dan guru.',
    details: [
      'Beralih ke mode "Rincian Per Anak" melalui tombol di toolbar atas.',
      'Gunakan filter kelas atau kotak pencarian (nama siswa, orang tua, atau NIS) lalu pilih siswa yang ingin ditinjau.',
      'Pada lembar anak terpilih, Kepala Sekolah dapat melihat ceklis harian Rumah vs Sekolah, rekap mingguan, serta 5 catatan refleksi orang tua dan umpan balik guru.',
    ],
  },
];

const ROLE_META: Record<
  ManualRoleTab,
  {
    label: string;
    subtitle: string;
    accessBadge: string;
    summary: string;
    steps: GuideStep[];
    faqs: { q: string; a: string }[];
  }
> = {
  orangtua: {
    label: 'Orang Tua / Wali',
    subtitle: 'Panduan Pengisian Ceklis Mingguan di Rumah & Refleksi Mingguan',
    accessBadge: 'Aktivasi Mandiri Otomatis · Terbatas untuk Putra/Putri Sendiri',
    summary:
      'Orang Tua/Wali berperan mengamati dan mencatat pembiasaan nilai Kasih, Integritas, dan Pelayanan yang Tulus selama anak berada di rumah secara mingguan (Minggu ke-1, ke-2, dst.), sekaligus berkolaborasi dengan Guru Kelas melalui refleksi mingguan.',
    steps: PARENT_STEPS,
    faqs: [
      {
        q: 'Apakah akun Orang Tua harus menunggu persetujuan Admin?',
        a: 'Tidak. Khusus peran Orang Tua/Wali, akun langsung aktif (Terverifikasi) begitu Anda selesai memilih kelas dan nama putra/putri.',
      },
      {
        q: 'Bagaimana jika nama anak saya belum muncul di dropdown kelas?',
        a: 'Saat mendaftar, pilih opsi "-- Nama murid belum ada di daftar (ketik manual) --" lalu ketik nama lengkap anak Anda. Data akan otomatis terdaftar di kelas yang dipilih.',
      },
      {
        q: 'Apa perbedaan pilihan dropdown skor 0 sampai 4?',
        a: 'Skor 4 (Selalu dilakukan), 3 (Sering dilakukan), 2 (Kadang-kadang), 1 (Belum dilakukan), dan 0 (Tidak teramati) bila perilaku tersebut memang belum sempat teramati pada minggu tersebut.',
      },
      {
        q: 'Mengapa muncul pesan "Pop-up diblokir" saat login Google?',
        a: 'Izinkan pop-up pada browser untuk situs aplikasi ini, lalu klik kembali tombol "Masuk dengan Google".',
      },
    ],
  },
  guru: {
    label: 'Guru Kelas',
    subtitle: 'Panduan Observasi Mingguan Sekolah, Umpan Balik & Laporan Bulanan PDF',
    accessBadge: 'Memerlukan Verifikasi Admin · Akses Khusus Kelas yang Diampu',
    summary:
      'Guru Kelas mengamati perilaku siswa di lingkungan sekolah (kegiatan CI dan reguler), meninjau catatan orang tua secara real-time, memberikan umpan balik mingguan, dan menerbitkan laporan bulanan kelas.',
    steps: TEACHER_STEPS,
    faqs: [
      {
        q: 'Mengapa setelah mendaftar sebagai Guru saya belum bisa masuk ke dasbor?',
        a: 'Untuk menjaga kerahasiaan data siswa, akun Guru Kelas harus diverifikasi oleh Admin/Superadmin Sekolah terlebih dahulu untuk memastikan penugasan kelas sudah tepat.',
      },
      {
        q: 'Bagaimana jika saya mengampu lebih dari satu kelas?',
        a: 'Admin dapat mencentang lebih dari satu kelas pada profil Anda. Setelah aktif, pemilih segmen kelas akan muncul di bagian atas Dasbor Guru.',
      },
      {
        q: 'Apakah skor "Tidak teramati (0)" menurunkan nilai rata-rata siswa?',
        a: 'Indikator bernilai 0 (Tidak teramati) tetap dicatat sebagai 0 dari bobot maksimal indikator aktif atau menjadi penanda bahwa perilaku belum sempat teramati pada hari tersebut, sehingga disarankan diisi sesuai observasi nyata.',
      },
      {
        q: 'Bagaimana cara menyimpan Laporan Bulanan sebagai file PDF?',
        a: 'Klik "Unduh Laporan Bulanan (PDF)", pilih bulan, klik tombol cetak di dalam pratinjau laporan, lalu pilih tujuan "Save as PDF / Simpan sebagai PDF" pada dialog cetak browser.',
      },
    ],
  },
  kepala_sekolah: {
    label: 'Kepala Sekolah',
    subtitle: 'Panduan Supervisi Karakter Lintas Kelas & Evaluasi Bulanan Sekolah',
    accessBadge: 'Akses Penuh Pemantauan Seluruh Kelas (1.1–6.2) · Mode Baca & Evaluasi',
    summary:
      'Kepala Sekolah memantau ketercapaian pembiasaan nilai-nilai Kebopkrian seluruh rombongan belajar secara real-time, baik melalui rekapitulasi agregat per kelas maupun penelusuran detail per anak.',
    steps: PRINCIPAL_STEPS,
    faqs: [
      {
        q: 'Apakah Kepala Sekolah dapat melihat penilaian sebelum bulan berakhir?',
        a: 'Ya. Seluruh data penilaian harian Rumah dan Sekolah serta refleksi mingguan tersinkronisasi secara real-time begitu Orang Tua atau Guru menyimpannya.',
      },
      {
        q: 'Bagaimana cara melihat siswa yang belum dinilai atau memerlukan perhatian khusus?',
        a: 'Pada mode "Rekap Per Kelas", klik nama kelas untuk melihat daftar seluruh siswa beserta jumlah hari penilaian dan penanda temuan audit (jika ada).',
      },
      {
        q: 'Bisakah Kepala Sekolah mengunduh rekap PDF kelas tertentu?',
        a: 'Bisa. Di tabel Rekapitulasi Karakter Per Kelas atau di halaman detail kelas, klik tombol "Laporan PDF" untuk mencetak laporan bulanan kelas tersebut.',
      },
      {
        q: 'Siapa yang mengelola perubahan daftar indikator, akun pengguna, atau reset kelas?',
        a: 'Pengelolaan akun, verifikasi Guru, impor Excel siswa, dan pengaturan rubrik dilakukan oleh Admin / Superadmin Sekolah melalui Console Admin.',
      },
    ],
  },
};

export const ManualBook: React.FC<ManualBookProps> = ({
  defaultRole = 'orangtua',
  rubric,
  onBack,
}) => {
  const [activeRole, setActiveRole] = useState<ManualRoleTab>(defaultRole);

  const currentMeta = ROLE_META[activeRole];
  const indicators = rubric?.indicators?.length ? rubric.indicators : DEFAULT_INDICATORS;
  const reflectionPrompts = rubric?.reflectionPrompts?.length
    ? rubric.reflectionPrompts
    : DEFAULT_REFLECTION_PROMPTS;

  const groupedIndicators = [
    {
      title: '1. KASIH',
      subtitle: 'Menunjukkan kepedulian, penghargaan, dan kasih kepada sesama.',
      items: indicators.filter((i) => i.valueName === 'KASIH'),
    },
    {
      title: '2. INTEGRITAS',
      subtitle: 'Menunjukkan kejujuran, kedisiplinan, dan tanggung jawab.',
      items: indicators.filter((i) => i.valueName === 'INTEGRITAS'),
    },
    {
      title: '3. PELAYANAN YANG TULUS',
      subtitle: 'Menunjukkan kemauan melayani, membantu, dan berkontribusi secara positif.',
      items: indicators.filter((i) => i.valueName === 'PELAYANAN YANG TULUS'),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header & Role Selector */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#1B365D]">
              <BookOpen className="w-4 h-4" />
              <span>Manual Book Resmi Aplikasi · SD BOPKRI Gondolayu</span>
            </div>
            <h1 className="text-xl lg:text-2xl font-bold text-slate-900">
              Buku Panduan Pemantauan Nilai-Nilai Kebopkrian
            </h1>
            <p className="text-sm text-slate-600 max-w-3xl leading-relaxed">
              Panduan langkah demi langkah untuk <strong className="text-slate-900">Orang Tua / Wali</strong>,{' '}
              <strong className="text-slate-900">Guru Kelas</strong>, dan{' '}
              <strong className="text-slate-900">Kepala Sekolah</strong> dalam menggunakan platform kolaborasi karakter siswa secara efektif.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0 no-print">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Kembali ke Aplikasi
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1B365D] rounded-lg hover:bg-[#142847] transition-colors whitespace-nowrap shadow-sm"
            >
              <Printer className="w-3.5 h-3.5" />
              Cetak / Simpan PDF
            </button>
          </div>
        </div>

        {/* Role Switcher Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-lg no-print">
          {(
            [
              { id: 'orangtua', label: 'Panduan Orang Tua / Wali', icon: UserCheck },
              { id: 'guru', label: 'Panduan Guru Kelas', icon: GraduationCap },
              { id: 'kepala_sekolah', label: 'Panduan Kepala Sekolah', icon: ShieldCheck },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeRole === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveRole(tab.id)}
                className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white text-[#1B365D] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Role Summary Banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Panduan Pengguna: {currentMeta.label}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">{currentMeta.subtitle}</p>
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-[#1B365D] w-fit">
            <Lock className="w-3.5 h-3.5 shrink-0" />
            <span>{currentMeta.accessBadge}</span>
          </div>
        </div>
        <p className="text-sm text-slate-700 leading-relaxed">{currentMeta.summary}</p>
      </div>

      {/* Step-by-Step Workflow */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
          <ClipboardCheck className="w-5 h-5 text-[#1B365D]" />
          <h3 className="text-base font-bold text-slate-900">
            Alur Langkah Penggunaan ({currentMeta.label})
          </h3>
        </div>

        <div className="space-y-4">
          {currentMeta.steps.map((item) => (
            <div
              key={item.step}
              className="border border-slate-200 rounded-xl p-5 bg-slate-50/40 space-y-3"
            >
              <div className="flex items-start gap-3.5">
                <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#1B365D] text-white font-mono text-xs font-bold shrink-0">
                  {item.step}
                </span>
                <div>
                  <h4 className="text-sm font-bold text-slate-900">{item.title}</h4>
                  <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{item.summary}</p>
                </div>
              </div>
              <ul className="space-y-1.5 pl-11 text-xs text-slate-700 leading-relaxed list-disc">
                {item.details.map((line, idx) => (
                  <li key={idx}>{line}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      {/* Scoring Scale Reference & Quick Features */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
            <CheckCircle2 className="w-5 h-5 text-[#1B365D]" />
            <h3 className="text-base font-bold text-slate-900">
              Referensi Skala Pembobotan Dropdown (0–4)
            </h3>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Baik Orang Tua maupun Guru menggunakan dropdown bobot nilai yang sama pada 15 indikator perilaku berikut:
          </p>
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-2.5 px-3 w-20 text-center">Bobot</th>
                  <th className="py-2.5 px-3 w-44">Pilihan Dropdown</th>
                  <th className="py-2.5 px-3">Keterangan Pengamatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {CHECKLIST_OPTIONS.map((opt) => {
                  const descMap: Record<number, string> = {
                    4: 'Perilaku sudah menjadi kebiasaan konsisten anak tanpa perlu diingatkan.',
                    3: 'Perilaku sering tampak dalam keseharian, sesekali masih perlu penguatan.',
                    2: 'Perilaku mulai muncul namun belum konsisten dilakukan.',
                    1: 'Perilaku belum tampak atau anak masih menolak / membutuhkan bimbingan intensif.',
                    0: 'Perilaku tidak sempat teramati pada tanggal pengamatan tersebut.',
                  };
                  return (
                    <tr key={opt.value}>
                      <td className="py-2.5 px-3 text-center font-mono font-bold text-[#1B365D]">
                        {opt.weight}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-900">{opt.label}</td>
                      <td className="py-2.5 px-3 text-slate-600">{descMap[opt.weight]}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
            <MessageSquareText className="w-5 h-5 text-[#1B365D]" />
            <h3 className="text-base font-bold text-slate-900">
              5 Pertanyaan Refleksi Mingguan
            </h3>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Diisi oleh Orang Tua/Wali setiap minggu dan ditanggapi oleh Guru Kelas pada kolom umpan balik:
          </p>
          <ol className="space-y-2.5 text-xs text-slate-700 leading-relaxed">
            {reflectionPrompts.map((prompt, i) => (
              <li
                key={i}
                className="p-2.5 rounded-lg bg-slate-50 border border-slate-200"
              >
                {prompt}
              </li>
            ))}
          </ol>
        </div>
      </div>

      {/* 15 Behavioral Indicators Reference */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-[#1B365D]" />
            <h3 className="text-base font-bold text-slate-900">
              Daftar Lengkap 15 Indikator Perilaku Kebopkrian
            </h3>
          </div>
          <span className="text-xs text-slate-500">
            5 Kasih · 5 Integritas · 5 Pelayanan yang Tulus
          </span>
        </div>

        <div className="space-y-5">
          {groupedIndicators.map((group) => (
            <div key={group.title} className="space-y-2">
              <div>
                <h4 className="text-sm font-bold text-[#1B365D]">{group.title}</h4>
                <p className="text-xs text-slate-500">{group.subtitle}</p>
              </div>
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <th className="py-2 px-3 w-10 text-center">No</th>
                      <th className="py-2 px-3 w-52">Indikator</th>
                      <th className="py-2 px-3">Perilaku Diamati di Sekolah</th>
                      <th className="py-2 px-3">Perilaku Diamati di Rumah</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {group.items.map((ind) => (
                      <tr key={ind.id}>
                        <td className="py-2.5 px-3 text-center font-mono text-slate-500">
                          {ind.order}
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-slate-900">
                          {ind.description.split(':')[0]}
                        </td>
                        <td className="py-2.5 px-3 text-slate-700 leading-relaxed">
                          {ind.schoolContext}
                        </td>
                        <td className="py-2.5 px-3 text-slate-700 leading-relaxed">
                          {ind.homeContext}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Role-Specific FAQs */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
          <HelpCircle className="w-5 h-5 text-[#1B365D]" />
          <h3 className="text-base font-bold text-slate-900">
            Pertanyaan Umum & Pemecahan Masalah ({currentMeta.label})
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {currentMeta.faqs.map((faq, idx) => (
            <div
              key={idx}
              className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-1.5"
            >
              <p className="text-xs font-bold text-slate-900">{faq.q}</p>
              <p className="text-xs text-slate-600 leading-relaxed">{faq.a}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Footer Note */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500">
        <div className="flex items-center gap-2">
          <Calendar className="w-4 h-4 text-[#1B365D]" />
          <span>Pemantauan harian tersinkronisasi otomatis secara real-time antara Rumah dan Sekolah.</span>
        </div>
        <div className="flex items-center gap-2">
          <FileText className="w-4 h-4 text-[#1B365D] shrink-0" />
          <span>SD BOPKRI Gondolayu · {SCHOOL_CONTACT_LINE}</span>
        </div>
      </div>
    </div>
  );
};
