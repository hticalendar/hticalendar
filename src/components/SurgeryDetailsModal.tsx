import {
  Calendar,
  Clock,
  Hash,
  MessageCircle,
  Pencil,
  Phone,
  Send,
  Stethoscope,
  User,
  X,
} from 'lucide-react';
import {
  CLINIC_WHATSAPP_DISPLAY,
  CLINIC_WHATSAPP_PHONE,
  SURGEON_COLORS,
  type Surgeon,
  type Surgery,
} from '../types/clinic';
import {
  formatDuration,
  formatPhonePretty,
  formatProcedureDisplay,
  formatTimeRange,
  getAllDoctorProcedureSplits,
  getDisplayCaseId,
  toTitleCaseName,
  whatsappLink,
  whatsappTextLink,
} from '../lib/validation';

interface SurgeryDetailsModalProps {
  surgery: Surgery | null;
  surgeons: Surgeon[];
  visitorMode: boolean;
  canEdit: boolean;
  isAdmin: boolean;
  onClose: () => void;
  onEdit: (surgery: Surgery) => void;
  onNotify?: (surgery: Surgery) => void;
  onSignIn?: () => void;
}

export function SurgeryDetailsModal({
  surgery,
  surgeons,
  visitorMode,
  canEdit,
  isAdmin,
  onClose,
  onEdit,
  onNotify,
  onSignIn,
}: SurgeryDetailsModalProps) {
  if (!surgery) return null;

  const isLockedCancelled = surgery.status === 'Cancelled' && !isAdmin;
  const allowEditButton = !visitorMode && canEdit && !isLockedCancelled;
  const procedureText = formatProcedureDisplay(surgery.procedureType, surgery.procedureOther);
  const splits = getAllDoctorProcedureSplits(surgery);

  const getDoctorColor = (name: string) => {
    const match = surgeons.find(
      (sg) => sg.name.trim().toLowerCase() === name.trim().toLowerCase()
    );
    return SURGEON_COLORS[match?.colorKey || 'indigo'];
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#0B224D]/45 p-3.5 sm:p-6 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Surgery Details"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white border border-[#DCE7F6] rounded-3xl shadow-[0_24px_60px_rgba(11,53,138,0.28)] overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 bg-gradient-to-r from-[#0B358A] to-[#1D54B8] text-white flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 text-[11px] font-bold rounded-full bg-white/20 text-white">
                {surgery.status}
              </span>
              {!visitorMode && surgery.mrNumber && (
                <span className="px-2.5 py-0.5 text-[11px] font-mono font-bold rounded-full bg-white text-[#0B358A]">
                  MR: {surgery.mrNumber}
                </span>
              )}
            </div>
            <h2 className="font-display text-lg sm:text-xl font-extrabold leading-snug break-words">
              {visitorMode ? procedureText : toTitleCaseName(surgery.patientName)}
            </h2>
            <p className="text-xs text-white/85 mt-0.5 font-mono tabular-nums">
              {surgery.surgeryDate} · {formatTimeRange(surgery.startTime, surgery.durationMinutes)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full bg-white/15 hover:bg-white/25 text-white shrink-0 transition-colors"
            aria-label="Close details"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-4">
          {/* Date / Time / Duration Big Cards */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-3 rounded-2xl bg-[#F4F8FE] border border-[#E1EBF8]">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#5F769C]">
                <Calendar className="w-3.5 h-3.5 text-[#0B358A]" />
                <span>Date</span>
              </div>
              <div className="mt-1 font-mono tabular-nums text-sm sm:text-base font-bold text-[#10244D]">
                {surgery.surgeryDate}
              </div>
            </div>
            <div className="p-3 rounded-2xl bg-[#F4F8FE] border border-[#E1EBF8]">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#5F769C]">
                <Clock className="w-3.5 h-3.5 text-[#0B358A]" />
                <span>Duration</span>
              </div>
              <div className="mt-1 font-mono tabular-nums text-sm sm:text-base font-bold text-[#10244D]">
                {formatDuration(surgery.durationMinutes)}
              </div>
            </div>
          </div>

          {/* Primary Procedure (Large Heading First) + Assigned Doctor(s) Below */}
          <div className="p-4 rounded-2xl bg-[#EEF4FC] border border-[#D4E3F6] space-y-3">
            <div>
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#0B358A]">
                <Stethoscope className="w-3.5 h-3.5" />
                <span>Procedure</span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <span className="text-lg font-extrabold text-[#10244D]">
                  {procedureText}
                </span>
                {surgery.graftCount > 0 && (
                  <span className="text-xs font-mono font-semibold text-[#0B358A] bg-white px-2.5 py-0.5 rounded-full border border-[#DCE7F6]">
                    {surgery.graftCount.toLocaleString()} grafts
                  </span>
                )}
              </div>
            </div>

            <div className="pt-2.5 border-t border-[#D4E3F6] space-y-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#3C5682]">
                <User className="w-3.5 h-3.5 text-[#0B358A]" />
                <span>
                  {splits.length > 1
                    ? 'Primary Doctors (Separate Procedures)'
                    : 'Primary Surgeon'}
                </span>
              </div>

              {splits.length > 1 ? (
                <div className="space-y-1.5">
                  {splits.map((dp, idx) => {
                    const pal = getDoctorColor(dp.surgeonName);
                    return (
                      <div
                        key={`${dp.surgeonName}-${dp.procedure}-${idx}`}
                        className="flex flex-wrap items-center gap-2 px-3 py-2 rounded-xl bg-white border border-[#DCE7F6]"
                      >
                        <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${pal.swatch}`} />
                        <span className="text-xs sm:text-sm font-extrabold text-[#0B358A]">
                          {dp.procedure}
                        </span>
                        <span className="text-[#94A3B8] text-xs">—</span>
                        <span className="text-xs sm:text-sm font-bold text-[#10244D]">
                          {dp.surgeonName}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-[#DCE7F6]">
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${getDoctorColor(surgery.surgeonName).swatch}`} />
                    <span className="text-sm font-bold text-[#10244D]">
                      {surgery.surgeonName}
                    </span>
                  </div>
                  {!visitorMode &&
                    surgery.assistantName &&
                    surgery.assistantName.trim().toLowerCase() !==
                      surgery.surgeonName.trim().toLowerCase() && (
                      <div className="px-3 py-1.5 rounded-xl bg-white/70 border border-[#DCE7F6] text-xs text-[#4C6288]">
                        Assistant:{' '}
                        <strong className="text-[#10244D]">{surgery.assistantName}</strong>
                      </div>
                    )}
                </div>
              )}
            </div>
          </div>

          {/* Authorized Staff Only Details */}
          {!visitorMode ? (
            <div className="p-3.5 rounded-2xl bg-white border border-[#DCE7F6] space-y-2.5 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2 font-mono tabular-nums font-semibold text-[#0B358A]">
                  <Phone className="w-4 h-4 shrink-0" />
                  <span>{formatPhonePretty(surgery.patientPhone, surgery.patientPhoneCountry)}</span>
                </div>
                {surgery.patientPhone && (
                  <div className="flex items-center gap-2 text-xs">
                    <a
                      href={`tel:${surgery.patientPhone}`}
                      className="px-3 py-1 rounded-full bg-[#EEF4FC] text-[#0B358A] font-semibold hover:bg-[#DCEAFB]"
                    >
                      Call
                    </a>
                    <a
                      href={whatsappLink(surgery.patientPhone)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#E8F8EE] text-[#15803D] font-semibold hover:bg-[#D4F3DF]"
                    >
                      <MessageCircle className="w-3 h-3" />
                      WhatsApp
                    </a>
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-[#EEF4FC] grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <div className="flex items-center gap-1.5 text-[#4C6288]">
                  <Hash className="w-3.5 h-3.5 text-[#0B358A]" />
                  <span>Case ID:</span>
                  <strong className="font-mono text-[#10244D]">{getDisplayCaseId(surgery)}</strong>
                </div>
                {surgery.referredBy && (
                  <div className="text-[#4C6288]">
                    Referred By: <strong className="text-[#10244D]">{surgery.referredBy}</strong>
                  </div>
                )}
              </div>

              {surgery.remarks && (
                <div className="pt-2 border-t border-[#EEF4FC] text-xs">
                  <div className="font-semibold text-[#5F769C] mb-1">Remarks / Instructions</div>
                  <p className="text-[#10244D] leading-relaxed whitespace-pre-wrap">
                    {surgery.remarks}
                  </p>
                </div>
              )}
            </div>
          ) : (
            <p className="text-xs text-[#5F769C] bg-[#F4F8FE] border border-[#E1EBF8] rounded-2xl px-4 py-3 leading-relaxed">
              Patient names, phone numbers, MR numbers, and editing are protected for authorized
              clinic staff only.
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 sm:px-6 py-3.5 bg-[#F8FBFF] border-t border-[#DCE7F6] flex flex-wrap items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs sm:text-sm font-semibold text-[#3B5580] bg-white border border-[#DCE7F6] hover:bg-[#EEF4FC] rounded-full transition-colors"
          >
            Close
          </button>

          {!visitorMode && onNotify && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onNotify(surgery);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-[#15803D] bg-[#E8F8EE] hover:bg-[#D4F3DF] border border-[#BBF7D0] rounded-full transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Notify</span>
            </button>
          )}

          {visitorMode && (
            <a
              href={whatsappTextLink(
                CLINIC_WHATSAPP_PHONE,
                `Assalam-o-Alaikum, I would like information about HTI Hair Transplant Clinic (${procedureText}, ${surgery.surgeryDate}, ${formatTimeRange(
                  surgery.startTime,
                  surgery.durationMinutes
                )}).`
              )}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-full shadow-xs transition-colors"
              title={`Chat on WhatsApp: ${CLINIC_WHATSAPP_DISPLAY}`}
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>WhatsApp Clinic</span>
            </a>
          )}

          {visitorMode && onSignIn && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onSignIn();
              }}
              className="px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#0B358A] hover:bg-[#08286B] rounded-full transition-colors"
            >
              Staff Login
            </button>
          )}

          {allowEditButton && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onEdit(surgery);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#0B358A] hover:bg-[#08286B] rounded-full shadow-[0_4px_14px_rgba(11,53,138,0.28)] transition-colors"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Edit Appointment</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
