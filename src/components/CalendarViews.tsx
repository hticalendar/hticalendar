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
import { CalendarDays, Clock, Pencil, Plus, X } from 'lucide-react';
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
  getAllDoctorProcedureSplits,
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
  onEditSurgery: (surgery: Surgery) => void;
  onCreateAt: (dateStr: string, startTime?: string) => void;
  onQuickReschedule: (surgery: Surgery, newDateStr: string) => void;
}

const WEEKDAY_HEADERS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAY_SHORT = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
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

function compactDoctorName(name: string): string {
  const cleaned = name.replace(/^Dr\.?\s+/i, '').trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'Doctor';
  if (parts[0].length <= 2 && parts.length >= 2) return parts[1];
  return parts[0];
}

function getDoctorProcedureSplits(surgery: Surgery): { surgeonName: string; procedure: string }[] {
  return getAllDoctorProcedureSplits(surgery);
}

function hasMultiDoctorSplits(surgery: Surgery): boolean {
  return getAllDoctorProcedureSplits(surgery).length > 1;
}

function renderDoctorProcedureLines(
  surgery: Surgery,
  surgeons: Surgeon[],
  compact = false
) {
  const splits = getDoctorProcedureSplits(surgery);
  if (splits.length === 0) return null;

  if (compact) {
    return (
      <div className="space-y-[1px] mt-0.5">
        {splits.map((dp, idx) => {
          const dpPal = getSurgeonPalette(dp.surgeonName, surgeons);
          return (
            <div
              key={`${dp.surgeonName}-${dp.procedure}-${idx}`}
              className="flex items-center gap-1 min-w-0 leading-tight text-[9px] font-semibold"
            >
              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dpPal.swatch}`} />
              <span className="truncate">
                <strong className="font-extrabold">{dp.procedure}</strong> — Dr. {compactDoctorName(dp.surgeonName)}
              </span>
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div className="space-y-1">
      {splits.map((dp, idx) => {
        const dpPal = getSurgeonPalette(dp.surgeonName, surgeons);
        return (
          <div
            key={`${dp.surgeonName}-${dp.procedure}-${idx}`}
            className={`flex items-center gap-1.5 min-w-0 leading-snug text-[11px] ${
              idx > 0 ? 'pt-1 border-t border-black/10' : ''
            }`}
          >
            <span className={`w-2 h-2 rounded-full shrink-0 ${dpPal.swatch}`} />
            <span className="truncate">
              <strong className="font-extrabold">{dp.procedure}</strong>
              {' — '}
              <span className="font-semibold">{dp.surgeonName}</span>
            </span>
          </div>
        );
      })}
    </div>
  );
}

function tinySurgeryLabel(surgery: Surgery, visitorMode: boolean): string {
  if (!visitorMode && surgery.patientName && surgery.patientName !== 'Booked Slot') {
    const first = surgery.patientName.trim().split(/\s+/)[0];
    if (first) return first.slice(0, 8);
  }
  const proc = (surgery.procedureType || '').toLowerCase();
  if (proc.includes('hybrid')) return 'Hybrid';
  if (proc.includes('fut + fue')) return 'FUT+FUE';
  if (proc.includes('fut + chin')) return 'FUT+Chn';
  if (proc.includes('head + chin + chest')) return 'FUE 3x';
  if (proc.includes('head + chin')) return 'FUE+Chn';
  if (proc.includes('head + chest')) return 'FUE+Chs';
  if (proc.includes('beard')) return 'Beard';
  if (proc.includes('mustache')) return 'Must.';
  if (proc.includes('chin')) return 'Chin';
  if (proc.includes('chest')) return 'Chest';
  if (proc.includes('scar')) return 'Scar';
  if (proc.startsWith('fut')) return 'FUT';
  if (proc.startsWith('fue')) return 'FUE';
  return (surgery.procedureOther || surgery.procedureType || 'Case').slice(0, 7);
}

export function CalendarViews({
  mode,
  currentDate,
  surgeries,
  surgeons,
  settings,
  canEdit,
  visitorMode = false,
  onSelectDate,
  onSwitchToDay,
  onOpenSurgery,
  onEditSurgery,
  onCreateAt,
  onQuickReschedule,
}: CalendarViewsProps) {
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverDate, setDragOverDate] = useState<string | null>(null);
  const [mobilePopupDateStr, setMobilePopupDateStr] = useState<string | null>(null);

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

  // ==================== MONTH VIEW ====================
  if (mode === 'month') {
    const monthStart = startOfMonth(currentDate);
    const monthEnd = endOfMonth(currentDate);
    const gridStart = startOfWeek(monthStart, { weekStartsOn: 0 });
    const gridEnd = endOfWeek(monthEnd, { weekStartsOn: 0 });

    const days: Date[] = [];
    for (let d = gridStart; d <= gridEnd; d = addDays(d, 1)) {
      days.push(d);
    }

    const selectedDateStr = format(currentDate, 'yyyy-MM-dd');
    const selectedDayCases = surgeriesByDate.get(selectedDateStr) || [];

    return (
      <div className="space-y-3">
        {/* MOBILE MONTH VIEW: Fits 100% inside one phone screen (NO horizontal sliding!) */}
        <div className="md:hidden space-y-3">
          <div className="bg-white border border-[#C9DAF0] rounded-3xl overflow-hidden shadow-[0_8px_26px_rgba(11,53,138,0.10)]">
            <div className="grid grid-cols-7 border-b border-[#D4E3F6] bg-[#E8F1FC]">
              {WEEKDAY_SHORT.map((label, idx) => (
                <div
                  key={`${label}-${idx}`}
                  className={`py-2 text-center text-[11px] font-extrabold ${
                    idx === 0 || idx === 6 ? 'text-[#B4232C]' : 'text-[#0A2F7C]'
                  }`}
                >
                  {label}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 divide-x divide-y divide-[#E6EFFA]">
              {days.map((day) => {
                const dateStr = format(day, 'yyyy-MM-dd');
                const dayCases = surgeriesByDate.get(dateStr) || [];
                const activeCases = dayCases.filter((c) => c.status !== 'Cancelled');
                const inMonth = isSameMonth(day, currentDate);
                const today = isToday(day);
                const selected = isSameDay(day, currentDate);

                return (
                  <button
                    key={dateStr}
                    type="button"
                    onClick={() => {
                      onSelectDate(day);
                      setMobilePopupDateStr(dateStr);
                    }}
                    className={`min-h-[68px] p-[3px] flex flex-col items-stretch justify-start gap-[2px] min-w-0 overflow-hidden transition-colors ${
                      selected
                        ? 'bg-[#DCEAFB] ring-2 ring-inset ring-[#0A2F7C]'
                        : today
                        ? 'bg-[#EEF5FE]'
                        : !inMonth
                        ? 'bg-[#F3F6FB]'
                        : 'bg-white active:bg-[#E8F1FC]'
                    }`}
                  >
                    <div className="flex items-center justify-center">
                      <span
                        className={`inline-flex items-center justify-center w-5 h-5 rounded-full font-mono tabular-nums text-[10.5px] font-extrabold leading-none ${
                          today
                            ? 'bg-[#0A2F7C] text-white'
                            : selected
                            ? 'text-[#0A2F7C]'
                            : inMonth
                            ? 'text-[#0C2046]'
                            : 'text-[#8FA3C2]'
                        }`}
                      >
                        {format(day, 'd')}
                      </span>
                    </div>

                    {activeCases.length > 0 && (
                      <div className="flex flex-col gap-[2px] w-full min-w-0">
                        {activeCases.slice(0, 3).map((c) => {
                          const pal = getAppointmentPalette(c, surgeons);
                          const chipSize =
                            activeCases.length === 1
                              ? 'px-[3px] py-[4px] text-[8.5px] leading-tight'
                              : activeCases.length === 2
                              ? 'px-[3px] py-[2px] text-[8px] leading-[1.15]'
                              : 'px-[3px] py-[1px] text-[7.5px] leading-[1.1]';
                          return (
                            <span
                              key={c.id}
                              className={`w-full rounded-[4px] border font-extrabold truncate text-left ${chipSize} ${pal.bg} ${pal.border} ${pal.text}`}
                            >
                              {tinySurgeryLabel(c, visitorMode)}
                            </span>
                          );
                        })}
                        {activeCases.length > 3 && (
                          <span className="text-[7.5px] font-mono font-extrabold text-[#0A2F7C] leading-none text-center">
                            +{activeCases.length - 3} more
                          </span>
                        )}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Centered Popup Modal when tapping any date cell in Mobile Month View */}
          {mobilePopupDateStr && (() => {
            const popupDate = new Date(`${mobilePopupDateStr}T12:00:00`);
            const popupCases = surgeriesByDate.get(mobilePopupDateStr) || [];
            return (
              <div
                className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#071A40]/55 backdrop-blur-xs"
                role="dialog"
                aria-modal="true"
                aria-label={`Surgeries on ${format(popupDate, 'MMM d, yyyy')}`}
                onClick={() => setMobilePopupDateStr(null)}
              >
                <div
                  className="w-full max-w-md max-h-[82vh] bg-white rounded-3xl border border-[#C9DAF0] shadow-[0_22px_54px_rgba(7,26,64,0.32)] flex flex-col overflow-hidden"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="px-4 py-3.5 bg-gradient-to-r from-[#0A2F7C] via-[#1242A3] to-[#0A2F7C] text-white flex items-center justify-between gap-2 shrink-0">
                    <div className="min-w-0">
                      <h3 className="font-display text-sm font-extrabold leading-tight truncate">
                        {format(popupDate, 'EEEE, MMM d, yyyy')}
                      </h3>
                      <p className="text-[11px] text-white/85">
                        {popupCases.length}{' '}
                        {popupCases.length === 1 ? 'surgery' : 'surgeries'} scheduled
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setMobilePopupDateStr(null)}
                      className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0"
                      aria-label="Close date popup"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex-1 overflow-y-auto p-3 space-y-2 bg-[#F4F8FE]">
                    {popupCases.length === 0 ? (
                      <div className="py-8 px-4 text-center space-y-3">
                        <p className="text-xs font-semibold text-[#3C5682]">
                          No surgeries scheduled on this date.
                        </p>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => {
                              const dStr = mobilePopupDateStr;
                              setMobilePopupDateStr(null);
                              onCreateAt(dStr);
                            }}
                            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#0A2F7C] rounded-full shadow-xs"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add Surgery</span>
                          </button>
                        )}
                      </div>
                    ) : (
                      popupCases.map((s) => {
                        const palette = getAppointmentPalette(s, surgeons);
                        const isCancelled = s.status === 'Cancelled';
                        const hasSplits = hasMultiDoctorSplits(s);
                        const procHeading = `${formatProcedureDisplay(s.procedureType, s.procedureOther)}${
                          s.graftCount > 0 ? ` · ${s.graftCount.toLocaleString()} grafts` : ''
                        }`;
                        return (
                          <div
                            key={s.id}
                            onClick={() => {
                              setMobilePopupDateStr(null);
                              onOpenSurgery(s);
                            }}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                setMobilePopupDateStr(null);
                                onOpenSurgery(s);
                              }
                            }}
                            className={`rounded-2xl border p-3 flex items-start justify-between gap-2.5 cursor-pointer shadow-xs ${
                              isCancelled
                                ? 'bg-[#F3F5F9] border-[#CBD5E1] text-[#64748B] line-through'
                                : `${palette.bg} ${palette.border} ${palette.text}`
                            }`}
                          >
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono tabular-nums font-bold">
                                <span>{formatTimeRange(s.startTime, s.durationMinutes)}</span>
                                {!visitorMode && s.mrNumber && (
                                  <span className="px-1.5 py-0.2 rounded-full bg-white/80 text-[#0A2F7C]">
                                    MR {s.mrNumber}
                                  </span>
                                )}
                              </div>
                              {!visitorMode && (
                                <div className="text-sm font-extrabold truncate leading-tight">
                                  {s.patientName}
                                </div>
                              )}
                              <div className={`${visitorMode ? 'text-sm' : 'text-[13px]'} font-extrabold leading-snug`}>
                                {procHeading}
                              </div>
                              {hasSplits ? (
                                <div className="bg-white/70 rounded-xl px-2.5 py-1.5 border border-white/80">
                                  {renderDoctorProcedureLines(s, surgeons, false)}
                                </div>
                              ) : (
                                <div className="text-xs font-semibold opacity-95 truncate">
                                  {s.surgeonName}
                                </div>
                              )}
                              <div className="text-[10.5px] font-bold opacity-80">
                                {s.status}
                              </div>
                            </div>
                            {!visitorMode && canEdit && !isCancelled && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setMobilePopupDateStr(null);
                                  onEditSurgery(s);
                                }}
                                className="p-2 rounded-full bg-white/90 text-[#0A2F7C] border border-[#C5D8F2] shrink-0"
                                aria-label="Edit appointment"
                                title="Edit appointment"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>

                  <div className="px-4 py-3 bg-white border-t border-[#DCE7F6] flex items-center justify-between gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setMobilePopupDateStr(null);
                        onSwitchToDay(popupDate);
                      }}
                      className="flex-1 py-2 text-xs font-bold text-[#0A2F7C] bg-[#DCEAFB] hover:bg-[#CBE0FA] border border-[#BFD6F4] rounded-full"
                    >
                      Open Day View
                    </button>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => {
                          const dStr = mobilePopupDateStr;
                          setMobilePopupDateStr(null);
                          onCreateAt(dStr);
                        }}
                        className="flex-1 inline-flex items-center justify-center gap-1 py-2 text-xs font-bold text-white bg-[#0A2F7C] hover:bg-[#082563] rounded-full"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Surgery</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Selected Day Cases List right below Mobile Month Grid */}
          <div className="bg-white border border-[#C9DAF0] rounded-3xl overflow-hidden shadow-[0_6px_20px_rgba(11,53,138,0.08)]">
            <div className="px-4 py-3 bg-[#E8F1FC] border-b border-[#D4E3F6] flex items-center justify-between gap-2">
              <div>
                <h4 className="font-display text-xs font-extrabold text-[#0A2F7C]">
                  {format(currentDate, 'EEE, MMM d, yyyy')}
                </h4>
                <p className="text-[11px] font-medium text-[#3C5682]">
                  {selectedDayCases.length}{' '}
                  {selectedDayCases.length === 1 ? 'surgery' : 'surgeries'} · Tap to view details
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => onCreateAt(selectedDateStr)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold text-white bg-[#0A2F7C] rounded-full"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onSwitchToDay(currentDate)}
                  className="px-2.5 py-1.5 text-[11px] font-bold text-[#0A2F7C] bg-white border border-[#C5D8F2] rounded-full"
                >
                  Day View
                </button>
              </div>
            </div>

            {selectedDayCases.length === 0 ? (
              <div className="p-5 text-center text-xs font-medium text-[#4C6288]">
                No surgeries scheduled on this date.
              </div>
            ) : (
              <div className="divide-y divide-[#E8F0FA]">
                {selectedDayCases.map((s) => {
                  const palette = getAppointmentPalette(s, surgeons);
                  const hasSplits = hasMultiDoctorSplits(s);
                  const procHeading = `${formatProcedureDisplay(s.procedureType, s.procedureOther)}${
                    s.graftCount > 0 ? ` · ${s.graftCount.toLocaleString()} grafts` : ''
                  }`;
                  return (
                    <div
                      key={s.id}
                      onClick={() => onOpenSurgery(s)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') onOpenSurgery(s);
                      }}
                      className={`px-4 py-3 flex items-start justify-between gap-3 cursor-pointer transition-colors ${palette.bg} border-b border-white/60 active:brightness-95`}
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${palette.swatch}`} />
                          <span className={`font-mono tabular-nums text-[11px] font-bold ${palette.text}`}>
                            {formatTimeRange(s.startTime, s.durationMinutes)}
                          </span>
                        </div>
                        {!visitorMode && (
                          <div className="text-sm font-extrabold text-[#0C2046] truncate">
                            {s.patientName}
                          </div>
                        )}
                        <div className={`${visitorMode ? 'text-sm' : 'text-[13px]'} font-extrabold leading-snug ${palette.text}`}>
                          {procHeading}
                        </div>
                        {!visitorMode && s.mrNumber && (
                          <div className="text-[11px] font-mono font-bold text-[#0A2F7C]">
                            MR: {s.mrNumber}
                          </div>
                        )}
                        {hasSplits ? (
                          <div className="bg-white/75 rounded-xl px-2.5 py-1.5 border border-white/90 text-[#10244D]">
                            {renderDoctorProcedureLines(s, surgeons, false)}
                          </div>
                        ) : (
                          <div className="text-xs font-semibold text-[#10244D] truncate">
                            {s.surgeonName}
                          </div>
                        )}
                      </div>
                      {!visitorMode && canEdit && s.status !== 'Cancelled' && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onEditSurgery(s);
                          }}
                          className="p-2 rounded-full bg-[#EEF4FC] text-[#0A2F7C] border border-[#C5D8F2] shrink-0"
                          aria-label="Edit appointment"
                          title="Edit appointment"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* DESKTOP MONTH VIEW: Spacious 7-column grid */}
        <div className="hidden md:block bg-white border border-[#C9DAF0] rounded-3xl overflow-hidden shadow-[0_8px_28px_rgba(11,53,138,0.09)]">
          <div className="grid grid-cols-7 border-b border-[#D4E3F6] bg-[#E8F1FC]">
            {WEEKDAY_HEADERS.map((label, idx) => (
              <div
                key={label}
                className={`px-3 py-2.5 text-xs font-extrabold text-left ${
                  idx === 0 || idx === 6 ? 'text-[#B4232C]' : 'text-[#0A2F7C]'
                }`}
              >
                {label}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-[#E2ECF8]">
            {days.map((day) => {
              const dateStr = format(day, 'yyyy-MM-dd');
              const dayCases = surgeriesByDate.get(dateStr) || [];
              const inMonth = isSameMonth(day, currentDate);
              const today = isToday(day);
              const isWeekend = day.getDay() === 0 || day.getDay() === 6;
              const isDropTarget = dragOverDate === dateStr;

              return (
                <div
                  key={dateStr}
                  onDragOver={(e) => handleDragOver(e, dateStr)}
                  onDragLeave={() => {
                    if (dragOverDate === dateStr) setDragOverDate(null);
                  }}
                  onDrop={(e) => handleDrop(e, dateStr)}
                  className={`min-h-[136px] p-2 flex flex-col group transition-colors ${
                    isDropTarget
                      ? 'bg-[#D6E5FA]'
                      : today
                      ? 'bg-[#EAF3FD]'
                      : !inMonth
                      ? 'bg-[#F3F6FB]'
                      : isWeekend
                      ? 'bg-[#F8FAFE]'
                      : 'bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 mb-1.5">
                    <button
                      type="button"
                      onClick={() => onSwitchToDay(day)}
                      className={`inline-flex items-center justify-center min-w-[26px] h-[26px] px-1.5 rounded-full text-xs font-mono tabular-nums font-bold transition-colors ${
                        today
                          ? 'bg-[#0A2F7C] text-white shadow-xs'
                          : inMonth
                          ? 'text-[#0C2046] hover:bg-[#DCEAFB]'
                          : 'text-[#8FA3C2] hover:bg-[#EDF4FC]'
                      }`}
                      title={`Open day view for ${format(day, 'MMM d, yyyy')}`}
                    >
                      {format(day, 'd')}
                    </button>

                    <div className="flex items-center gap-1">
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => onCreateAt(dateStr)}
                          className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded-full text-[#3C5682] hover:text-[#0A2F7C] hover:bg-[#DCEAFB] transition-opacity"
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
                      const isCancelled = s.status === 'Cancelled';
                      const compact = dayCases.length > 3;
                      const hasSplits = hasMultiDoctorSplits(s);

                      return (
                        <div
                          key={s.id}
                          draggable={canEdit && !isCancelled}
                          onDragStart={(e) => handleDragStart(e, s)}
                          onDragEnd={handleDragEnd}
                          onClick={() => onOpenSurgery(s)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') onOpenSurgery(s);
                          }}
                          className={`group/chip w-full text-left rounded-lg border leading-tight cursor-pointer transition-colors ${
                            compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-1.5 py-1 text-[11px]'
                          } ${
                            isCancelled
                              ? 'bg-[#F3F5F9] border-[#CBD5E1] text-[#64748B] line-through'
                              : `${palette.bg} ${palette.border} ${palette.text} hover:brightness-[0.96]`
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 min-w-0">
                            <span className="font-mono tabular-nums font-bold shrink-0">
                              {formatTime12h(s.startTime).replace(':00 ', '').replace(' AM', 'a').replace(' PM', 'p')}
                            </span>
                            <div className="flex items-center gap-0.5 shrink-0">
                              {!visitorMode && canEdit && !isCancelled && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onEditSurgery(s);
                                  }}
                                  className="opacity-0 group-hover/chip:opacity-100 p-0.5 rounded bg-white/80 hover:bg-white transition-opacity"
                                  aria-label="Edit appointment"
                                  title="Edit appointment"
                                >
                                  <Pencil className="w-2.5 h-2.5" />
                                </button>
                              )}
                            </div>
                          </div>
                          <div className="font-bold truncate">
                            {visitorMode
                              ? formatProcedureShort(s.procedureType, s.procedureOther)
                              : s.patientName}
                          </div>
                          {!compact && !visitorMode && s.mrNumber && (
                            <div className="text-[9.5px] font-mono tabular-nums font-bold opacity-90 truncate">
                              MR: {s.mrNumber}
                            </div>
                          )}
                          {!compact && (hasSplits ? (
                            renderDoctorProcedureLines(s, surgeons, true)
                          ) : (
                            <div className="text-[10px] font-medium opacity-85 truncate">
                              {visitorMode
                                ? compactDoctorName(s.surgeonName)
                                : `${formatProcedureShort(s.procedureType, s.procedureOther)} · ${compactDoctorName(s.surgeonName)}`}
                            </div>
                          ))}
                        </div>
                      );
                    })}

                    {dayCases.length > 6 && (
                      <button
                        type="button"
                        onClick={() => onSwitchToDay(day)}
                        className="w-full text-left px-1.5 py-0.5 text-[11px] font-bold text-[#0A2F7C] hover:underline"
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
    );
  }

  // Time grid bounds for Week and Day views
  const openHour = Math.max(0, Math.min(20, settings.openHour));
  const closeHour = Math.max(openHour + 2, Math.min(24, settings.closeHour));
  const hours = Array.from({ length: closeHour - openHour }, (_, i) => openHour + i);
  const gridHeight = hours.length * HOUR_HEIGHT;
  const startMinutesOfGrid = openHour * 60;

  // ==================== WEEK VIEW ====================
  if (mode === 'week') {
    const weekStart = startOfWeek(currentDate, { weekStartsOn: 0 });
    const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

    return (
      <>
        {/* MOBILE WEEK VIEW: 7-day strip + self-contained day cards with adaptive sizing (fewer = larger, more = compact) */}
        <div className="md:hidden space-y-2.5">
          {/* Compact 7-day overview strip showing exact day alignment at a glance */}
          <div className="bg-white border border-[#C9DAF0] rounded-2xl p-1.5 shadow-[0_4px_16px_rgba(11,53,138,0.07)] grid grid-cols-7 gap-1">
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
                  className={`py-1.5 px-0.5 rounded-xl flex flex-col items-center gap-0.5 transition-colors ${
                    today
                      ? 'bg-[#0A2F7C] text-white'
                      : selected
                      ? 'bg-[#DCEAFB] text-[#0A2F7C]'
                      : count > 0
                      ? 'bg-[#EDF4FE] text-[#0A2F7C] border border-[#BFD6F4]'
                      : 'text-[#5A7094]'
                  }`}
                >
                  <span className="text-[9.5px] font-bold uppercase leading-none">
                    {format(day, 'EEE').slice(0, 3)}
                  </span>
                  <span className="font-mono tabular-nums text-xs font-extrabold leading-tight">
                    {format(day, 'd')}
                  </span>
                  <span
                    className={`min-w-[14px] h-[14px] px-1 rounded-full font-mono tabular-nums text-[9px] font-extrabold flex items-center justify-center leading-none ${
                      count > 0
                        ? today
                          ? 'bg-white text-[#0A2F7C]'
                          : 'bg-[#0A2F7C] text-white'
                        : 'text-transparent'
                    }`}
                  >
                    {count > 0 ? count : '0'}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Individual day cards — each surgery sits strictly inside its own day block */}
          <div className="space-y-2">
            {weekDays.map((day) => {
              const dateStr = format(day, 'yyyy-MM-dd');
              const dayCases = surgeriesByDate.get(dateStr) || [];
              const today = isToday(day);
              const hasCases = dayCases.length > 0;
              const isSingle = dayCases.length === 1;
              const isDouble = dayCases.length === 2;

              return (
                <div
                  key={dateStr}
                  className={`rounded-2xl border overflow-hidden transition-colors ${
                    hasCases
                      ? 'bg-white border-[#9FBFEC] shadow-[0_6px_18px_rgba(11,53,138,0.10)]'
                      : today
                      ? 'bg-[#EEF5FE] border-[#C5D8F2]'
                      : 'bg-white/90 border-[#DDE7F5]'
                  }`}
                >
                  <div
                    className={`px-3 flex items-center justify-between gap-2 ${
                      hasCases
                        ? 'py-2 bg-[#E8F1FC] border-b border-[#CFE0F5]'
                        : 'py-1.5'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSwitchToDay(day)}
                      className="inline-flex items-center gap-2 min-w-0"
                    >
                      <span
                        className={`inline-flex items-center justify-center rounded-full font-mono tabular-nums font-extrabold shrink-0 ${
                          hasCases ? 'w-7 h-7 text-xs' : 'w-6 h-6 text-[11px]'
                        } ${
                          today
                            ? 'bg-[#0A2F7C] text-white'
                            : hasCases
                            ? 'bg-white text-[#0A2F7C] border border-[#BFD6F4]'
                            : 'bg-[#EEF4FC] text-[#5A7094]'
                        }`}
                      >
                        {format(day, 'd')}
                      </span>
                      <span
                        className={`truncate ${
                          hasCases
                            ? 'text-xs font-extrabold text-[#0A2F7C]'
                            : today
                            ? 'text-xs font-bold text-[#0A2F7C]'
                            : 'text-[11.5px] font-semibold text-[#5A7094]'
                        }`}
                      >
                        {format(day, 'EEEE, MMM d')}
                        {today ? ' · Today' : ''}
                      </span>
                    </button>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`text-[10.5px] font-mono font-bold ${
                          hasCases
                            ? 'px-2 py-0.5 rounded-full bg-[#0A2F7C] text-white'
                            : 'text-[#8497B5]'
                        }`}
                      >
                        {hasCases ? `${dayCases.length} booked` : 'Open'}
                      </span>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => onCreateAt(dateStr)}
                          className="p-1 rounded-full bg-white text-[#0A2F7C] border border-[#C5D8F2]"
                          aria-label={`Add surgery on ${dateStr}`}
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>

                  {hasCases && (
                    <div
                      className={
                        isSingle
                          ? 'p-2.5'
                          : isDouble
                          ? 'p-2 space-y-1.5'
                          : 'p-2 space-y-1'
                      }
                    >
                      {dayCases.map((s) => {
                        const palette = getAppointmentPalette(s, surgeons);
                        const isCancelled = s.status === 'Cancelled';
                        const hasSplits = hasMultiDoctorSplits(s);
                        const procHeading = `${formatProcedureDisplay(s.procedureType, s.procedureOther)}${
                          s.graftCount > 0 ? ` · ${s.graftCount.toLocaleString()} grafts` : ''
                        }`;

                        return (
                          <div
                            key={s.id}
                            onClick={() => onOpenSurgery(s)}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') onOpenSurgery(s);
                            }}
                            className={`rounded-xl border flex items-start justify-between gap-2.5 cursor-pointer transition-colors ${
                              isSingle
                                ? 'px-3.5 py-3'
                                : isDouble
                                ? 'px-3 py-2'
                                : 'px-2.5 py-1.5'
                            } ${
                              isCancelled
                                ? 'bg-[#F3F5F9] border-[#CBD5E1] text-[#64748B] line-through'
                                : `${palette.bg} ${palette.border} ${palette.text}`
                            }`}
                          >
                            <div className="min-w-0 flex-1 space-y-1">
                              <div
                                className={`flex flex-wrap items-center gap-1.5 font-mono tabular-nums font-bold ${
                                  isSingle ? 'text-xs' : isDouble ? 'text-[10.5px]' : 'text-[10px]'
                                }`}
                              >
                                <span>{formatTimeRange(s.startTime, s.durationMinutes)}</span>
                                {!visitorMode && s.mrNumber && (
                                  <span className="px-1.5 py-0.2 rounded-full bg-white/80 text-[#0A2F7C]">
                                    MR {s.mrNumber}
                                  </span>
                                )}
                                {isSingle && (
                                  <span className="px-2 py-0.5 rounded-full bg-white/85 text-[#0A2F7C] font-sans text-[10px] font-bold">
                                    {s.status}
                                  </span>
                                )}
                              </div>
                              {!visitorMode && (
                                <div
                                  className={`font-extrabold truncate ${
                                    isSingle
                                      ? 'text-[15px] leading-tight'
                                      : isDouble
                                      ? 'text-xs'
                                      : 'text-[11px]'
                                  }`}
                                >
                                  {s.patientName}
                                </div>
                              )}
                              <div
                                className={`font-extrabold leading-snug ${
                                  isSingle
                                    ? visitorMode ? 'text-[15px]' : 'text-[13px]'
                                    : isDouble
                                    ? 'text-xs'
                                    : 'text-[11px]'
                                }`}
                              >
                                {procHeading}
                              </div>
                              {hasSplits ? (
                                <div className="bg-white/70 rounded-xl px-2.5 py-1.5 border border-white/85">
                                  {renderDoctorProcedureLines(s, surgeons, !isSingle)}
                                </div>
                              ) : (
                                <div
                                  className={`font-semibold opacity-95 truncate ${
                                    isSingle
                                      ? 'text-xs'
                                      : isDouble
                                      ? 'text-[11px]'
                                      : 'text-[10px]'
                                  }`}
                                >
                                  {s.surgeonName}
                                </div>
                              )}
                            </div>
                            {!visitorMode && canEdit && !isCancelled && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onEditSurgery(s);
                                }}
                                className={`rounded-full bg-white/90 text-[#0A2F7C] border border-[#C5D8F2] shrink-0 ${
                                  isSingle ? 'p-2' : 'p-1.5'
                                }`}
                                aria-label="Edit appointment"
                                title="Edit appointment"
                              >
                                <Pencil className={isSingle ? 'w-4 h-4' : 'w-3 h-3'} />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* DESKTOP WEEK VIEW: Full 7-day time grid */}
        <div className="hidden md:block bg-white border border-[#C9DAF0] rounded-3xl overflow-hidden shadow-[0_8px_28px_rgba(11,53,138,0.09)]">
          <div className="overflow-x-auto">
            <div className="min-w-[820px]">
              <div className="grid grid-cols-[68px_repeat(7,minmax(0,1fr))] border-b border-[#D4E3F6] bg-[#E8F1FC]">
                <div className="p-2 text-[11px] font-mono font-bold text-[#3C5682] flex items-end justify-center">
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
                      className={`px-2 py-2.5 text-left border-l border-[#D4E3F6] hover:bg-[#D8E7FA] transition-colors ${
                        today ? 'bg-[#DCEAFB]' : selected ? 'bg-[#E3EEFB]' : ''
                      }`}
                    >
                      <div className="text-[11px] font-bold text-[#0A2F7C]">{format(day, 'EEE')}</div>
                      <div className="flex items-center justify-between gap-1 mt-0.5">
                        <span
                          className={`inline-flex items-center justify-center min-w-[26px] h-[26px] px-1.5 rounded-full font-mono tabular-nums text-xs font-bold ${
                            today ? 'bg-[#0A2F7C] text-white' : 'text-[#0C2046]'
                          }`}
                        >
                          {format(day, 'd')}
                        </span>
                        {count > 0 && (
                          <span className="text-[11px] font-mono tabular-nums font-bold text-[#0A2F7C]">
                            {count} {count === 1 ? 'case' : 'cases'}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-[68px_repeat(7,minmax(0,1fr))]">
                <div className="relative bg-[#EFF5FC]" style={{ height: gridHeight }}>
                  {hours.map((hour, idx) => (
                    <div
                      key={hour}
                      className="absolute left-0 right-0 pr-2 text-right font-mono tabular-nums text-[11px] font-bold text-[#142952]"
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
                      className={`relative border-l border-[#E2ECF8] transition-colors ${
                        isDropTarget ? 'bg-[#DCEAFB]/60' : 'bg-white'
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
                          className={`absolute left-0 right-0 border-t border-[#EBF2FA] ${
                            idx % 2 === 0 ? 'bg-[#F8FBFF]' : 'bg-white'
                          } ${canEdit ? 'hover:bg-[#E8F1FC] cursor-pointer' : ''}`}
                          style={{ top: idx * HOUR_HEIGHT, height: HOUR_HEIGHT }}
                        />
                      ))}

                      {positioned.map(({ surgery: s, startMin, endMin, lane, totalLanes }) => {
                        const rawTop = ((startMin - startMinutesOfGrid) / 60) * HOUR_HEIGHT;
                        const rawHeight = ((endMin - startMin) / 60) * HOUR_HEIGHT;
                        const top = Math.max(0, Math.min(gridHeight - 28, rawTop));
                        const height = Math.max(44, Math.min(gridHeight - top, rawHeight));
                        const widthPct = 100 / totalLanes;
                        const leftPct = lane * widthPct;
                        const palette = getAppointmentPalette(s, surgeons);
                        const isCancelled = s.status === 'Cancelled';
                        const hasSplits = hasMultiDoctorSplits(s);

                        return (
                          <div
                            key={s.id}
                            draggable={canEdit && !isCancelled}
                            onDragStart={(e) => handleDragStart(e, s)}
                            onDragEnd={handleDragEnd}
                            onClick={(e) => {
                              e.stopPropagation();
                              onOpenSurgery(s);
                            }}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') onOpenSurgery(s);
                            }}
                            className={`group/wcard absolute box-border min-w-0 text-left rounded-lg border ring-1 ring-white shadow-xs p-1.5 overflow-hidden cursor-pointer transition-colors z-10 ${
                              isCancelled
                                ? 'bg-[#F3F5F9] border-[#CBD5E1] text-[#64748B] line-through'
                                : `${palette.bg} ${palette.border} ${palette.text} hover:brightness-[0.96]`
                            }`}
                            style={{
                              top: top + 1,
                              height: height - 2,
                              left: `calc(${leftPct}% + 2px)`,
                              width: `calc(${widthPct}% - 4px)`,
                            }}
                          >
                            <div className="flex items-center justify-between gap-1 text-[10px] font-mono tabular-nums font-bold">
                              <span className="truncate">{formatTime12h(s.startTime)}</span>
                              <div className="flex items-center gap-0.5 shrink-0">
                                {!visitorMode && canEdit && !isCancelled && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onEditSurgery(s);
                                    }}
                                    className="opacity-70 hover:opacity-100 p-0.5 rounded bg-white/80 hover:bg-white"
                                    aria-label="Edit appointment"
                                    title="Edit appointment"
                                  >
                                    <Pencil className="w-2.5 h-2.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                            <div className="text-xs font-bold truncate leading-tight mt-0.5">
                              {visitorMode
                                ? formatProcedureShort(s.procedureType, s.procedureOther)
                                : s.patientName}
                            </div>
                            {!visitorMode && s.mrNumber && height >= 56 && (
                              <div className="text-[9.5px] font-mono tabular-nums font-bold opacity-90 truncate leading-tight">
                                MR: {s.mrNumber}
                              </div>
                            )}
                            {height >= 68 && (hasSplits ? (
                              renderDoctorProcedureLines(s, surgeons, true)
                            ) : (
                              <div className="text-[10.5px] font-medium opacity-90 truncate mt-0.5">
                                {visitorMode
                                  ? s.surgeonName
                                  : formatProcedureShort(s.procedureType, s.procedureOther)}
                              </div>
                            ))}
                            {height >= 92 && !hasSplits && (
                              <div className="text-[10px] opacity-80 truncate mt-0.5">
                                {visitorMode
                                  ? s.graftCount > 0 ? `${s.graftCount.toLocaleString()} grafts` : ''
                                  : `${s.surgeonName}${s.graftCount > 0 ? ` · ${s.graftCount.toLocaleString()} grafts` : ''}`}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </>
    );
  }

  // ==================== DAY VIEW ====================
  const dateStr = format(currentDate, 'yyyy-MM-dd');
  const dayCases = surgeriesByDate.get(dateStr) || [];
  const positioned = layoutDaySurgeries(dayCases);

  const compactHourLabel = (hour: number) => {
    const period = hour >= 12 ? 'PM' : 'AM';
    const h12 = hour % 12 === 0 ? 12 : hour % 12;
    return `${h12} ${period}`;
  };

  const compactTimeShort = (time: string) => {
    const [hStr, mStr] = time.split(':');
    const h = Number(hStr);
    const m = Number(mStr);
    const period = h >= 12 ? 'p' : 'a';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return m === 0 ? `${h12}${period}` : `${h12}:${String(m).padStart(2, '0')}${period}`;
  };

  const doctorColMap = new Map<string, { key: string; name: string; cases: Surgery[] }>();
  for (const s of dayCases) {
    // Include dual-doctor surgeries inside EACH assigned primary doctor's column
    const assigned = new Map<string, string>();
    for (const dp of getDoctorProcedureSplits(s)) {
      const k = dp.surgeonName.trim().toLowerCase();
      if (k && !assigned.has(k)) assigned.set(k, dp.surgeonName);
    }
    const primaryKey = s.surgeonName.trim().toLowerCase() || 'unassigned';
    if (!assigned.has(primaryKey)) {
      assigned.set(primaryKey, s.surgeonName || 'Unassigned');
    }
    for (const [key, displayName] of assigned) {
      const existing = doctorColMap.get(key);
      if (existing) {
        if (!existing.cases.some((c) => c.id === s.id)) existing.cases.push(s);
      } else {
        doctorColMap.set(key, { key, name: displayName, cases: [s] });
      }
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

  const MOBILE_HOUR_HEIGHT = 58;
  const mobileGridHeight = hours.length * MOBILE_HOUR_HEIGHT;
  const useSingleColumnFallback = mobileDoctorCols.length === 0;
  const mobileColCount = Math.max(1, mobileDoctorCols.length);
  const mobileWrapStyle =
    mobileColCount > 3 ? { minWidth: `${44 + mobileColCount * 108}px` } : undefined;

  return (
    <div className="bg-white border border-[#C9DAF0] rounded-3xl overflow-hidden shadow-[0_8px_28px_rgba(11,53,138,0.09)]">
      <div className="px-4 sm:px-5 py-3.5 border-b border-[#DCE7F6] bg-gradient-to-r from-[#F3F8FF] via-white to-[#EDF4FC] flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-full bg-[#0A2F7C] text-white flex items-center justify-center shadow-[0_4px_12px_rgba(11,53,138,0.28)] shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="font-display text-sm sm:text-base font-extrabold text-[#0C2046] leading-tight">
              Operating Timeline
            </h3>
            <p className="text-[11px] sm:text-xs font-medium text-[#3C5682] truncate">
              {canEdit ? 'Tap card for details · Tap pencil icon to edit' : 'Tap any slot for details'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#DCEAFB] border border-[#BFD6F4] text-xs font-mono tabular-nums font-bold text-[#0A2F7C]">
            <CalendarDays className="w-3.5 h-3.5" />
            <span>
              {dayCases.length} booked {dayCases.length === 1 ? 'slot' : 'slots'}
            </span>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={() => onCreateAt(dateStr, '09:00')}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#0A2F7C] hover:bg-[#082563] text-white text-xs font-bold shadow-xs transition-colors"
              title="Add another surgery (can be same time for a different doctor)"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Slot</span>
            </button>
          )}
        </div>
      </div>

      {/* MOBILE DAY VIEW: 3 Doctors fit cleanly side-by-side in one phone screen */}
      <div className="md:hidden overflow-x-auto">
        <div className="w-full" style={mobileWrapStyle}>
          {!useSingleColumnFallback && (
            <div
              className="grid border-b border-[#D4E3F6] bg-[#E8F1FC]"
              style={{ gridTemplateColumns: `44px repeat(${mobileColCount}, minmax(0, 1fr))` }}
            >
              <div className="px-1 py-2 text-[9px] font-mono font-bold text-[#3C5682] flex items-center justify-center">
                TIME
              </div>
              {mobileDoctorCols.map((col) => {
                const pal = getSurgeonPalette(col.name, surgeons);
                return (
                  <div
                    key={col.key}
                    className="px-1 py-2 border-l border-[#D4E3F6] flex flex-col items-center justify-center text-center min-w-0"
                  >
                    <div className="inline-flex items-center gap-1 max-w-full">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${pal.swatch}`} />
                      <span className="text-[10.5px] font-extrabold text-[#0C2046] truncate">
                        {compactDoctorName(col.name)}
                      </span>
                    </div>
                    <span className="text-[9.5px] font-mono font-semibold text-[#3C5682]">
                      {col.cases.length} {col.cases.length === 1 ? 'case' : 'cases'}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          <div
            className="grid"
            style={{
              gridTemplateColumns: useSingleColumnFallback
                ? '44px minmax(0, 1fr)'
                : `44px repeat(${mobileColCount}, minmax(0, 1fr))`,
              height: mobileGridHeight,
            }}
          >
            <div className="relative bg-[#EFF5FC] border-r border-[#DCE7F6]">
              {hours.map((hour, idx) => (
                <div
                  key={hour}
                  className="absolute left-0 right-0 pr-1 text-right font-mono tabular-nums text-[10px] font-bold text-[#142952] whitespace-nowrap"
                  style={{ top: idx * MOBILE_HOUR_HEIGHT + 6 }}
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
                    className={`absolute left-0 right-0 border-t border-[#E6EFFA] px-2 ${
                      idx % 2 === 0 ? 'bg-[#F8FBFF]' : 'bg-white'
                    } ${canEdit ? 'active:bg-[#E3EEFB] cursor-pointer' : ''}`}
                    style={{ top: idx * MOBILE_HOUR_HEIGHT, height: MOBILE_HOUR_HEIGHT }}
                  />
                ))}
                <div className="absolute inset-0 flex items-start justify-center pt-16 px-4 pointer-events-none">
                  <span className="text-xs font-medium text-[#4C6288] text-center">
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
                    className={`relative bg-white ${colIdx > 0 ? 'border-l border-[#DCE7F6]' : ''}`}
                  >
                    {hours.map((hour, idx) => (
                      <div
                        key={hour}
                        onClick={() => {
                          if (!canEdit) return;
                          onCreateAt(dateStr, `${String(hour).padStart(2, '0')}:00`);
                        }}
                        className={`absolute left-0 right-0 border-t border-[#E6EFFA] ${
                          idx % 2 === 0 ? 'bg-[#F8FBFF]' : 'bg-white'
                        } ${canEdit ? 'active:bg-[#E3EEFB] cursor-pointer' : ''}`}
                        style={{ top: idx * MOBILE_HOUR_HEIGHT, height: MOBILE_HOUR_HEIGHT }}
                      />
                    ))}

                    {colPositioned.map(({ surgery: s, startMin, endMin, lane, totalLanes }) => {
                      const rawTop = ((startMin - startMinutesOfGrid) / 60) * MOBILE_HOUR_HEIGHT;
                      const rawHeight = ((endMin - startMin) / 60) * MOBILE_HOUR_HEIGHT;
                      const top = Math.max(0, Math.min(mobileGridHeight - 36, rawTop));
                      const height = Math.max(48, Math.min(mobileGridHeight - top, rawHeight));
                      const widthPct = 100 / totalLanes;
                      const leftPct = lane * widthPct;
                      const palette = getAppointmentPalette(s, surgeons);
                      const isCancelled = s.status === 'Cancelled';
                      const endHour = Math.floor(endMin / 60);
                      const endMinute = endMin % 60;
                      const endTimeStr = `${String(endHour % 24).padStart(2, '0')}:${String(endMinute).padStart(2, '0')}`;
                      const hasSplits = hasMultiDoctorSplits(s);
                      const isNarrowCol = mobileColCount >= 3 || totalLanes >= 2;
                      const procHeading = `${formatProcedureDisplay(s.procedureType, s.procedureOther)}${
                        s.graftCount > 0 ? ` · ${s.graftCount.toLocaleString()} grafts` : ''
                      }`;

                      return (
                        <div
                          key={`${col.key}-${s.id}`}
                          onClick={() => onOpenSurgery(s)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') onOpenSurgery(s);
                          }}
                          className={`absolute box-border min-w-0 text-left rounded-xl border ring-1 ring-white shadow-xs ${
                            isNarrowCol ? 'px-1.5 py-1' : 'px-2.5 py-2'
                          } overflow-hidden z-10 flex flex-col cursor-pointer active:brightness-95 transition-colors ${
                            isCancelled
                              ? 'bg-[#F3F5F9] border-[#CBD5E1] text-[#64748B] line-through'
                              : `${palette.bg} ${palette.border} ${palette.text}`
                          }`}
                          style={{
                            top: top + 1,
                            height: height - 2,
                            left: `calc(${leftPct}% + 2px)`,
                            width: `calc(${widthPct}% - 4px)`,
                          }}
                        >
                          <div className={`flex items-center justify-between gap-1 font-mono tabular-nums font-bold leading-tight ${
                            isNarrowCol ? 'text-[9.5px]' : 'text-[11px]'
                          }`}>
                            <span className="truncate">
                              {isNarrowCol
                                ? `${compactTimeShort(s.startTime)}–${compactTimeShort(endTimeStr)}`
                                : formatTimeRange(s.startTime, s.durationMinutes)}
                            </span>
                            {!visitorMode && canEdit && !isCancelled && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onEditSurgery(s);
                                }}
                                className="p-0.5 rounded-full bg-white/85 text-[#0A2F7C] shrink-0"
                                aria-label="Edit appointment"
                                title="Edit appointment"
                              >
                                <Pencil className="w-2.5 h-2.5" />
                              </button>
                            )}
                          </div>
                          {!visitorMode && (
                            <div className={`${isNarrowCol ? 'text-[11px]' : 'text-sm'} font-extrabold leading-tight mt-0.5 truncate`}>
                              {s.patientName}
                            </div>
                          )}
                          <div className={`${
                            isNarrowCol
                              ? 'text-[10px]'
                              : visitorMode ? 'text-[13px]' : 'text-[12.5px]'
                          } font-extrabold leading-snug mt-0.5 break-words`}>
                            {procHeading}
                          </div>
                          {height >= 72 && (hasSplits ? (
                            isNarrowCol ? (
                              <div className="mt-1">
                                {renderDoctorProcedureLines(s, surgeons, true)}
                              </div>
                            ) : (
                              <div className="mt-1.5 bg-white/70 rounded-xl px-2.5 py-1.5 border border-white/85">
                                {renderDoctorProcedureLines(s, surgeons, false)}
                              </div>
                            )
                          ) : (
                            <div className={`${isNarrowCol ? 'text-[9.5px]' : 'text-xs'} font-semibold opacity-95 leading-tight mt-1 truncate`}>
                              {s.surgeonName}
                            </div>
                          ))}
                          {height >= 110 && !visitorMode && s.mrNumber && (
                            <div className={`${isNarrowCol ? 'text-[9px]' : 'text-[10.5px]'} font-mono tabular-nums font-semibold opacity-80 leading-tight mt-1 truncate`}>
                              MR: {s.mrNumber} · {s.status}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* DESKTOP / TABLET DAY VIEW */}
      <div className="hidden md:block">
        <div className="grid grid-cols-[88px_minmax(0,1fr)]" style={{ height: gridHeight }}>
          <div className="relative bg-[#EFF5FC] border-r border-[#DCE7F6]">
            {hours.map((hour, idx) => (
              <div
                key={hour}
                className="absolute left-0 right-0 pr-3 text-right font-mono tabular-nums text-[12px] font-bold text-[#142952] whitespace-nowrap"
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
                className={`absolute left-0 right-0 border-t border-[#E6EFFA] px-3 ${
                  idx % 2 === 0 ? 'bg-[#F8FBFF]' : 'bg-white'
                } ${canEdit ? 'hover:bg-[#EAF3FD] cursor-pointer group' : ''}`}
                style={{ top: idx * HOUR_HEIGHT, height: HOUR_HEIGHT }}
              >
                {canEdit && (
                  <span className="opacity-0 group-hover:opacity-100 text-[11px] text-[#0A2F7C] font-bold pt-1.5 inline-block transition-opacity">
                    + Book {formatTime12h(`${String(hour).padStart(2, '0')}:00`)}
                  </span>
                )}
              </div>
            ))}

            {positioned.map(({ surgery: s, startMin, endMin, lane, totalLanes }) => {
              const rawTop = ((startMin - startMinutesOfGrid) / 60) * HOUR_HEIGHT;
              const rawHeight = ((endMin - startMin) / 60) * HOUR_HEIGHT;
              const top = Math.max(0, Math.min(gridHeight - 36, rawTop));
              const height = Math.max(48, Math.min(gridHeight - top, rawHeight));
              const widthPct = 100 / totalLanes;
              const leftPct = lane * widthPct;
              const palette = getAppointmentPalette(s, surgeons);
              const isCancelled = s.status === 'Cancelled';
              const hasSplits = hasMultiDoctorSplits(s);
              const procHeading = `${formatProcedureDisplay(s.procedureType, s.procedureOther)}${
                s.graftCount > 0 ? ` · ${s.graftCount.toLocaleString()} grafts` : ''
              }`;

              return (
                <div
                  key={s.id}
                  onClick={() => onOpenSurgery(s)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') onOpenSurgery(s);
                  }}
                  className={`group absolute box-border min-w-0 text-left rounded-xl border ring-1 ring-white shadow-xs p-2.5 overflow-hidden z-10 cursor-pointer transition-colors ${
                    isCancelled
                      ? 'bg-[#F3F5F9] border-[#CBD5E1] text-[#64748B] line-through'
                      : `${palette.bg} ${palette.border} ${palette.text} hover:brightness-[0.97]`
                  }`}
                  style={{
                    top: top + 2,
                    height: height - 4,
                    left: `calc(${leftPct}% + 4px)`,
                    width: `calc(${widthPct}% - 8px)`,
                  }}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums font-bold">
                    <span className="truncate">{formatTimeRange(s.startTime, s.durationMinutes)}</span>
                    <span className="inline-flex items-center gap-1.5 shrink-0">
                      {!visitorMode && canEdit && !isCancelled && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onEditSurgery(s);
                          }}
                          className="w-6 h-6 rounded-full inline-flex items-center justify-center bg-white/85 hover:bg-white text-[#0A2F7C] shadow-xs transition-all"
                          title="Edit appointment"
                          aria-label="Edit appointment"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                      )}
                    </span>
                  </div>
                  {!visitorMode && (
                    <div className="text-sm font-extrabold truncate mt-1">
                      {s.patientName}
                    </div>
                  )}
                  {height >= 64 && (
                    <div className={`${visitorMode ? 'text-sm mt-1' : 'text-[13px] mt-0.5'} font-extrabold tracking-tight truncate`}>
                      {procHeading}
                    </div>
                  )}
                  {height >= 92 && (hasSplits ? (
                    <div className="mt-1.5 bg-white/65 rounded-xl px-2.5 py-2 border border-white/80">
                      {renderDoctorProcedureLines(s, surgeons, false)}
                    </div>
                  ) : (
                    <div className="text-xs font-medium opacity-90 truncate mt-1">
                      <strong className="font-extrabold">{s.surgeonName}</strong>
                      {!visitorMode &&
                      s.assistantName &&
                      s.assistantName.trim().toLowerCase() !== s.surgeonName.trim().toLowerCase()
                        ? ` · Asst. ${s.assistantName}`
                        : ''}
                    </div>
                  ))}
                  {height >= 124 && !visitorMode && (
                    <div className="text-[11px] font-mono tabular-nums font-semibold opacity-80 truncate mt-1">
                      {s.mrNumber ? `MR: ${s.mrNumber} · ` : ''}
                      {s.status}
                      {s.patientPhone ? ` · ${s.patientPhone}` : ''}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
