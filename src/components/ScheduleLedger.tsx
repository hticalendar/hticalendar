import { useMemo, useState } from 'react';
import { AlertTriangle, ArrowUpDown, Download, Plus, Search } from 'lucide-react';
import {
  PROCEDURE_TYPES,
  SURGERY_STATUSES,
  type ClinicSettings,
  type Surgery,
  type SurgeryConflict,
} from '../types/clinic';
import {
  digitsOnly,
  formatMoney,
  formatPhonePretty,
  formatProcedureDisplay,
  formatTime12h,
  getDisplayCaseId,
} from '../lib/validation';
import { exportSurgeriesExcel } from '../lib/exportExcel';

interface ScheduleLedgerProps {
  surgeries: Surgery[];
  settings: ClinicSettings;
  conflictMap: Map<string, SurgeryConflict[]>;
  canEdit: boolean;
  onOpenSurgery: (surgery: Surgery) => void;
  onCreateNew: () => void;
}

type SortKey = 'surgeryDate' | 'patientName' | 'surgeonName' | 'graftCount' | 'totalCharges' | 'remainingBalance';

export function ScheduleLedger({
  surgeries,
  settings,
  conflictMap,
  canEdit,
  onOpenSurgery,
  onCreateNew,
}: ScheduleLedgerProps) {
  const [search, setSearch] = useState('');
  const [surgeonFilter, setSurgeonFilter] = useState('');
  const [procedureFilter, setProcedureFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [balanceOnly, setBalanceOnly] = useState(false);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('surgeryDate');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const uniqueSurgeons = useMemo(() => {
    const set = new Set<string>();
    for (const s of surgeries) if (s.surgeonName) set.add(s.surgeonName);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [surgeries]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = surgeries.filter((s) => {
      if (surgeonFilter && s.surgeonName !== surgeonFilter) return false;
      if (procedureFilter && s.procedureType !== procedureFilter) return false;
      if (statusFilter && s.status !== statusFilter) return false;
      if (balanceOnly && s.remainingBalance <= 0) return false;
      if (fromDate && s.surgeryDate < fromDate) return false;
      if (toDate && s.surgeryDate > toDate) return false;
      if (q) {
        const qDigits = digitsOnly(q);
        const hay = [
          getDisplayCaseId(s),
          s.patientName,
          s.patientPhone,
          s.referredBy,
          s.surgeonName,
          s.assistantName,
          s.procedureType,
          s.procedureOther,
          s.remarks,
        ]
          .join(' ')
          .toLowerCase();
        const phoneHit = qDigits.length >= 3 && digitsOnly(s.patientPhone).includes(qDigits);
        if (!hay.includes(q) && !phoneHit) return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'surgeryDate') {
        cmp = a.surgeryDate.localeCompare(b.surgeryDate) || a.startTime.localeCompare(b.startTime);
      } else if (sortKey === 'patientName' || sortKey === 'surgeonName') {
        cmp = a[sortKey].localeCompare(b[sortKey]);
      } else {
        cmp = a[sortKey] - b[sortKey];
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [surgeries, search, surgeonFilter, procedureFilter, statusFilter, balanceOnly, fromDate, toDate, sortKey, sortDir]);

  const totals = useMemo(() => {
    const active = filtered.filter((s) => s.status !== 'Cancelled');
    return {
      cases: active.length,
      grafts: active.reduce((sum, s) => sum + s.graftCount, 0),
      charges: active.reduce((sum, s) => sum + s.totalCharges, 0),
      advance: active.reduce((sum, s) => sum + s.advancePayment, 0),
      balance: active.reduce((sum, s) => sum + s.remainingBalance, 0),
    };
  }, [filtered]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const resetFilters = () => {
    setSearch('');
    setSurgeonFilter('');
    setProcedureFilter('');
    setStatusFilter('');
    setBalanceOnly(false);
    setFromDate('');
    setToDate('');
  };

  const hasFilters = Boolean(search || surgeonFilter || procedureFilter || statusFilter || balanceOnly || fromDate || toDate);

  return (
    <div className="space-y-5">
      {/* Totals strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4 bg-white border border-[#E2E6EC] rounded-xl p-4">
        <div>
          <div className="text-xs text-[#586276]">Active cases</div>
          <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-[#181E2E]">
            {totals.cases.toLocaleString()}
          </div>
        </div>
        <div>
          <div className="text-xs text-[#586276]">Total grafts</div>
          <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-[#181E2E]">
            {totals.grafts.toLocaleString()}
          </div>
        </div>
        <div>
          <div className="text-xs text-[#586276]">Total charges</div>
          <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-[#181E2E]">
            {formatMoney(totals.charges, settings.currency)}
          </div>
        </div>
        <div>
          <div className="text-xs text-[#586276]">Advance received</div>
          <div className="mt-1 font-mono tabular-nums text-lg font-semibold text-[#15803D]">
            {formatMoney(totals.advance, settings.currency)}
          </div>
        </div>
        <div>
          <div className="text-xs text-[#586276]">Remaining balance</div>
          <div
            className={`mt-1 font-mono tabular-nums text-lg font-semibold ${
              totals.balance > 0 ? 'text-[#B45309]' : 'text-[#15803D]'
            }`}
          >
            {formatMoney(totals.balance, settings.currency)}
          </div>
        </div>
      </div>

      {/* Filters bar */}
      <div className="bg-white border border-[#E2E6EC] rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-[#7B8599] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search patient, phone, surgeon, referral, or remarks..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-[#F6F7F9] border border-[#E2E6EC] rounded-lg text-[#181E2E] placeholder:text-[#7B8599] focus:outline-none focus:bg-white focus:border-[#232C8A]"
            />
          </div>

          <button
            type="button"
            onClick={() =>
              exportSurgeriesExcel(
                filtered,
                settings.currency,
                `HTI-Surgery-Schedule-${new Date().toISOString().slice(0, 10)}.xlsx`
              )
            }
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#15803D] bg-white border border-[#BBF7D0] hover:bg-[#F0FDF4] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export Excel (.xlsx)
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <select
            value={surgeonFilter}
            onChange={(e) => setSurgeonFilter(e.target.value)}
            className="px-2.5 py-1.5 bg-white border border-[#D5DBE5] rounded-lg text-[#334155] focus:outline-none focus:border-[#232C8A]"
          >
            <option value="">All surgeons</option>
            {uniqueSurgeons.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>

          <select
            value={procedureFilter}
            onChange={(e) => setProcedureFilter(e.target.value)}
            className="px-2.5 py-1.5 bg-white border border-[#D5DBE5] rounded-lg text-[#334155] focus:outline-none focus:border-[#232C8A]"
          >
            <option value="">All procedures</option>
            {PROCEDURE_TYPES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-2.5 py-1.5 bg-white border border-[#D5DBE5] rounded-lg text-[#334155] focus:outline-none focus:border-[#232C8A]"
          >
            <option value="">All statuses</option>
            {SURGERY_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            aria-label="From date"
            className="px-2.5 py-1.5 font-mono bg-white border border-[#D5DBE5] rounded-lg text-[#334155] focus:outline-none focus:border-[#232C8A]"
          />
          <span className="text-[#98A2B3]">to</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            aria-label="To date"
            className="px-2.5 py-1.5 font-mono bg-white border border-[#D5DBE5] rounded-lg text-[#334155] focus:outline-none focus:border-[#232C8A]"
          />

          <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-[#D5DBE5] rounded-lg text-[#334155] cursor-pointer hover:bg-[#F6F7F9]">
            <input
              type="checkbox"
              checked={balanceOnly}
              onChange={(e) => setBalanceOnly(e.target.checked)}
              className="rounded border-[#CBD5E1] text-[#232C8A]"
            />
            <span>Balance due only</span>
          </label>

          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="px-2 py-1.5 text-[#232C8A] font-medium hover:underline whitespace-nowrap"
            >
              Reset filters
            </button>
          )}
        </div>
      </div>

      {/* High-density table */}
      <div className="bg-white border border-[#E2E6EC] rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <h3 className="font-display text-base font-semibold text-[#181E2E]">
              {surgeries.length === 0 ? 'No surgeries scheduled yet' : 'No surgeries match these filters'}
            </h3>
            <p className="mt-1 text-sm text-[#586276]">
              {surgeries.length === 0
                ? 'Book your first procedure to build the clinic schedule and financial ledger.'
                : 'Try adjusting your search query or clearing active filters.'}
            </p>
            {surgeries.length === 0 && canEdit && (
              <button
                type="button"
                onClick={onCreateNew}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#232C8A] hover:bg-[#1A226F] rounded-lg transition-colors whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Schedule Surgery
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[1280px]">
              <thead>
                <tr className="bg-[#FAFBFC] border-b border-[#E2E6EC] text-xs font-medium text-[#586276]">
                  <th className="px-3 py-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort('surgeryDate')}
                      className="inline-flex items-center gap-1 hover:text-[#181E2E]"
                    >
                      Date / Time
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-3 py-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort('patientName')}
                      className="inline-flex items-center gap-1 hover:text-[#181E2E]"
                    >
                      Patient
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-3 py-3 whitespace-nowrap">Contact</th>
                  <th className="px-3 py-3 whitespace-nowrap">Referred By</th>
                  <th className="px-3 py-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort('surgeonName')}
                      className="inline-flex items-center gap-1 hover:text-[#181E2E]"
                    >
                      Surgeon / Asst.
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-3 py-3 whitespace-nowrap">Procedure</th>
                  <th className="px-3 py-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort('graftCount')}
                      className="inline-flex items-center gap-1 hover:text-[#181E2E]"
                    >
                      Grafts
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-3 py-3 text-right whitespace-nowrap">Rate</th>
                  <th className="px-3 py-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort('totalCharges')}
                      className="inline-flex items-center gap-1 hover:text-[#181E2E]"
                    >
                      Total
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-3 py-3 text-right whitespace-nowrap">Advance</th>
                  <th className="px-3 py-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort('remainingBalance')}
                      className="inline-flex items-center gap-1 hover:text-[#181E2E]"
                    >
                      Balance
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-3 py-3 whitespace-nowrap">Status</th>
                  <th className="px-3 py-3 whitespace-nowrap">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF0F4] text-xs">
                {filtered.map((s) => {
                  const hasConflict = conflictMap.has(s.id);
                  return (
                    <tr
                      key={s.id}
                      onClick={() => onOpenSurgery(s)}
                      className={`hover:bg-[#F6F7F9] cursor-pointer transition-colors ${
                        s.status === 'Cancelled' ? 'opacity-65' : ''
                      }`}
                    >
                      <td className="px-3 py-2.5 whitespace-nowrap font-mono tabular-nums">
                        <div className="text-[#181E2E] font-medium flex items-center gap-1.5">
                          <span>{s.surgeryDate}</span>
                          {hasConflict && (
                            <span title="Overlapping booking">
                              <AlertTriangle className="w-3.5 h-3.5 text-[#D92228]" />
                            </span>
                          )}
                        </div>
                        <div className="text-[#586276]">{formatTime12h(s.startTime)}</div>
                      </td>
                      <td className="px-3 py-2.5 font-medium text-[#181E2E] max-w-[160px] truncate">
                        {s.patientName}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap font-mono tabular-nums text-[#334155]">
                        {formatPhonePretty(s.patientPhone, s.patientPhoneCountry)}
                      </td>
                      <td className="px-3 py-2.5 text-[#586276] max-w-[120px] truncate">
                        {s.referredBy || '—'}
                      </td>
                      <td className="px-3 py-2.5 max-w-[150px]">
                        <div className="text-[#181E2E] truncate">{s.surgeonName}</div>
                        {s.assistantName && (
                          <div className="text-[#7B8599] truncate">{s.assistantName}</div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-[#334155] max-w-[170px] truncate">
                        {formatProcedureDisplay(s.procedureType, s.procedureOther)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#181E2E]">
                        {s.graftCount.toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#586276]">
                        {formatMoney(s.ratePerGraft, settings.currency)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums font-medium text-[#181E2E]">
                        {formatMoney(s.totalCharges, settings.currency)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#15803D]">
                        {formatMoney(s.advancePayment, settings.currency)}
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right font-mono tabular-nums font-semibold ${
                          s.remainingBalance > 0
                            ? 'text-[#B45309]'
                            : s.remainingBalance < 0
                            ? 'text-[#232C8A]'
                            : 'text-[#15803D]'
                        }`}
                      >
                        {formatMoney(s.remainingBalance, settings.currency)}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <span
                          className={`font-medium ${
                            s.status === 'Confirmed'
                              ? 'text-[#15803D]'
                              : s.status === 'Cancelled'
                              ? 'text-[#991B1B]'
                              : s.status === 'Rescheduled'
                              ? 'text-[#B45309]'
                              : s.status === 'In Progress'
                              ? 'text-[#232C8A]'
                              : 'text-[#586276]'
                          }`}
                        >
                          {s.status}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-[#586276] max-w-[200px] truncate">
                        {s.remarks || '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
