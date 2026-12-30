import { useMemo } from 'react';
import {
  CalendarPlus,
  FileSpreadsheet,
  MessageCircle,
  Phone,
  Search,
  X,
} from 'lucide-react';
import type { ClinicSettings, Surgery } from '../types/clinic';
import {
  digitsOnly,
  formatDuration,
  formatMoney,
  formatPhonePretty,
  formatProcedureDisplay,
  formatTime12h,
  getDisplayCaseId,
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
  onBookRepeat: (patient: { name: string; phone: string; country: string; referredBy: string }) => void;
}

interface PatientGroup {
  phoneKey: string;
  patientName: string;
  patientPhone: string;
  patientPhoneCountry: string;
  referredBy: string;
  cases: Surgery[];
  totalGrafts: number;
  totalCharges: number;
  totalAdvance: number;
  totalBalance: number;
}

export function PatientLookupModal({
  open,
  query,
  onQueryChange,
  surgeries,
  settings,
  canEdit,
  onClose,
  onOpenSurgery,
  onBookRepeat,
}: PatientLookupModalProps) {
  const { matchingCases, patientGroups } = useMemo(() => {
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
            if (s.patientName.toLowerCase().includes(raw)) return true;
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

    const map = new Map<string, PatientGroup>();
    for (const s of matched) {
      const key = s.patientPhone || s.patientName.trim().toLowerCase();
      let group = map.get(key);
      if (!group) {
        group = {
          phoneKey: key,
          patientName: s.patientName,
          patientPhone: s.patientPhone,
          patientPhoneCountry: s.patientPhoneCountry,
          referredBy: s.referredBy,
          cases: [],
          totalGrafts: 0,
          totalCharges: 0,
          totalAdvance: 0,
          totalBalance: 0,
        };
        map.set(key, group);
      }
      group.cases.push(s);
      if (s.status !== 'Cancelled') {
        group.totalGrafts += s.graftCount;
        group.totalCharges += s.totalCharges;
        group.totalAdvance += s.advancePayment;
        group.totalBalance += s.remainingBalance;
      }
    }

    return {
      matchingCases: matched,
      patientGroups: Array.from(map.values()),
    };
  }, [query, surgeries]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
      <div className="fixed inset-0 bg-[#181E2E]/35 backdrop-blur-[1px]" onClick={onClose} />

      <div className="relative w-full max-w-2xl bg-white h-full border-l border-[#E2E6EC] flex flex-col shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E2E6EC] flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2 className="font-display text-base sm:text-lg font-bold text-[#181E2E]">
              Search Patient / Phone ID / Case ID
            </h2>
            <p className="text-xs text-[#586276]">
              Phone numbers act as Patient ID — enter digits, name, or HTI Case ID for full history.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[#586276] hover:text-[#181E2E] hover:bg-[#F6F7F9]"
            aria-label="Close search"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search Input + Export */}
        <div className="px-5 py-3 border-b border-[#EDF0F4] bg-[#FAFBFC] flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-[#7B8599] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              placeholder="e.g. +923001234567, 300123, Ahmed, or HTI-2612..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#D5DBE5] rounded-lg text-[#181E2E] placeholder:text-[#98A2B3] focus:outline-none focus:border-[#232C8A]"
            />
          </div>
          <button
            type="button"
            disabled={matchingCases.length === 0}
            onClick={() =>
              exportSurgeriesExcel(
                matchingCases,
                settings.currency,
                `HTI-Search-Results-${new Date().toISOString().slice(0, 10)}.xlsx`
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#15803D] bg-white border border-[#BBF7D0] hover:bg-[#F0FDF4] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Export Excel ({matchingCases.length})</span>
          </button>
        </div>

        {/* Results */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {patientGroups.length === 0 ? (
            <div className="py-12 text-center">
              <Search className="w-8 h-8 text-[#CBD5E1] mx-auto" />
              <p className="mt-3 text-sm font-medium text-[#181E2E]">No matching records found</p>
              <p className="mt-1 text-xs text-[#586276]">
                Try entering a different phone number, patient name, surgeon, or Case ID.
              </p>
            </div>
          ) : (
            patientGroups.map((group) => (
              <section
                key={group.phoneKey}
                className="bg-white border border-[#E2E6EC] rounded-xl overflow-hidden"
              >
                {/* Patient ID Header */}
                <div className="px-4 py-3.5 bg-[#FAFBFC] border-b border-[#EDF0F4] flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-display text-sm sm:text-base font-bold text-[#181E2E] truncate">
                      {group.patientName}
                    </h3>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#586276]">
                      <span className="font-mono tabular-nums font-medium text-[#232C8A]">
                        ID: {formatPhonePretty(group.patientPhone, group.patientPhoneCountry)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {group.cases.length} {group.cases.length === 1 ? 'surgery' : 'surgeries'}
                      </span>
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
                        className="inline-flex items-center gap-1 text-[#232C8A] hover:underline font-medium"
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
                            group.cases,
                            settings.currency,
                            `HTI-${group.patientName.replace(/\s+/g, '-')}.xlsx`
                          )
                        }
                        className="inline-flex items-center gap-1 text-[#334155] hover:text-[#15803D] hover:underline"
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
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#232C8A] hover:bg-[#1A226F] rounded-lg transition-colors whitespace-nowrap shrink-0"
                    >
                      <CalendarPlus className="w-3.5 h-3.5" />
                      Book New Session
                    </button>
                  )}
                </div>

                {/* Summary row */}
                <div className="px-4 py-2.5 border-b border-[#EDF0F4] grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-white">
                  <div>
                    <div className="text-[#7B8599]">Total Grafts</div>
                    <div className="font-mono tabular-nums font-semibold text-[#181E2E]">
                      {group.totalGrafts.toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#7B8599]">Total Charges</div>
                    <div className="font-mono tabular-nums font-semibold text-[#181E2E]">
                      {formatMoney(group.totalCharges, settings.currency)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#7B8599]">Advance Paid</div>
                    <div className="font-mono tabular-nums font-semibold text-[#15803D]">
                      {formatMoney(group.totalAdvance, settings.currency)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#7B8599]">Remaining Balance</div>
                    <div
                      className={`font-mono tabular-nums font-semibold ${
                        group.totalBalance > 0 ? 'text-[#B45309]' : 'text-[#15803D]'
                      }`}
                    >
                      {formatMoney(group.totalBalance, settings.currency)}
                    </div>
                  </div>
                </div>

                {/* Chronological Surgery History */}
                <div className="divide-y divide-[#F1F3F6]">
                  {group.cases.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => onOpenSurgery(s)}
                      className="w-full text-left px-4 py-3 hover:bg-[#F6F7F9] transition-colors"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono tabular-nums font-semibold text-[#181E2E]">
                            {s.surgeryDate} · {formatTime12h(s.startTime)}
                          </span>
                          <span aria-hidden="true" className="text-[#CBD5E1]">|</span>
                          <span className="font-mono text-[11px] text-[#586276]">
                            {getDisplayCaseId(s)}
                          </span>
                        </div>
                        <span
                          className={`font-medium ${
                            s.status === 'Confirmed'
                              ? 'text-[#15803D]'
                              : s.status === 'Cancelled'
                              ? 'text-[#991B1B]'
                              : s.status === 'Rescheduled'
                              ? 'text-[#B45309]'
                              : 'text-[#586276]'
                          }`}
                        >
                          {s.status}
                        </span>
                      </div>

                      <div className="mt-1 text-xs text-[#181E2E] font-medium">
                        {formatProcedureDisplay(s.procedureType, s.procedureOther)}
                        <span className="text-[#98A2B3] mx-1.5">·</span>
                        <span className="font-mono tabular-nums font-normal">
                          {s.graftCount.toLocaleString()} grafts
                        </span>
                        <span className="text-[#98A2B3] mx-1.5">·</span>
                        <span className="font-normal text-[#586276]">
                          {formatDuration(s.durationMinutes)}
                        </span>
                      </div>

                      <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#586276]">
                        <span>
                          Surgeon: <strong className="font-medium text-[#334155]">{s.surgeonName}</strong>
                          {s.assistantName ? ` · Asst: ${s.assistantName}` : ''}
                        </span>
                        <span className="font-mono tabular-nums">
                          Total {formatMoney(s.totalCharges, settings.currency)} · Balance{' '}
                          <span
                            className={
                              s.remainingBalance > 0
                                ? 'text-[#B45309] font-semibold'
                                : 'text-[#15803D] font-semibold'
                            }
                          >
                            {formatMoney(s.remainingBalance, settings.currency)}
                          </span>
                        </span>
                      </div>

                      {s.remarks && (
                        <p className="mt-1 text-[11px] text-[#7B8599] line-clamp-2">
                          Remarks: {s.remarks}
                        </p>
                      )}
                    </button>
                  ))}
                </div>
              </section>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
