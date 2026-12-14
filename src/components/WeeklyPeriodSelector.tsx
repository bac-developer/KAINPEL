import React, { useMemo } from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import { getIsoWeeksInYear, getWeekDateRange } from '../constants/rubricDefaults';

interface WeeklyPeriodSelectorProps {
  year: number;
  selectedWeek: number;
  onChangeWeek: (week: number) => void;
}

export const WeeklyPeriodSelector: React.FC<WeeklyPeriodSelectorProps> = ({
  year,
  selectedWeek,
  onChangeWeek,
}) => {
  const totalWeeks = getIsoWeeksInYear(year);

  const weekOptions = useMemo(() => {
    return Array.from({ length: totalWeeks }, (_, idx) => {
      const w = idx + 1;
      return getWeekDateRange(year, w);
    });
  }, [year, totalWeeks]);

  return (
    <div className="inline-flex items-center gap-1 border border-slate-300 rounded-lg p-1 bg-white">
      <button
        type="button"
        onClick={() => onChangeWeek(Math.max(1, selectedWeek - 1))}
        disabled={selectedWeek <= 1}
        aria-label="Minggu sebelumnya"
        title="Minggu sebelumnya"
        className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors disabled:opacity-35 disabled:pointer-events-none"
      >
        <ChevronLeft className="w-4 h-4" />
      </button>

      <div className="flex items-center gap-1.5 px-1">
        <Calendar className="w-4 h-4 text-[#1B365D] shrink-0" />
        <select
          aria-label="Pilih Minggu Pemantauan"
          value={selectedWeek}
          onChange={(e) => onChangeWeek(Number(e.target.value))}
          className="text-xs sm:text-sm font-semibold text-slate-800 bg-transparent pr-1 py-1 focus:outline-none tabular-nums cursor-pointer"
        >
          {weekOptions.map((opt) => (
            <option key={opt.weekNumber} value={opt.weekNumber}>
              Minggu ke-{opt.weekNumber} ({opt.labelRange})
            </option>
          ))}
        </select>
      </div>

      <button
        type="button"
        onClick={() => onChangeWeek(Math.min(totalWeeks, selectedWeek + 1))}
        disabled={selectedWeek >= totalWeeks}
        aria-label="Minggu berikutnya"
        title="Minggu berikutnya"
        className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors disabled:opacity-35 disabled:pointer-events-none"
      >
        <ChevronRight className="w-4 h-4" />
      </button>
    </div>
  );
};
