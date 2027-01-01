import { useMemo, useState, type DragEvent } from 'react';
import {
  addDays,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  startOfMonth,
  startOfWeek,
} from 'date-fns';
import { AlertTriangle, CalendarDays, Clock, Pencil, Plus } from 'lucide-react';
import {
  SURGEON_COLORS,
  type CalendarMode,
  type ClinicSettings,
  type Surgeon,
  type Surgery,
  type SurgeryConflict,
} from '../types/clinic';
import {
  formatProcedureDisplay,
  formatProcedureShort,
  formatTime12h,
  formatTimeRange,
  layoutDaySurgeries,
} from '../lib/validation';

interface CalendarViewsProps {
  mode: CalendarMode;
  currentDate: Date;
  surgeries: Surgery[];
  surgeons: Surgeon[];
  settings: ClinicSettings;
  conflictMap: Map<string, SurgeryConflict[]>;
  canEdit: boolean;
  visitorMode?: boolean;
  onSelectDate: (date: Date) => void;
  onSwitchToDay: (date: Date) => void;
  onOpenSurgery: (surgery: Surgery) => void;
  onCreateAt: (dateStr: string, startTime?: string) => void;
  onQuickReschedule: (surgery: Surgery, newDateStr: string) => void;
}

const WEEKDAY_HEADERS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const HOUR_HEIGHT = 64;

function getSurgeonPalette(surgeonName: string, surgeons: Surgeon[]) {
  const match = surgeons.find((s) => s.name.trim().toLowerCase() === surgeonName.trim().toLowerCase());
  return SURGEON_COLORS[match?.colorKey || 'indigo'];
}

function getAppointmentPalette(surgery: Surgery, surgeons: Surgeon[]) {
  if (surgery.cardColor && SURGEON_COLORS[surgery.cardColor]) {
    return SURGEON_COLORS[surgery.cardColor];
  }
  return getSurgeonPalette(surgery.surgeonName, surgeons);
}

export function CalendarViews({
  mode,
  currentDate,
  surgeries,
  surgeons,
  settings,
  conflictMap,
  canEdit,
  visitorMode = false,
  onSelectDate,
  onSwitchToDay,
  onOpenSurgery,
  onCreateAt,
  onQuickReschedule,
}: CalendarViewsProps) {
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverDate, setDragOverDate] = useState<string | null>(null);

  const surgeriesByDate = useMemo(() => {
    const map = new Map<string, Surgery[]>();
    for (const s of surgeries) {
      const list = map.get(s.surgeryDate) || [];
      list.push(s);
      map.set(s.surgeryDate, list);
    }
    for (const [, list] of map) {
      list.sort((a, b) => a.startTime.localeCompare(b.startTime));
    }
    return map;
  }, [surgeries]);

  const handleDragStart = (e: DragEvent, surgery: Surgery) => {
    if (!canEdit || surgery.status === 'Cancelled') return;
    setDraggedId(surgery.id);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', surgery.id);
  };

  const handleDragOver = (e: DragEvent, dateStr: string) => {
    if (!canEdit || !draggedId) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverDate !== dateStr) setDragOverDate(dateStr);
  };

  const handleDrop = (e: DragEvent, dateStr: string) => {
    e.preventDefault();
    const id = e.dataTransfer.getData('text/plain') || draggedId;
    setDraggedId(null);
    setDragOverDate(null);
    if (!canEdit || !id) return;
    const found = surgeries.find((s) => s.id === id);
    if (!found || found.surgeryDate === dateStr) return;
    onQuickReschedule(found, dateStr);
  };

  const handleDragEnd = () => {
    setDraggedId(null);
    setDragOverDate(null);
  };

  if (mode === 'month') {
    const monthStart = startOfMonth(currentDate);
    const monthEnd = endOfMonth(currentDate);
    const gridStart = startOfWeek(monthStart, { weekStartsOn: 0 });
    const gridEnd = endOfWeek(monthEnd, { weekStartsOn: 0 });

    const days: Date[] = [];
    for (let d = gridStart; d <= gridEnd; d = addDays(d, 1)) {
      days.push(d);
    }

    return (
      <div className="bg-white/95 backdrop-blur-sm border border-[#E1EBF8] rounded-3xl overflow-hidden shadow-[0_8px_28px_rgba(11,53,138,0.08)]">
        <div className="overflow-x-auto">
          <div className="min-w-[680px] sm:min-w-0">
            <div className="grid grid-cols-7 border-b border-[#DCE7F6] bg-[#EDF4FC]">
              {WEEKDAY_HEADERS.map((label, idx) => (
                <div
                  key={label}
                  className={`px-2 sm:px-3 py-2.5 text-xs font-semibold text-left ${
                    idx === 0 || idx === 6 ? 'text-[#B4232C]' : 'text-[#0B358A]'
                  }`}
                >
                  {label}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 divide-x divide-y divide-[#E8F0FA]">
          {days.map((day) => {
            const dateStr = format(day, 'yyyy-MM-dd');
            const dayCases = surgeriesByDate.get(dateStr) || [];
            const activeCases = dayCases.filter((c) => c.status !== 'Cancelled');
            const inMonth = isSameMonth(day, currentDate);
            const today = isToday(day);
            const isWeekend = day.getDay() === 0 || day.getDay() === 6;
            const isDropTarget = dragOverDate === dateStr;
            const hasConflict = activeCases.some((c) => conflictMap.has(c.id));

            return (
              <div
                key={dateStr}
                onDragOver={(e) => handleDragOver(e, dateStr)}
                onDragLeave={() => {
                  if (dragOverDate === dateStr) setDragOverDate(null);
                }}
                onDrop={(e) => handleDrop(e, dateStr)}
                className={`min-h-[118px] sm:min-h-[136px] p-1.5 sm:p-2 flex flex-col group transition-colors ${
                  isDropTarget
                    ? 'bg-[#DDE4FA]'
                    : today
                    ? 'bg-[#EEF1FC]'
                    : !inMonth
                    ? 'bg-[#F3F5FA]'
                    : isWeekend
                    ? 'bg-[#F8F9FD]'
                    : 'bg-white'
                }`}
              >
                <div className="flex items-center justify-between gap-1 mb-1.5">
                  <button
                    type="button"
                    onClick={() => onSwitchToDay(day)}
                    className={`inline-flex items-center justify-center min-w-[26px] h-[26px] px-1.5 rounded-full text-xs font-mono tabular-nums font-semibold transition-colors ${
                      today
                        ? 'bg-[#0B358A] text-white shadow-xs'
                        : inMonth
                        ? 'text-[#10244D] hover:bg-[#E3EEFB]'
                        : 'text-[#94A8C7] hover:bg-[#EDF4FC]'
                    }`}
                    title={`Open day view for ${format(day, 'MMM d, yyyy')}`}
                  >
                    {format(day, 'd')}
                  </button>

                  <div className="flex items-center gap-1">
                    {hasConflict && (
                      <span
                        title="Double-booking overlap on this day"
                        className="text-[#D92228] flex items-center"
                      >
                        <AlertTriangle className="w-3.5 h-3.5" />
                      </span>
                    )}
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => onCreateAt(dateStr)}
                        className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded text-[#586276] hover:text-[#232C8A] hover:bg-[#EEF0FA] transition-opacity"
                        aria-label={`Add surgery on ${format(day, 'MMM d, yyyy')}`}
                        title="Schedule surgery"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="space-y-1 flex-1 min-w-0">
                  {dayCases.slice(0, 6).map((s) => {
                    const palette = getAppointmentPalette(s, surgeons);
                    const hasRowConflict = conflictMap.has(s.id);
                    const isCancelled = s.status === 'Cancelled';
                    const compact = dayCases.length > 3;

                    return (
                      <button
                        key={s.id}
                        type="button"
                        draggable={canEdit && !isCancelled}
                        onDragStart={(e) => handleDragStart(e, s)}
                        onDragEnd={handleDragEnd}
                        onClick={() => onOpenSurgery(s)}
                        className={`w-full text-left rounded border leading-tight transition-colors ${
                          compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-1.5 py-1 text-[11px]'
                        } ${
                          hasRowConflict
                            ? 'bg-[#FEF2F2] border-[#F0B8BA] text-[#7F1D1D] hover:bg-[#FDE4E4]'
                            : isCancelled
                            ? 'bg-[#F6F7F9] border-[#E2E6EC] text-[#7B8599] line-through hover:bg-[#EDF0F4]'
                            : `${palette.bg} ${palette.border} ${palette.text} hover:brightness-[0.97]`
                        }`}
                      >
                        {compact ? (
                          <div className="flex items-center gap-1 min-w-0">
                            <span
                              className={`w-1.5 h-1.5 rounded-[2px] shrink-0 ${
                                hasRowConflict ? 'bg-[#D92228]' : palette.swatch
                              }`}
                            />
                            <span className="font-mono tabular-nums font-medium shrink-0">
                              {formatTime12h(s.startTime).replace(':00 ', '').replace(' AM', 'a').replace(' PM', 'p')}
                            </span>
                            <span className="font-medium truncate">
                              {visitorMode ? s.surgeonName.replace(/^Dr\.\s*/i, '') : s.patientName}
                            </span>
                            {hasRowConflict && (
                              <AlertTriangle className="w-2.5 h-2.5 text-[#D92228] shrink-0 ml-auto" />
                            )}
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-mono tabular-nums font-medium shrink-0">
                                {formatTime12h(s.startTime).replace(' AM', 'a').replace(' PM', 'p')}
                              </span>
                              {hasRowConflict && (
                                <AlertTriangle className="w-3 h-3 text-[#D92228] shrink-0" />
                              )}
                            </div>
                            <div className="font-medium truncate">
                              {visitorMode ? 'Booked Slot' : s.patientName}
                            </div>
                            {!visitorMode && s.mrNumber && (
                              <div className="text-[9.5px] font-mono tabular-nums font-semibold opacity-85 truncate">
                                MR: {s.mrNumber}
                              </div>
                            )}
                            <div className="hidden sm:block text-[10px] opacity-80 truncate">
                              {formatProcedureShort(s.procedureType, s.procedureOther)} · {s.surgeonName}
                            </div>
                          </>
                        )}
                      </button>
                    );
                  })}

                  {dayCases.length > 6 && (
                    <button
                      type="button"
                      onClick={() => onSwitchToDay(day)}
                      className="w-full text-left px-1.5 py-0.5 text-[11px] font-medium text-[#232C8A] hover:underline"
                    >
                      +{dayCases.length - 6} more
                    </button>
                  )}
                </div>
              </div>
            );
          })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Time grid bounds for Week and Day views
  const openHour = Math.max(0, Math.min(20, settings.openHour));
  const closeHour = Math.max(openHour + 2, Math.min(24, settings.closeHour));
  const hours = Array.from({ length: closeHour - openHour }, (_, i) => openHour + i);
  const gridHeight = hours.length * HOUR_HEIGHT;
  const startMinutesOfGrid = openHour * 60;

  if (mode === 'week') {
    const weekStart = startOfWeek(currentDate, { weekStartsOn: 0 });
    const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

    return (
      <div className="bg-white/95 backdrop-blur-sm border border-[#E1EBF8] rounded-3xl overflow-hidden shadow-[0_8px_28px_rgba(11,53,138,0.08)]">
        <div className="overflow-x-auto">
          <div className="min-w-[820px]">
            {/* Sticky day header */}
            <div className="grid grid-cols-[64px_repeat(7,minmax(0,1fr))] border-b border-[#DCE7F6] bg-[#EDF4FC]">
              <div className="p-2 text-[11px] font-mono text-[#4C6288] flex items-end justify-center">
                Time
              </div>
              {weekDays.map((day) => {
                const dateStr = format(day, 'yyyy-MM-dd');
                const count = (surgeriesByDate.get(dateStr) || []).filter(
                  (c) => c.status !== 'Cancelled'
                ).length;
                const today = isToday(day);
                const selected = isSameDay(day, currentDate);
                return (
                  <button
                    key={dateStr}
                    type="button"
                    onClick={() => onSwitchToDay(day)}
                    className={`px-2 py-2.5 text-left border-l border-[#D5DCEF] hover:bg-[#DCE3F6] transition-colors ${
                      today ? 'bg-[#EEF1FC]' : selected ? 'bg-[#DFE5F7]' : ''
                    }`}
                  >
                    <div className="text-[11px] font-medium text-[#1E2677]">{format(day, 'EEE')}</div>
                    <div className="flex items-center justify-between gap-1 mt-0.5">
                      <span
                        className={`inline-flex items-center justify-center min-w-[26px] h-[26px] px-1.5 rounded-full font-mono tabular-nums text-xs font-semibold ${
                          today ? 'bg-[#0B358A] text-white' : 'text-[#10244D]'
                        }`}
                      >
                        {format(day, 'd')}
                      </span>
                      {count > 0 && (
                        <span className="text-[11px] font-mono tabular-nums font-medium text-[#232C8A]">
                          {count} {count === 1 ? 'case' : 'cases'}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Grid body */}
            <div className="grid grid-cols-[64px_repeat(7,minmax(0,1fr))]">
              <div className="relative bg-[#F4F6FC]" style={{ height: gridHeight }}>
                {hours.map((hour, idx) => (
                  <div
                    key={hour}
                    className="absolute left-0 right-0 pr-2 text-right font-mono tabular-nums text-[11px] text-[#7B8599]"
                    style={{ top: idx * HOUR_HEIGHT + 4 }}
                  >
                    {formatTime12h(`${String(hour).padStart(2, '0')}:00`).replace(':00 ', ' ')}
                  </div>
                ))}
              </div>

              {weekDays.map((day) => {
                const dateStr = format(day, 'yyyy-MM-dd');
                const dayCases = surgeriesByDate.get(dateStr) || [];
                const positioned = layoutDaySurgeries(dayCases);
                const isDropTarget = dragOverDate === dateStr;

                return (
                  <div
                    key={dateStr}
                    onDragOver={(e) => handleDragOver(e, dateStr)}
                    onDragLeave={() => {
                      if (dragOverDate === dateStr) setDragOverDate(null);
                    }}
                    onDrop={(e) => handleDrop(e, dateStr)}
                    className={`relative border-l border-[#EDF0F4] transition-colors ${
                      isDropTarget ? 'bg-[#EEF0FA]/50' : 'bg-white'
                    }`}
                    style={{ height: gridHeight }}
                  >
                    {hours.map((hour, idx) => (
                      <div
                        key={hour}
                        onClick={() => {
                          if (!canEdit) return;
                          onSelectDate(day);
                          onCreateAt(dateStr, `${String(hour).padStart(2, '0')}:00`);
                        }}
                        className={`absolute left-0 right-0 border-t border-[#F1F3F6] ${
                          canEdit ? 'hover:bg-[#F6F7F9]/80 cursor-pointer' : ''
                        }`}
                        style={{ top: idx * HOUR_HEIGHT, height: HOUR_HEIGHT }}
                      />
                    ))}

                    {positioned.map(({ surgery: s, startMin, endMin, lane, totalLanes }) => {
                      const rawTop = ((startMin - startMinutesOfGrid) / 60) * HOUR_HEIGHT;
                      const rawHeight = ((endMin - startMin) / 60) * HOUR_HEIGHT;
                      const top = Math.max(0, Math.min(gridHeight - 28, rawTop));
                      const height = Math.max(40, Math.min(gridHeight - top, rawHeight));
                      const widthPct = 100 / totalLanes;
                      const leftPct = lane * widthPct;
                      const palette = getAppointmentPalette(s, surgeons);
                      const hasConflict = conflictMap.has(s.id);
                      const isCancelled = s.status === 'Cancelled';

                      return (
                        <button
                          key={s.id}
                          type="button"
                          draggable={canEdit && !isCancelled}
                          onDragStart={(e) => handleDragStart(e, s)}
                          onDragEnd={handleDragEnd}
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenSurgery(s);
                          }}
                          className={`absolute text-left rounded-md border p-1.5 overflow-hidden transition-colors z-10 ${
                            hasConflict
                              ? 'bg-[#FEF2F2] border-[#E89B9E] text-[#7F1D1D] hover:bg-[#FDE4E4]'
                              : isCancelled
                              ? 'bg-[#F6F7F9] border-[#E2E6EC] text-[#7B8599] line-through opacity-75'
                              : `${palette.bg} ${palette.border} ${palette.text} hover:brightness-[0.97]`
                          }`}
                          style={{
                            top: top + 1,
                            height: height - 2,
                            left: `calc(${leftPct}% + 2px)`,
                            width: `calc(${widthPct}% - 4px)`,
                          }}
                        >
                          <div className="flex items-center justify-between gap-1 text-[10px] font-mono tabular-nums font-medium">
                            <span className="truncate">{formatTime12h(s.startTime)}</span>
                            {hasConflict && <AlertTriangle className="w-3 h-3 text-[#D92228] shrink-0" />}
                          </div>
                          <div className="text-xs font-semibold truncate leading-tight mt-0.5">
                            {visitorMode ? 'Booked Slot' : s.patientName}
                          </div>
                          {!visitorMode && s.mrNumber && height >= 54 && (
                            <div className="text-[9.5px] font-mono tabular-nums font-semibold opacity-85 truncate leading-tight">
                              MR: {s.mrNumber}
                            </div>
                          )}
                          {height >= 64 && (
                            <div className="text-[11px] opacity-85 truncate mt-0.5">
                              {formatProcedureShort(s.procedureType, s.procedureOther)}
                            </div>
                          )}
                          {height >= 86 && (
                            <div className="text-[10px] opacity-75 truncate mt-0.5">
                              {visitorMode
                                ? s.surgeonName
                                : `${s.surgeonName} · ${s.graftCount.toLocaleString()} grafts`}
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // DAILY VIEW
  const dateStr = format(currentDate, 'yyyy-MM-dd');
  const dayCases = surgeriesByDate.get(dateStr) || [];
  const positioned = layoutDaySurgeries(dayCases);
  const activeDayCases = dayCases.filter((c) => c.status !== 'Cancelled');
  const totalDayGrafts = activeDayCases.reduce((sum, c) => sum + c.graftCount, 0);
  const conflictCount = activeDayCases.filter((c) => conflictMap.has(c.id)).length;

  const shortDoctorName = (name: string): string => {
    const cleaned = name.replace(/^Dr\.\s*/i, '').trim();
    const parts = cleaned.split(/\s+/).filter(Boolean);
    if (parts.length === 0) return name;
    // Skip single-letter middle/first initials like "M" in "M Humayun Mohmand"
    const meaningful = parts.find((p) => p.replace(/\./g, '').length > 1) || parts[0];
    return meaningful;
  };

  const compactHourLabel = (hour: number): string => {
    if (hour === 0) return '12 AM';
    if (hour === 12) return '12 PM';
    return hour > 12 ? `${hour - 12} PM` : `${hour} AM`;
  };

  const compactTimeShort = (time24: string): string => {
    const [hStr, mStr] = time24.split(':');
    const h = Number(hStr);
    const m = Number(mStr);
    const period = h >= 12 ? 'p' : 'a';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return m === 0 ? `${h12}${period}` : `${h12}:${String(m).padStart(2, '0')}${period}`;
  };

  // Build ordered doctor columns for mobile side-by-side timeline
  const doctorColMap = new Map<string, { key: string; name: string; cases: Surgery[] }>();
  for (const s of dayCases) {
    const key = s.surgeonName.trim().toLowerCase() || 'unassigned';
    const existing = doctorColMap.get(key);
    if (existing) {
      existing.cases.push(s);
    } else {
      doctorColMap.set(key, { key, name: s.surgeonName || 'Unassigned', cases: [s] });
    }
  }
  const activeSurgeonOrder = surgeons.map((s) => s.name.trim().toLowerCase());
  const mobileDoctorCols = Array.from(doctorColMap.values()).sort((a, b) => {
    const ai = activeSurgeonOrder.indexOf(a.key);
    const bi = activeSurgeonOrder.indexOf(b.key);
    if (ai !== -1 && bi !== -1) return ai - bi;
    if (ai !== -1) return -1;
    if (bi !== -1) return 1;
    return a.name.localeCompare(b.name);
  });

  const MOBILE_HOUR_HEIGHT = 56;
  const mobileGridHeight = hours.length * MOBILE_HOUR_HEIGHT;
  const useSingleColumnFallback = mobileDoctorCols.length === 0;
  const mobileColCount = Math.max(1, mobileDoctorCols.length);
  const mobileWrapStyle =
    mobileColCount > 3 ? { minWidth: `${44 + mobileColCount * 108}px` } : undefined;

  return (
    <div className="bg-white/95 backdrop-blur-sm border border-[#E1EBF8] rounded-3xl overflow-hidden shadow-[0_8px_28px_rgba(11,53,138,0.08)]">
      <div className="px-4 sm:px-5 py-3.5 border-b border-[#E3ECF8] bg-gradient-to-r from-[#F6FAFF] via-white to-[#F2F7FE] flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-full bg-[#0B358A] text-white flex items-center justify-center shadow-[0_4px_12px_rgba(11,53,138,0.25)] shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="font-display text-sm sm:text-base font-bold text-[#10244D] leading-tight">
              Operating Timeline
            </h3>
            <p className="text-[11px] sm:text-xs text-[#4C6288] truncate">
              {canEdit ? 'Tap any open hour to book, or tap a slot to edit' : 'Read-only daily time map'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#E3EEFB] border border-[#CFE0F5] font-mono tabular-nums text-xs font-semibold text-[#0B358A] whitespace-nowrap">
            <CalendarDays className="w-3.5 h-3.5 shrink-0" />
            {visitorMode
              ? `${activeDayCases.length} booked slot${activeDayCases.length === 1 ? '' : 's'}`
              : `${activeDayCases.length} case${activeDayCases.length === 1 ? '' : 's'} · ${totalDayGrafts.toLocaleString()} grafts`}
          </span>
          {conflictCount > 0 && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FEF2F2] border border-[#F5C2C4] text-[11px] font-semibold text-[#D92228] whitespace-nowrap">
              <AlertTriangle className="w-3.5 h-3.5" />
              {conflictCount} overlap{conflictCount > 1 ? 's' : ''}
            </span>
          )}
        </div>
      </div>

      {/* MOBILE VIEW: All simultaneous doctors (up to 3) side-by-side cleanly on screen */}
      <div className="md:hidden overflow-x-auto">
        <div className="w-full" style={mobileWrapStyle}>
          {!useSingleColumnFallback && (
            <div
              className="grid border-b border-[#E3ECF8] bg-[#F3F8FE]"
              style={{ gridTemplateColumns: `46px repeat(${mobileColCount}, minmax(0, 1fr))` }}
            >
              <div className="px-1 py-2 text-[9px] font-mono font-semibold text-[#4C6288] flex items-center justify-center border-r border-[#E3ECF8]">
                Time
              </div>
              {mobileDoctorCols.map((col, idx) => {
                const matchedSurgeon = surgeons.find(
                  (sg) => sg.name.trim().toLowerCase() === col.key
                );
                const swatch = matchedSurgeon
                  ? (SURGEON_COLORS[matchedSurgeon.colorKey] || SURGEON_COLORS.indigo).swatch
                  : SURGEON_COLORS.indigo.swatch;
                const activeCount = col.cases.filter((c) => c.status !== 'Cancelled').length;
                return (
                  <div
                    key={col.key}
                    className={`px-1 py-2 flex items-center justify-center gap-1 min-w-0 ${
                      idx > 0 ? 'border-l border-[#E3ECF8]' : ''
                    }`}
                  >
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${swatch}`} />
                    <span className="text-[11px] font-semibold text-[#10244D] truncate">
                      {shortDoctorName(col.name)}
                    </span>
                    <span className="text-[10px] font-mono tabular-nums text-[#4C6288] shrink-0">
                      ({activeCount})
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          <div
            className="grid"
            style={{
              height: mobileGridHeight,
              gridTemplateColumns: `46px repeat(${mobileColCount}, minmax(0, 1fr))`,
            }}
          >
            {/* Compact single-line mobile hour labels with soft icy-blue gutter */}
            <div className="relative bg-[#EFF5FC] border-r border-[#E3ECF8]">
              {hours.map((hour, idx) => (
                <div
                  key={hour}
                  className="absolute left-0 right-0 pr-1.5 text-right font-mono tabular-nums text-[10px] font-semibold text-[#142952] whitespace-nowrap leading-none"
                  style={{ top: idx * MOBILE_HOUR_HEIGHT + 10 }}
                >
                  {compactHourLabel(hour)}
                </div>
              ))}
            </div>

            {useSingleColumnFallback ? (
              <div className="relative bg-white">
                {hours.map((hour, idx) => (
                  <div
                    key={hour}
                    onClick={() => {
                      if (!canEdit) return;
                      onCreateAt(dateStr, `${String(hour).padStart(2, '0')}:00`);
                    }}
                    className={`absolute left-0 right-0 border-t border-[#EAF1FA] px-2 ${
                      idx % 2 === 0 ? 'bg-[#F8FBFF]' : 'bg-white'
                    } ${canEdit ? 'active:bg-[#E3EEFB] cursor-pointer' : ''}`}
                    style={{ top: idx * MOBILE_HOUR_HEIGHT, height: MOBILE_HOUR_HEIGHT }}
                  />
                ))}
                <div className="absolute inset-0 flex items-start justify-center pt-16 px-4 pointer-events-none">
                  <span className="text-xs text-[#6E82A4] text-center">
                    No appointments scheduled on this day.
                  </span>
                </div>
              </div>
            ) : (
              mobileDoctorCols.map((col, colIdx) => {
                const colPositioned = layoutDaySurgeries(col.cases);
                return (
                  <div
                    key={col.key}
                    className={`relative bg-white ${colIdx > 0 ? 'border-l border-[#E3ECF8]' : ''}`}
                  >
                    {hours.map((hour, idx) => (
                      <div
                        key={hour}
                        onClick={() => {
                          if (!canEdit) return;
                          onCreateAt(dateStr, `${String(hour).padStart(2, '0')}:00`);
                        }}
                        className={`absolute left-0 right-0 border-t border-[#EAF1FA] ${
                          idx % 2 === 0 ? 'bg-[#F8FBFF]' : 'bg-white'
                        } ${canEdit ? 'active:bg-[#E3EEFB] cursor-pointer' : ''}`}
                        style={{ top: idx * MOBILE_HOUR_HEIGHT, height: MOBILE_HOUR_HEIGHT }}
                      />
                    ))}

                    {colPositioned.map(({ surgery: s, startMin, endMin, lane, totalLanes }) => {
                      const rawTop = ((startMin - startMinutesOfGrid) / 60) * MOBILE_HOUR_HEIGHT;
                      const rawHeight = ((endMin - startMin) / 60) * MOBILE_HOUR_HEIGHT;
                      const top = Math.max(0, Math.min(mobileGridHeight - 36, rawTop));
                      const height = Math.max(44, Math.min(mobileGridHeight - top, rawHeight));
                      const widthPct = 100 / totalLanes;
                      const leftPct = lane * widthPct;
                      const palette = getAppointmentPalette(s, surgeons);
                      const hasConflict = conflictMap.has(s.id);
                      const isCancelled = s.status === 'Cancelled';
                      const endHour = Math.floor(endMin / 60);
                      const endMinute = endMin % 60;
                      const endTimeStr = `${String(endHour % 24).padStart(2, '0')}:${String(endMinute).padStart(2, '0')}`;

                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => onOpenSurgery(s)}
                          className={`absolute text-left rounded-md border px-1.5 py-1 overflow-hidden z-10 flex flex-col active:brightness-95 transition-colors ${
                            hasConflict
                              ? 'bg-[#FEF2F2] border-[#E89B9E] text-[#7F1D1D]'
                              : isCancelled
                              ? 'bg-[#F6F7F9] border-[#E2E6EC] text-[#7B8599] line-through'
                              : `${palette.bg} ${palette.border} ${palette.text}`
                          }`}
                          style={{
                            top: top + 1,
                            height: height - 2,
                            left: `calc(${leftPct}% + 2px)`,
                            width: `calc(${widthPct}% - 4px)`,
                          }}
                        >
                          <div className="flex items-center justify-between gap-0.5 text-[9.5px] font-mono tabular-nums font-semibold leading-tight">
                            <span className="truncate">
                              {compactTimeShort(s.startTime)}–{compactTimeShort(endTimeStr)}
                            </span>
                            {hasConflict ? (
                              <AlertTriangle className="w-2.5 h-2.5 text-[#D92228] shrink-0" />
                            ) : !visitorMode && canEdit ? (
                              <Pencil className="w-2.5 h-2.5 opacity-70 shrink-0" aria-hidden="true" />
                            ) : null}
                          </div>
                          <div className="text-[11px] font-semibold leading-tight mt-0.5 line-clamp-2 break-words">
                            {visitorMode ? 'Booked Slot' : s.patientName}
                          </div>
                          {!visitorMode && s.mrNumber && (
                            <div className="text-[9px] font-mono tabular-nums font-bold opacity-90 leading-tight truncate mt-0.5">
                              MR {s.mrNumber}
                            </div>
                          )}
                          {height >= 64 && (
                            <div className="text-[9.5px] opacity-85 leading-tight mt-0.5 line-clamp-2 break-words">
                              {formatProcedureShort(s.procedureType, s.procedureOther)}
                            </div>
                          )}
                          {height >= 96 && !visitorMode && s.graftCount > 0 && (
                            <div className="text-[9px] font-mono tabular-nums opacity-75 leading-tight mt-auto pt-0.5 truncate">
                              {s.graftCount.toLocaleString()} grafts
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* DESKTOP / TABLET VIEW: Spacious full-width operating timeline */}
      <div className="hidden md:block">
        <div className="grid grid-cols-[84px_minmax(0,1fr)]" style={{ height: gridHeight }}>
          <div className="relative bg-[#EFF5FC] border-r border-[#E3ECF8]">
            {hours.map((hour, idx) => (
              <div
                key={hour}
                className="absolute left-0 right-0 pr-3 text-right font-mono tabular-nums text-[12px] font-semibold text-[#142952] whitespace-nowrap"
                style={{ top: idx * HOUR_HEIGHT + 10 }}
              >
                {formatTime12h(`${String(hour).padStart(2, '0')}:00`)}
              </div>
            ))}
          </div>

          <div className="relative bg-white">
            {hours.map((hour, idx) => (
              <div
                key={hour}
                onClick={() => {
                  if (!canEdit) return;
                  onCreateAt(dateStr, `${String(hour).padStart(2, '0')}:00`);
                }}
                className={`absolute left-0 right-0 border-t border-[#EAF1FA] px-3 ${
                  idx % 2 === 0 ? 'bg-[#F8FBFF]' : 'bg-white'
                } ${canEdit ? 'hover:bg-[#EDF4FC] cursor-pointer group' : ''}`}
                style={{ top: idx * HOUR_HEIGHT, height: HOUR_HEIGHT }}
              >
                {canEdit && (
                  <span className="opacity-0 group-hover:opacity-100 text-[11px] text-[#0B358A] font-semibold pt-1.5 inline-block transition-opacity">
                    + Book {formatTime12h(`${String(hour).padStart(2, '0')}:00`)}
                  </span>
                )}
              </div>
            ))}

            {positioned.map(({ surgery: s, startMin, endMin, lane, totalLanes }) => {
              const rawTop = ((startMin - startMinutesOfGrid) / 60) * HOUR_HEIGHT;
              const rawHeight = ((endMin - startMin) / 60) * HOUR_HEIGHT;
              const top = Math.max(0, Math.min(gridHeight - 36, rawTop));
              const height = Math.max(46, Math.min(gridHeight - top, rawHeight));
              const widthPct = 100 / totalLanes;
              const leftPct = lane * widthPct;
              const palette = getAppointmentPalette(s, surgeons);
              const hasConflict = conflictMap.has(s.id);
              const isCancelled = s.status === 'Cancelled';

              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onOpenSurgery(s)}
                  className={`group absolute text-left rounded-lg border p-2.5 overflow-hidden z-10 transition-colors ${
                    hasConflict
                      ? 'bg-[#FEF2F2] border-[#E89B9E] text-[#7F1D1D] hover:bg-[#FDE4E4]'
                      : isCancelled
                      ? 'bg-[#F6F7F9] border-[#E2E6EC] text-[#7B8599] line-through'
                      : `${palette.bg} ${palette.border} ${palette.text} hover:brightness-[0.97]`
                  }`}
                  style={{
                    top: top + 2,
                    height: height - 4,
                    left: `calc(${leftPct}% + 4px)`,
                    width: `calc(${widthPct}% - 8px)`,
                  }}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums font-medium">
                    <span className="truncate">{formatTimeRange(s.startTime, s.durationMinutes)}</span>
                    <span className="inline-flex items-center gap-1.5 shrink-0">
                      {hasConflict && (
                        <span className="inline-flex items-center gap-1 text-[#D92228]">
                          <AlertTriangle className="w-3 h-3" />
                          Overlap
                        </span>
                      )}
                      {!visitorMode && canEdit && (
                        <span
                          className="w-5 h-5 rounded-md inline-flex items-center justify-center bg-white/70 opacity-65 group-hover:opacity-100 transition-opacity"
                          title="Edit appointment"
                          aria-hidden="true"
                        >
                          <Pencil className="w-3 h-3" />
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="text-sm font-semibold truncate mt-1">
                    {visitorMode ? 'Booked Slot' : s.patientName}
                  </div>
                  {height >= 72 && (
                    <div className="text-xs opacity-85 truncate mt-0.5">
                      {formatProcedureDisplay(s.procedureType, s.procedureOther)}
                      {!visitorMode && s.graftCount > 0 ? ` · ${s.graftCount.toLocaleString()} grafts` : ''}
                    </div>
                  )}
                  {height >= 96 && (
                    <div className="text-xs opacity-75 truncate mt-1">
                      {s.surgeonName}
                      {!visitorMode && s.assistantName ? ` · Asst. ${s.assistantName}` : ''}
                    </div>
                  )}
                  {height >= 124 && !visitorMode && (
                    <div className="text-[11px] opacity-75 truncate mt-1 font-mono tabular-nums">
                      {s.mrNumber ? `MR: ${s.mrNumber} · ` : ''}
                      {s.status}
                      {s.patientPhone ? ` · ${s.patientPhone}` : ''}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
