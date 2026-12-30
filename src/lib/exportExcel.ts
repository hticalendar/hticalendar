import * as XLSX from 'xlsx';
import type { CurrencyCode, Surgery } from '../types/clinic';
import {
  formatDuration,
  formatPhonePretty,
  formatProcedureDisplay,
  formatTime12h,
  getDisplayCaseId,
} from './validation';

function sanitizeFormula(value: string): string {
  const cleaned = value.replace(/\r?\n/g, ' ');
  return /^[=+\-@\t\r]/.test(cleaned) ? `'${cleaned}` : cleaned;
}

export function exportSurgeriesExcel(
  surgeries: Surgery[],
  currency: CurrencyCode,
  filename: string
): void {
  const rows = surgeries.map((s) => ({
    'Case ID': getDisplayCaseId(s),
    'Patient Phone ID': formatPhonePretty(s.patientPhone, s.patientPhoneCountry),
    'Surgery Date': s.surgeryDate,
    'Start Time': formatTime12h(s.startTime),
    Duration: formatDuration(s.durationMinutes),
    'Patient Name': sanitizeFormula(s.patientName),
    Country: s.patientPhoneCountry,
    'Referred By': sanitizeFormula(s.referredBy),
    Surgeon: sanitizeFormula(s.surgeonName),
    'Assistant / Co-Surgeon': sanitizeFormula(s.assistantName),
    'Procedure Type': sanitizeFormula(formatProcedureDisplay(s.procedureType, s.procedureOther)),
    'Total Grafts': s.graftCount,
    [`Rate Per Graft (${currency})`]: s.ratePerGraft,
    [`Total Charges (${currency})`]: s.totalCharges,
    [`Advance Received (${currency})`]: s.advancePayment,
    [`Remaining Balance (${currency})`]: s.remainingBalance,
    Status: s.status,
    'Remarks / Special Instructions': sanitizeFormula(s.remarks),
    'Updated By': s.updatedByEmail,
  }));

  const worksheet = XLSX.utils.json_to_sheet(rows);
  worksheet['!cols'] = [
    { wch: 16 }, // Case ID
    { wch: 20 }, // Phone ID
    { wch: 13 }, // Date
    { wch: 11 }, // Start Time
    { wch: 10 }, // Duration
    { wch: 22 }, // Patient Name
    { wch: 8 },  // Country
    { wch: 18 }, // Referred By
    { wch: 20 }, // Surgeon
    { wch: 20 }, // Assistant
    { wch: 26 }, // Procedure
    { wch: 12 }, // Grafts
    { wch: 15 }, // Rate
    { wch: 16 }, // Total
    { wch: 16 }, // Advance
    { wch: 16 }, // Balance
    { wch: 13 }, // Status
    { wch: 32 }, // Remarks
    { wch: 26 }, // Updated By
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Surgery Schedule');

  const safeName = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  XLSX.writeFile(workbook, safeName);
}
