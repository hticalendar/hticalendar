import type { Timestamp } from 'firebase/firestore';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'hticalendar20@gmail.com';

export const PROCEDURE_TYPES = [
  'FUT',
  'FUE (Head / Scalp)',
  'FUT + FUE',
  'FUT + FUE + Chin (Hybrid)',
  'FUE Beard',
  'FUT + Chin',
  'FUE Mustache',
  'FUE Chin',
  'FUE Chest',
  'FUE Head + Chin',
  'FUE Head + Chest',
  'FUE Head + Chin + Chest',
  'Scar Revision',
  'Scar Transplantation',
  'Other',
] as const;

export type ProcedureType = (typeof PROCEDURE_TYPES)[number];

export const SURGERY_STATUSES = [
  'Scheduled',
  'Confirmed',
  'In Progress',
  'Completed',
  'Rescheduled',
  'Cancelled',
] as const;

export type SurgeryStatus = (typeof SURGERY_STATUSES)[number];

export const STAFF_ROLES = ['admin', 'editor', 'viewer'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export const SURGEON_KINDS = ['surgeon', 'assistant', 'both'] as const;
export type SurgeonKind = (typeof SURGEON_KINDS)[number];

export const SURGEON_COLOR_KEYS = ['indigo', 'teal', 'slate', 'amber', 'plum', 'sky'] as const;
export type SurgeonColorKey = (typeof SURGEON_COLOR_KEYS)[number];

export const CURRENCIES = ['USD', 'PKR', 'GBP', 'EUR', 'AED', 'SAR', 'INR', 'CAD', 'AUD', 'TRY'] as const;
export type CurrencyCode = (typeof CURRENCIES)[number];

export const CURRENCY_META: Record<CurrencyCode, { symbol: string; label: string }> = {
  USD: { symbol: '$', label: 'US Dollar (USD)' },
  PKR: { symbol: 'Rs', label: 'Pakistani Rupee (PKR)' },
  GBP: { symbol: '£', label: 'British Pound (GBP)' },
  EUR: { symbol: '€', label: 'Euro (EUR)' },
  AED: { symbol: 'AED', label: 'UAE Dirham (AED)' },
  SAR: { symbol: 'SAR', label: 'Saudi Riyal (SAR)' },
  INR: { symbol: '₹', label: 'Indian Rupee (INR)' },
  CAD: { symbol: 'CA$', label: 'Canadian Dollar (CAD)' },
  AUD: { symbol: 'A$', label: 'Australian Dollar (AUD)' },
  TRY: { symbol: '₺', label: 'Turkish Lira (TRY)' },
};

export const SURGEON_COLORS: Record<
  SurgeonColorKey,
  { bg: string; border: string; text: string; swatch: string; label: string }
> = {
  indigo: {
    bg: 'bg-[#EEF0FA]',
    border: 'border-[#C8CEEC]',
    text: 'text-[#1E2677]',
    swatch: 'bg-[#232C8A]',
    label: 'Indigo',
  },
  teal: {
    bg: 'bg-[#EDF7F6]',
    border: 'border-[#BCE0DC]',
    text: 'text-[#115E59]',
    swatch: 'bg-[#0F766E]',
    label: 'Teal',
  },
  slate: {
    bg: 'bg-[#F1F3F6]',
    border: 'border-[#D2D8E2]',
    text: 'text-[#334155]',
    swatch: 'bg-[#475569]',
    label: 'Slate',
  },
  amber: {
    bg: 'bg-[#FDF6EA]',
    border: 'border-[#ECD4AA]',
    text: 'text-[#92400E]',
    swatch: 'bg-[#B45309]',
    label: 'Amber',
  },
  plum: {
    bg: 'bg-[#F6F0F8]',
    border: 'border-[#DFC9E8]',
    text: 'text-[#6B21A8]',
    swatch: 'bg-[#7E22CE]',
    label: 'Plum',
  },
  sky: {
    bg: 'bg-[#EDF6FD]',
    border: 'border-[#BDDDF5]',
    text: 'text-[#075985]',
    swatch: 'bg-[#0369A1]',
    label: 'Sky',
  },
};

export interface StaffMember {
  email: string;
  name: string;
  role: StaffRole;
  active: boolean;
  addedByEmail: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Surgeon {
  id: string;
  name: string;
  title: string;
  kind: SurgeonKind;
  colorKey: SurgeonColorKey;
  active: boolean;
  createdByUid: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Surgery {
  id: string;
  caseId?: string; // Readable Case ID e.g. HTI-2612-A4F2
  surgeryDate: string; // YYYY-MM-DD
  patientName: string;
  patientPhone: string; // E.164 e.g. +923001234567 (also serves as Patient ID)
  patientPhoneCountry: string; // ISO 2-letter e.g. PK
  referredBy: string;
  surgeonName: string;
  assistantName: string;
  startTime: string; // HH:mm
  durationMinutes: number;
  procedureType: ProcedureType;
  procedureOther: string;
  status: SurgeryStatus;
  graftCount: number;
  ratePerGraft: number;
  totalCharges: number;
  advancePayment: number;
  remainingBalance: number;
  remarks: string;
  createdByUid: string;
  createdByEmail: string;
  updatedByEmail: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface PublicSlot {
  id: string;
  surgeryDate: string;
  startTime: string;
  durationMinutes: number;
  surgeonName: string;
  procedureType: ProcedureType;
  status: SurgeryStatus;
  updatedAt?: Timestamp | null;
}

export interface ClinicSettings {
  clinicName: string;
  currency: CurrencyCode;
  defaultRatePerGraft: number;
  defaultDurationMinutes: number;
  openHour: number;
  closeHour: number;
  updatedByEmail: string;
  updatedAt?: Timestamp | null;
}

export const DEFAULT_CLINIC_SETTINGS: ClinicSettings = {
  clinicName: 'HTI Hair Transplant Clinic',
  currency: 'USD',
  defaultRatePerGraft: 1.5,
  defaultDurationMinutes: 360,
  openHour: 7,
  closeHour: 20,
  updatedByEmail: BOOTSTRAPPED_ADMIN_EMAIL,
};

export const DEFAULT_CLINIC_DOCTORS: Array<{
  id: string;
  name: string;
  title: string;
  kind: SurgeonKind;
  colorKey: SurgeonColorKey;
}> = [
  {
    id: 'dr-m-humayun-momin',
    name: 'Dr. M Humayun Momin',
    title: 'Surgeon',
    kind: 'both',
    colorKey: 'indigo',
  },
  {
    id: 'dr-shahrukh-momin',
    name: 'Dr. Shahrukh Momin',
    title: 'Surgeon',
    kind: 'both',
    colorKey: 'teal',
  },
  {
    id: 'dr-zehra-aslam',
    name: 'Dr. Zehra Aslam',
    title: 'Surgeon',
    kind: 'both',
    colorKey: 'plum',
  },
];

export type AppSection = 'calendar' | 'ledger' | 'surgeons' | 'team' | 'settings';
export type CalendarMode = 'month' | 'week' | 'day';

export interface SurgeryConflict {
  surgery: Surgery;
  reasons: ('Surgeon' | 'Assistant' | 'Time slot')[];
  isPersonnelConflict: boolean;
}
