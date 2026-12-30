import type { CurrencyCode, Surgery } from '../types/clinic';
import { formatDuration, formatPhonePretty, formatProcedureDisplay, formatTime12h } from './validation';

function sanitizeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  const trimmed = str.replace(/\r?\n/g, ' ');
  // Guard against spreadsheet formula injection
  const safe = /^[=+\-@\t\r]/.test(trimmed) ? `'${trimmed}` : trimmed;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function exportSurgeriesCsv(surgeries: Surgery[], currency: CurrencyCode, filename: string): void {
  const headers = [
    'Surgery Date',
    'Start Time',
    'Duration',
    'Status',
    'Patient Name',
    'Contact Number',
    'Country',
    'Referred By',
    'Surgeon',
    'Assistant / Co-Surgeon',
    'Procedure Type',
    'Grafts',
    `Rate Per Graft (${currency})`,
    `Total Charges (${currency})`,
    `Advance Received (${currency})`,
    `Remaining Balance (${currency})`,
    'Remarks / Special Instructions',
    'Last Updated By',
  ];

  const rows = surgeries.map((s) => [
    s.surgeryDate,
    formatTime12h(s.startTime),
    formatDuration(s.durationMinutes),
    s.status,
    s.patientName,
    formatPhonePretty(s.patientPhone, s.patientPhoneCountry),
    s.patientPhoneCountry,
    s.referredBy,
    s.surgeonName,
    s.assistantName,
    formatProcedureDisplay(s.procedureType, s.procedureOther),
    s.graftCount,
    s.ratePerGraft,
    s.totalCharges,
    s.advancePayment,
    s.remainingBalance,
    s.remarks,
    s.updatedByEmail,
  ]);

  const csvContent = [
    headers.map(sanitizeCsvCell).join(','),
    ...rows.map((row) => row.map(sanitizeCsvCell).join(',')),
  ].join('\n');

  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
