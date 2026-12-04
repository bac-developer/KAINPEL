import React, { useMemo, useState } from 'react';
import { FileText, Printer, X } from 'lucide-react';
import { computePeriodChecklistSummary } from '../constants/rubricDefaults';
import { DailyAssessment, RubricConfig, Student, UserProfile } from '../types';

interface MonthlyClassReportProps {
  profile: UserProfile;
  classId: string;
  teacherName?: string;
  students: Student[];
  assessments: DailyAssessment[];
  rubric: RubricConfig;
  onClose: () => void;
}

export const MonthlyClassReport: React.FC<MonthlyClassReportProps> = ({
  profile,
  classId,
  teacherName,
  students,
  assessments,
  rubric,
  onClose,
}) => {
  const currentYearMonth = new Date().toISOString().slice(0, 7); // e.g. "2026-11"
  const [yearMonth, setYearMonth] = useState<string>(currentYearMonth);

  const classStudents = useMemo(() => {
    return students
      .filter((s) => s.classId === classId)
      .sort((a, b) => a.studentName.localeCompare(b.studentName));
  }, [students, classId]);

  const monthlyData = useMemo(() => {
    return classStudents.map((student) => {
      // Filter assessments for this student in this year-month
      const studentAssessments = assessments.filter(
        (a) => a.studentId === student.id && a.date.startsWith(yearMonth)
      );

      const summary = computePeriodChecklistSummary(
        rubric.indicators,
        studentAssessments,
        'teacher',
        rubric.categories
      );

      return {
        student,
        daysCount: summary.assessedDays,
        summary,
      };
    });
  }, [classStudents, assessments, yearMonth, rubric]);

  const handlePrint = () => {
    window.print();
  };

  const [year, month] = yearMonth.split('-');
  const monthNamesId = [
    '',
    'Januari',
    'Februari',
    'Maret',
    'April',
    'Mei',
    'Juni',
    'Juli',
    'Agustus',
    'September',
    'Oktober',
    'November',
    'Desember',
  ];
  const monthLabel = `${monthNamesId[Number(month)] || month} ${year}`;

  return (
    <div className="print-modal-root fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-5xl w-full p-6 lg:p-8 space-y-6 max-h-[92vh] flex flex-col shadow-2xl">
        {/* Modal Toolbar (No-Print) */}
        <div className="flex items-center justify-between border-b border-slate-200 pb-4 no-print shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-[#1B365D]/10 text-[#1B365D] rounded-xl">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Laporan Penilaian Bulanan Kelas {classId}
              </h2>
              <p className="text-xs text-slate-500">
                Rekapitulasi penerapan nilai Kebopkrian seluruh siswa oleh guru kelas.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <label className="text-xs font-medium text-slate-600">Pilih Bulan:</label>
              <input
                type="month"
                value={yearMonth}
                onChange={(e) => setYearMonth(e.target.value)}
                className="px-3 py-1.5 text-xs font-mono border border-slate-300 rounded-lg bg-white"
              />
            </div>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1B365D] rounded-xl hover:bg-[#142847] transition-colors shadow-sm"
            >
              <Printer className="w-4 h-4" />
              Cetak / Unduh PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-500 hover:text-slate-800 rounded-xl hover:bg-slate-100 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Report Document Container */}
        <div className="flex-1 overflow-y-auto bg-slate-100 p-6 rounded-xl border border-slate-200 print:p-0 print:bg-white print:border-none">
          <div className="bg-white max-w-4xl mx-auto p-8 rounded-xl shadow-sm border border-slate-200 print:shadow-none print:border-none print:p-0 space-y-6">
            {/* School Header */}
            <div className="text-center border-b-2 border-slate-900 pb-5 space-y-1">
              <p className="text-xs font-bold tracking-widest text-slate-600 uppercase">
                YAYASAN PERGURUAN TINGGI KRISTEN GADJAH MADA
              </p>
              <h1 className="text-2xl font-bold tracking-tight text-[#1B365D]">
                SD BOPKRI GONDOLAYU YOGYAKARTA
              </h1>
              <p className="text-xs text-slate-600">
                Jl. Cik Di Tiro No. 1, Terban, Gondokusuman, Yogyakarta · Telp. (0274) 512345
              </p>
              <div className="pt-3">
                <h2 className="text-base font-bold uppercase tracking-wide text-slate-900">
                  REKAPITULASI LAPORAN PENILAIAN BULANAN NILAI-NILAI KEBOPKRIAN
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Periode Bulan: <span className="font-semibold text-slate-900">{monthLabel}</span> · Kelas:{' '}
                  <span className="font-semibold text-slate-900">{classId}</span>
                </p>
              </div>
            </div>

            {/* Teacher Info */}
            <div className="grid grid-cols-2 text-xs text-slate-700 bg-slate-50 p-4 rounded-lg border border-slate-200 print:bg-slate-50">
              <div>
                <span className="font-semibold text-slate-900">Wali / Guru Kelas:</span>{' '}
                {teacherName || (profile.role === 'guru' ? profile.fullName : `Guru Kelas ${classId}`)}
              </div>
              <div className="text-right">
                <span className="font-semibold text-slate-900">Jumlah Siswa:</span> {classStudents.length} Anak
              </div>
            </div>

            {/* Monthly Summary Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#1B365D] text-white font-semibold">
                    <th className="py-2.5 px-3 w-10 text-center border border-[#1B365D]">No.</th>
                    <th className="py-2.5 px-3 border border-[#1B365D]">Nama Siswa</th>
                    <th className="py-2.5 px-3 w-24 text-center border border-[#1B365D]">Hari Dinilai</th>
                    <th className="py-2.5 px-3 w-20 text-center border border-[#1B365D]">Kasih</th>
                    <th className="py-2.5 px-3 w-20 text-center border border-[#1B365D]">Integritas</th>
                    <th className="py-2.5 px-3 w-24 text-center border border-[#1B365D]">Pelayanan</th>
                    <th className="py-2.5 px-3 w-24 text-center border border-[#1B365D]">Skor Bobot</th>
                    <th className="py-2.5 px-3 w-20 text-center border border-[#1B365D]">Total (%)</th>
                    <th className="py-2.5 px-3 w-36 text-center border border-[#1B365D]">Kategori</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-slate-800">
                  {monthlyData.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-6 text-center text-slate-500 border border-slate-200">
                        Belum ada data siswa di Kelas {classId}.
                      </td>
                    </tr>
                  ) : (
                    monthlyData.map((item, idx) => {
                      const kasihItem = item.summary.byValue.find((v) => v.valueName === 'KASIH');
                      const integItem = item.summary.byValue.find((v) => v.valueName === 'INTEGRITAS');
                      const pelItem = item.summary.byValue.find((v) => v.valueName === 'PELAYANAN YANG TULUS');

                      return (
                        <tr key={item.student.id} className="hover:bg-slate-50">
                          <td className="py-2 px-3 text-center font-mono border border-slate-200">{idx + 1}</td>
                          <td className="py-2 px-3 font-semibold text-slate-900 border border-slate-200">
                            {item.student.studentName}
                          </td>
                          <td className="py-2 px-3 text-center font-mono border border-slate-200 tabular-nums">
                            {item.daysCount} hari
                          </td>
                          <td className="py-2 px-3 text-center font-mono border border-slate-200 tabular-nums">
                            {kasihItem ? `${kasihItem.pct}%` : '0%'}
                          </td>
                          <td className="py-2 px-3 text-center font-mono border border-slate-200 tabular-nums">
                            {integItem ? `${integItem.pct}%` : '0%'}
                          </td>
                          <td className="py-2 px-3 text-center font-mono border border-slate-200 tabular-nums">
                            {pelItem ? `${pelItem.pct}%` : '0%'}
                          </td>
                          <td className="py-2 px-3 text-center font-mono border border-slate-200 tabular-nums">
                            {item.summary.score}/{item.summary.maxScore}
                          </td>
                          <td className="py-2 px-3 text-center font-mono font-bold text-[#1B365D] border border-slate-200 tabular-nums">
                            {item.summary.percentage}%
                          </td>
                          <td className="py-2 px-3 text-center font-medium border border-slate-200">
                            {item.daysCount > 0 ? item.summary.category.label : 'Belum ada data'}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Explanatory Notes & Signatures */}
            <div className="pt-6 space-y-8 text-xs">
              <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 space-y-1.5">
                <p className="font-semibold text-slate-900">Keterangan Pembobotan & Kategori Perkembangan:</p>
                <p className="text-slate-600">
                  Pembobotan Indikator: Selalu dilakukan = 4 · Sering dilakukan = 3 · Kadang-kadang = 2 · Belum dilakukan = 1 · Tidak teramati = 0. Persentase = (Total Skor Bobot ÷ Skor Maksimal) × 100%.
                </p>
                <p className="text-slate-600">
                  86–100%: Sangat berkembang · 71–85%: Berkembang sesuai harapan · 56–70%: Mulai berkembang · 0–55%: Perlu pendampingan dan pembiasaan. Hasil laporan ini digunakan sebagai bahan refleksi dan pendampingan karakter siswa.
                </p>
              </div>

              <div className="grid grid-cols-2 pt-4">
                <div className="text-center space-y-16">
                  <p className="text-slate-700">Orang Tua / Wali Kelas,</p>
                  <p className="font-semibold text-slate-900">( .................................................... )</p>
                </div>
                <div className="text-center space-y-16">
                  <p className="text-slate-700">
                    Yogyakarta, {new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}
                    <br />
                    {profile.role === 'kepala_sekolah' ? 'Kepala Sekolah,' : `Guru Kelas ${classId},`}
                  </p>
                  <p className="font-semibold text-slate-900">({profile.fullName})</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
