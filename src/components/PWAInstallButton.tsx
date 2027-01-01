import { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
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

  const stepHint = isIOS
    ? 'Tap the Share button at the bottom of Safari, then tap "Add to Home Screen" → Add.'
    : isAndroid
    ? 'Tap the browser menu (⋮) in the top corner, then tap "Install app" or "Add to Home screen" → Allow.'
    : isMac
    ? 'Click File → Add to Dock (Safari) or click the Install icon in the Chrome address bar.'
    : 'Click the Install icon in your browser address bar, then tap Install.';

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex items-center gap-1.5 rounded-full border transition-all whitespace-nowrap shrink-0 ${
          onDark
            ? 'border-[#DCE7F6] bg-white/95 text-[#0B358A] hover:bg-white shadow-[0_3px_12px_rgba(11,53,138,0.10)]'
            : 'border-[#CFE0F5] bg-white text-[#0B358A] hover:bg-[#EDF4FC] shadow-[0_2px_10px_rgba(11,53,138,0.06)]'
        } ${compact ? 'h-9 px-2.5 sm:px-3.5 text-xs font-semibold' : 'px-3.5 py-2 text-xs font-semibold'}`}
        title="Add HTI Calendar icon to your phone or computer"
      >
        <Download className="w-3.5 h-3.5" />
        <span className={compact ? 'hidden sm:inline' : ''}>Download</span>
      </button>

      {showHint && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-[#0B224D]/40 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowHint(false)}
        >
          <div
            className="w-full max-w-xs bg-white border border-[#DCE7F6] rounded-3xl p-5 shadow-[0_20px_50px_rgba(11,53,138,0.2)] text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 text-left">
                <img
                  src="/pwa-192x192.png"
                  alt="HTI Calendar"
                  referrerPolicy="no-referrer"
                  className="w-11 h-11 rounded-2xl border border-[#DCE7F6] bg-white p-0.5 shrink-0 shadow-xs"
                />
                <div>
                  <h3 className="font-display text-sm font-bold text-[#0B358A]">HTI Calendar</h3>
                  <p className="text-[11px] text-[#5F769C]">Add icon to home screen</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowHint(false)}
                className="p-1.5 rounded-full text-[#5F769C] hover:text-[#0B358A] hover:bg-[#EEF4FC]"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-4 p-3.5 rounded-2xl bg-[#EEF4FC] border border-[#DCE7F6] text-left flex items-start gap-2.5">
              <Smartphone className="w-4 h-4 text-[#0B358A] shrink-0 mt-0.5" />
              <p className="text-xs text-[#10244D] leading-relaxed">{stepHint}</p>
            </div>

            <button
              type="button"
              onClick={() => setShowHint(false)}
              className="mt-4 w-full px-4 py-2.5 text-xs font-semibold text-white bg-[#0B358A] hover:bg-[#08286B] rounded-full shadow-[0_4px_14px_rgba(11,53,138,0.25)] transition-colors"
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
      className="fixed bottom-4 left-4 z-50 inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#FEF3C7] border border-[#F59E0B] text-xs font-medium text-[#92400E] shadow-md"
    >
      <WifiOff className="w-3.5 h-3.5" />
      <span>Offline mode — showing saved calendar data</span>
    </div>
  );
}
