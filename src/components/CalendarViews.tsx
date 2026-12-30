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
import { AlertTriangle, CalendarPlus, MessageCircle, Phone, Plus } from 'lucide-react';
import {
  SURGEON_COLORS,
  type CalendarMode,
  type ClinicSettings,
  type Surgeon,
  type Surgery,
  type SurgeryConflict,
} from '../types/clinic';
import {
  formatDuration,
  formatMoney,
  formatPhonePretty,
  formatProcedureDisplay,
  formatProcedureShort,
  formatTime12h,
  formatTimeRange,
  layoutDaySurgeries,
  whatsappLink,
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

function getStatusTextClass(status: Surgery['status']): string {
  switch (status) {
    case 'Confirmed':
      return 'text-[#15803D]';
    case 'In Progress':
      return 'text-[#232C8A]';
    case 'Completed':
      return 'text-[#475569]';
    case 'Rescheduled':
      return 'text-[#B45309]';
    case 'Cancelled':
      return 'text-[#991B1B] line-through';
    default:
      return 'text-[#586276]';
  }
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
      <div className="bg-white border border-[#D2D9EC] rounded-xl overflow-hidden shadow-xs">
        <div className="grid grid-cols-7 border-b border-[#D2D9EC] bg-[#E6EBF8]">
          {WEEKDAY_HEADERS.map((label, idx) => (
            <div
              key={label}
              className={`px-2 sm:px-3 py-2.5 text-xs font-semibold text-left ${
                idx === 0 || idx === 6 ? 'text-[#A0212A]' : 'text-[#1E2677]'
              }`}
            >
              {label}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 divide-x divide-y divide-[#E3E7F3]">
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
                    className={`inline-flex items-center justify-center min-w-[26px] h-[26px] px-1.5 rounded-md text-xs font-mono tabular-nums font-semibold transition-colors ${
                      today
                        ? 'bg-[#E31E24] text-white shadow-xs'
                        : inMonth
                        ? 'text-[#1E2677] hover:bg-[#E5E9FA]'
                        : 'text-[#94A0B8] hover:bg-[#E6EAF4]'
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
                    const palette = getSurgeonPalette(s.surgeonName, surgeons);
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
      <div className="bg-white border border-[#D2D9EC] rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <div className="min-w-[820px]">
            {/* Sticky day header */}
            <div className="grid grid-cols-[64px_repeat(7,minmax(0,1fr))] border-b border-[#D2D9EC] bg-[#E6EBF8]">
              <div className="p-2 text-[11px] font-mono text-[#525E76] flex items-end justify-center">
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
                        className={`inline-flex items-center justify-center min-w-[26px] h-[26px] px-1.5 rounded-md font-mono tabular-nums text-xs font-semibold ${
                          today ? 'bg-[#E31E24] text-white' : 'text-[#181E2E]'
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
                      const palette = getSurgeonPalette(s.surgeonName, surgeons);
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
  const totalDayCharges = activeDayCases.reduce((sum, c) => sum + c.totalCharges, 0);
  const totalDayBalance = activeDayCases.reduce((sum, c) => sum + c.remainingBalance, 0);
  const conflictCount = activeDayCases.filter((c) => conflictMap.has(c.id)).length;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      {/* Left: Daily Timeline */}
      <div className="xl:col-span-6 bg-white border border-[#D2D9EC] rounded-xl overflow-hidden shadow-xs">
        <div className="px-4 py-3 border-b border-[#D2D9EC] bg-[#E6EBF8] flex items-center justify-between">
          <div>
            <h3 className="font-display text-sm font-semibold text-[#1E2677]">
              Operating Timeline
            </h3>
            <p className="text-xs text-[#525E76]">
              {canEdit ? 'Click any open hour to book a slot' : 'Read-only daily time map'}
            </p>
          </div>
          {conflictCount > 0 && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#D92228]">
              <AlertTriangle className="w-3.5 h-3.5" />
              {conflictCount} overlap{conflictCount > 1 ? 's' : ''}
            </span>
          )}
        </div>

        <div className="grid grid-cols-[68px_minmax(0,1fr)]" style={{ height: gridHeight }}>
          <div className="relative bg-[#FAFBFC] border-r border-[#EDF0F4]">
            {hours.map((hour, idx) => (
              <div
                key={hour}
                className="absolute left-0 right-0 pr-2.5 text-right font-mono tabular-nums text-[11px] text-[#7B8599]"
                style={{ top: idx * HOUR_HEIGHT + 6 }}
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
                className={`absolute left-0 right-0 border-t border-[#F1F3F6] px-3 ${
                  canEdit ? 'hover:bg-[#F6F7F9] cursor-pointer group' : ''
                }`}
                style={{ top: idx * HOUR_HEIGHT, height: HOUR_HEIGHT }}
              >
                {canEdit && (
                  <span className="opacity-0 group-hover:opacity-100 text-[11px] text-[#232C8A] font-medium pt-1 inline-block transition-opacity">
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
              const palette = getSurgeonPalette(s.surgeonName, surgeons);
              const hasConflict = conflictMap.has(s.id);
              const isCancelled = s.status === 'Cancelled';

              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onOpenSurgery(s)}
                  className={`absolute text-left rounded-lg border p-2.5 overflow-hidden z-10 transition-colors ${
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
                    {hasConflict && (
                      <span className="inline-flex items-center gap-1 text-[#D92228] shrink-0">
                        <AlertTriangle className="w-3 h-3" />
                        Overlap
                      </span>
                    )}
                  </div>
                  <div className="text-sm font-semibold truncate mt-1">
                    {visitorMode ? 'Booked Slot' : s.patientName}
                  </div>
                  {height >= 72 && (
                    <div className="text-xs opacity-85 truncate mt-0.5">
                      {formatProcedureDisplay(s.procedureType, s.procedureOther)}
                    </div>
                  )}
                  {height >= 96 && (
                    <div className="text-xs opacity-75 truncate mt-1">
                      {s.surgeonName}
                      {!visitorMode && s.assistantName ? ` · Asst. ${s.assistantName}` : ''}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Right: Complete Daily Case Sheet */}
      <div className="xl:col-span-6 space-y-4">
        {/* Summary strip */}
        {!visitorMode && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 bg-white border border-[#D2D9EC] rounded-xl p-4 shadow-xs">
            <div>
              <div className="text-xs text-[#586276]">Active cases</div>
              <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-[#181E2E]">
                {activeDayCases.length}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#586276]">Total grafts</div>
              <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-[#181E2E]">
                {totalDayGrafts.toLocaleString()}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#586276]">Day charges</div>
              <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-[#181E2E]">
                {formatMoney(totalDayCharges, settings.currency)}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#586276]">Balance due</div>
              <div
                className={`mt-1 font-mono tabular-nums text-lg font-semibold ${
                  totalDayBalance > 0 ? 'text-[#B45309]' : 'text-[#15803D]'
                }`}
              >
                {formatMoney(totalDayBalance, settings.currency)}
              </div>
            </div>
          </div>
        )}

        {dayCases.length === 0 ? (
          <div className="bg-white border border-[#E2E6EC] rounded-xl p-12 text-center">
            <CalendarPlus className="w-8 h-8 text-[#98A2B3] mx-auto" />
            <h3 className="mt-3 font-display text-base font-semibold text-[#181E2E]">
              No surgeries scheduled for {format(currentDate, 'MMMM d, yyyy')}
            </h3>
            <p className="mt-1 text-sm text-[#586276]">
              All operating slots are currently open on this date.
            </p>
            {canEdit && (
              <button
                type="button"
                onClick={() => onCreateAt(dateStr, '09:00')}
                className="mt-5 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#232C8A] hover:bg-[#1A226F] rounded-lg transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Schedule Surgery
              </button>
            )}
          </div>
        ) : (
          <div className="bg-white border border-[#D2D9EC] rounded-xl divide-y divide-[#E6EAF4] overflow-hidden shadow-xs">
            {dayCases.map((s) => {
              const conflicts = conflictMap.get(s.id) || [];
              return (
                <article key={s.id} className="p-5 hover:bg-[#FAFBFC] transition-colors">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#586276]">
                        <span className="font-mono tabular-nums font-semibold text-[#181E2E]">
                          {formatTimeRange(s.startTime, s.durationMinutes)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatDuration(s.durationMinutes)}</span>
                        <span aria-hidden="true">·</span>
                        <span className={`font-medium ${getStatusTextClass(s.status)}`}>
                          {s.status}
                        </span>
                        {conflicts.length > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 font-medium text-[#D92228]">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              {visitorMode ? 'Surgeon overlap' : `Overlap with ${conflicts[0].surgery.patientName}`}
                            </span>
                          </>
                        )}
                      </div>

                      <h4 className="mt-1.5 font-display text-base font-semibold text-[#181E2E]">
                        {visitorMode ? `Booked · ${s.surgeonName}` : s.patientName}
                      </h4>
                      <p className="mt-0.5 text-sm text-[#334155]">
                        {formatProcedureDisplay(s.procedureType, s.procedureOther)}
                        {!visitorMode && (
                          <>
                            <span className="text-[#98A2B3] mx-1.5">·</span>
                            <span className="font-mono tabular-nums">
                              {s.graftCount.toLocaleString()} grafts
                            </span>
                          </>
                        )}
                      </p>
                    </div>

                    {!visitorMode && (
                      <button
                        type="button"
                        onClick={() => onOpenSurgery(s)}
                        className="px-3 py-1.5 text-xs font-medium text-[#232C8A] bg-[#EEF0FA] hover:bg-[#E1E5F6] rounded-lg transition-colors whitespace-nowrap shrink-0"
                      >
                        {canEdit ? 'Edit / Reschedule' : 'View Details'}
                      </button>
                    )}
                  </div>

                  {!visitorMode && (
                    <div className="mt-4 pt-4 border-t border-[#F1F3F6] grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                      <div>
                        <div className="text-[#7B8599]">Surgical Team</div>
                        <div className="mt-1 text-[#181E2E] font-medium">{s.surgeonName}</div>
                        {s.assistantName && (
                          <div className="text-[#586276]">Asst: {s.assistantName}</div>
                        )}
                        {s.referredBy && (
                          <div className="text-[#586276] mt-0.5">Ref: {s.referredBy}</div>
                        )}
                      </div>

                      <div>
                        <div className="text-[#7B8599]">Patient Contact (ID)</div>
                        <div className="mt-1 font-mono tabular-nums text-[#181E2E]">
                          {formatPhonePretty(s.patientPhone, s.patientPhoneCountry)}
                        </div>
                        <div className="mt-1.5 flex items-center gap-3">
                          <a
                            href={`tel:${s.patientPhone}`}
                            className="inline-flex items-center gap-1 text-[#232C8A] hover:underline"
                          >
                            <Phone className="w-3 h-3" />
                            Call
                          </a>
                          <a
                            href={whatsappLink(s.patientPhone)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[#15803D] hover:underline"
                          >
                            <MessageCircle className="w-3 h-3" />
                            WhatsApp
                          </a>
                        </div>
                      </div>

                      <div>
                        <div className="text-[#7B8599]">Financial Summary</div>
                        <div className="mt-1 space-y-0.5 font-mono tabular-nums">
                          <div className="flex justify-between gap-2">
                            <span className="font-sans text-[#586276]">Total</span>
                            <span className="text-[#181E2E] font-medium">
                              {formatMoney(s.totalCharges, settings.currency)}
                            </span>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span className="font-sans text-[#586276]">Advance</span>
                            <span className="text-[#15803D]">
                              {formatMoney(s.advancePayment, settings.currency)}
                            </span>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span className="font-sans text-[#586276]">Balance</span>
                            <span
                              className={
                                s.remainingBalance > 0
                                  ? 'text-[#B45309] font-semibold'
                                  : 'text-[#15803D]'
                              }
                            >
                              {formatMoney(s.remainingBalance, settings.currency)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {!visitorMode && s.remarks && (
                    <div className="mt-3 pt-3 border-t border-[#F1F3F6] text-xs text-[#586276]">
                      <span className="font-medium text-[#334155]">Remarks: </span>
                      {s.remarks}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
