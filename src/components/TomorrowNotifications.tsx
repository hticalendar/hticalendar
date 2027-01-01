import { useEffect, useMemo, useRef, useState } from 'react';
import { addDays, format } from 'date-fns';
import { Bell, BellRing, Calendar, ChevronRight, X } from 'lucide-react';
import { SURGEON_COLORS, type Surgeon, type Surgery } from '../types/clinic';
import { formatProcedureShort, formatTimeRange } from '../lib/validation';

interface TomorrowNotificationsProps {
  entries: Surgery[];
  surgeons: Surgeon[];
  visitorMode: boolean;
  onOpenSurgery: (surgery: Surgery) => void;
  onViewTomorrow: (tomorrowDate: Date) => void;
}

const ALERT_PREF_KEY = 'hti-tomorrow-alert-enabled';
const ALERT_SENT_KEY = 'hti-tomorrow-alert-sent';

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

export function TomorrowNotifications({
  entries,
  surgeons,
  visitorMode,
  onOpenSurgery,
  onViewTomorrow,
}: TomorrowNotificationsProps) {
  const [open, setOpen] = useState(false);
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

  // Keep tomorrow's date accurate if the app stays open across midnight
  useEffect(() => {
    const timer = window.setInterval(() => {
      const next = getTomorrowInfo();
      setTomorrow((prev) => (prev.dateStr === next.dateStr ? prev : next));
    }, 60_000);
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

  const tomorrowSurgeries = useMemo(() => {
    return entries
      .filter((s) => s.surgeryDate === tomorrow.dateStr && s.status !== 'Cancelled')
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
  }, [entries, tomorrow.dateStr]);

  // Fire an optional device notification once per day/count when enabled & permitted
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
      new Notification(
        `Tomorrow's Surgeries (${tomorrowSurgeries.length}) — ${tomorrow.label}`,
        {
          body: summary,
          icon: '/pwa-192x192.png',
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
      }
    } catch {
      setPermission('denied');
    }
  };

  const count = tomorrowSurgeries.length;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          setTomorrow(getTomorrowInfo());
          setOpen((prev) => !prev);
        }}
        className="relative w-9 h-9 inline-flex items-center justify-center rounded-full bg-white/95 hover:bg-white text-[#0B358A] border border-[#DCE7F6] shadow-[0_3px_12px_rgba(11,53,138,0.10)] transition-all"
        aria-label={
          count > 0
            ? `Tomorrow's surgeries notifications (${count})`
            : "Tomorrow's surgeries notifications"
        }
        title={
          count > 0
            ? `${count} ${count === 1 ? 'surgery' : 'surgeries'} scheduled tomorrow`
            : 'No surgeries scheduled tomorrow'
        }
      >
        <Bell className="w-4 h-4" />
        {count > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#E31E24] text-white text-[10px] font-mono font-bold tabular-nums leading-none flex items-center justify-center ring-2 ring-white shadow-xs">
            {count > 99 ? '99+' : count}
          </span>
        )}
      </button>

      {open && (
        <div
          className="fixed right-3 left-3 top-[60px] sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80 md:w-96 bg-white border border-[#C8D1E8] rounded-xl shadow-xl overflow-hidden z-50"
          role="dialog"
          aria-label="Tomorrow's surgeries"
        >
          {/* Header */}
          <div className="px-4 py-3 bg-[#E6EBF8] border-b border-[#D2D9EC] flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="font-display text-sm font-bold text-[#1E2677] truncate">
                  Tomorrow&apos;s Surgeries
                </h2>
                <span className="text-[11px] font-mono tabular-nums font-semibold text-[#E31E24]">
                  ({count})
                </span>
              </div>
              <p className="text-[11px] font-mono text-[#525E76] mt-0.5">{tomorrow.label}</p>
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

          {/* List of tomorrow's surgeries */}
          <div className="max-h-72 overflow-y-auto divide-y divide-[#E6EAF4]">
            {tomorrowSurgeries.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <Calendar className="w-7 h-7 text-[#94A0B8] mx-auto" />
                <p className="mt-2 text-xs font-medium text-[#1E2677]">
                  No surgeries scheduled for tomorrow
                </p>
                <p className="mt-0.5 text-[11px] text-[#525E76]">
                  Bookings added for {tomorrow.label} will appear here automatically.
                </p>
              </div>
            ) : (
              tomorrowSurgeries.map((s) => {
                const swatch = getSurgeonSwatch(s.surgeonName, surgeons);
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onOpenSurgery(s);
                    }}
                    className="w-full text-left px-4 py-3 hover:bg-[#F2F5FC] transition-colors flex items-start gap-2.5"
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
                        {visitorMode ? `Booked · ${s.surgeonName}` : s.patientName}
                      </div>
                      <div className="text-[11px] text-[#525E76] truncate mt-0.5">
                        {formatProcedureShort(s.procedureType, s.procedureOther)}
                        {!visitorMode && ` · ${s.surgeonName}`}
                        {!visitorMode && s.graftCount > 0 && ` · ${s.graftCount.toLocaleString()} grafts`}
                      </div>
                    </div>
                    <ChevronRight className="w-3.5 h-3.5 text-[#94A0B8] shrink-0 mt-1.5" />
                  </button>
                );
              })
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
                  {alertEnabled && permission === 'granted' ? 'Alerts on' : 'Enable device alert'}
                </span>
              </button>
            ) : (
              <span className="text-[11px] text-[#738099]">Live schedule updates</span>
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
