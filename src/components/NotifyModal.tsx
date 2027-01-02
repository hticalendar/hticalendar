import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Info,
  MessageCircle,
  MessageSquareText,
  Send,
  ShieldCheck,
  Stethoscope,
  User,
  X,
} from 'lucide-react';
import {
  CLINIC_WHATSAPP_DISPLAY,
  CLINIC_WHATSAPP_PHONE,
  DEFAULT_CLINIC_DOCTORS,
  DEFAULT_NOTIFY_PHONE,
  type ClinicSettings,
  type StaffMember,
  type Surgeon,
  type Surgery,
} from '../types/clinic';
import {
  buildSurgeryNotificationMessage,
  formatPhonePretty,
  formatTimeRange,
  getSurgeryAssignedDoctorNames,
  smsLink,
  toTitleCaseName,
  whatsappTextLink,
  type NotifyEventType,
} from '../lib/validation';

interface NotifyModalProps {
  surgery: Surgery | null;
  initialEventType?: NotifyEventType;
  surgeons: Surgeon[];
  staffList: StaffMember[];
  settings?: ClinicSettings;
  isAdmin: boolean;
  clinicName?: string;
  autoSendNote?: string | null;
  onClose: () => void;
}

interface RecipientRow {
  id: string;
  roleLabel: string;
  name: string;
  phone: string;
  group: 'patient' | 'doctor' | 'admin';
}

const DEFAULT_DOCTOR_NAMES = new Set(
  DEFAULT_CLINIC_DOCTORS.map((d) => d.name.trim().toLowerCase())
);

export function NotifyModal({
  surgery,
  initialEventType = 'booked',
  surgeons,
  staffList,
  settings,
  isAdmin,
  clinicName = 'HTI Hair Transplant Clinic',
  autoSendNote,
  onClose,
}: NotifyModalProps) {
  const [eventType, setEventType] = useState<NotifyEventType>(initialEventType);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setEventType(initialEventType);
    setCopied(false);
  }, [surgery?.id, initialEventType]);

  const message = useMemo(() => {
    if (!surgery) return '';
    return buildSurgeryNotificationMessage(surgery, eventType, clinicName);
  }, [surgery, eventType, clinicName]);

  const recipients = useMemo<RecipientRow[]>(() => {
    if (!surgery) return [];
    const list: RecipientRow[] = [];

    // 1. Patient
    list.push({
      id: 'patient',
      roleLabel: 'Patient',
      name: surgery.patientName ? toTitleCaseName(surgery.patientName) : 'Patient',
      phone: surgery.patientPhone || '',
      group: 'patient',
    });

    // 2. Assigned Primary & Co-Primary Doctors
    const assignedDoctors = getSurgeryAssignedDoctorNames(surgery);
    for (const docName of assignedDoctors) {
      const normalized = docName.trim().toLowerCase();
      const match = surgeons.find(
        (sg) => sg.name.trim().toLowerCase() === normalized
      );
      const fallbackPhone = DEFAULT_DOCTOR_NAMES.has(normalized) ? DEFAULT_NOTIFY_PHONE : '';
      list.push({
        id: `doc-${normalized}`,
        roleLabel: 'Doctor',
        name: docName,
        phone: (match?.phone || '').trim() || fallbackPhone,
        group: 'doctor',
      });
    }

    // 2b. Assistant / Attendant (for single shared procedure)
    const assistantClean = (surgery.assistantName || '').trim();
    const assistantKey = assistantClean.toLowerCase();
    const assistantAlreadyListed =
      !assistantClean ||
      assignedDoctors.some((d) => d.trim().toLowerCase() === assistantKey);
    if (!assistantAlreadyListed) {
      const match = surgeons.find(
        (sg) => sg.name.trim().toLowerCase() === assistantKey
      );
      const fallbackPhone = DEFAULT_DOCTOR_NAMES.has(assistantKey) ? DEFAULT_NOTIFY_PHONE : '';
      list.push({
        id: `asst-${assistantKey}`,
        roleLabel: 'Assistant',
        name: assistantClean,
        phone: (match?.phone || '').trim() || fallbackPhone,
        group: 'doctor',
      });
    }

    // 3. Registered Admin Notification Slots (Admin 1 & Admin 2)
    const adminPhone1 = (settings?.adminNotifyPhone1 ?? DEFAULT_NOTIFY_PHONE).trim();
    const adminPhone2 = (settings?.adminNotifyPhone2 ?? DEFAULT_NOTIFY_PHONE).trim();
    const shownAdminPhones = new Set<string>();

    if (adminPhone1) {
      shownAdminPhones.add(adminPhone1);
      list.push({
        id: 'admin-slot-1',
        roleLabel: 'Admin 1',
        name: 'HTI Admin 1',
        phone: adminPhone1,
        group: 'admin',
      });
    }
    if (adminPhone2) {
      shownAdminPhones.add(adminPhone2);
      list.push({
        id: 'admin-slot-2',
        roleLabel: 'Admin 2',
        name: 'HTI Admin 2',
        phone: adminPhone2,
        group: 'admin',
      });
    }

    // Also show any extra active Admin from staffList with a distinct saved phone
    if (isAdmin) {
      for (const admin of staffList.filter((m) => m.active && m.role === 'admin')) {
        const phone = (admin.phone || '').trim();
        if (!phone || shownAdminPhones.has(phone)) continue;
        shownAdminPhones.add(phone);
        list.push({
          id: `admin-${admin.email}`,
          roleLabel: 'Admin',
          name: admin.name || admin.email,
          phone,
          group: 'admin',
        });
      }
    }

    // 4. Official Clinic WhatsApp Desk (0321-5000242)
    if (!shownAdminPhones.has(CLINIC_WHATSAPP_PHONE)) {
      list.push({
        id: 'clinic-whatsapp',
        roleLabel: 'Clinic WA',
        name: `HTI Official WhatsApp (${CLINIC_WHATSAPP_DISPLAY})`,
        phone: CLINIC_WHATSAPP_PHONE,
        group: 'admin',
      });
    }

    return list;
  }, [surgery, surgeons, staffList, settings, isAdmin]);

  if (!surgery) return null;

  const handleCopy = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(message);
      } else {
        const ta = document.createElement('textarea');
        ta.value = message;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const eventOptions: { key: NotifyEventType; label: string }[] = [
    { key: 'booked', label: 'New Booking' },
    { key: 'updated', label: 'Date Updated' },
    { key: 'reminder_2h', label: '2-Hour Reminder' },
  ];

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-[#071A40]/55 p-3.5 sm:p-6 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Send WhatsApp and SMS Notifications"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white border border-[#C9DAF0] rounded-3xl shadow-[0_24px_60px_rgba(7,26,64,0.32)] overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-[#0A2F7C] via-[#1242A3] to-[#0A2F7C] text-white flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold text-white/85 uppercase tracking-wide">
              <Send className="w-3.5 h-3.5" />
              <span>Notify via WhatsApp / SMS</span>
            </div>
            <h2 className="font-display text-base sm:text-lg font-extrabold leading-snug mt-0.5 truncate">
              {toTitleCaseName(surgery.patientName)}
            </h2>
            <p className="text-[11px] font-mono text-white/85 mt-0.5">
              {surgery.surgeryDate} · {formatTimeRange(surgery.startTime, surgery.durationMinutes)}
              {surgery.mrNumber ? ` · MR ${surgery.mrNumber}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full bg-white/15 hover:bg-white/25 text-white shrink-0"
            aria-label="Close notifications"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Event type selector */}
          <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#EEF4FC] border border-[#D4E3F6] rounded-2xl">
            {eventOptions.map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setEventType(opt.key)}
                className={`py-2 px-1.5 rounded-xl text-[11px] sm:text-xs font-bold transition-all ${
                  eventType === opt.key
                    ? 'bg-[#0A2F7C] text-white shadow-xs'
                    : 'text-[#3C5682] hover:text-[#0A2F7C]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Recipients list */}
          <div className="space-y-2">
            <div className="text-xs font-extrabold text-[#0A2F7C]">
              Tap to Send (WhatsApp or SMS)
            </div>

            {recipients.map((r) => {
              const hasPhone = r.phone.trim().length > 0;
              const Icon =
                r.group === 'patient'
                  ? User
                  : r.group === 'doctor'
                  ? Stethoscope
                  : ShieldCheck;
              const iconBg =
                r.group === 'patient'
                  ? 'bg-[#E8F8EE] text-[#15803D]'
                  : r.group === 'doctor'
                  ? 'bg-[#E5ECFA] text-[#0A2F7C]'
                  : 'bg-[#FEF3C7] text-[#92400E]';

              return (
                <div
                  key={r.id}
                  className="p-3 rounded-2xl bg-[#F8FBFF] border border-[#DCE7F6] flex flex-wrap items-center justify-between gap-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <span className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${iconBg}`}>
                      <Icon className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs sm:text-sm font-bold text-[#0C2046] truncate">
                          {r.name}
                        </span>
                        <span className="px-1.5 py-0.2 rounded-full bg-white border border-[#DCE7F6] text-[10px] font-bold text-[#3C5682] shrink-0">
                          {r.roleLabel}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-[#52688C] truncate">
                        {hasPhone
                          ? formatPhonePretty(r.phone, 'PK')
                          : r.group === 'doctor'
                          ? 'No phone saved — add in Doctors tab'
                          : r.group === 'admin'
                          ? 'No phone saved — add in Admins tab'
                          : 'No phone number'}
                      </div>
                    </div>
                  </div>

                  {hasPhone && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <a
                        href={whatsappTextLink(r.phone, message)}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#15803D] hover:bg-[#166534] text-white text-[11px] font-bold transition-colors"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>WhatsApp</span>
                      </a>
                      <a
                        href={smsLink(r.phone, message)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#0A2F7C] hover:bg-[#082563] text-white text-[11px] font-bold transition-colors"
                      >
                        <MessageSquareText className="w-3.5 h-3.5" />
                        <span>SMS</span>
                      </a>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Message Preview + Copy */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[#0A2F7C]">Message Preview</span>
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold text-[#0A2F7C] bg-[#DCEAFB] hover:bg-[#CBE0FA] transition-colors"
              >
                {copied ? <Check className="w-3 h-3 text-[#15803D]" /> : <Copy className="w-3 h-3" />}
                <span>{copied ? 'Copied!' : 'Copy'}</span>
              </button>
            </div>
            <pre className="p-3 rounded-2xl bg-[#F4F8FE] border border-[#DCE7F6] text-[11px] font-mono text-[#1E3359] whitespace-pre-wrap break-words leading-relaxed max-h-40 overflow-y-auto">
              {message}
            </pre>
          </div>

          {/* Honest note regarding automatic background SMS/WhatsApp/OTP */}
          <div className="p-3 rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] flex items-start gap-2 text-[11px] text-[#78350F] leading-relaxed">
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#B45309]" />
            <span>
              {autoSendNote ? (
                <>
                  <strong>{autoSendNote}</strong>{' '}
                </>
              ) : null}
              All registered numbers (including Official Clinic WhatsApp{' '}
              <strong>{CLINIC_WHATSAPP_DISPLAY}</strong>) are ready below for instant 1-tap WhatsApp
              / SMS. To send automatically in the background from{' '}
              <strong>{CLINIC_WHATSAPP_DISPLAY}</strong> with zero popup, register that number in
              Meta WhatsApp Business Cloud API and add <code>WHATSAPP_CLOUD_TOKEN</code> +{' '}
              <code>WHATSAPP_PHONE_NUMBER_ID</code> in Vercel → Settings → Environment Variables.
            </span>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-[#F8FBFF] border-t border-[#DCE7F6] flex items-center justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-full text-xs sm:text-sm font-bold text-[#0A2F7C] bg-white border border-[#C5D8F2] hover:bg-[#EEF4FC]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
