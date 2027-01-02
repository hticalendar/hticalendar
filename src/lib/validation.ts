import {
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberFromString,
  type CountryCode,
} from 'libphonenumber-js';
import {
  CLINIC_WHATSAPP_DISPLAY,
  CURRENCY_META,
  type CurrencyCode,
  type ProcedureType,
  type Surgery,
  type SurgeryConflict,
} from '../types/clinic';

// Blueprint-synchronized regexes and bounds (verbatim from firebase-blueprint.json)
export const EMAIL_REGEX = /^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/;
export const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
export const E164_REGEX = /^\+[0-9]{6,18}$/;
export const COUNTRY_REGEX = /^[A-Z]{2}$/;
export const CASE_ID_REGEX = /^HTI-[A-Z0-9\-]+$/;
export const MR_NUMBER_REGEX = /^[0-9]{1,8}-[0-9]{4}$/;
export const MR_SERIES_START = 11946;

export function normalizeMrNumber(raw: string): string {
  return raw.trim().replace(/[\s/]+/g, '-').replace(/-+/g, '-');
}

/** Auto-calculates the next sequential MR Number (starting after 11945 → 11946-YYYY) from saved records. */
export function getNextMrNumber(
  surgeries: Pick<Surgery, 'mrNumber'>[],
  surgeryDate: string
): string {
  const year = DATE_REGEX.test(surgeryDate)
    ? surgeryDate.slice(0, 4)
    : String(new Date().getFullYear());
  let maxNum = MR_SERIES_START - 1;
  for (const s of surgeries) {
    if (!s.mrNumber) continue;
    const match = normalizeMrNumber(s.mrNumber).match(/^(\d{1,8})(?:-\d{4})?$/);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) {
        maxNum = n;
      }
    }
  }
  return `${maxNum + 1}-${year}`;
}

export function generateCaseId(surgeryDate: string): string {
  const ym = DATE_REGEX.test(surgeryDate)
    ? `${surgeryDate.slice(2, 4)}${surgeryDate.slice(5, 7)}`
    : new Date().toISOString().slice(2, 7).replace('-', '');
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `HTI-${ym}-${suffix}`;
}

export function getDisplayCaseId(surgery: Pick<Surgery, 'id' | 'caseId' | 'surgeryDate'>): string {
  if (surgery.caseId && CASE_ID_REGEX.test(surgery.caseId)) return surgery.caseId;
  const ym = surgery.surgeryDate?.slice(2, 7).replace('-', '') || 'CASE';
  return `HTI-${ym}-${surgery.id.slice(0, 4).toUpperCase()}`;
}

export function digitsOnly(value: string): string {
  return value.replace(/\D/g, '');
}

/** Formats full name in Title Case: first letter of each word capital, remaining lowercase. */
export function toTitleCaseName(value: string): string {
  const cleaned = value.trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  return cleaned
    .toLowerCase()
    .replace(/(^|[\s\-'])([a-z])/g, (_, sep: string, ch: string) => `${sep}${ch.toUpperCase()}`);
}

/** Short elapsed label for tracking time since a patient's first surgery session. */
export function formatTimeSince(dateStr: string): string {
  if (!DATE_REGEX.test(dateStr)) return '';
  const [y, m, d] = dateStr.split('-').map(Number);
  const target = new Date(y, m - 1, d);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((today.getTime() - target.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return 'Today';
  if (diffDays < 0) {
    const abs = Math.abs(diffDays);
    if (abs < 30) return `In ${abs}d`;
    const mos = Math.floor(abs / 30);
    return mos < 12 ? `In ${mos} mo${mos === 1 ? '' : 's'}` : `In ${Math.floor(mos / 12)}y`;
  }
  if (diffDays < 30) return `${diffDays}d ago`;
  const totalMonths = Math.floor(diffDays / 30.4375);
  if (totalMonths < 12) return `${totalMonths} mo${totalMonths === 1 ? '' : 's'} ago`;
  const yrs = Math.floor(totalMonths / 12);
  const remMos = totalMonths % 12;
  return remMos === 0 ? `${yrs} yr${yrs === 1 ? '' : 's'} ago` : `${yrs}y ${remMos}m ago`;
}

export const LIMITS = {
  staffNameMax: 120,
  emailMax: 128,
  surgeonNameMax: 100,
  surgeonTitleMax: 80,
  patientNameMax: 140,
  referredByMax: 140,
  assistantNameMax: 120,
  procedureOtherMax: 160,
  remarksMax: 2000,
  clinicNameMax: 100,
  graftMax: 50000,
  rateMax: 100000,
  moneyMax: 500000000,
  durationMin: 30,
  durationMax: 960,
} as const;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

export function calculateFinancials(
  graftCount: number,
  ratePerGraft: number,
  advancePayment: number
): { totalCharges: number; remainingBalance: number } {
  const safeGrafts = Number.isFinite(graftCount) ? Math.max(0, graftCount) : 0;
  const safeRate = Number.isFinite(ratePerGraft) ? Math.max(0, ratePerGraft) : 0;
  const safeAdvance = Number.isFinite(advancePayment) ? Math.max(0, advancePayment) : 0;
  const totalCharges = roundMoney(safeGrafts * safeRate);
  const remainingBalance = roundMoney(totalCharges - safeAdvance);
  return { totalCharges, remainingBalance };
}

export function formatMoney(amount: number, currency: CurrencyCode): string {
  const meta = CURRENCY_META[currency];
  const safe = Number.isFinite(amount) ? amount : 0;
  const formatted = Math.abs(safe).toLocaleString('en-US', {
    minimumFractionDigits: safe % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  const sign = safe < 0 ? '-' : '';
  const needsSpace = meta.symbol.length > 1;
  return `${sign}${meta.symbol}${needsSpace ? ' ' : ''}${formatted}`;
}

export function formatProcedureDisplay(procedureType: ProcedureType, procedureOther: string): string {
  if (procedureType === 'Other' && procedureOther.trim()) {
    return procedureOther.trim();
  }
  return procedureType;
}

export function formatProcedureShort(procedureType: ProcedureType, procedureOther: string): string {
  if (procedureType === 'Other' && procedureOther.trim()) {
    return procedureOther.trim();
  }
  switch (procedureType) {
    case 'FUE (Head / Scalp)':
      return 'FUE Scalp';
    case 'FUT + FUE + Chin (Hybrid)':
      return 'Hybrid FUT+FUE+Chin';
    case 'FUE Head + Chin + Chest':
      return 'FUE H+Ch+Cst';
    case 'FUE Head + Chin':
      return 'FUE H+Chin';
    case 'FUE Head + Chest':
      return 'FUE H+Chest';
    case 'Scar Transplantation':
      return 'Scar Tx';
    default:
      return procedureType;
  }
}

export function parseTimeToMinutes(time: string): number {
  if (!TIME_REGEX.test(time)) return 0;
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

export function formatMinutesTo12h(totalMinutes: number): string {
  const wrapped = ((Math.floor(totalMinutes) % 1440) + 1440) % 1440;
  const h24 = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

export function formatTime12h(time: string): string {
  if (!TIME_REGEX.test(time)) return time;
  return formatMinutesTo12h(parseTimeToMinutes(time));
}

export function formatTimeRange(startTime: string, durationMinutes: number): string {
  const start = parseTimeToMinutes(startTime);
  const end = start + durationMinutes;
  return `${formatMinutesTo12h(start)} – ${formatMinutesTo12h(end)}`;
}

export function formatDuration(durationMinutes: number): string {
  const h = Math.floor(durationMinutes / 60);
  const m = durationMinutes % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

// International country helpers using libphonenumber-js + Intl.DisplayNames
export interface CountryOption {
  code: CountryCode;
  name: string;
  dialCode: string;
}

let cachedCountries: CountryOption[] | null = null;

export function getAllCountryOptions(): CountryOption[] {
  if (cachedCountries) return cachedCountries;
  const displayNames =
    typeof Intl !== 'undefined' && typeof Intl.DisplayNames !== 'undefined'
      ? new Intl.DisplayNames(['en'], { type: 'region' })
      : null;

  const list = getCountries()
    .map((code) => ({
      code,
      name: displayNames?.of(code) || code,
      dialCode: `+${getCountryCallingCode(code)}`,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  cachedCountries = list;
  return list;
}

export function countryCodeToFlag(iso2: string): string {
  if (!/^[A-Z]{2}$/.test(iso2)) return '';
  return iso2
    .split('')
    .map((ch) => String.fromCodePoint(127397 + ch.charCodeAt(0)))
    .join('');
}

export function normalizePhoneToE164(
  nationalOrIntl: string,
  countryCode: CountryCode
): { e164: string; country: CountryCode; valid: boolean } {
  const raw = nationalOrIntl.trim();
  if (!raw) return { e164: '', country: countryCode, valid: false };

  const parsed = raw.startsWith('+')
    ? parsePhoneNumberFromString(raw)
    : parsePhoneNumberFromString(raw, countryCode);

  if (parsed && E164_REGEX.test(parsed.number)) {
    return {
      e164: parsed.number,
      country: parsed.country || countryCode,
      valid: parsed.isValid() || parsed.isPossible(),
    };
  }

  // Fallback cleanup for partially valid international input
  const digits = raw.replace(/\D/g, '');
  if (!digits) return { e164: '', country: countryCode, valid: false };
  const dial = getCountryCallingCode(countryCode);
  const candidate = raw.startsWith('+') ? `+${digits}` : `+${dial}${digits.replace(/^0+/, '')}`;
  return {
    e164: candidate,
    country: countryCode,
    valid: E164_REGEX.test(candidate),
  };
}

export function formatPhonePretty(e164: string, fallbackCountry?: string): string {
  if (!e164) return '';
  const parsed = parsePhoneNumberFromString(
    e164,
    fallbackCountry && COUNTRY_REGEX.test(fallbackCountry) ? (fallbackCountry as CountryCode) : undefined
  );
  if (parsed) {
    return parsed.formatInternational();
  }
  return e164;
}

export function getNationalPart(e164: string, countryCode: CountryCode): string {
  if (!e164) return '';
  const parsed = parsePhoneNumberFromString(e164, countryCode);
  if (parsed) return parsed.formatNational();
  const dial = `+${getCountryCallingCode(countryCode)}`;
  return e164.startsWith(dial) ? e164.slice(dial.length) : e164;
}

export function whatsappLink(e164: string): string {
  return `https://wa.me/${e164.replace(/\D/g, '')}`;
}

export function whatsappTextLink(e164: string, message: string): string {
  const digits = e164.replace(/\D/g, '');
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function smsLink(e164: string, message: string): string {
  const clean = e164.trim();
  return `sms:${clean}?body=${encodeURIComponent(message)}`;
}

export type NotifyEventType = 'booked' | 'updated' | 'reminder_2h';

export interface DoctorProcedureDisplayItem {
  surgeonName: string;
  procedure: string;
  isPrimary: boolean;
}

function stripParens(text: string): string {
  return text.replace(/\s*\(.*?\)/g, '').trim();
}

function derivePrimaryProcedure(
  fullProcedure: string,
  additionalProcedures: string[]
): string {
  const cleanFull = stripParens(fullProcedure);
  if (!cleanFull || additionalProcedures.length === 0) return cleanFull;

  const extraText = additionalProcedures.map((p) => stripParens(p).toLowerCase()).join(' ');
  const extraTokens = new Set(
    extraText
      .split(/[\s+/&,]+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 2)
  );

  const parts = cleanFull
    .split(/\s*\+\s*/)
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.length <= 1) return cleanFull;

  const remaining = parts.filter((part) => {
    const tokens = part
      .toLowerCase()
      .split(/[\s/&,]+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 2);
    if (tokens.length === 0) return true;
    // Drop a combined part (like "Chin") if its main keyword is already handled by an additional doctor (like "FUE Chin")
    return !tokens.every((t) => extraTokens.has(t));
  });

  return remaining.length > 0 ? remaining.join(' + ') : cleanFull;
}

/** Always returns the primary doctor and every additional primary doctor, keeping surgery.surgeonName first. */
export function getAllDoctorProcedureSplits(
  surgery: Pick<Surgery, 'surgeonName' | 'procedureType' | 'procedureOther' | 'doctorProcedures'>
): DoctorProcedureDisplayItem[] {
  const primaryName = (surgery.surgeonName || '').trim();
  const primaryKey = primaryName.toLowerCase();
  const fullProcedure = formatProcedureShort(surgery.procedureType, surgery.procedureOther);

  const savedSplits = (surgery.doctorProcedures || [])
    .filter((dp) => dp.surgeonName.trim() && dp.procedure.trim())
    .map((dp) => ({
      surgeonName: dp.surgeonName.trim(),
      procedure: stripParens(dp.procedure),
      isPrimary: true,
    }));

  let result: DoctorProcedureDisplayItem[];
  if (savedSplits.length === 0) {
    if (!primaryName) return [];
    result = [{ surgeonName: primaryName, procedure: stripParens(fullProcedure), isPrimary: true }];
  } else {
    const hasMain = savedSplits.some(
      (s) => Boolean(primaryKey) && s.surgeonName.trim().toLowerCase() === primaryKey
    );
    if (hasMain || !primaryName) {
      result = savedSplits;
    } else {
      // Primary doctor wasn't added to doctorProcedures — prepend them with their derived procedure so their name always shows!
      const derived = derivePrimaryProcedure(
        fullProcedure,
        savedSplits.map((s) => s.procedure)
      );
      result = [
        { surgeonName: primaryName, procedure: derived, isPrimary: true },
        ...savedSplits,
      ];
    }
  }

  return result.sort((a, b) => {
    const aMain = Boolean(primaryKey) && a.surgeonName.trim().toLowerCase() === primaryKey ? 0 : 1;
    const bMain = Boolean(primaryKey) && b.surgeonName.trim().toLowerCase() === primaryKey ? 0 : 1;
    return aMain - bMain;
  });
}

/** Calculates exact 2-hour-before reminder time string (e.g. "08:00" → "6:00 AM"). */
export function getTwoHourReminderTime(startTime: string): string {
  if (!TIME_REGEX.test(startTime)) return '';
  const startMin = parseTimeToMinutes(startTime);
  return formatMinutesTo12h(startMin - 120);
}

export function buildSurgeryNotificationMessage(
  surgery: Surgery,
  eventType: NotifyEventType,
  clinicName = 'HTI Hair Transplant Clinic'
): string {
  const heading =
    eventType === 'reminder_2h'
      ? `Reminder (Starting Soon — 2 Hours)`
      : eventType === 'updated'
      ? `Schedule Updated / Confirmed`
      : `New Surgery Appointment`;

  const allDoctors = getAllDoctorProcedureSplits(surgery);

  const lines: string[] = [
    `*${clinicName}*`,
    heading,
    `----------------`,
  ];

  if (surgery.mrNumber) lines.push(`MR No: ${surgery.mrNumber}`);
  if (surgery.patientName && surgery.patientName !== 'Booked Slot') {
    lines.push(`Patient: ${toTitleCaseName(surgery.patientName)}`);
  }
  lines.push(`Date: ${surgery.surgeryDate}`);
  lines.push(`Time: ${formatTimeRange(surgery.startTime, surgery.durationMinutes)} (${formatDuration(surgery.durationMinutes)})`);
  const reminderTime = getTwoHourReminderTime(surgery.startTime);
  if (reminderTime && eventType !== 'reminder_2h') {
    lines.push(`2-Hour Alert: ${reminderTime}`);
  }
  lines.push(`Procedure: ${formatProcedureDisplay(surgery.procedureType, surgery.procedureOther)}`);

  if (allDoctors.length > 1) {
    for (const dp of allDoctors) {
      lines.push(`• ${dp.procedure} — ${dp.surgeonName}`);
    }
  } else if (allDoctors.length === 1) {
    lines.push(`Primary Surgeon: ${allDoctors[0].surgeonName}`);
  } else if (surgery.surgeonName) {
    lines.push(`Primary Surgeon: ${surgery.surgeonName}`);
  }

  const assistantClean = (surgery.assistantName || '').trim();
  const assistantAlreadyPrimary = allDoctors.some(
    (d) => d.surgeonName.trim().toLowerCase() === assistantClean.toLowerCase()
  );
  if (allDoctors.length <= 1 && assistantClean && !assistantAlreadyPrimary) {
    lines.push(`Assistant: ${assistantClean}`);
  }
  lines.push(`Status: ${surgery.status}`);
  if (surgery.graftCount > 0) {
    lines.push(`Grafts: ${surgery.graftCount.toLocaleString()}`);
  }
  lines.push(`WhatsApp: ${CLINIC_WHATSAPP_DISPLAY}`);
  lines.push(`Calendar: https://hticalendar.vercel.app`);
  return lines.join('\n');
}

export function getSurgeryAssignedDoctorNames(
  surgery: Pick<Surgery, 'surgeonName' | 'doctorProcedures'>
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const pushUnique = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push(clean);
  };
  pushUnique(surgery.surgeonName);
  for (const dp of surgery.doctorProcedures || []) {
    pushUnique(dp.surgeonName);
  }
  return out;
}

// Conflict Detection Engine (Double-Booking Prevention)
function normalizePersonName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

function getAllPrimaryDoctorKeys(item: {
  surgeonName: string;
  doctorProcedures?: { surgeonName: string; procedure: string }[];
}): Set<string> {
  const set = new Set<string>();
  const primary = normalizePersonName(item.surgeonName);
  if (primary) set.add(primary);
  for (const dp of item.doctorProcedures || []) {
    const n = normalizePersonName(dp.surgeonName);
    if (n) set.add(n);
  }
  return set;
}

export function timeWindowsOverlap(
  startA: string,
  durA: number,
  startB: string,
  durB: number
): boolean {
  const a0 = parseTimeToMinutes(startA);
  const a1 = a0 + durA;
  const b0 = parseTimeToMinutes(startB);
  const b1 = b0 + durB;
  return a0 < b1 && b0 < a1;
}

export function detectConflicts(
  candidate: {
    id?: string;
    surgeryDate: string;
    startTime: string;
    durationMinutes: number;
    surgeonName: string;
    assistantName: string;
    doctorProcedures?: { surgeonName: string; procedure: string }[];
    status?: string;
  },
  allSurgeries: Surgery[]
): SurgeryConflict[] {
  if (candidate.status === 'Cancelled' || !DATE_REGEX.test(candidate.surgeryDate) || !TIME_REGEX.test(candidate.startTime)) {
    return [];
  }

  const candDoctors = getAllPrimaryDoctorKeys(candidate);
  const candAssistant = normalizePersonName(candidate.assistantName);
  const conflicts: SurgeryConflict[] = [];

  for (const s of allSurgeries) {
    if (s.id === candidate.id) continue;
    if (s.status === 'Cancelled') continue;
    if (s.surgeryDate !== candidate.surgeryDate) continue;
    if (!timeWindowsOverlap(candidate.startTime, candidate.durationMinutes, s.startTime, s.durationMinutes)) {
      continue;
    }

    const otherDoctors = getAllPrimaryDoctorKeys(s);
    const otherAssistant = normalizePersonName(s.assistantName);
    const reasons: ('Surgeon' | 'Assistant' | 'Time slot')[] = [];

    let surgeonOverlap = false;
    for (const d of candDoctors) {
      if (otherDoctors.has(d) || (otherAssistant && d === otherAssistant)) {
        surgeonOverlap = true;
        break;
      }
    }
    if (surgeonOverlap) {
      reasons.push('Surgeon');
    }
    if (candAssistant && (otherDoctors.has(candAssistant) || candAssistant === otherAssistant)) {
      reasons.push('Assistant');
    }

    if (reasons.length === 0) {
      reasons.push('Time slot');
    }

    conflicts.push({
      surgery: s,
      reasons,
      isPersonnelConflict: reasons.includes('Surgeon') || reasons.includes('Assistant'),
    });
  }

  return conflicts.sort((a, b) => Number(b.isPersonnelConflict) - Number(a.isPersonnelConflict));
}

export function buildConflictMap(surgeries: Surgery[]): Map<string, SurgeryConflict[]> {
  const map = new Map<string, SurgeryConflict[]>();
  for (const s of surgeries) {
    const conflicts = detectConflicts(s, surgeries).filter((c) => c.isPersonnelConflict);
    if (conflicts.length > 0) {
      map.set(s.id, conflicts);
    }
  }
  return map;
}

// Compute side-by-side layout lanes for overlapping calendar blocks
export interface PositionedSurgery {
  surgery: Surgery;
  startMin: number;
  endMin: number;
  lane: number;
  totalLanes: number;
}

export function layoutDaySurgeries(daySurgeries: Surgery[]): PositionedSurgery[] {
  const sorted = [...daySurgeries].sort((a, b) => {
    const diff = parseTimeToMinutes(a.startTime) - parseTimeToMinutes(b.startTime);
    if (diff !== 0) return diff;
    return b.durationMinutes - a.durationMinutes;
  });

  const clusters: PositionedSurgery[][] = [];
  let currentCluster: PositionedSurgery[] = [];
  let clusterEnd = -1;

  for (const s of sorted) {
    const startMin = parseTimeToMinutes(s.startTime);
    const endMin = startMin + Math.max(30, s.durationMinutes);
    const item: PositionedSurgery = { surgery: s, startMin, endMin, lane: 0, totalLanes: 1 };

    if (currentCluster.length === 0 || startMin < clusterEnd) {
      currentCluster.push(item);
      clusterEnd = Math.max(clusterEnd, endMin);
    } else {
      clusters.push(currentCluster);
      currentCluster = [item];
      clusterEnd = endMin;
    }
  }
  if (currentCluster.length > 0) clusters.push(currentCluster);

  const result: PositionedSurgery[] = [];
  for (const cluster of clusters) {
    const laneEnds: number[] = [];
    for (const item of cluster) {
      let assigned = laneEnds.findIndex((end) => end <= item.startMin);
      if (assigned === -1) {
        assigned = laneEnds.length;
        laneEnds.push(item.endMin);
      } else {
        laneEnds[assigned] = item.endMin;
      }
      item.lane = assigned;
    }
    const totalLanes = Math.max(1, laneEnds.length);
    for (const item of cluster) {
      item.totalLanes = totalLanes;
      result.push(item);
    }
  }
  return result;
}
