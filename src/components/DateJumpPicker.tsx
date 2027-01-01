import { useEffect, useMemo, useRef, useState } from 'react';
import {
  addDays,
  addMonths,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns';
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { CalendarMode, Surgery } from '../types/clinic';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

interface DateJumpPickerProps {
  currentDate: Date;
  label: string;
  entries: Surgery[];
  onSelectDate: (date: Date) => void;
  onSelectMonthMode: (date: Date) => void;
  mode: CalendarMode;
}

export function DateJumpPicker({
  currentDate,
  label,
  entries,
  onSelectDate,
  onSelectMonthMode,
  mode,
}: DateJumpPickerProps) {
  const [open, setOpen] = useState(false);
  const [viewMonth, setViewMonth] = useState<Date>(startOfMonth(currentDate));
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setViewMonth(startOfMonth(currentDate));
  }, [open, currentDate]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const busyCountByDate = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of entries) {
      if (s.status === 'Cancelled') continue;
      map.set(s.surgeryDate, (map.get(s.surgeryDate) || 0) + 1);
    }
    return map;
  }, [entries]);

  const years = useMemo(() => {
    const baseYear = new Date().getFullYear();
    const minY = Math.min(baseYear - 5, currentDate.getFullYear() - 2);
    const maxY = Math.max(baseYear + 5, currentDate.getFullYear() + 2);
    const list: number[] = [];
    for (let y = minY; y <= maxY; y++) list.push(y);
    return list;
  }, [currentDate]);

  const gridDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(viewMonth), { weekStartsOn: 0 });
    const end = endOfWeek(endOfMonth(viewMonth), { weekStartsOn: 0 });
    const list: Date[] = [];
    for (let d = start; d <= end; d = addDays(d, 1)) {
      list.push(d);
    }
    return list;
  }, [viewMonth]);

  const handleMonthChange = (monthIdx: number) => {
    setViewMonth(new Date(viewMonth.getFullYear(), monthIdx, 1));
  };

  const handleYearChange = (year: number) => {
    setViewMonth(new Date(year, viewMonth.getMonth(), 1));
  };

  const handlePickDay = (day: Date) => {
    onSelectDate(day);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative min-w-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full transition-colors min-w-0 max-w-full ${
          open
            ? 'bg-[#E3EEFB] text-[#0B358A]'
            : 'hover:bg-[#EEF4FC] text-[#10244D]'
        }`}
        aria-expanded={open}
        aria-haspopup="dialog"
        title="Jump to any date, month, or year"
      >
        <CalendarDays className="w-3.5 h-3.5 text-[#0B358A] shrink-0" />
        <span className="font-display text-xs sm:text-sm font-bold truncate whitespace-nowrap">
          {label}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[#4C6288] shrink-0 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/25 sm:hidden"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-label="Jump to date"
            className="fixed inset-x-3 top-20 z-50 sm:inset-x-auto sm:top-full sm:left-0 sm:absolute sm:mt-2 sm:w-[304px] bg-white border border-[#DCE7F6] rounded-2xl shadow-[0_14px_38px_rgba(11,53,138,0.16)] p-3.5 space-y-3"
          >
            {/* Header with Month & Year dropdowns */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setViewMonth((m) => subMonths(m, 1))}
                className="p-1.5 rounded-full border border-[#DCE7F6] text-[#3B5580] hover:text-[#0B358A] hover:bg-[#EEF4FC] shrink-0 transition-colors"
                aria-label="Previous month"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>

              <select
                value={viewMonth.getMonth()}
                onChange={(e) => handleMonthChange(Number(e.target.value))}
                aria-label="Select month"
                className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-semibold text-[#0B358A] bg-[#F2F7FD] border border-[#DCE7F6] rounded-full focus:outline-none focus:border-[#0B358A]"
              >
                {MONTH_NAMES.map((name, idx) => (
                  <option key={name} value={idx}>
                    {name}
                  </option>
                ))}
              </select>

              <select
                value={viewMonth.getFullYear()}
                onChange={(e) => handleYearChange(Number(e.target.value))}
                aria-label="Select year"
                className="w-[74px] shrink-0 px-2 py-1.5 text-xs font-mono font-semibold text-[#0B358A] bg-[#F2F7FD] border border-[#DCE7F6] rounded-full focus:outline-none focus:border-[#0B358A]"
              >
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setViewMonth((m) => addMonths(m, 1))}
                className="p-1.5 rounded-full border border-[#DCE7F6] text-[#3B5580] hover:text-[#0B358A] hover:bg-[#EEF4FC] shrink-0 transition-colors"
                aria-label="Next month"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setOpen(false)}
                className="sm:hidden p-1.5 text-[#5F769C] hover:text-[#10244D] shrink-0"
                aria-label="Close date picker"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Weekday labels */}
            <div className="grid grid-cols-7 text-center text-[10px] font-semibold text-[#5F769C]">
              {WEEKDAYS.map((w) => (
                <div key={w} className="py-1">
                  {w}
                </div>
              ))}
            </div>

            {/* Day grid */}
            <div className="grid grid-cols-7 gap-0.5">
              {gridDays.map((day) => {
                const dateStr = format(day, 'yyyy-MM-dd');
                const inMonth = isSameMonth(day, viewMonth);
                const selected = isSameDay(day, currentDate);
                const today = isToday(day);
                const count = busyCountByDate.get(dateStr) || 0;

                return (
                  <button
                    key={dateStr}
                    type="button"
                    onClick={() => handlePickDay(day)}
                    className={`relative h-9 rounded-xl text-xs font-mono tabular-nums flex flex-col items-center justify-center transition-colors ${
                      selected
                        ? 'bg-[#0B358A] text-white font-bold shadow-[0_3px_10px_rgba(11,53,138,0.28)]'
                        : today
                        ? 'bg-[#E3EEFB] text-[#0B358A] font-bold border border-[#BBD4F3]'
                        : inMonth
                        ? 'text-[#10244D] hover:bg-[#EEF4FC] font-medium'
                        : 'text-[#9FB2CE] hover:bg-[#F4F8FE]'
                    }`}
                  >
                    <span className="leading-none">{format(day, 'd')}</span>
                    {count > 0 && (
                      <span
                        className={`mt-0.5 w-1 h-1 rounded-full ${
                          selected ? 'bg-white' : 'bg-[#0B358A]'
                        }`}
                        title={`${count} appointment${count === 1 ? '' : 's'}`}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Quick jump footer */}
            <div className="pt-2 border-t border-[#E6EFFA] flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  const now = new Date();
                  onSelectDate(now);
                  setOpen(false);
                }}
                className="px-3 py-1.5 text-xs font-semibold text-[#0B358A] hover:bg-[#EEF4FC] rounded-full transition-colors"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => {
                  onSelectMonthMode(viewMonth);
                  setOpen(false);
                }}
                className="px-3.5 py-1.5 text-xs font-semibold text-[#0B358A] bg-[#E3EEFB] hover:bg-[#D4E4F8] rounded-full transition-colors"
              >
                {mode === 'month' ? 'Show Selected Month' : 'View Full Month'}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
