import { useState } from 'react';
import { Download, PlusSquare, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton({
  compact = false,
  onDark = false,
}: {
  compact?: boolean;
  onDark?: boolean;
}) {
  const { isInstallable, isInstalled, isIOS, isAndroid, isMac, install } = usePWAInstall();
  const [showHint, setShowHint] = useState(false);

  // Hide once already opened from the installed phone/desktop icon
  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowHint(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex items-center gap-1.5 rounded-full border transition-all whitespace-nowrap shrink-0 ${
          onDark
            ? 'border-[#C5D8F2] bg-white text-[#0A2F7C] hover:bg-[#F2F7FE] shadow-[0_3px_12px_rgba(11,53,138,0.12)]'
            : 'border-[#C5D8F2] bg-white text-[#0A2F7C] hover:bg-[#EDF4FC] shadow-[0_2px_10px_rgba(11,53,138,0.08)]'
        } ${compact ? 'h-9 px-2.5 sm:px-3.5 text-xs font-bold' : 'px-3.5 py-2 text-xs font-bold'}`}
        title="Install HTI Calendar icon on your phone or computer"
      >
        <Download className="w-3.5 h-3.5" />
        <span className={compact ? 'hidden sm:inline' : ''}>Download</span>
      </button>

      {showHint && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-[#0B224D]/50 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowHint(false)}
        >
          <div
            className="w-full max-w-xs bg-white border border-[#C5D8F2] rounded-3xl p-5 shadow-[0_22px_55px_rgba(11,53,138,0.24)] text-left"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <img
                  src="/pwa-192x192.png"
                  alt="HTI Calendar"
                  referrerPolicy="no-referrer"
                  className="w-11 h-11 rounded-2xl border border-[#C5D8F2] bg-white p-0.5 shrink-0 shadow-xs"
                />
                <div>
                  <h3 className="font-display text-sm font-extrabold text-[#0A2F7C]">
                    HTI Calendar
                  </h3>
                  <p className="text-[11px] font-medium text-[#3C5682]">
                    Add icon to your home screen
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowHint(false)}
                className="p-1.5 rounded-full text-[#3C5682] hover:text-[#0A2F7C] hover:bg-[#EEF4FC]"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <div className="mt-4 space-y-2.5 text-xs text-[#0C2046]">
                <p className="text-[11px] font-medium text-[#3C5682]">
                  On iPhone / iPad Safari, Apple requires 2 quick taps:
                </p>
                <div className="flex items-center gap-2.5 p-2.5 rounded-2xl bg-[#EEF4FC] border border-[#D4E3F6]">
                  <span className="w-6 h-6 rounded-full bg-[#0A2F7C] text-white font-bold text-[11px] inline-flex items-center justify-center shrink-0">
                    1
                  </span>
                  <Share className="w-4 h-4 text-[#0A2F7C] shrink-0" />
                  <span className="font-semibold">Tap Share button at the bottom</span>
                </div>
                <div className="flex items-center gap-2.5 p-2.5 rounded-2xl bg-[#EEF4FC] border border-[#D4E3F6]">
                  <span className="w-6 h-6 rounded-full bg-[#0A2F7C] text-white font-bold text-[11px] inline-flex items-center justify-center shrink-0">
                    2
                  </span>
                  <PlusSquare className="w-4 h-4 text-[#0A2F7C] shrink-0" />
                  <span className="font-semibold">Tap &ldquo;Add to Home Screen&rdquo; → Add</span>
                </div>
              </div>
            ) : (
              <div className="mt-4 p-3.5 rounded-2xl bg-[#EEF4FC] border border-[#D4E3F6] flex items-start gap-2.5">
                <Smartphone className="w-4 h-4 text-[#0A2F7C] shrink-0 mt-0.5" />
                <p className="text-xs font-medium text-[#0C2046] leading-relaxed">
                  {isAndroid
                    ? 'Tap the browser menu (⋮) in the top corner, then tap "Install app" or "Add to Home screen" → Allow.'
                    : isMac
                    ? 'Click File → Add to Dock (Safari) or click the Install icon in the Chrome address bar.'
                    : 'Click the Install icon inside your browser address bar, then click Install.'}
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowHint(false)}
              className="mt-4 w-full px-4 py-2.5 text-xs font-bold text-white bg-[#0A2F7C] hover:bg-[#07215A] rounded-full shadow-[0_4px_14px_rgba(11,53,138,0.28)] transition-colors"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineBanner() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-50 inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#FEF3C7] border border-[#D97706] text-xs font-bold text-[#78350F] shadow-md"
    >
      <WifiOff className="w-3.5 h-3.5" />
      <span>Offline mode — showing saved calendar data</span>
    </div>
  );
}
