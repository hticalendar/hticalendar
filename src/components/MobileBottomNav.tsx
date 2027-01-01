import { useState } from 'react';
import {
  BarChart3,
  CalendarDays,
  CalendarRange,
  Clock,
  FileSpreadsheet,
  LayoutGrid,
  Link2,
  LogIn,
  LogOut,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Table2,
  UserCheck,
  X,
} from 'lucide-react';
import type { AppSection, CalendarMode } from '../types/clinic';

interface MobileBottomNavProps {
  section: AppSection;
  calendarMode: CalendarMode;
  isAuthorized: boolean;
  isAdmin: boolean;
  canEdit: boolean;
  hasSurgeries: boolean;
  userEmail?: string;
  userDisplayName?: string;
  roleLabel?: string;
  onSelectSection: (section: AppSection) => void;
  onSelectCalendarMode: (mode: CalendarMode) => void;
  onJumpToday: () => void;
  onOpenSearch: () => void;
  onOpenAdd: () => void;
  onOpenReports: () => void;
  onOpenLogin: () => void;
  onExportExcel: () => void;
  onCopyLink: () => void;
  onSignOut: () => void;
}

export function MobileBottomNav({
  section,
  calendarMode,
  isAuthorized,
  isAdmin,
  canEdit,
  hasSurgeries,
  userEmail,
  userDisplayName,
  roleLabel,
  onSelectSection,
  onSelectCalendarMode,
  onJumpToday,
  onOpenSearch,
  onOpenAdd,
  onOpenReports,
  onOpenLogin,
  onExportExcel,
  onCopyLink,
  onSignOut,
}: MobileBottomNavProps) {
  const [moreOpen, setMoreOpen] = useState(false);

  const goSection = (next: AppSection) => {
    setMoreOpen(false);
    onSelectSection(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <>
      {/* Apple-style Floating Frosted Bottom Tab Bar (Mobile Only) */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed inset-x-0 bottom-0 z-40 px-3 pt-1 pointer-events-none"
        style={{ paddingBottom: 'max(0.65rem, env(safe-area-inset-bottom))' }}
      >
        <div className="pointer-events-auto mx-auto max-w-md bg-white/85 backdrop-blur-xl border border-[#C9DAF0]/90 rounded-[26px] shadow-[0_10px_34px_rgba(10,47,124,0.18),0_2px_8px_rgba(10,47,124,0.08)] px-1.5 py-1.5">
          {isAuthorized ? (
            <div className="grid grid-cols-5 items-center gap-0.5">
              {/* 1. Calendar */}
              <button
                type="button"
                onClick={() => {
                  if (section === 'calendar') {
                    onJumpToday();
                  } else {
                    goSection('calendar');
                  }
                }}
                className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-[18px] transition-all active:scale-95 ${
                  section === 'calendar'
                    ? 'bg-[#DCEAFB] text-[#0A2F7C]'
                    : 'text-[#4C6288] hover:text-[#0A2F7C]'
                }`}
              >
                <CalendarDays className="w-[19px] h-[19px]" strokeWidth={section === 'calendar' ? 2.4 : 2} />
                <span className="text-[10px] font-bold leading-none">Calendar</span>
              </button>

              {/* 2. Search / ID Tracking */}
              <button
                type="button"
                onClick={onOpenSearch}
                className="flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-[18px] text-[#4C6288] hover:text-[#0A2F7C] active:scale-95 transition-all"
              >
                <Search className="w-[19px] h-[19px]" strokeWidth={2} />
                <span className="text-[10px] font-bold leading-none">Search</span>
              </button>

              {/* 3. Center Primary Action (+) or Ledger for Viewer */}
              {canEdit ? (
                <div className="flex items-center justify-center">
                  <button
                    type="button"
                    onClick={onOpenAdd}
                    aria-label="Add new surgery"
                    className="w-12 h-12 -mt-4 rounded-full bg-gradient-to-b from-[#174BB5] to-[#0A2F7C] text-white border-[3px] border-white shadow-[0_8px_20px_rgba(10,47,124,0.38)] flex items-center justify-center active:scale-95 transition-transform"
                  >
                    <Plus className="w-6 h-6" strokeWidth={2.6} />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => goSection('ledger')}
                  className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-[18px] transition-all active:scale-95 ${
                    section === 'ledger'
                      ? 'bg-[#DCEAFB] text-[#0A2F7C]'
                      : 'text-[#4C6288] hover:text-[#0A2F7C]'
                  }`}
                >
                  <Table2 className="w-[19px] h-[19px]" strokeWidth={section === 'ledger' ? 2.4 : 2} />
                  <span className="text-[10px] font-bold leading-none">Records</span>
                </button>
              )}

              {/* 4. Reports */}
              <button
                type="button"
                onClick={onOpenReports}
                className="flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-[18px] text-[#4C6288] hover:text-[#0A2F7C] active:scale-95 transition-all"
              >
                <BarChart3 className="w-[19px] h-[19px]" strokeWidth={2} />
                <span className="text-[10px] font-bold leading-none">Reports</span>
              </button>

              {/* 5. More */}
              <button
                type="button"
                onClick={() => setMoreOpen(true)}
                className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-[18px] transition-all active:scale-95 ${
                  moreOpen || (section !== 'calendar' && (canEdit || section !== 'ledger'))
                    ? 'bg-[#DCEAFB] text-[#0A2F7C]'
                    : 'text-[#4C6288] hover:text-[#0A2F7C]'
                }`}
              >
                <LayoutGrid className="w-[19px] h-[19px]" strokeWidth={moreOpen ? 2.4 : 2} />
                <span className="text-[10px] font-bold leading-none">More</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-5 items-center gap-0.5">
              {/* 1. Day */}
              <button
                type="button"
                onClick={() => {
                  onSelectSection('calendar');
                  onSelectCalendarMode('day');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-[18px] transition-all active:scale-95 ${
                  calendarMode === 'day'
                    ? 'bg-[#DCEAFB] text-[#0A2F7C]'
                    : 'text-[#4C6288] hover:text-[#0A2F7C]'
                }`}
              >
                <Clock className="w-[19px] h-[19px]" strokeWidth={calendarMode === 'day' ? 2.4 : 2} />
                <span className="text-[10px] font-bold leading-none">Day</span>
              </button>

              {/* 2. Week */}
              <button
                type="button"
                onClick={() => {
                  onSelectSection('calendar');
                  onSelectCalendarMode('week');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-[18px] transition-all active:scale-95 ${
                  calendarMode === 'week'
                    ? 'bg-[#DCEAFB] text-[#0A2F7C]'
                    : 'text-[#4C6288] hover:text-[#0A2F7C]'
                }`}
              >
                <CalendarRange className="w-[19px] h-[19px]" strokeWidth={calendarMode === 'week' ? 2.4 : 2} />
                <span className="text-[10px] font-bold leading-none">Week</span>
              </button>

              {/* 3. Month */}
              <button
                type="button"
                onClick={() => {
                  onSelectSection('calendar');
                  onSelectCalendarMode('month');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-[18px] transition-all active:scale-95 ${
                  calendarMode === 'month'
                    ? 'bg-[#DCEAFB] text-[#0A2F7C]'
                    : 'text-[#4C6288] hover:text-[#0A2F7C]'
                }`}
              >
                <CalendarDays className="w-[19px] h-[19px]" strokeWidth={calendarMode === 'month' ? 2.4 : 2} />
                <span className="text-[10px] font-bold leading-none">Month</span>
              </button>

              {/* 4. Reports */}
              <button
                type="button"
                onClick={onOpenReports}
                className="flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-[18px] text-[#4C6288] hover:text-[#0A2F7C] active:scale-95 transition-all"
              >
                <BarChart3 className="w-[19px] h-[19px]" strokeWidth={2} />
                <span className="text-[10px] font-bold leading-none">Reports</span>
              </button>

              {/* 5. Staff Login */}
              <button
                type="button"
                onClick={onOpenLogin}
                className="flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-[18px] text-[#0A2F7C] hover:bg-[#EEF4FC] active:scale-95 transition-all"
              >
                <LogIn className="w-[19px] h-[19px]" strokeWidth={2.2} />
                <span className="text-[10px] font-bold leading-none">Login</span>
              </button>
            </div>
          )}
        </div>
      </nav>

      {/* Apple-style Bottom Sheet Menu for "More" Tab (Authorized Staff Only) */}
      {isAuthorized && moreOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 flex flex-col justify-end bg-[#071A40]/45 backdrop-blur-xs"
          onClick={() => setMoreOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="More options"
        >
          <div
            className="bg-white/95 backdrop-blur-xl rounded-t-[28px] border-t border-[#C9DAF0] shadow-[0_-12px_40px_rgba(7,26,64,0.22)] px-4 pt-2.5 space-y-3"
            style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* iOS Grabber Pill */}
            <div className="mx-auto w-10 h-1 rounded-full bg-[#CBD8EA]" />

            <div className="flex items-center justify-between gap-3 px-1 pb-2 border-b border-[#E6EFFA]">
              <div className="min-w-0">
                <div className="text-sm font-extrabold text-[#0C2046] truncate">
                  {userDisplayName || 'Clinic Staff'}
                </div>
                <div className="text-[11px] font-mono text-[#4C6288] truncate">
                  {userEmail}
                  {roleLabel ? ` · ${roleLabel}` : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="w-8 h-8 rounded-full bg-[#EEF4FC] text-[#0A2F7C] flex items-center justify-center shrink-0"
                aria-label="Close menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => goSection('ledger')}
                className="flex items-center gap-2.5 px-3.5 py-3 rounded-2xl bg-[#F4F8FE] border border-[#DCE7F6] text-xs font-bold text-[#0C2046] active:bg-[#DCEAFB]"
              >
                <Table2 className="w-4 h-4 text-[#0A2F7C] shrink-0" />
                <span className="truncate">Full Ledger</span>
              </button>
              <button
                type="button"
                onClick={() => goSection('surgeons')}
                className="flex items-center gap-2.5 px-3.5 py-3 rounded-2xl bg-[#F4F8FE] border border-[#DCE7F6] text-xs font-bold text-[#0C2046] active:bg-[#DCEAFB]"
              >
                <UserCheck className="w-4 h-4 text-[#0A2F7C] shrink-0" />
                <span className="truncate">Doctors</span>
              </button>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => goSection('team')}
                  className="flex items-center gap-2.5 px-3.5 py-3 rounded-2xl bg-[#F4F8FE] border border-[#DCE7F6] text-xs font-bold text-[#0C2046] active:bg-[#DCEAFB]"
                >
                  <ShieldCheck className="w-4 h-4 text-[#0A2F7C] shrink-0" />
                  <span className="truncate">Admins &amp; Team</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => goSection('settings')}
                className="flex items-center gap-2.5 px-3.5 py-3 rounded-2xl bg-[#F4F8FE] border border-[#DCE7F6] text-xs font-bold text-[#0C2046] active:bg-[#DCEAFB]"
              >
                <Settings className="w-4 h-4 text-[#0A2F7C] shrink-0" />
                <span className="truncate">Settings</span>
              </button>
              <button
                type="button"
                disabled={!hasSurgeries}
                onClick={() => {
                  setMoreOpen(false);
                  onExportExcel();
                }}
                className="flex items-center gap-2.5 px-3.5 py-3 rounded-2xl bg-[#F2FBF4] border border-[#CFEAD5] text-xs font-bold text-[#15803D] disabled:opacity-50 active:bg-[#E1F6E5]"
              >
                <FileSpreadsheet className="w-4 h-4 shrink-0" />
                <span className="truncate">Export Excel</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onCopyLink();
                }}
                className="flex items-center gap-2.5 px-3.5 py-3 rounded-2xl bg-[#F4F8FE] border border-[#DCE7F6] text-xs font-bold text-[#0A2F7C] active:bg-[#DCEAFB]"
              >
                <Link2 className="w-4 h-4 shrink-0" />
                <span className="truncate">Copy Link</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setMoreOpen(false);
                onSignOut();
              }}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-2xl bg-[#FEF2F2] border border-[#F5C2C4] text-xs font-bold text-[#B91C1C] active:bg-[#FEE2E2]"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
}
