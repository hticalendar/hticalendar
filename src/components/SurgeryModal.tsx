import { useEffect, useMemo, useState } from 'react';
import type { CountryCode } from 'libphonenumber-js';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  MessageCircle,
  Phone,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  PROCEDURE_TYPES,
  SURGEON_COLORS,
  SURGEON_COLOR_KEYS,
  SURGERY_STATUSES,
  type ClinicSettings,
  type DoctorProcedureItem,
  type ProcedureType,
  type Surgeon,
  type SurgeonColorKey,
  type Surgery,
  type SurgeryStatus,
} from '../types/clinic';
import {
  DATE_REGEX,
  LIMITS,
  MR_NUMBER_REGEX,
  TIME_REGEX,
  detectConflicts,
  digitsOnly,
  formatDuration,
  formatProcedureShort,
  formatTime12h,
  formatTimeRange,
  formatTimeSince,
  generateCaseId,
  getDisplayCaseId,
  getNationalPart,
  getNextMrNumber,
  normalizeMrNumber,
  normalizePhoneToE164,
  parseTimeToMinutes,
  toTitleCaseName,
  whatsappLink,
} from '../lib/validation';
import { PhoneInput } from './PhoneInput';

export interface SurgeryFormPayload {
  caseId: string;
  mrNumber: string;
  surgeryDate: string;
  patientName: string;
  patientPhone: string;
  patientPhoneCountry: string;
  referredBy: string;
  surgeonName: string;
  assistantName: string;
  startTime: string;
  durationMinutes: number;
  procedureType: ProcedureType;
  procedureOther: string;
  doctorProcedures: DoctorProcedureItem[];
  status: SurgeryStatus;
  cardColor: SurgeonColorKey | '';
  graftCount: number;
  ratePerGraft: number;
  totalCharges: number;
  advancePayment: number;
  remainingBalance: number;
  remarks: string;
}

interface SurgeryModalProps {
  open: boolean;
  editingSurgery: Surgery | null;
  initialDate: string;
  initialTime?: string;
  prefillPatient?: {
    name: string;
    phone: string;
    country: string;
    referredBy: string;
    mrNumber?: string;
  } | null;
  allSurgeries: Surgery[];
  surgeons: Surgeon[];
  settings: ClinicSettings;
  canEdit: boolean;
  isAdmin: boolean;
  saving: boolean;
  onClose: () => void;
  onSave: (payload: SurgeryFormPayload, existingId?: string) => Promise<void>;
  onDelete: (surgery: Surgery) => Promise<void>;
}

const DURATION_PRESETS = [
  { value: 120, label: '2 hours' },
  { value: 180, label: '3 hours' },
  { value: 240, label: '4 hours' },
  { value: 300, label: '5 hours' },
  { value: 360, label: '6 hours' },
  { value: 420, label: '7 hours' },
  { value: 480, label: '8 hours' },
  { value: 540, label: '9 hours' },
  { value: 600, label: '10 hours' },
];

export function SurgeryModal({
  open,
  editingSurgery,
  initialDate,
  initialTime,
  prefillPatient,
  allSurgeries,
  surgeons,
  settings,
  canEdit,
  isAdmin,
  saving,
  onClose,
  onSave,
  onDelete,
}: SurgeryModalProps) {
  const [caseId, setCaseId] = useState('');
  const [mrNumber, setMrNumber] = useState('');
  const [mrManualEdit, setMrManualEdit] = useState(false);
  const [surgeryDate, setSurgeryDate] = useState(initialDate);
  const [startTime, setStartTime] = useState(initialTime || '09:00');
  const [durationMinutes, setDurationMinutes] = useState(settings.defaultDurationMinutes || 360);
  const [patientName, setPatientName] = useState('');
  const [phoneCountry, setPhoneCountry] = useState<CountryCode>('PK');
  const [phoneNational, setPhoneNational] = useState('');
  const [phoneE164, setPhoneE164] = useState('');
  const [referredBy, setReferredBy] = useState('');

  const [surgeonName, setSurgeonName] = useState('');
  const [surgeonCustomMode, setSurgeonCustomMode] = useState(false);
  const [assistantName, setAssistantName] = useState('');
  const [assistantCustomMode, setAssistantCustomMode] = useState(false);
  const [procedureType, setProcedureType] = useState<ProcedureType>('FUE (Head / Scalp)');
  const [procedureOther, setProcedureOther] = useState('');
  const [teamMode, setTeamMode] = useState<'assistant' | 'co_primary'>('assistant');
  const [doctorProcedures, setDoctorProcedures] = useState<DoctorProcedureItem[]>([]);
  const [status, setStatus] = useState<SurgeryStatus>('Scheduled');
  const [cardColor, setCardColor] = useState<SurgeonColorKey | ''>('');

  const [graftCount, setGraftCount] = useState('0');
  const [remarks, setRemarks] = useState('');

  const [acknowledgeConflict, setAcknowledgeConflict] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);

  const isLockedCancelled = Boolean(editingSurgery && editingSurgery.status === 'Cancelled' && !isAdmin);
  const isReadOnly = !canEdit || isLockedCancelled;

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setSubmitError(null);
    setConfirmDelete(false);
    setAcknowledgeConflict(false);
    setSurgeonCustomMode(false);
    setAssistantCustomMode(false);

    if (editingSurgery) {
      setCaseId(getDisplayCaseId(editingSurgery));
      setMrNumber(editingSurgery.mrNumber || '');
      setMrManualEdit(true);
      setSurgeryDate(editingSurgery.surgeryDate);
      setStartTime(editingSurgery.startTime);
      setDurationMinutes(editingSurgery.durationMinutes);
      setPatientName(editingSurgery.patientName);
      const cc = (editingSurgery.patientPhoneCountry || 'PK') as CountryCode;
      setPhoneCountry(cc);
      setPhoneNational(getNationalPart(editingSurgery.patientPhone, cc));
      setPhoneE164(editingSurgery.patientPhone);
      setReferredBy(editingSurgery.referredBy);
      setSurgeonName(editingSurgery.surgeonName);
      setAssistantName(editingSurgery.assistantName);
      setProcedureType(editingSurgery.procedureType);
      setProcedureOther(editingSurgery.procedureOther);
      const existingSplits = editingSurgery.doctorProcedures
        ? editingSurgery.doctorProcedures.map((dp) => ({ ...dp }))
        : [];
      setDoctorProcedures(existingSplits);
      setTeamMode(existingSplits.length > 0 ? 'co_primary' : 'assistant');
      setStatus(editingSurgery.status);
      setCardColor(editingSurgery.cardColor || '');
      setGraftCount(String(editingSurgery.graftCount));
      setRemarks(editingSurgery.remarks);
    } else {
      setCaseId(generateCaseId(initialDate));
      const hasPrefillMr = Boolean(prefillPatient?.mrNumber);
      setMrManualEdit(hasPrefillMr);
      setMrNumber(
        hasPrefillMr && prefillPatient?.mrNumber
          ? normalizeMrNumber(prefillPatient.mrNumber)
          : getNextMrNumber(allSurgeries, initialDate)
      );
      setSurgeryDate(initialDate);
      setStartTime(initialTime || '09:00');
      setDurationMinutes(settings.defaultDurationMinutes || 360);
      if (prefillPatient) {
        const cc = (prefillPatient.country || 'PK') as CountryCode;
        setPatientName(prefillPatient.name);
        setPhoneCountry(cc);
        setPhoneNational(getNationalPart(prefillPatient.phone, cc));
        setPhoneE164(prefillPatient.phone);
        setReferredBy(prefillPatient.referredBy);
      } else {
        setPatientName('');
        setPhoneCountry('PK');
        setPhoneNational('');
        setPhoneE164('');
        setReferredBy('');
      }
      setSurgeonName('');
      setAssistantName('');
      setProcedureType('FUE (Head / Scalp)');
      setProcedureOther('');
      setDoctorProcedures([]);
      setTeamMode('assistant');
      setStatus('Scheduled');
      setCardColor('');
      setGraftCount('2500');
      setRemarks('');
    }
  }, [open, editingSurgery, initialDate, initialTime, prefillPatient, settings.defaultDurationMinutes]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, saving, onClose]);

  const parsedGrafts = Number(graftCount) || 0;

  // All other surgeries on the currently selected date (for visibility & conflict prevention)
  const sameDaySurgeries = useMemo(() => {
    if (!DATE_REGEX.test(surgeryDate)) return [];
    return allSurgeries
      .filter((s) => s.surgeryDate === surgeryDate && s.id !== editingSurgery?.id && s.status !== 'Cancelled')
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
  }, [allSurgeries, surgeryDate, editingSurgery?.id]);

  const detectedConflicts = useMemo(
    () =>
      detectConflicts(
        {
          id: editingSurgery?.id,
          surgeryDate,
          startTime,
          durationMinutes,
          surgeonName,
          assistantName,
          doctorProcedures,
          status,
        },
        allSurgeries
      ),
    [
      editingSurgery?.id,
      surgeryDate,
      startTime,
      durationMinutes,
      surgeonName,
      assistantName,
      doctorProcedures,
      status,
      allSurgeries,
    ]
  );

  const personnelConflicts = useMemo(
    () => detectedConflicts.filter((c) => c.isPersonnelConflict),
    [detectedConflicts]
  );

  const surgeonSuggestions = useMemo(() => {
    const names = new Set<string>();
    for (const s of surgeons) {
      if (s.active) names.add(s.name);
    }
    for (const c of allSurgeries) {
      if (c.surgeonName) names.add(c.surgeonName);
    }
    return Array.from(names);
  }, [surgeons, allSurgeries]);

  const assistantSuggestions = useMemo(() => {
    const primaryKey = surgeonName.trim().toLowerCase();
    const names = new Set<string>();
    for (const s of surgeons) {
      if (s.active && s.name.trim().toLowerCase() !== primaryKey) {
        names.add(s.name);
      }
    }
    for (const c of allSurgeries) {
      if (c.assistantName && c.assistantName.trim().toLowerCase() !== primaryKey) {
        names.add(c.assistantName);
      }
    }
    return Array.from(names);
  }, [surgeons, allSurgeries, surgeonName]);

  // Detect existing patient history matching phone ID
  const matchedPatientHistory = useMemo(() => {
    const qDigits = digitsOnly(phoneE164 || phoneNational);
    if (qDigits.length < 7) return [];
    return allSurgeries
      .filter((s) => s.id !== editingSurgery?.id && digitsOnly(s.patientPhone) === qDigits)
      .sort((a, b) => b.surgeryDate.localeCompare(a.surgeryDate));
  }, [allSurgeries, editingSurgery?.id, phoneE164, phoneNational]);

  if (!open) return null;

  const validate = (): { ok: boolean; normalizedPhone: { e164: string; country: CountryCode } } => {
    const nextErrors: Record<string, string> = {};
    if (!DATE_REGEX.test(surgeryDate)) nextErrors.surgeryDate = 'Select a valid surgery date.';
    if (!TIME_REGEX.test(startTime)) nextErrors.startTime = 'Select a valid start time.';
    if (!patientName.trim()) nextErrors.patientName = 'Patient name is required.';
    if (patientName.trim().length > LIMITS.patientNameMax) {
      nextErrors.patientName = `Maximum ${LIMITS.patientNameMax} characters.`;
    }

    const normalized = normalizePhoneToE164(phoneNational || phoneE164, phoneCountry);
    if (!normalized.e164 || !normalized.valid) {
      nextErrors.patientPhone = 'Enter a valid international phone number including country code.';
    }

    const resolvedMr =
      !editingSurgery && !mrManualEdit
        ? getNextMrNumber(allSurgeries, surgeryDate)
        : editingSurgery
        ? normalizeMrNumber(mrNumber)
        : normalizeMrNumber(mrNumber) || getNextMrNumber(allSurgeries, surgeryDate);
    if (resolvedMr && !MR_NUMBER_REGEX.test(resolvedMr)) {
      nextErrors.mrNumber = 'Use format like 11946-2027 (number-year).';
    }

    if (!surgeonName.trim()) nextErrors.surgeonName = 'Surgeon name is required.';
    if (procedureType === 'Other' && !procedureOther.trim()) {
      nextErrors.procedureOther = 'Specify the procedure name when Other is selected.';
    }
    if (parsedGrafts < 0 || parsedGrafts > LIMITS.graftMax || !Number.isFinite(parsedGrafts)) {
      nextErrors.graftCount = `Enter a number between 0 and ${LIMITS.graftMax.toLocaleString()}.`;
    }
    if (remarks.length > LIMITS.remarksMax) {
      nextErrors.remarks = `Remarks must be ${LIMITS.remarksMax} characters or fewer.`;
    }
    if (personnelConflicts.length > 0 && !acknowledgeConflict) {
      nextErrors.conflict = 'Resolve the overlapping surgeon/assistant schedule or confirm below to save anyway.';
    }

    setErrors(nextErrors);
    return {
      ok: Object.keys(nextErrors).length === 0,
      normalizedPhone: { e164: normalized.e164, country: normalized.country },
    };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;
    setSubmitError(null);

    const { ok, normalizedPhone } = validate();
    if (!ok) return;

    const finalMr =
      !editingSurgery && !mrManualEdit
        ? getNextMrNumber(allSurgeries, surgeryDate)
        : editingSurgery
        ? normalizeMrNumber(mrNumber)
        : normalizeMrNumber(mrNumber) || getNextMrNumber(allSurgeries, surgeryDate);

    const cleanDoctorProcedures =
      teamMode === 'co_primary'
        ? doctorProcedures
            .map((dp) => ({
              surgeonName: dp.surgeonName.trim().slice(0, LIMITS.surgeonNameMax),
              procedure: dp.procedure.trim().slice(0, 100),
            }))
            .filter((dp) => dp.surgeonName && dp.procedure)
            .sort((a, b) => {
              const am = a.surgeonName.toLowerCase() === surgeonName.trim().toLowerCase() ? 0 : 1;
              const bm = b.surgeonName.toLowerCase() === surgeonName.trim().toLowerCase() ? 0 : 1;
              return am - bm;
            })
            .slice(0, 6)
        : [];

    const trimmedAssistant = assistantName.trim().slice(0, LIMITS.assistantNameMax);
    const safeAssistant =
      teamMode === 'co_primary' ||
      !trimmedAssistant ||
      trimmedAssistant.toLowerCase() === surgeonName.trim().toLowerCase()
        ? ''
        : trimmedAssistant;

    const payload: SurgeryFormPayload = {
      caseId: caseId || generateCaseId(surgeryDate),
      mrNumber: finalMr,
      surgeryDate,
      patientName: toTitleCaseName(patientName).slice(0, LIMITS.patientNameMax),
      patientPhone: normalizedPhone.e164,
      patientPhoneCountry: normalizedPhone.country,
      referredBy: referredBy.trim().slice(0, LIMITS.referredByMax),
      surgeonName: surgeonName.trim().slice(0, LIMITS.surgeonNameMax),
      assistantName: safeAssistant,
      startTime,
      durationMinutes: Math.max(LIMITS.durationMin, Math.min(LIMITS.durationMax, Math.round(durationMinutes))),
      procedureType,
      procedureOther: procedureType === 'Other' ? procedureOther.trim().slice(0, LIMITS.procedureOtherMax) : '',
      doctorProcedures: cleanDoctorProcedures,
      status,
      cardColor,
      graftCount: Math.max(0, Math.round(parsedGrafts)),
      ratePerGraft: 0,
      totalCharges: 0,
      advancePayment: 0,
      remainingBalance: 0,
      remarks: remarks.trim().slice(0, LIMITS.remarksMax),
    };

    try {
      await onSave(payload, editingSurgery?.id);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to save surgery entry.');
    }
  };

  const handleDeleteClick = async () => {
    if (!editingSurgery || !isAdmin) return;
    setSubmitError(null);
    try {
      await onDelete(editingSurgery);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to delete surgery entry.');
    }
  };

  const openMin = settings.openHour * 60;
  const closeMin = Math.max(openMin + 120, settings.closeHour * 60);
  const spanMin = closeMin - openMin;

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
      <div
        className="fixed inset-0 bg-[#181E2E]/35 backdrop-blur-[1px]"
        onClick={() => {
          if (!saving) onClose();
        }}
      />

      <div className="relative w-full max-w-2xl bg-white h-full border-l border-[#E2E6EC] flex flex-col shadow-2xl">
        {/* Drawer Header */}
        <div className="safe-top safe-x border-b border-[#E2E6EC] bg-white shrink-0">
          <div className="px-6 py-4 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold text-[#181E2E] truncate">
                {!editingSurgery
                  ? 'Schedule New Surgery'
                  : isReadOnly
                  ? 'Surgery Details'
                  : 'Edit / Reschedule Surgery'}
              </h2>
              <p className="text-xs text-[#586276] mt-0.5 flex flex-wrap items-center gap-1.5">
                <span className="font-mono font-medium text-[#232C8A]">{caseId}</span>
                <span aria-hidden="true">·</span>
                <span>
                  {isLockedCancelled
                    ? 'Cancelled cases are locked for editors.'
                    : !canEdit
                    ? 'View-only access.'
                    : editingSurgery
                    ? `Updated by ${editingSurgery.updatedByEmail}`
                    : 'Phone number serves as Patient ID.'}
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="p-2 rounded-lg text-[#586276] hover:text-[#181E2E] hover:bg-[#F6F7F9] transition-colors"
              aria-label="Close drawer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <form id="surgery-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-7">
          {submitError && (
            <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#F5C2C4] text-xs text-[#991B1B]">
              {submitError}
            </div>
          )}

          {/* Section 1: Patient Information */}
          <section>
            <h3 className="font-display text-sm font-semibold text-[#181E2E] pb-2 border-b border-[#EDF0F4]">
              1. Patient Information
            </h3>
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1.5">
                  Surgery Date <span className="text-[#D92228]">*</span>
                </label>
                <input
                  type="date"
                  value={surgeryDate}
                  disabled={isReadOnly}
                  onChange={(e) => {
                    setSurgeryDate(e.target.value);
                    setAcknowledgeConflict(false);
                  }}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums text-[#181E2E] bg-white border border-[#D5DBE5] rounded-lg focus:outline-none focus:border-[#232C8A] disabled:bg-[#F6F7F9]"
                />
                {errors.surgeryDate && <p className="mt-1 text-xs text-[#D92228]">{errors.surgeryDate}</p>}
              </div>

              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1.5">
                  Case Status
                </label>
                <select
                  value={status}
                  disabled={isReadOnly}
                  onChange={(e) => setStatus(e.target.value as SurgeryStatus)}
                  className="w-full px-3 py-2 text-sm text-[#181E2E] bg-white border border-[#D5DBE5] rounded-lg focus:outline-none focus:border-[#232C8A] disabled:bg-[#F6F7F9]"
                >
                  {SURGERY_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#334155]">
                    <span>MR Number</span>
                    {!editingSurgery && !mrManualEdit && (
                      <span className="px-1.5 py-0.5 rounded-full bg-[#DCEAFB] text-[#0A2F7C] text-[10px] font-bold">
                        Auto
                      </span>
                    )}
                  </label>
                  {!isReadOnly && (
                    mrManualEdit ? (
                      <button
                        type="button"
                        onClick={() => {
                          setMrManualEdit(false);
                          setMrNumber(getNextMrNumber(allSurgeries, surgeryDate));
                        }}
                        className="text-[11px] font-semibold text-[#0B358A] hover:underline"
                      >
                        Use Auto ({getNextMrNumber(allSurgeries, surgeryDate)})
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setMrManualEdit(true)}
                        className="text-[11px] font-semibold text-[#5F769C] hover:text-[#0B358A] hover:underline"
                      >
                        Edit manually
                      </button>
                    )
                  )}
                </div>
                <input
                  type="text"
                  value={
                    !editingSurgery && !mrManualEdit
                      ? getNextMrNumber(allSurgeries, surgeryDate)
                      : mrNumber
                  }
                  readOnly={!editingSurgery && !mrManualEdit}
                  disabled={isReadOnly}
                  maxLength={20}
                  onChange={(e) => setMrNumber(e.target.value)}
                  onBlur={() => {
                    if (mrManualEdit && mrNumber.trim()) {
                      setMrNumber(normalizeMrNumber(mrNumber));
                    }
                  }}
                  placeholder="11946-2027"
                  className={`w-full px-3 py-2 text-sm font-mono tabular-nums font-bold text-[#0B358A] border border-[#DCE7F6] rounded-lg focus:outline-none focus:border-[#0B358A] disabled:bg-[#F6F7F9] ${
                    !editingSurgery && !mrManualEdit
                      ? 'bg-[#EEF4FC] cursor-default'
                      : 'bg-[#F8FBFF]'
                  }`}
                />
                <p className="mt-1 text-[11px] text-[#6E82A4]">
                  {!editingSurgery && !mrManualEdit
                    ? 'Automatically increases by +1 for every new appointment — no need to type it.'
                    : 'Manual mode enabled (format: number-year, e.g. 11946-2027).'}
                </p>
                {errors.mrNumber && <p className="mt-1 text-xs text-[#D92228]">{errors.mrNumber}</p>}
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#334155] mb-1.5">
                  Patient Name <span className="text-[#D92228]">*</span>
                </label>
                <input
                  type="text"
                  value={patientName}
                  disabled={isReadOnly}
                  maxLength={LIMITS.patientNameMax}
                  onChange={(e) => setPatientName(e.target.value)}
                  onBlur={() => {
                    if (patientName.trim()) {
                      setPatientName(toTitleCaseName(patientName));
                    }
                  }}
                  placeholder="e.g. Ahmed Raza"
                  className="w-full px-3 py-2 text-sm text-[#181E2E] bg-white border border-[#D5DBE5] rounded-lg focus:outline-none focus:border-[#232C8A] disabled:bg-[#F6F7F9]"
                />
                <p className="mt-1 text-[11px] text-[#6E82A4]">
                  First letter of each word is auto-capitalized (e.g. Ahmed Raza).
                </p>
                {errors.patientName && <p className="mt-1 text-xs text-[#D92228]">{errors.patientName}</p>}
              </div>

              <div className="sm:col-span-2">
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-medium text-[#334155]">
                    Patient Contact Number (International) <span className="text-[#D92228]">*</span>
                  </label>
                  {editingSurgery?.patientPhone && (
                    <div className="flex items-center gap-3 text-xs">
                      <a
                        href={`tel:${editingSurgery.patientPhone}`}
                        className="inline-flex items-center gap-1 text-[#232C8A] hover:underline"
                      >
                        <Phone className="w-3 h-3" />
                        Call
                      </a>
                      <a
                        href={whatsappLink(editingSurgery.patientPhone)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[#15803D] hover:underline"
                      >
                        <MessageCircle className="w-3 h-3" />
                        WhatsApp
                      </a>
                    </div>
                  )}
                </div>
                <PhoneInput
                  country={phoneCountry}
                  nationalNumber={phoneNational}
                  disabled={isReadOnly}
                  error={errors.patientPhone}
                  onChange={(next) => {
                    setPhoneCountry(next.country);
                    setPhoneNational(next.nationalNumber);
                    setPhoneE164(next.e164);
                  }}
                />
                {matchedPatientHistory.length > 0 && (() => {
                  const activeHistory = matchedPatientHistory.filter((c) => c.status !== 'Cancelled');
                  const orderedForFirst = activeHistory.length > 0 ? activeHistory : matchedPatientHistory;
                  const firstSession = orderedForFirst[orderedForFirst.length - 1];
                  const firstAgo = formatTimeSince(firstSession.surgeryDate);
                  const displayHistoryName = toTitleCaseName(matchedPatientHistory[0].patientName);
                  const existingMr = matchedPatientHistory.find((c) => c.mrNumber)?.mrNumber || '';
                  return (
                    <div className="mt-2.5 p-3 rounded-xl bg-[#EEF4FC] border border-[#DCE7F6] text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-[#0B358A]">
                          Returning patient: {displayHistoryName} ({matchedPatientHistory.length}{' '}
                          {matchedPatientHistory.length === 1 ? 'previous session' : 'previous sessions'})
                        </span>
                        {!isReadOnly && (toTitleCaseName(patientName) !== displayHistoryName || (existingMr && normalizeMrNumber(mrNumber) !== existingMr)) && (
                          <button
                            type="button"
                            onClick={() => {
                              setPatientName(displayHistoryName);
                              if (existingMr) setMrNumber(existingMr);
                              if (!referredBy.trim()) {
                                setReferredBy(matchedPatientHistory[0].referredBy);
                              }
                            }}
                            className="text-[#0B358A] font-semibold underline underline-offset-2"
                          >
                            {existingMr ? `Use ${existingMr} & name` : 'Auto-fill name'}
                          </button>
                        )}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-medium text-[#1E3A8A]">
                        <span>
                          First session:{' '}
                          <span className="font-mono tabular-nums font-semibold">
                            {firstSession.surgeryDate}
                          </span>
                          {firstAgo ? ` (${firstAgo})` : ''}
                        </span>
                        {existingMr && (
                          <span>
                            MR:{' '}
                            <span className="font-mono tabular-nums font-bold text-[#0B358A]">
                              {existingMr}
                            </span>
                          </span>
                        )}
                      </div>
                      <div className="mt-1.5 space-y-1 text-[11px] text-[#334155]">
                        {matchedPatientHistory.slice(0, 3).map((prev) => (
                          <div key={prev.id}>
                            <span className="font-mono tabular-nums">{prev.surgeryDate}</span>
                            {prev.mrNumber ? ` · MR ${prev.mrNumber}` : ''} ·{' '}
                            {prev.procedureType} · {prev.surgeonName} · {prev.graftCount.toLocaleString()} grafts
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#334155] mb-1.5">
                  Referred By
                </label>
                <input
                  type="text"
                  value={referredBy}
                  disabled={isReadOnly}
                  maxLength={LIMITS.referredByMax}
                  onChange={(e) => setReferredBy(e.target.value)}
                  placeholder="Doctor, patient referral, social media, walk-in..."
                  className="w-full px-3 py-2 text-sm text-[#181E2E] bg-white border border-[#D5DBE5] rounded-lg focus:outline-none focus:border-[#232C8A] disabled:bg-[#F6F7F9]"
                />
              </div>
            </div>
          </section>

          {/* Section 2: Surgery Details */}
          <section>
            <h3 className="font-display text-sm font-semibold text-[#181E2E] pb-2 border-b border-[#EDF0F4]">
              2. Surgery Details
            </h3>
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1.5">
                  Primary Doctor <span className="text-[#D92228]">*</span>
                </label>
                <select
                  value={
                    surgeonCustomMode || (surgeonName && !surgeonSuggestions.includes(surgeonName))
                      ? '__custom__'
                      : surgeonName
                  }
                  disabled={isReadOnly}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '__custom__') {
                      setSurgeonCustomMode(true);
                      if (surgeonSuggestions.includes(surgeonName)) setSurgeonName('');
                    } else {
                      setSurgeonCustomMode(false);
                      setSurgeonName(val);
                    }
                    setAcknowledgeConflict(false);
                  }}
                  className="w-full px-3 py-2 text-sm text-[#181E2E] bg-white border border-[#D5DBE5] rounded-lg focus:outline-none focus:border-[#232C8A] disabled:bg-[#F6F7F9]"
                >
                  <option value="">Select doctor...</option>
                  {surgeonSuggestions.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                  <option value="__custom__">Other (Enter manually)</option>
                </select>
                {(surgeonCustomMode || (surgeonName && !surgeonSuggestions.includes(surgeonName))) && (
                  <input
                    type="text"
                    value={surgeonName}
                    disabled={isReadOnly}
                    maxLength={LIMITS.surgeonNameMax}
                    onChange={(e) => {
                      setSurgeonName(e.target.value);
                      setAcknowledgeConflict(false);
                    }}
                    placeholder="Type doctor name"
                    className="mt-2 w-full px-3 py-2 text-sm text-[#181E2E] bg-white border border-[#D5DBE5] rounded-lg focus:outline-none focus:border-[#232C8A] disabled:bg-[#F6F7F9]"
                  />
                )}
                {errors.surgeonName && <p className="mt-1 text-xs text-[#D92228]">{errors.surgeonName}</p>}
              </div>

              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1.5">
                  Overall Procedure Type <span className="text-[#D92228]">*</span>
                </label>
                <select
                  value={procedureType}
                  disabled={isReadOnly}
                  onChange={(e) => setProcedureType(e.target.value as ProcedureType)}
                  className="w-full px-3 py-2 text-sm text-[#181E2E] bg-white border border-[#D5DBE5] rounded-lg focus:outline-none focus:border-[#232C8A] disabled:bg-[#F6F7F9]"
                >
                  {PROCEDURE_TYPES.map((proc) => (
                    <option key={proc} value={proc}>
                      {proc}
                    </option>
                  ))}
                </select>
              </div>

              {/* Clean 2-Mode Choice for Second Doctor: Assistant vs Separate Primary Doctor */}
              <div className="sm:col-span-2 p-3.5 rounded-xl bg-[#F4F8FE] border border-[#D4E3F6] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-[#0A2F7C]">
                    Second Doctor Role
                  </div>
                  <div className="inline-flex p-0.5 rounded-full bg-white border border-[#C5D8F2]">
                    <button
                      type="button"
                      disabled={isReadOnly}
                      onClick={() => {
                        setTeamMode('assistant');
                        setDoctorProcedures([]);
                        setAcknowledgeConflict(false);
                      }}
                      className={`px-3 py-1 rounded-full text-[11px] font-bold transition-colors ${
                        teamMode === 'assistant'
                          ? 'bg-[#0A2F7C] text-white'
                          : 'text-[#3C5682] hover:text-[#0A2F7C]'
                      }`}
                    >
                      As Assistant
                    </button>
                    <button
                      type="button"
                      disabled={isReadOnly}
                      onClick={() => {
                        setTeamMode('co_primary');
                        setAssistantName('');
                        setDoctorProcedures((prev) => {
                          if (prev.length > 0) return prev;
                          const firstDoc = surgeonName || surgeonSuggestions[0] || '';
                          const secondDoc =
                            surgeonSuggestions.find(
                              (nm) => nm.trim().toLowerCase() !== firstDoc.trim().toLowerCase()
                            ) || '';
                          const primaryProc =
                            procedureType === 'FUT + Chin' || procedureType === 'FUT + FUE'
                              ? 'FUT'
                              : procedureType;
                          return [
                            { surgeonName: firstDoc, procedure: primaryProc },
                            { surgeonName: secondDoc, procedure: 'FUE Chin' },
                          ];
                        });
                        setAcknowledgeConflict(false);
                      }}
                      className={`px-3 py-1 rounded-full text-[11px] font-bold transition-colors ${
                        teamMode === 'co_primary'
                          ? 'bg-[#0A2F7C] text-white'
                          : 'text-[#3C5682] hover:text-[#0A2F7C]'
                      }`}
                    >
                      As Primary Doctor
                    </button>
                  </div>
                </div>

                {teamMode === 'assistant' ? (
                  <div className="space-y-1.5">
                    <select
                      value={
                        assistantCustomMode || (assistantName && !assistantSuggestions.includes(assistantName))
                          ? '__custom__'
                          : assistantName
                      }
                      disabled={isReadOnly}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === '__custom__') {
                          setAssistantCustomMode(true);
                          if (assistantSuggestions.includes(assistantName)) setAssistantName('');
                        } else {
                          setAssistantCustomMode(false);
                          setAssistantName(val);
                        }
                        setAcknowledgeConflict(false);
                      }}
                      className="w-full px-3 py-2 text-sm text-[#181E2E] bg-white border border-[#C5D8F2] rounded-lg focus:outline-none focus:border-[#0A2F7C] disabled:bg-[#F6F7F9]"
                    >
                      <option value="">None (Solo Primary Doctor)</option>
                      {assistantSuggestions.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                      <option value="__custom__">Other (Enter manually)</option>
                    </select>
                    {(assistantCustomMode || (assistantName && !assistantSuggestions.includes(assistantName))) && (
                      <input
                        type="text"
                        value={assistantName}
                        disabled={isReadOnly}
                        maxLength={LIMITS.assistantNameMax}
                        onChange={(e) => {
                          setAssistantName(e.target.value);
                          setAcknowledgeConflict(false);
                        }}
                        placeholder="Type assistant name"
                        className="w-full px-3 py-2 text-sm text-[#181E2E] bg-white border border-[#C5D8F2] rounded-lg focus:outline-none focus:border-[#0A2F7C] disabled:bg-[#F6F7F9]"
                      />
                    )}
                    <p className="text-[11px] text-[#3C5682]">
                      Any doctor can be selected as Assistant for the same procedure.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[11px] text-[#3C5682]">
                        No Assistant role — each doctor is listed as a <strong>Primary Doctor</strong> for their own part (e.g. FUT — Dr. Humayun, FUE Chin — Dr. Shahrukh).
                      </p>
                      {!isReadOnly && doctorProcedures.length < 6 && (
                        <button
                          type="button"
                          onClick={() =>
                            setDoctorProcedures((prev) => [
                              ...prev,
                              {
                                surgeonName:
                                  surgeonSuggestions.find(
                                    (nm) => !prev.some((p) => p.surgeonName === nm)
                                  ) || '',
                                procedure: 'FUE Chin',
                              },
                            ])
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-[#0A2F7C] bg-white border border-[#C5D8F2] hover:bg-[#E8F1FC] rounded-full transition-colors whitespace-nowrap"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Add Primary Doctor</span>
                        </button>
                      )}
                    </div>

                    {doctorProcedures.map((item, idx) => (
                      <div key={idx} className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2 items-center">
                        <select
                          value={item.surgeonName}
                          disabled={isReadOnly}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDoctorProcedures((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, surgeonName: val } : row))
                            );
                          }}
                          className="w-full px-2.5 py-1.5 text-xs font-semibold text-[#0C2046] bg-white border border-[#C5D8F2] rounded-lg focus:outline-none focus:border-[#0A2F7C] disabled:bg-[#F6F7F9]"
                        >
                          <option value="">Select Primary Doctor...</option>
                          {surgeonSuggestions.map((name) => (
                            <option key={name} value={name}>
                              {name}
                            </option>
                          ))}
                        </select>

                        <select
                          value={item.procedure}
                          disabled={isReadOnly}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDoctorProcedures((prev) =>
                              prev.map((row, i) => (i === idx ? { ...row, procedure: val } : row))
                            );
                          }}
                          className="w-full px-2.5 py-1.5 text-xs font-medium text-[#0C2046] bg-white border border-[#C5D8F2] rounded-lg focus:outline-none focus:border-[#0A2F7C] disabled:bg-[#F6F7F9]"
                        >
                          {PROCEDURE_TYPES.map((proc) => (
                            <option key={proc} value={proc}>
                              {proc}
                            </option>
                          ))}
                        </select>

                        {!isReadOnly && (
                          <button
                            type="button"
                            onClick={() =>
                              setDoctorProcedures((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="p-1.5 text-[#B4232C] hover:bg-[#FEE2E2] rounded-lg justify-self-end"
                            aria-label="Remove doctor procedure"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1.5">
                  Surgery Starting Time <span className="text-[#D92228]">*</span>
                </label>
                <input
                  type="time"
                  value={startTime}
                  disabled={isReadOnly}
                  onChange={(e) => {
                    setStartTime(e.target.value);
                    setAcknowledgeConflict(false);
                  }}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums text-[#181E2E] bg-white border border-[#D5DBE5] rounded-lg focus:outline-none focus:border-[#232C8A] disabled:bg-[#F6F7F9]"
                />
                {errors.startTime && <p className="mt-1 text-xs text-[#D92228]">{errors.startTime}</p>}
              </div>

              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1.5">
                  Estimated Duration
                </label>
                <select
                  value={durationMinutes}
                  disabled={isReadOnly}
                  onChange={(e) => {
                    setDurationMinutes(Number(e.target.value));
                    setAcknowledgeConflict(false);
                  }}
                  className="w-full px-3 py-2 text-sm text-[#181E2E] bg-white border border-[#D5DBE5] rounded-lg focus:outline-none focus:border-[#232C8A] disabled:bg-[#F6F7F9]"
                >
                  {DURATION_PRESETS.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] font-mono tabular-nums text-[#586276]">
                  Ends around {TIME_REGEX.test(startTime) ? formatTimeRange(startTime, durationMinutes).split(' – ')[1] : '--'}
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#334155] mb-1.5">
                  Total Number of Grafts
                </label>
                <input
                  type="number"
                  min={0}
                  max={LIMITS.graftMax}
                  step={1}
                  value={graftCount}
                  disabled={isReadOnly}
                  onChange={(e) => setGraftCount(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums text-[#181E2E] bg-white border border-[#D5DBE5] rounded-lg focus:outline-none focus:border-[#232C8A] disabled:bg-[#F6F7F9]"
                />
                {errors.graftCount && <p className="mt-1 text-xs text-[#D92228]">{errors.graftCount}</p>}
              </div>

              {procedureType === 'Other' && (
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#334155] mb-1.5">
                    Specify Other Procedure <span className="text-[#D92228]">*</span>
                  </label>
                  <input
                    type="text"
                    value={procedureOther}
                    disabled={isReadOnly}
                    maxLength={LIMITS.procedureOtherMax}
                    onChange={(e) => setProcedureOther(e.target.value)}
                    placeholder="Enter custom procedure description"
                    className="w-full px-3 py-2 text-sm text-[#181E2E] bg-white border border-[#D5DBE5] rounded-lg focus:outline-none focus:border-[#232C8A] disabled:bg-[#F6F7F9]"
                  />
                  {errors.procedureOther && (
                    <p className="mt-1 text-xs text-[#D92228]">{errors.procedureOther}</p>
                  )}
                </div>
              )}
            </div>

            {/* Live Double-Booking Visibility Strip */}
            <div className="mt-5 p-4 rounded-lg bg-[#F6F7F9] border border-[#E2E6EC]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#181E2E]">
                  <Clock className="w-3.5 h-3.5 text-[#586276]" />
                  <span>Existing surgeries on {surgeryDate || 'selected date'}</span>
                </div>
                <span className="text-[11px] font-mono tabular-nums text-[#586276]">
                  {sameDaySurgeries.length} booked
                </span>
              </div>

              {/* Mini Timeline Bar */}
              <div className="mt-3 relative h-6 bg-white border border-[#E2E6EC] rounded overflow-hidden">
                {sameDaySurgeries.map((s) => {
                  const sStart = Math.max(openMin, parseTimeToMinutes(s.startTime));
                  const sEnd = Math.min(closeMin, parseTimeToMinutes(s.startTime) + s.durationMinutes);
                  const left = Math.max(0, ((sStart - openMin) / spanMin) * 100);
                  const width = Math.max(2, ((sEnd - sStart) / spanMin) * 100);
                  const isConflict = personnelConflicts.some((c) => c.surgery.id === s.id);
                  return (
                    <div
                      key={s.id}
                      title={`${s.patientName} · ${formatTimeRange(s.startTime, s.durationMinutes)} · ${s.surgeonName}`}
                      className={`absolute top-0.5 bottom-0.5 rounded-sm ${
                        isConflict ? 'bg-[#D92228]/70' : 'bg-[#64748B]/40'
                      }`}
                      style={{ left: `${left}%`, width: `${width}%` }}
                    />
                  );
                })}
                {TIME_REGEX.test(startTime) && status !== 'Cancelled' && (
                  <div
                    className={`absolute top-0 bottom-0 border-2 rounded-sm ${
                      personnelConflicts.length > 0
                        ? 'border-[#D92228] bg-[#D92228]/15'
                        : 'border-[#232C8A] bg-[#232C8A]/15'
                    }`}
                    style={{
                      left: `${Math.max(0, ((parseTimeToMinutes(startTime) - openMin) / spanMin) * 100)}%`,
                      width: `${Math.max(
                        2,
                        ((Math.min(closeMin, parseTimeToMinutes(startTime) + durationMinutes) -
                          Math.max(openMin, parseTimeToMinutes(startTime))) /
                          spanMin) *
                          100
                      )}%`,
                    }}
                  />
                )}
              </div>
              <div className="mt-1 flex justify-between text-[10px] font-mono tabular-nums text-[#7B8599]">
                <span>{formatTime12h(`${String(settings.openHour).padStart(2, '0')}:00`)}</span>
                <span>{formatTime12h(`${String(Math.round((settings.openHour + settings.closeHour) / 2)).padStart(2, '0')}:00`)}</span>
                <span>{formatTime12h(`${String(settings.closeHour).padStart(2, '0')}:00`)}</span>
              </div>

              {sameDaySurgeries.length === 0 ? (
                <div className="mt-2.5 flex items-center gap-1.5 text-xs text-[#15803D]">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>All time slots are clear on this date.</span>
                </div>
              ) : (
                <ul className="mt-3 space-y-1.5 max-h-32 overflow-y-auto">
                  {sameDaySurgeries.map((s) => {
                    const hit = detectedConflicts.find((c) => c.surgery.id === s.id);
                    return (
                      <li
                        key={s.id}
                        className={`flex items-center justify-between gap-2 text-xs px-2.5 py-1.5 rounded border ${
                          hit?.isPersonnelConflict
                            ? 'bg-[#FEF2F2] border-[#F5C2C4] text-[#991B1B]'
                            : 'bg-white border-[#E2E6EC] text-[#334155]'
                        }`}
                      >
                        <span className="truncate">
                          <span className="font-mono tabular-nums font-medium">
                            {formatTimeRange(s.startTime, s.durationMinutes)}
                          </span>{' '}
                          · {s.patientName} ({formatProcedureShort(s.procedureType, s.procedureOther)})
                        </span>
                        <span className="shrink-0 font-medium">
                          {hit?.isPersonnelConflict ? `${hit.reasons.join(' & ')} overlap` : s.surgeonName}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}

              {personnelConflicts.length > 0 && !isReadOnly && (
                <div className="mt-3 p-3 rounded-lg bg-[#FEF2F2] border border-[#F5C2C4]">
                  <div className="flex items-start gap-2 text-xs text-[#991B1B]">
                    <AlertTriangle className="w-4 h-4 text-[#D92228] shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold">Potential double booking detected</p>
                      <p className="mt-0.5">
                        {personnelConflicts.map((c) => `${c.reasons.join('/')} overlaps with ${c.surgery.patientName} (${formatDuration(c.surgery.durationMinutes)})`).join('; ')}.
                      </p>
                    </div>
                  </div>
                  <label className="mt-2.5 flex items-center gap-2 text-xs text-[#7F1D1D] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={acknowledgeConflict}
                      onChange={(e) => setAcknowledgeConflict(e.target.checked)}
                      className="rounded border-[#D92228] text-[#D92228] focus:ring-[#D92228]"
                    />
                    <span>I have verified room & team availability and want to save this overlap.</span>
                  </label>
                  {errors.conflict && <p className="mt-1 text-xs text-[#D92228] font-medium">{errors.conflict}</p>}
                </div>
              )}
            </div>
          </section>

          {/* Section 3: Appointment Color & Remarks */}
          <section className="space-y-5">
            <div>
              <h3 className="font-display text-sm font-semibold text-[#181E2E] pb-2 border-b border-[#EDF0F4]">
                3. Appointment Slot Color
              </h3>
              <p className="mt-2 text-xs text-[#586276]">
                Choose the color for this appointment slot on the calendar, or leave on Auto to match the surgeon.
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  disabled={isReadOnly}
                  onClick={() => setCardColor('')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors disabled:opacity-60 ${
                    cardColor === ''
                      ? 'border-[#1E2677] bg-[#EEF1FC] text-[#1E2677]'
                      : 'border-[#D5DBE5] bg-white text-[#525E76] hover:bg-[#F6F7F9]'
                  }`}
                >
                  Auto (Surgeon)
                </button>
                {SURGEON_COLOR_KEYS.map((ck) => {
                  const pal = SURGEON_COLORS[ck];
                  const active = cardColor === ck;
                  return (
                    <button
                      key={ck}
                      type="button"
                      disabled={isReadOnly}
                      onClick={() => setCardColor(ck)}
                      title={pal.label}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-lg border transition-colors disabled:opacity-60 ${
                        active
                          ? 'border-[#1E2677] bg-[#EEF1FC] text-[#181E2E] font-semibold'
                          : 'border-[#D5DBE5] bg-white text-[#525E76] hover:bg-[#F6F7F9]'
                      }`}
                    >
                      <span className={`w-3.5 h-3.5 rounded-[4px] shrink-0 ${pal.swatch}`} />
                      <span>{pal.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <h3 className="font-display text-sm font-semibold text-[#181E2E] pb-2 border-b border-[#EDF0F4]">
                4. Remarks & Special Instructions
              </h3>
            <div className="mt-3">
              <textarea
                rows={4}
                value={remarks}
                disabled={isReadOnly}
                maxLength={LIMITS.remarksMax}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Medical notes, allergies, donor area plan, airport pickup, or special preparation instructions..."
                className="w-full px-3 py-2 text-sm text-[#181E2E] bg-white border border-[#D5DBE5] rounded-lg focus:outline-none focus:border-[#232C8A] disabled:bg-[#F6F7F9] resize-y"
              />
              <div className="mt-1 flex justify-between text-[11px] text-[#7B8599]">
                <span>{errors.remarks && <span className="text-[#D92228]">{errors.remarks}</span>}</span>
                <span className="font-mono tabular-nums">
                  {remarks.length}/{LIMITS.remarksMax}
                </span>
              </div>
            </div>
            </div>
          </section>
        </form>

        {/* Sticky Footer */}
        <div className="safe-bottom safe-x border-t border-[#E2E6EC] bg-[#FAFBFC] shrink-0">
          <div className="px-6 py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            {editingSurgery && isAdmin && !confirmDelete && (
              <button
                type="button"
                disabled={saving}
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#D92228] hover:bg-[#FEF2F2] rounded-lg transition-colors whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Case
              </button>
            )}
            {editingSurgery && isAdmin && confirmDelete && (
              <div className="flex items-center gap-2">
                <span className="text-xs text-[#991B1B] font-medium">Delete permanently?</span>
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleDeleteClick}
                  className="px-2.5 py-1.5 text-xs font-medium text-white bg-[#D92228] hover:bg-[#B91C1C] rounded-md whitespace-nowrap"
                >
                  Confirm Delete
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setConfirmDelete(false)}
                  className="px-2.5 py-1.5 text-xs text-[#586276] hover:text-[#181E2E] whitespace-nowrap"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-[#334155] bg-white border border-[#D5DBE5] hover:bg-[#F6F7F9] rounded-lg transition-colors whitespace-nowrap"
            >
              {isReadOnly ? 'Close' : 'Cancel'}
            </button>
            {!isReadOnly && (
              <button
                type="submit"
                form="surgery-form"
                disabled={saving}
                className="px-5 py-2 text-sm font-medium text-white bg-[#232C8A] hover:bg-[#1A226F] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
              >
                {saving ? 'Saving...' : editingSurgery ? 'Save Changes' : 'Schedule Surgery'}
              </button>
            )}
          </div>
          </div>
        </div>
      </div>
    </div>
  );
}
