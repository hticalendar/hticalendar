import { useEffect, useMemo, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { BarChart3, Calendar, CalendarRange, TrendingUp, X } from 'lucide-react';
import { SURGEON_COLORS, type Surgeon, type Surgery } from '../types/clinic';
import { formatProcedureDisplay, formatProcedureShort } from '../lib/validation';

interface DoctorStatsModalProps {
  open: boolean;
  initialDoctor?: string;
  initialDate: Date;
  entries: Surgery[];
  surgeons: Surgeon[];
  visitorMode: boolean;
  onClose: () => void;
  onJumpToCalendar: (date: Date, doctorName: string) => void;
  onOpenSurgery?: (surgery: Surgery) => void;
}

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

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const DOCTOR_ORDER = [
  'dr. m humayun mohmand',
  'dr. shahrukh mohmand',
  'dr. zehra aslam',
];

function entryInvolvesDoctor(entry: Surgery, doctorLower: string): boolean {
  if (!doctorLower) return true;
  if (entry.surgeonName.trim().toLowerCase() === doctorLower) return true;
  return Boolean(
    entry.doctorProcedures?.some((dp) => dp.surgeonName.trim().toLowerCase() === doctorLower)
  );
}

function getProceduresForDoctor(entry: Surgery, doctorLower: string): string[] {
  const split = (entry.doctorProcedures || []).filter(
    (dp) => dp.surgeonName.trim() && dp.procedure.trim()
  );
  if (doctorLower && split.length > 0) {
    const matched = split
      .filter((dp) => dp.surgeonName.trim().toLowerCase() === doctorLower)
      .map((dp) => dp.procedure.trim());
    if (matched.length > 0) return matched;
  }
  return [formatProcedureShort(entry.procedureType, entry.procedureOther)];
}

function formatSafeDate(dateStr: string): string {
  try {
    return format(parseISO(dateStr), 'MMM d, yyyy');
  } catch {
    return dateStr;
  }
}

export function DoctorStatsModal({
  open,
  initialDoctor = '',
  initialDate,
  entries,
  surgeons,
  visitorMode,
  onClose,
  onJumpToCalendar,
  onOpenSurgery,
}: DoctorStatsModalProps) {
  const [selectedDoctor, setSelectedDoctor] = useState(initialDoctor);
  const [selectedYear, setSelectedYear] = useState(() => initialDate.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number>(() => initialDate.getMonth()); // 0-11, or -1 for full year

  useEffect(() => {
    if (!open) return;
    setSelectedDoctor(initialDoctor);
    setSelectedYear(initialDate.getFullYear());
    setSelectedMonth(initialDate.getMonth());
  }, [open, initialDoctor, initialDate]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const doctorOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of surgeons) {
      if (s.active && s.name.trim()) {
        map.set(s.name.trim().toLowerCase(), s.name.trim());
      }
    }
    for (const e of entries) {
      if (e.surgeonName.trim()) {
        const key = e.surgeonName.trim().toLowerCase();
        if (!map.has(key)) map.set(key, e.surgeonName.trim());
      }
      for (const dp of e.doctorProcedures || []) {
        if (dp.surgeonName.trim()) {
          const key = dp.surgeonName.trim().toLowerCase();
          if (!map.has(key)) map.set(key, dp.surgeonName.trim());
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => {
      const ai = DOCTOR_ORDER.indexOf(a.toLowerCase());
      const bi = DOCTOR_ORDER.indexOf(b.toLowerCase());
      if (ai !== -1 && bi !== -1) return ai - bi;
      if (ai !== -1) return -1;
      if (bi !== -1) return 1;
      return a.localeCompare(b);
    });
  }, [surgeons, entries]);

  const yearOptions = useMemo(() => {
    const years = new Set<number>([new Date().getFullYear(), initialDate.getFullYear()]);
    for (const e of entries) {
      const y = Number(e.surgeryDate.slice(0, 4));
      if (y >= 2000 && y <= 2100) years.add(y);
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [entries, initialDate]);

  const stats = useMemo(() => {
    const doctorLower = selectedDoctor.trim().toLowerCase();
    const todayStr = format(new Date(), 'yyyy-MM-dd');
    const yearPrefix = `${selectedYear}-`;
    const monthPrefix =
      selectedMonth >= 0 ? `${selectedYear}-${String(selectedMonth + 1).padStart(2, '0')}-` : '';

    const activeForDoctor = entries.filter(
      (e) => e.status !== 'Cancelled' && entryInvolvesDoctor(e, doctorLower)
    );
    const cancelledForDoctor = entries.filter(
      (e) => e.status === 'Cancelled' && entryInvolvesDoctor(e, doctorLower)
    );

    const sortedDates = activeForDoctor.map((e) => e.surgeryDate).filter(Boolean).sort();
    const firstDate = sortedDates[0] || '';
    const lastDate = sortedDates[sortedDates.length - 1] || '';

    const yearEntries = activeForDoctor.filter((e) => e.surgeryDate.startsWith(yearPrefix));
    const monthlyCounts = Array(12).fill(0) as number[];
    for (const e of yearEntries) {
      const m = Number(e.surgeryDate.slice(5, 7)) - 1;
      if (m >= 0 && m < 12) monthlyCounts[m] += 1;
    }

    const periodEntries =
      selectedMonth >= 0
        ? yearEntries.filter((e) => e.surgeryDate.startsWith(monthPrefix))
        : yearEntries;
    const periodCancelled =
      selectedMonth >= 0
        ? cancelledForDoctor.filter((e) => e.surgeryDate.startsWith(monthPrefix)).length
        : cancelledForDoctor.filter((e) => e.surgeryDate.startsWith(yearPrefix)).length;

    let completedCount = 0;
    let upcomingCount = 0;
    const procMap = new Map<string, number>();

    for (const e of periodEntries) {
      if (e.status === 'Completed' || e.surgeryDate < todayStr) {
        completedCount += 1;
      } else {
        upcomingCount += 1;
      }
      for (const proc of getProceduresForDoctor(e, doctorLower)) {
        procMap.set(proc, (procMap.get(proc) || 0) + 1);
      }
    }

    const topProcedures = Array.from(procMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);

    const maxMonthCount = Math.max(1, ...monthlyCounts);
    const periodList = [...periodEntries].sort((a, b) =>
      b.surgeryDate === a.surgeryDate
        ? a.startTime.localeCompare(b.startTime)
        : b.surgeryDate.localeCompare(a.surgeryDate)
    );

    const activeMonthsInYear = monthlyCounts.filter((c) => c > 0).length;
    const avgPerActiveMonth =
      activeMonthsInYear > 0 ? (yearEntries.length / activeMonthsInYear).toFixed(1) : '0';

    return {
      allTimeTotal: activeForDoctor.length,
      firstDate,
      lastDate,
      yearTotal: yearEntries.length,
      periodTotal: periodEntries.length,
      periodCancelled,
      completedCount,
      upcomingCount,
      monthlyCounts,
      maxMonthCount,
      avgPerActiveMonth,
      topProcedures,
      periodList,
    };
  }, [entries, selectedDoctor, selectedYear, selectedMonth]);

  if (!open) return null;

  const matchedSurgeon = surgeons.find(
    (s) => s.name.trim().toLowerCase() === selectedDoctor.trim().toLowerCase()
  );
  const doctorPalette = SURGEON_COLORS[matchedSurgeon?.colorKey || 'indigo'];
  const periodTitle =
    selectedMonth >= 0 ? `${MONTH_NAMES[selectedMonth]} ${selectedYear}` : `Full Year ${selectedYear}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#071A40]/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Doctor Surgery Report"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] bg-white rounded-3xl border border-[#C9DAF0] shadow-[0_24px_60px_rgba(7,26,64,0.28)] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 bg-gradient-to-r from-[#0A2F7C] via-[#1242A3] to-[#0A2F7C] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-extrabold leading-tight truncate">
                Doctor Surgery Report
              </h2>
              <p className="text-[11px] sm:text-xs text-white/80 truncate">
                Monthly, yearly &amp; all-time surgery history
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors shrink-0"
            aria-label="Close report"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 bg-[#F4F8FE]">
          {/* Controls: Doctor + Year + Month */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-white border border-[#C9DAF0] rounded-2xl p-3 shadow-xs">
            <label className="block space-y-1">
              <span className="text-[10.5px] font-bold uppercase tracking-wide text-[#3C5682]">
                Doctor
              </span>
              <select
                value={selectedDoctor}
                onChange={(e) => setSelectedDoctor(e.target.value)}
                className="w-full px-3 py-2 text-xs font-bold text-[#0C2046] bg-[#F4F8FE] border border-[#BFD6F4] rounded-xl focus:outline-none focus:border-[#0A2F7C]"
              >
                <option value="">All Doctors</option>
                {doctorOptions.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-[10.5px] font-bold uppercase tracking-wide text-[#3C5682]">
                Year
              </span>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs font-bold text-[#0C2046] bg-[#F4F8FE] border border-[#BFD6F4] rounded-xl focus:outline-none focus:border-[#0A2F7C]"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-[10.5px] font-bold uppercase tracking-wide text-[#3C5682]">
                Month
              </span>
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs font-bold text-[#0C2046] bg-[#F4F8FE] border border-[#BFD6F4] rounded-xl focus:outline-none focus:border-[#0A2F7C]"
              >
                <option value={-1}>Full Year ({selectedYear})</option>
                {MONTH_NAMES.map((m, idx) => (
                  <option key={m} value={idx}>
                    {m}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Active Doctor Summary Banner */}
          <div className="bg-white border border-[#C9DAF0] rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className={`w-3.5 h-3.5 rounded-full shrink-0 ${
                  selectedDoctor ? doctorPalette.swatch : 'bg-[#0A2F7C]'
                }`}
              />
              <div className="min-w-0">
                <div className="text-sm font-extrabold text-[#0C2046] truncate">
                  {selectedDoctor || 'All Clinic Doctors'}
                </div>
                <div className="text-[11px] font-medium text-[#3C5682] flex items-center gap-1.5 mt-0.5">
                  <CalendarRange className="w-3.5 h-3.5 text-[#0A2F7C] shrink-0" />
                  {stats.firstDate ? (
                    <span>
                      Since <strong className="text-[#0C2046]">{formatSafeDate(stats.firstDate)}</strong>
                      {stats.lastDate && stats.lastDate !== stats.firstDate && (
                        <>
                          {' '}
                          · Latest{' '}
                          <strong className="text-[#0C2046]">{formatSafeDate(stats.lastDate)}</strong>
                        </>
                      )}
                    </span>
                  ) : (
                    <span>No surgeries recorded yet</span>
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                const targetMonth = selectedMonth >= 0 ? selectedMonth : 0;
                onJumpToCalendar(new Date(selectedYear, targetMonth, 1), selectedDoctor);
                onClose();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#0A2F7C] bg-[#DCEAFB] hover:bg-[#CBE0FA] border border-[#BFD6F4] rounded-full whitespace-nowrap transition-colors"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Open in Calendar</span>
            </button>
          </div>

          {/* 3 Big KPI Summary Cards */}
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <div className="bg-[#0A2F7C] text-white rounded-2xl p-3 sm:p-3.5 shadow-[0_6px_18px_rgba(10,47,124,0.22)]">
              <div className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wide text-white/80 truncate">
                {selectedMonth >= 0 ? MONTH_SHORT[selectedMonth] : 'Selected'} {selectedYear}
              </div>
              <div className="font-mono tabular-nums text-2xl sm:text-3xl font-extrabold mt-0.5 leading-none">
                {stats.periodTotal}
              </div>
              <div className="text-[10px] sm:text-[11px] text-white/85 mt-1 truncate">
                {stats.completedCount} done · {stats.upcomingCount} upcoming
              </div>
            </div>

            <div className="bg-white border border-[#C9DAF0] rounded-2xl p-3 sm:p-3.5">
              <div className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wide text-[#3C5682] truncate">
                Year {selectedYear}
              </div>
              <div className="font-mono tabular-nums text-2xl sm:text-3xl font-extrabold text-[#0A2F7C] mt-0.5 leading-none">
                {stats.yearTotal}
              </div>
              <div className="text-[10px] sm:text-[11px] text-[#3C5682] mt-1 truncate">
                Avg {stats.avgPerActiveMonth}/mo
              </div>
            </div>

            <div className="bg-white border border-[#C9DAF0] rounded-2xl p-3 sm:p-3.5">
              <div className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wide text-[#3C5682] truncate">
                All Time
              </div>
              <div className="font-mono tabular-nums text-2xl sm:text-3xl font-extrabold text-[#0C2046] mt-0.5 leading-none">
                {stats.allTimeTotal}
              </div>
              <div className="text-[10px] sm:text-[11px] text-[#3C5682] mt-1 truncate">
                {stats.periodCancelled > 0
                  ? `${stats.periodCancelled} cancelled`
                  : 'Total booked'}
              </div>
            </div>
          </div>

          {/* 12-Month Breakdown Bar Grid */}
          <div className="bg-white border border-[#C9DAF0] rounded-2xl p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0A2F7C]">
                <TrendingUp className="w-4 h-4" />
                <span>Monthly Breakdown ({selectedYear})</span>
              </div>
              <span className="text-[10.5px] font-medium text-[#3C5682]">
                Tap a month to filter
              </span>
            </div>

            <div className="grid grid-cols-6 sm:grid-cols-12 gap-1.5">
              {MONTH_SHORT.map((label, idx) => {
                const count = stats.monthlyCounts[idx];
                const isActive = selectedMonth === idx;
                const heightPct = count > 0 ? Math.max(20, Math.round((count / stats.maxMonthCount) * 100)) : 6;
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => setSelectedMonth(isActive ? -1 : idx)}
                    className={`flex flex-col items-center p-1.5 rounded-xl border transition-all ${
                      isActive
                        ? 'bg-[#DCEAFB] border-[#0A2F7C] shadow-xs'
                        : 'bg-[#F6F9FE] border-[#E2ECF8] hover:bg-[#EAF2FD]'
                    }`}
                    title={`${MONTH_NAMES[idx]} ${selectedYear}: ${count} ${count === 1 ? 'surgery' : 'surgeries'}`}
                  >
                    <span
                      className={`font-mono tabular-nums text-[11px] font-extrabold leading-none ${
                        count > 0 ? 'text-[#0A2F7C]' : 'text-[#94A3B8]'
                      }`}
                    >
                      {count}
                    </span>
                    <div className="w-full h-11 flex items-end justify-center my-1">
                      <div
                        className={`w-3.5 rounded-t-md transition-all ${
                          count > 0
                            ? isActive
                              ? 'bg-[#0A2F7C]'
                              : 'bg-[#3B74D8]'
                            : 'bg-[#DCE5F2]'
                        }`}
                        style={{ height: `${heightPct}%` }}
                      />
                    </div>
                    <span
                      className={`text-[10px] font-bold leading-none ${
                        isActive ? 'text-[#0A2F7C]' : 'text-[#3C5682]'
                      }`}
                    >
                      {label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Procedures Breakdown */}
          {stats.topProcedures.length > 0 && (
            <div className="bg-white border border-[#C9DAF0] rounded-2xl p-3.5 space-y-2.5">
              <h3 className="text-xs font-extrabold text-[#0A2F7C]">
                Procedures in {periodTitle}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {stats.topProcedures.map(([proc, count]) => (
                  <div
                    key={proc}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#F4F8FE] border border-[#DCE7F6]"
                  >
                    <span className="text-xs font-semibold text-[#0C2046] truncate">{proc}</span>
                    <span className="font-mono tabular-nums text-xs font-extrabold text-[#0A2F7C] bg-white px-2 py-0.5 rounded-full border border-[#BFD6F4] shrink-0">
                      {count}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Cases List for Selected Period (Staff sees full info, Visitor sees zero-PII date/procedure) */}
          <div className="bg-white border border-[#C9DAF0] rounded-2xl overflow-hidden">
            <div className="px-3.5 py-2.5 bg-[#E8F1FC] border-b border-[#D4E3F6] flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[#0A2F7C]">
                Surgeries in {periodTitle}
              </span>
              <span className="font-mono tabular-nums text-[11px] font-bold text-[#0A2F7C]">
                {stats.periodList.length} {stats.periodList.length === 1 ? 'case' : 'cases'}
              </span>
            </div>

            {stats.periodList.length === 0 ? (
              <div className="p-6 text-center text-xs font-medium text-[#4C6288]">
                No surgeries found for this selection.
              </div>
            ) : (
              <div className="divide-y divide-[#E8F0FA] max-h-60 overflow-y-auto">
                {stats.periodList.slice(0, 40).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      if (onOpenSurgery) {
                        onClose();
                        onOpenSurgery(s);
                      }
                    }}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[#F2F7FE] transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono font-bold text-[#0A2F7C]">
                        <span>{formatSafeDate(s.surgeryDate)}</span>
                        {!visitorMode && s.mrNumber && (
                          <span className="px-1.5 py-0.2 rounded-full bg-[#DCEAFB] text-[#0A2F7C]">
                            MR {s.mrNumber}
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-bold text-[#0C2046] truncate mt-0.5">
                        {visitorMode
                          ? `${formatProcedureDisplay(s.procedureType, s.procedureOther)}${
                              s.graftCount > 0 ? ` · ${s.graftCount.toLocaleString()} grafts` : ''
                            }`
                          : s.patientName}
                      </div>
                      <div className="text-[11px] font-medium text-[#3C5682] truncate">
                        {getProceduresForDoctor(s, selectedDoctor.trim().toLowerCase()).join(' + ')}
                        {!selectedDoctor && ` · ${s.surgeonName}`}
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#EEF4FC] text-[#0A2F7C] border border-[#CFE0F5] shrink-0">
                      {s.status}
                    </span>
                  </button>
                ))}
                {stats.periodList.length > 40 && (
                  <div className="px-3.5 py-2 text-center text-[11px] font-medium text-[#3C5682] bg-[#F8FAFE]">
                    Showing latest 40 of {stats.periodList.length} cases — tap &quot;Open in Calendar&quot; to browse all.
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
