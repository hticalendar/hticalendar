import { useMemo, useState } from 'react';
import {
  CalendarPlus,
  Clock,
  FileSpreadsheet,
  History,
  MessageCircle,
  Phone,
  Search,
  X,
} from 'lucide-react';
import type { ClinicSettings, Surgery } from '../types/clinic';
import {
  digitsOnly,
  formatDuration,
  formatPhonePretty,
  formatProcedureDisplay,
  formatTime12h,
  formatTimeSince,
  getDisplayCaseId,
  toTitleCaseName,
  whatsappLink,
} from '../lib/validation';
import { exportSurgeriesExcel } from '../lib/exportExcel';

interface PatientLookupModalProps {
  open: boolean;
  query: string;
  onQueryChange: (val: string) => void;
  surgeries: Surgery[];
  settings: ClinicSettings;
  canEdit: boolean;
  onClose: () => void;
  onOpenSurgery: (surgery: Surgery) => void;
  onBookRepeat: (patient: {
    name: string;
    phone: string;
    country: string;
    referredBy: string;
    mrNumber?: string;
  }) => void;
}

interface PatientGroup {
  phoneKey: string;
  patientName: string;
  patientPhone: string;
  patientPhoneCountry: string;
  mrNumber: string;
  referredBy: string;
  cases: Surgery[]; // newest first (matched or all)
  allTimeSessions: Surgery[]; // oldest first (active + non-cancelled prioritized for first session)
  firstSession: Surgery;
  latestSession: Surgery;
  sessionNumberMap: Map<string, number>;
  activeCount: number;
  totalGrafts: number;
}

function getPatientGroupKey(s: Surgery): string {
  const digits = digitsOnly(s.patientPhone);
  return digits.length >= 6 ? digits : `name:${s.patientName.trim().toLowerCase()}`;
}

export function PatientLookupModal({
  open,
  query,
  onQueryChange,
  surgeries,
  canEdit,
  onClose,
  onOpenSurgery,
  onBookRepeat,
}: PatientLookupModalProps) {
  const [trackingFilter, setTrackingFilter] = useState<'all' | 'returning'>('all');
  const [yearFilter, setYearFilter] = useState<string>('all');

  const availableYears = useMemo(() => {
    const years = new Set<string>();
    for (const s of surgeries) {
      if (s.surgeryDate && /^\d{4}-/.test(s.surgeryDate)) {
        years.add(s.surgeryDate.slice(0, 4));
      }
    }
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [surgeries]);

  const { matchingCases, patientGroups, totalAllCount, totalReturningCount } = useMemo(() => {
    // Build complete all-time history per Phone ID so first session tracking is always accurate
    const allTimeByKey = new Map<string, Surgery[]>();
    for (const s of surgeries) {
      const key = getPatientGroupKey(s);
      const list = allTimeByKey.get(key) || [];
      list.push(s);
      allTimeByKey.set(key, list);
    }
    for (const list of allTimeByKey.values()) {
      list.sort(
        (a, b) => a.surgeryDate.localeCompare(b.surgeryDate) || a.startTime.localeCompare(b.startTime)
      );
    }

    const raw = query.trim().toLowerCase();
    const qDigits = digitsOnly(raw);

    const matched = !raw
      ? [...surgeries].sort(
          (a, b) => b.surgeryDate.localeCompare(a.surgeryDate) || b.startTime.localeCompare(a.startTime)
        )
      : surgeries
          .filter((s) => {
            const caseId = getDisplayCaseId(s).toLowerCase();
            if (caseId.includes(raw)) return true;
            if (s.mrNumber && s.mrNumber.toLowerCase().includes(raw)) return true;
            if (qDigits.length >= 3 && s.mrNumber && digitsOnly(s.mrNumber).includes(qDigits)) return true;
            if (s.patientName.toLowerCase().includes(raw)) return true;
            if (toTitleCaseName(s.patientName).toLowerCase().includes(raw)) return true;
            if (s.surgeonName.toLowerCase().includes(raw)) return true;
            if (s.referredBy.toLowerCase().includes(raw)) return true;
            if (s.procedureType.toLowerCase().includes(raw)) return true;
            if (s.procedureOther.toLowerCase().includes(raw)) return true;
            if (s.remarks.toLowerCase().includes(raw)) return true;
            if (qDigits.length >= 3 && digitsOnly(s.patientPhone).includes(qDigits)) return true;
            return false;
          })
          .sort(
            (a, b) => b.surgeryDate.localeCompare(a.surgeryDate) || b.startTime.localeCompare(a.startTime)
          );

    const yearScoped =
      yearFilter === 'all'
        ? matched
        : matched.filter((s) => s.surgeryDate.startsWith(`${yearFilter}-`));

    const map = new Map<string, PatientGroup>();
    for (const s of yearScoped) {
      const key = getPatientGroupKey(s);
      let group = map.get(key);
      if (!group) {
        const allTime = allTimeByKey.get(key) || [s];
        const activeAllTime = allTime.filter((c) => c.status !== 'Cancelled');
        const orderedForFirst = activeAllTime.length > 0 ? activeAllTime : allTime;
        const firstSession = orderedForFirst[0];
        const latestSession = orderedForFirst[orderedForFirst.length - 1];
        const sessionNumberMap = new Map<string, number>();
        allTime.forEach((c, idx) => sessionNumberMap.set(c.id, idx + 1));

        group = {
          phoneKey: key,
          patientName: toTitleCaseName(s.patientName),
          patientPhone: s.patientPhone,
          patientPhoneCountry: s.patientPhoneCountry,
          mrNumber: allTime.find((c) => c.mrNumber)?.mrNumber || s.mrNumber || '',
          referredBy: s.referredBy,
          cases: [],
          allTimeSessions: allTime,
          firstSession,
          latestSession,
          sessionNumberMap,
          activeCount: activeAllTime.length,
          totalGrafts: activeAllTime.reduce((sum, c) => sum + c.graftCount, 0),
        };
        map.set(key, group);
      }
      group.cases.push(s);
    }

    const allGroups = Array.from(map.values());
    const returningGroups = allGroups.filter((g) => g.allTimeSessions.length >= 2);
    const visibleGroups = trackingFilter === 'returning' ? returningGroups : allGroups;
    const visibleCases = visibleGroups.flatMap((g) => g.cases);

    return {
      matchingCases: visibleCases,
      patientGroups: visibleGroups,
      totalAllCount: allGroups.length,
      totalReturningCount: returningGroups.length,
    };
  }, [query, surgeries, trackingFilter, yearFilter]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
      <div className="fixed inset-0 bg-[#0B224D]/35 backdrop-blur-[1px]" onClick={onClose} />

      <div className="relative w-full max-w-2xl bg-[#F4F8FE] h-full border-l border-[#DCE7F6] flex flex-col shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 bg-white border-b border-[#DCE7F6] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-base sm:text-lg font-bold text-[#0B358A] truncate">
              Patient Search & Session Tracking
            </h2>
            <p className="text-xs text-[#4C6288]">
              Search by Phone ID or Title Case Name to view first session & full history.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full text-[#4C6288] hover:text-[#0B358A] hover:bg-[#EEF4FC] shrink-0"
            aria-label="Close search"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search Input + Compact Tracking Filters + Export */}
        <div className="px-4 sm:px-5 py-3 border-b border-[#DCE7F6] bg-white/90 space-y-2.5 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[190px]">
              <Search className="w-4 h-4 text-[#0B358A] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => onQueryChange(e.target.value)}
                placeholder="Phone ID, MR (11938-2026), Name, or Case ID"
                className="w-full pl-10 pr-3 py-2 text-sm bg-[#F4F8FE] border border-[#DCE7F6] rounded-full text-[#10244D] placeholder:text-[#7D92B5] focus:outline-none focus:border-[#0B358A]"
              />
            </div>
            <button
              type="button"
              disabled={matchingCases.length === 0}
              onClick={() =>
                exportSurgeriesExcel(
                  matchingCases,
                  `HTI-Search-Results-${new Date().toISOString().slice(0, 10)}.xlsx`
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#15803D] bg-white border border-[#C9E9D2] hover:bg-[#F0FDF4] disabled:opacity-50 rounded-full transition-colors whitespace-nowrap"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel ({matchingCases.length})</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setTrackingFilter('all')}
                className={`px-3 py-1 rounded-full font-semibold transition-colors ${
                  trackingFilter === 'all'
                    ? 'bg-[#0B358A] text-white'
                    : 'bg-[#EEF4FC] text-[#3B5580] hover:text-[#0B358A]'
                }`}
              >
                All ({totalAllCount})
              </button>
              <button
                type="button"
                onClick={() => setTrackingFilter('returning')}
                className={`inline-flex items-center gap-1 px-3 py-1 rounded-full font-semibold transition-colors ${
                  trackingFilter === 'returning'
                    ? 'bg-[#0B358A] text-white'
                    : 'bg-[#EEF4FC] text-[#3B5580] hover:text-[#0B358A]'
                }`}
              >
                <History className="w-3 h-3" />
                <span>Returning ({totalReturningCount})</span>
              </button>
            </div>

            {availableYears.length > 0 && (
              <select
                value={yearFilter}
                onChange={(e) => setYearFilter(e.target.value)}
                aria-label="Filter by year"
                className="px-3 py-1 text-xs font-semibold text-[#0B358A] bg-[#EEF4FC] border border-[#DCE7F6] rounded-full focus:outline-none focus:border-[#0B358A]"
              >
                <option value="all">All years</option>
                {availableYears.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Results */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {patientGroups.length === 0 ? (
            <div className="py-12 text-center bg-white border border-[#DCE7F6] rounded-2xl">
              <Search className="w-8 h-8 text-[#B7C9E4] mx-auto" />
              <p className="mt-3 text-sm font-semibold text-[#10244D]">No matching patients found</p>
              <p className="mt-1 text-xs text-[#5F769C]">
                Try entering a phone number, full name (e.g. Ahmed Raza), or switching filters above.
              </p>
            </div>
          ) : (
            patientGroups.map((group) => {
              const isReturning = group.allTimeSessions.length >= 2;
              const firstAgo = formatTimeSince(group.firstSession.surgeryDate);
              return (
                <section
                  key={group.phoneKey}
                  className="bg-white border border-[#DCE7F6] rounded-2xl overflow-hidden shadow-[0_4px_14px_rgba(11,53,138,0.05)]"
                >
                  {/* Patient ID Header */}
                  <div className="px-4 py-3.5 bg-[#F5F9FF] border-b border-[#E3ECF8] flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-sm sm:text-base font-bold text-[#10244D] truncate">
                          {group.patientName}
                        </h3>
                        {isReturning && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold text-[#0B358A] bg-[#DCEAFB] rounded-full whitespace-nowrap">
                            <History className="w-2.5 h-2.5" />
                            Returning · {group.allTimeSessions.length} sessions
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#4C6288]">
                        <span className="font-mono tabular-nums font-semibold text-[#0B358A]">
                          ID: {formatPhonePretty(group.patientPhone, group.patientPhoneCountry)}
                        </span>
                        {group.mrNumber && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="px-2 py-0.5 rounded-full bg-[#E3EEFB] font-mono tabular-nums font-bold text-[#0B358A] text-[11px]">
                              MR: {group.mrNumber}
                            </span>
                          </>
                        )}
                        {group.referredBy && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Ref: {group.referredBy}</span>
                          </>
                        )}
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                        <a
                          href={`tel:${group.patientPhone}`}
                          className="inline-flex items-center gap-1 text-[#0B358A] hover:underline font-medium"
                        >
                          <Phone className="w-3 h-3" />
                          Call
                        </a>
                        <a
                          href={whatsappLink(group.patientPhone)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[#15803D] hover:underline font-medium"
                        >
                          <MessageCircle className="w-3 h-3" />
                          WhatsApp
                        </a>
                        <button
                          type="button"
                          onClick={() =>
                            exportSurgeriesExcel(
                              group.allTimeSessions,
                              `HTI-${group.patientName.replace(/\s+/g, '-')}.xlsx`
                            )
                          }
                          className="inline-flex items-center gap-1 text-[#3B5580] hover:text-[#15803D] hover:underline"
                        >
                          <FileSpreadsheet className="w-3 h-3" />
                          Patient Excel
                        </button>
                      </div>
                    </div>

                    {canEdit && (
                      <button
                        type="button"
                        onClick={() =>
                          onBookRepeat({
                            name: group.patientName,
                            phone: group.patientPhone,
                            country: group.patientPhoneCountry,
                            referredBy: group.referredBy,
                            mrNumber: group.mrNumber,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0B358A] hover:bg-[#08286B] rounded-full transition-colors whitespace-nowrap shrink-0"
                      >
                        <CalendarPlus className="w-3.5 h-3.5" />
                        Book Session #{group.allTimeSessions.length + 1}
                      </button>
                    )}
                  </div>

                  {/* Compact First-Session Tracking Strip */}
                  <div className="px-4 py-2.5 border-b border-[#E6EFFA] flex flex-wrap items-center justify-between gap-2 text-xs bg-white">
                    <div className="inline-flex items-center gap-1.5 text-[#10244D]">
                      <Clock className="w-3.5 h-3.5 text-[#0B358A] shrink-0" />
                      <span className="text-[#5F769C]">First Session:</span>
                      <span className="font-mono tabular-nums font-bold text-[#0B358A]">
                        {group.firstSession.surgeryDate}
                      </span>
                      {firstAgo && (
                        <span className="text-[11px] font-medium text-[#4C6288]">({firstAgo})</span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 text-[11px] text-[#5F769C]">
                      <span>
                        Grafts:{' '}
                        <strong className="font-mono tabular-nums text-[#10244D]">
                          {group.totalGrafts.toLocaleString()}
                        </strong>
                      </span>
                      {isReturning && (
                        <span>
                          Latest:{' '}
                          <strong className="font-mono tabular-nums text-[#10244D]">
                            {group.latestSession.surgeryDate}
                          </strong>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Chronological Surgery History */}
                  <div className="divide-y divide-[#EEF4FC]">
                    {group.cases.map((s) => {
                      const sessionNum = group.sessionNumberMap.get(s.id) || 1;
                      const isFirst = s.id === group.firstSession.id;
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => onOpenSurgery(s)}
                          className="w-full text-left px-4 py-3 hover:bg-[#F5F9FF] transition-colors"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`px-1.5 py-0.5 rounded-full font-mono text-[10px] font-bold ${
                                  isFirst
                                    ? 'bg-[#E3EEFB] text-[#0B358A]'
                                    : 'bg-[#F2F6FC] text-[#4C6288]'
                                }`}
                              >
                                {isFirst ? '#1 First' : `#${sessionNum}`}
                              </span>
                              <span className="font-mono tabular-nums font-semibold text-[#10244D]">
                                {s.surgeryDate} · {formatTime12h(s.startTime)}
                              </span>
                              <span aria-hidden="true" className="text-[#CBD5E1]">
                                |
                              </span>
                              <span className="font-mono text-[11px] text-[#5F769C]">
                                {s.mrNumber ? `MR ${s.mrNumber}` : getDisplayCaseId(s)}
                              </span>
                            </div>
                            <span
                              className={`font-semibold text-[11px] ${
                                s.status === 'Confirmed'
                                  ? 'text-[#15803D]'
                                  : s.status === 'Cancelled'
                                  ? 'text-[#991B1B]'
                                  : s.status === 'Rescheduled'
                                  ? 'text-[#B45309]'
                                  : 'text-[#5F769C]'
                              }`}
                            >
                              {s.status}
                            </span>
                          </div>

                          <div className="mt-1 text-xs text-[#10244D] font-medium">
                            {formatProcedureDisplay(s.procedureType, s.procedureOther)}
                            <span className="text-[#9FB2CE] mx-1.5">·</span>
                            <span className="font-mono tabular-nums font-normal">
                              {s.graftCount.toLocaleString()} grafts
                            </span>
                            <span className="text-[#9FB2CE] mx-1.5">·</span>
                            <span className="font-normal text-[#5F769C]">
                              {formatDuration(s.durationMinutes)}
                            </span>
                          </div>

                          <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5F769C]">
                            <span>
                              Surgeon:{' '}
                              <strong className="font-medium text-[#10244D]">{s.surgeonName}</strong>
                              {s.assistantName ? ` · Asst: ${s.assistantName}` : ''}
                            </span>
                          </div>

                          {s.remarks && (
                            <p className="mt-1 text-[11px] text-[#5F769C] line-clamp-2">
                              Remarks: {s.remarks}
                            </p>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </section>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
