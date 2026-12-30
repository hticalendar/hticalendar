import { Bell, CalendarDays, Plus, Search, Table2 } from 'lucide-react';
import type { AppSection } from '../types/clinic';
import type { PlatformInfo } from '../hooks/usePlatform';

interface MobileBottomNavProps {
  platformInfo: PlatformInfo;
  section: AppSection;
  isAuthorized: boolean;
  canEdit: boolean;
  tomorrowCount: number;
  onOpenCalendar: () => void;
  onOpenSearch: () => void;
  onOpenAdd: () => void;
  onOpenLedger: () => void;
  onOpenTomorrow: () => void;
}

export function MobileBottomNav({
  platformInfo,
  section,
  isAuthorized,
  canEdit,
  tomorrowCount,
  onOpenCalendar,
  onOpenSearch,
  onOpenAdd,
  onOpenLedger,
  onOpenTomorrow,
}: MobileBottomNavProps) {
  const isIOS = platformInfo.isIOS;

  const navSurfaceClass = isIOS
    ? 'bg-white/90 backdrop-blur-md border-t border-[#D2D9EC]/90'
    : 'bg-white border-t border-[#D2D9EC] shadow-[0_-2px_12px_rgba(30,38,119,0.08)]';

  const getItemClass = (active: boolean) => {
    if (isIOS) {
      return `flex flex-col items-center justify-center gap-0.5 flex-1 min-h-[52px] text-[10px] font-medium transition-colors active:opacity-70 ${
        active ? 'text-[#1E2677] font-semibold' : 'text-[#64748B]'
      }`;
    }
    return `flex flex-col items-center justify-center gap-0.5 flex-1 min-h-[56px] text-[10px] font-medium transition-colors active:scale-95 ${
      active ? 'text-[#1E2677] font-semibold' : 'text-[#525E76]'
    }`;
  };

  const renderIconWrap = (active: boolean, children: React.ReactNode) => {
    if (!isIOS && active) {
      return (
        <span className="px-3.5 py-1 rounded-full bg-[#E5E9FA] text-[#1E2677] flex items-center justify-center relative">
          {children}
        </span>
      );
    }
    return <span className="py-1 flex items-center justify-center relative">{children}</span>;
  };

  return (
    <nav
      aria-label="Mobile navigation"
      className={`md:hidden fixed bottom-0 inset-x-0 z-30 safe-bottom safe-x ${navSurfaceClass}`}
    >
      <div className="flex items-stretch justify-around px-1.5">
        <button
          type="button"
          onClick={onOpenCalendar}
          className={getItemClass(section === 'calendar')}
        >
          {renderIconWrap(section === 'calendar', <CalendarDays className="w-5 h-5" />)}
          <span>Calendar</span>
        </button>

        {isAuthorized && (
          <button type="button" onClick={onOpenSearch} className={getItemClass(false)}>
            {renderIconWrap(false, <Search className="w-5 h-5" />)}
            <span>Search</span>
          </button>
        )}

        {canEdit && (
          <button
            type="button"
            onClick={onOpenAdd}
            className="flex flex-col items-center justify-center gap-0.5 flex-1 min-h-[56px] text-[10px] font-semibold text-[#E31E24] active:scale-95 transition-transform"
            aria-label="Add new surgery"
          >
            <span className="w-9 h-9 rounded-full bg-[#E31E24] text-white flex items-center justify-center shadow-sm">
              <Plus className="w-5 h-5" />
            </span>
          </button>
        )}

        {isAuthorized && (
          <button
            type="button"
            onClick={onOpenLedger}
            className={getItemClass(section === 'ledger')}
          >
            {renderIconWrap(section === 'ledger', <Table2 className="w-5 h-5" />)}
            <span>Records</span>
          </button>
        )}

        <button type="button" onClick={onOpenTomorrow} className={getItemClass(false)}>
          {renderIconWrap(
            false,
            <>
              <Bell className="w-5 h-5" />
              {tomorrowCount > 0 && (
                <span className="absolute -top-0.5 -right-2 min-w-[16px] h-[16px] px-1 rounded-full bg-[#E31E24] text-white text-[9px] font-mono font-bold tabular-nums leading-none flex items-center justify-center ring-1 ring-white">
                  {tomorrowCount > 99 ? '99+' : tomorrowCount}
                </span>
              )}
            </>
          )}
          <span>Tomorrow</span>
        </button>
      </div>
    </nav>
  );
}
