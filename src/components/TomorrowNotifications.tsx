import { useEffect, useMemo, useRef, useState } from 'react';
import { addDays, format } from 'date-fns';
import { Bell, BellRing, Calendar, ChevronRight, Clock, Send, X } from 'lucide-react';
import { SURGEON_COLORS, type Surgeon, type Surgery } from '../types/clinic';
import {
  formatProcedureDisplay,
  formatProcedureShort,
  formatTimeRange,
  getAllDoctorProcedureSplits,
  getTwoHourReminderTime,
} from '../lib/validation';
import { ALERT_PREF_KEY, showDeviceNotification } from '../lib/notifications';

interface TomorrowNotificationsProps {
  entries: Surgery[];
  surgeons: Surgeon[];
  visitorMode: boolean;
  onOpenSurgery: (surgery: Surgery) => void;
  onNotifySurgery?: (surgery: Surgery, eventType: 'booked' | 'updated' | 'reminder_2h') => void;
  onTwoHourAlert?: (surgery: Surgery, minsLeft: number, reminderTimeLabel: string) => void;
  onViewTomorrow: (tomorrowDate: Date) => void;
}

const ALERT_SENT_KEY = 'hti-tomorrow-alert-sent';
const ALERT_2H_SENT_KEY = 'hti-2h-alert-sent';

function getSurgeonSwatch(surgeonName: string, surgeons: Surgeon[]): string {
  const match = surgeons.find(
    (s) => s.name.trim().toLowerCase() === surgeonName.trim().toLowerCase()
  );
  return (SURGEON_COLORS[match?.colorKey || 'indigo'] || SURGEON_COLORS.indigo).swatch;
}

function getTomorrowInfo(): { date: Date; dateStr: string; label: string } {
  const date = addDays(new Date(), 1);
  return {
    date,
    dateStr: format(date, 'yyyy-MM-dd'),
    label: format(date, 'EEE, MMM d, yyyy'),
  };
}

function minutesUntilSurgery(s: Surgery, nowMs: number): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s.surgeryDate) || !/^\d{2}:\d{2}$/.test(s.startTime)) {
    return null;
  }
  const startMs = new Date(`${s.surgeryDate}T${s.startTime}:00`).getTime();
  if (!Number.isFinite(startMs)) return null;
  return Math.round((startMs - nowMs) / 60_000);
}

export function TomorrowNotifications({
  entries,
  surgeons,
  visitorMode,
  onOpenSurgery,
  onNotifySurgery,
  onTwoHourAlert,
  onViewTomorrow,
}: TomorrowNotificationsProps) {
  const [open, setOpen] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [tomorrow, setTomorrow] = useState(getTomorrowInfo);
  const [alertEnabled, setAlertEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem(ALERT_PREF_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });

  const containerRef = useRef<HTMLDivElement>(null);
  const toasted2hKeysRef = useRef<Set<string>>(new Set());

  // Refresh clock & tomorrow's date every 30 seconds for accurate 2-hour-before alerts (e.g. 6:00 AM for 8:00 AM surgery)
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
      const next = getTomorrowInfo();
      setTomorrow((prev) => (prev.dateStr === next.dateStr ? prev : next));
    }, 30_000);
    return () => window.clearInterval(timer);
  }, []);

  // Close popover on outside click or Escape key
  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const upcomingIn2Hours = useMemo(() => {
    return entries
      .filter((s) => s.status !== 'Cancelled' && s.status !== 'Completed')
      .map((s) => ({ surgery: s, minsLeft: minutesUntilSurgery(s, nowMs) }))
      .filter(
        (x): x is { surgery: Surgery; minsLeft: number } =>
          x.minsLeft !== null && x.minsLeft >= -10 && x.minsLeft <= 120
      )
      .sort((a, b) => a.minsLeft - b.minsLeft);
  }, [entries, nowMs]);

  const tomorrowSurgeries = useMemo(() => {
    return entries
      .filter((s) => s.surgeryDate === tomorrow.dateStr && s.status !== 'Cancelled')
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
  }, [entries, tomorrow.dateStr]);

  // Fire in-app Bootstrap-style Toast Notification automatically right when a surgery enters the 2-hour window
  useEffect(() => {
    if (!onTwoHourAlert || upcomingIn2Hours.length === 0) return;
    for (const { surgery: s, minsLeft } of upcomingIn2Hours) {
      const key = `${s.id}:${s.surgeryDate}:${s.startTime}`;
      if (toasted2hKeysRef.current.has(key)) continue;
      toasted2hKeysRef.current.add(key);
      const reminderLabel = getTwoHourReminderTime(s.startTime);
      onTwoHourAlert(s, minsLeft, reminderLabel);
    }
  }, [upcomingIn2Hours, onTwoHourAlert]);

  // Fire optional browser device alert once per surgery when within 2 hours
  useEffect(() => {
    if (
      !alertEnabled ||
      permission !== 'granted' ||
      upcomingIn2Hours.length === 0 ||
      typeof window === 'undefined' ||
      !('Notification' in window)
    ) {
      return;
    }

    try {
      const sentRaw = localStorage.getItem(ALERT_2H_SENT_KEY) || '[]';
      const sentSet = new Set<string>(JSON.parse(sentRaw) as string[]);
      let changed = false;

      for (const { surgery: s, minsLeft } of upcomingIn2Hours) {
        const key = `${s.id}:${s.surgeryDate}:${s.startTime}`;
        if (sentSet.has(key)) continue;
        const whenText =
          minsLeft <= 0
            ? 'Starting now'
            : minsLeft < 60
            ? `Starts in ${minsLeft} min`
            : `Starts in ${Math.floor(minsLeft / 60)}h ${minsLeft % 60}m`;
        const titleText = visitorMode
          ? `${formatProcedureDisplay(s.procedureType, s.procedureOther)} — ${whenText}`
          : `2-Hour Reminder: ${s.patientName} (${whenText})`;
        void showDeviceNotification(titleText, {
          body: `${formatTimeRange(s.startTime, s.durationMinutes)} · ${getAllDoctorProcedureSplits(s)
            .map((d) => `${d.procedure} — ${d.surgeonName}`)
            .join(', ')}`,
          tag: `hti-2h-${s.id}`,
        });
        sentSet.add(key);
        changed = true;
      }

      if (changed) {
        localStorage.setItem(ALERT_2H_SENT_KEY, JSON.stringify(Array.from(sentSet).slice(-50)));
      }
    } catch {
      // Notifications may be blocked inside embedded frames
    }
  }, [alertEnabled, permission, upcomingIn2Hours, visitorMode]);

  // Fire an optional device notification once per day/count for tomorrow's schedule
  useEffect(() => {
    if (
      !alertEnabled ||
      permission !== 'granted' ||
      tomorrowSurgeries.length === 0 ||
      typeof window === 'undefined' ||
      !('Notification' in window)
    ) {
      return;
    }

    const sentSignature = `${tomorrow.dateStr}:${tomorrowSurgeries.length}`;
    try {
      if (localStorage.getItem(ALERT_SENT_KEY) === sentSignature) return;
      const summary = tomorrowSurgeries
        .slice(0, 3)
        .map((s) =>
          visitorMode
            ? `${s.startTime} · ${s.surgeonName}`
            : `${s.startTime} · ${s.patientName} (${s.surgeonName})`
        )
        .join('\n');
      void showDeviceNotification(
        `Tomorrow's Surgeries (${tomorrowSurgeries.length}) — ${tomorrow.label}`,
        {
          body: summary,
          tag: `hti-tomorrow-${tomorrow.dateStr}`,
        }
      );
      localStorage.setItem(ALERT_SENT_KEY, sentSignature);
    } catch {
      // Notifications may be blocked inside embedded frames
    }
  }, [alertEnabled, permission, tomorrow, tomorrowSurgeries, visitorMode]);

  const handleToggleAlert = async () => {
    if (permission === 'unsupported') return;
    if (alertEnabled && permission === 'granted') {
      setAlertEnabled(false);
      try {
        localStorage.setItem(ALERT_PREF_KEY, 'false');
      } catch {
        // Ignore storage errors
      }
      return;
    }

    try {
      const result =
        Notification.permission === 'granted'
          ? 'granted'
          : await Notification.requestPermission();
      setPermission(result);
      const enabled = result === 'granted';
      setAlertEnabled(enabled);
      localStorage.setItem(ALERT_PREF_KEY, String(enabled));
      if (enabled) {
        localStorage.removeItem(ALERT_SENT_KEY);
        localStorage.removeItem(ALERT_2H_SENT_KEY);
        void showDeviceNotification('HTI Calendar Alerts Enabled', {
          body: 'You will receive alerts for new surgery bookings and 2 hours before each surgery while the app is active.',
          tag: 'hti-alerts-enabled',
        });
      }
    } catch {
      setPermission('denied');
    }
  };

  const count = upcomingIn2Hours.length + tomorrowSurgeries.length;
  const hasUrgent = upcomingIn2Hours.length > 0;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          setNowMs(Date.now());
          setTomorrow(getTomorrowInfo());
          setOpen((prev) => !prev);
        }}
        className={`relative w-9 h-9 inline-flex items-center justify-center rounded-full border shadow-[0_3px_12px_rgba(11,53,138,0.10)] transition-all ${
          hasUrgent
            ? 'bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] border-[#FCA5A5]'
            : 'bg-white/95 hover:bg-white text-[#0B358A] border-[#DCE7F6]'
        }`}
        aria-label={
          count > 0
            ? `Surgery notifications (${count})`
            : 'Surgery notifications'
        }
        title={
          hasUrgent
            ? `${upcomingIn2Hours.length} starting within 2 hours`
            : tomorrowSurgeries.length > 0
            ? `${tomorrowSurgeries.length} scheduled tomorrow`
            : 'No upcoming alerts'
        }
      >
        {hasUrgent ? <BellRing className="w-4 h-4 animate-pulse" /> : <Bell className="w-4 h-4" />}
        {count > 0 && (
          <span
            className={`absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full text-white text-[10px] font-mono font-bold tabular-nums leading-none flex items-center justify-center ring-2 ring-white shadow-xs ${
              hasUrgent ? 'bg-[#B91C1C]' : 'bg-[#E31E24]'
            }`}
          >
            {count > 99 ? '99+' : count}
          </span>
        )}
      </button>

      {open && (
        <div
          className="fixed right-3 left-3 top-[60px] sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80 md:w-96 bg-white border border-[#C8D1E8] rounded-xl shadow-xl overflow-hidden z-50"
          role="dialog"
          aria-label="Surgery reminders and tomorrow's schedule"
        >
          {/* Header */}
          <div className="px-4 py-3 bg-[#E6EBF8] border-b border-[#D2D9EC] flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="font-display text-sm font-bold text-[#1E2677] truncate">
                  Surgery Reminders
                </h2>
                <span className="text-[11px] font-mono tabular-nums font-semibold text-[#E31E24]">
                  ({count})
                </span>
              </div>
              <p className="text-[11px] font-mono text-[#525E76] mt-0.5">
                2-hour alerts &amp; tomorrow ({tomorrow.label})
              </p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1 text-[#525E76] hover:text-[#1E2677] hover:bg-white/60 rounded-md"
              aria-label="Close notifications"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="max-h-80 overflow-y-auto">
            {/* Section 1: Starting Within 2 Hours */}
            {upcomingIn2Hours.length > 0 && (
              <div className="border-b border-[#FECACA] bg-[#FEF2F2]">
                <div className="px-4 py-2 flex items-center gap-1.5 text-[11px] font-extrabold text-[#991B1B] uppercase tracking-wide">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Starting Within 2 Hours ({upcomingIn2Hours.length})</span>
                </div>
                <div className="divide-y divide-[#FECACA]/70">
                  {upcomingIn2Hours.map(({ surgery: s, minsLeft }) => {
                    const whenLabel =
                      minsLeft <= 0
                        ? 'Now'
                        : minsLeft < 60
                        ? `In ${minsLeft}m`
                        : `In ${Math.floor(minsLeft / 60)}h ${minsLeft % 60}m`;
                    return (
                      <div
                        key={s.id}
                        className="px-4 py-2.5 flex items-start justify-between gap-2 hover:bg-[#FEE2E2]/60 transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setOpen(false);
                            onOpenSurgery(s);
                          }}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-1.5 py-0.5 rounded-full bg-[#B91C1C] text-white font-mono text-[9.5px] font-extrabold">
                              {whenLabel}
                            </span>
                            <span className="text-[11px] font-mono tabular-nums font-bold text-[#7F1D1D] truncate">
                              {formatTimeRange(s.startTime, s.durationMinutes)}
                            </span>
                            <span className="text-[9.5px] font-mono font-semibold text-[#991B1B]/90">
                              (Alert: {getTwoHourReminderTime(s.startTime)})
                            </span>
                          </div>
                          <div className="text-xs font-bold text-[#181E2E] truncate mt-1">
                            {visitorMode
                              ? `${formatProcedureDisplay(s.procedureType, s.procedureOther)}${
                                  s.graftCount > 0 ? ` · ${s.graftCount.toLocaleString()} grafts` : ''
                                }`
                              : s.patientName}
                          </div>
                          <div className="text-[11px] text-[#7F1D1D] truncate">
                            {getAllDoctorProcedureSplits(s)
                              .map((d) => `${d.procedure} — ${d.surgeonName}`)
                              .join(' · ')}
                          </div>
                        </button>
                        {!visitorMode && onNotifySurgery && (
                          <button
                            type="button"
                            onClick={() => {
                              setOpen(false);
                              onNotifySurgery(s, 'reminder_2h');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#15803D] hover:bg-[#166534] text-white text-[10.5px] font-bold shrink-0 mt-1"
                            title="Send 2-hour WhatsApp/SMS reminder"
                          >
                            <Send className="w-3 h-3" />
                            <span>Alert</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Section 2: Tomorrow's Surgeries */}
            <div className="px-4 py-2 bg-[#F8FBFF] border-b border-[#E6EAF4] text-[10.5px] font-extrabold text-[#0A2F7C] uppercase tracking-wide">
              Tomorrow ({tomorrowSurgeries.length})
            </div>

            {tomorrowSurgeries.length === 0 ? (
              <div className="px-4 py-7 text-center">
                <Calendar className="w-6 h-6 text-[#94A0B8] mx-auto" />
                <p className="mt-2 text-xs font-medium text-[#1E2677]">
                  No surgeries scheduled for tomorrow
                </p>
                <p className="mt-0.5 text-[11px] text-[#525E76]">
                  Bookings for {tomorrow.label} appear here automatically.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#E6EAF4]">
                {tomorrowSurgeries.map((s) => {
                  const swatch = getSurgeonSwatch(s.surgeonName, surgeons);
                  return (
                    <div
                      key={s.id}
                      className="px-4 py-2.5 hover:bg-[#F2F5FC] transition-colors flex items-start gap-2.5"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setOpen(false);
                          onOpenSurgery(s);
                        }}
                        className="min-w-0 flex-1 flex items-start gap-2.5 text-left"
                      >
                        <span className={`w-2.5 h-2.5 rounded-[3px] shrink-0 mt-1 ${swatch}`} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-mono tabular-nums font-semibold text-[#1E2677] truncate">
                              {formatTimeRange(s.startTime, s.durationMinutes)}
                            </span>
                            <span className="text-[10px] font-medium text-[#525E76] shrink-0">
                              {s.status}
                            </span>
                          </div>
                          <div className="text-xs font-semibold text-[#181E2E] truncate mt-0.5">
                            {visitorMode
                              ? `${formatProcedureDisplay(s.procedureType, s.procedureOther)}${
                                  s.graftCount > 0 ? ` · ${s.graftCount.toLocaleString()} grafts` : ''
                                }`
                              : s.patientName}
                          </div>
                          <div className="text-[11px] text-[#525E76] truncate mt-0.5">
                            {getAllDoctorProcedureSplits(s)
                              .map((d) => `${d.procedure} — ${d.surgeonName}`)
                              .join(' · ')}
                            {!visitorMode && s.graftCount > 0 && ` · ${s.graftCount.toLocaleString()} grafts`}
                          </div>
                          <div className="text-[10px] font-mono text-[#0A2F7C] font-semibold mt-0.5">
                            2h alert at {getTwoHourReminderTime(s.startTime)}
                          </div>
                        </div>
                      </button>
                      {!visitorMode && onNotifySurgery ? (
                        <button
                          type="button"
                          onClick={() => {
                            setOpen(false);
                            onNotifySurgery(s, 'booked');
                          }}
                          className="p-1.5 rounded-full bg-[#E8F8EE] hover:bg-[#D4F3DF] text-[#15803D] shrink-0 mt-1"
                          title="Send WhatsApp / SMS reminder"
                          aria-label="Send reminder"
                        >
                          <Send className="w-3 h-3" />
                        </button>
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5 text-[#94A0B8] shrink-0 mt-1.5" />
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Footer actions */}
          <div className="px-3.5 py-2.5 bg-[#F4F6FC] border-t border-[#D2D9EC] flex items-center justify-between gap-2">
            {permission !== 'unsupported' && permission !== 'denied' ? (
              <button
                type="button"
                onClick={handleToggleAlert}
                className={`inline-flex items-center gap-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  alertEnabled && permission === 'granted'
                    ? 'text-[#15803D]'
                    : 'text-[#525E76] hover:text-[#1E2677]'
                }`}
              >
                <BellRing className="w-3.5 h-3.5" />
                <span>
                  {alertEnabled && permission === 'granted' ? 'Mobile alerts on' : 'Enable mobile alerts'}
                </span>
              </button>
            ) : (
              <span className="text-[11px] text-[#738099]">Live 2h &amp; tomorrow alerts</span>
            )}

            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onViewTomorrow(tomorrow.date);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#232C8A] hover:bg-[#1A226F] rounded-lg transition-colors whitespace-nowrap"
            >
              <span>View Tomorrow</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
