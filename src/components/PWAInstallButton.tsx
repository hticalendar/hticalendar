import { useState } from 'react';
import { Download, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton({
  compact = false,
  onDark = false,
}: {
  compact?: boolean;
  onDark?: boolean;
}) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex items-center gap-1.5 rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
          onDark
            ? 'border-white/25 bg-white/10 text-white hover:bg-white/20'
            : 'border-[#D5DBE5] bg-white text-[#181E2E] hover:bg-[#F6F7F9]'
        } ${compact ? 'px-2.5 py-1.5 text-xs font-medium' : 'px-3 py-2 text-xs font-medium'}`}
        title="Install HTI Calendar on your phone or desktop"
      >
        {isInstallable ? (
          <Download className={`w-3.5 h-3.5 ${onDark ? 'text-white' : 'text-[#232C8A]'}`} />
        ) : (
          <Smartphone className={`w-3.5 h-3.5 ${onDark ? 'text-white' : 'text-[#232C8A]'}`} />
        )}
        <span className={compact ? 'hidden sm:inline' : ''}>Install App</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-[#181E2E]/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm bg-white border border-[#E2E6EC] rounded-xl p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/pwa-192x192.png"
                  alt="HTI Calendar icon"
                  referrerPolicy="no-referrer"
                  className="w-11 h-11 rounded-xl border border-[#E2E6EC]"
                />
                <div>
                  <h3 className="font-display text-base font-bold text-[#181E2E]">
                    Install HTI Calendar
                  </h3>
                  <p className="text-xs text-[#586276]">Home screen app with clinic icon</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1 text-[#7B8599] hover:text-[#181E2E]"
                aria-label="Close install guide"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-4 space-y-2.5 text-sm text-[#334155]">
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-xs font-semibold text-[#232C8A] mt-0.5">1.</span>
                  <span>
                    Open this page in <strong>Safari</strong> and tap the{' '}
                    <span className="inline-flex items-center gap-1 font-medium">
                      <Share className="w-3.5 h-3.5" /> Share
                    </span>{' '}
                    button.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-xs font-semibold text-[#232C8A] mt-0.5">2.</span>
                  <span>
                    Scroll down and tap <strong>Add to Home Screen</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono text-xs font-semibold text-[#232C8A] mt-0.5">3.</span>
                  <span>
                    Tap <strong>Add</strong> — the HTI icon will appear on your iPhone home screen.
                  </span>
                </li>
              </ol>
            ) : (
              <div className="mt-4 space-y-3 text-sm text-[#334155]">
                <p>
                  <strong>Android (Chrome):</strong> Tap the browser menu (<strong>⋮</strong>) and
                  select <strong>Add to Home screen</strong> or <strong>Install app</strong>.
                </p>
                <p>
                  <strong>Desktop (Chrome / Edge):</strong> Click the install icon on the right side
                  of the address bar.
                </p>
                <p>
                  <strong>iPhone / iPad (Safari):</strong> Tap <strong>Share</strong> then{' '}
                  <strong>Add to Home Screen</strong>.
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full px-4 py-2 text-sm font-medium text-white bg-[#232C8A] hover:bg-[#1A226F] rounded-lg transition-colors"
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
      className="fixed bottom-4 left-4 z-50 inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#FEF3C7] border border-[#F59E0B] text-xs font-medium text-[#92400E] shadow-md"
    >
      <WifiOff className="w-3.5 h-3.5" />
      <span>Offline mode — showing saved calendar data</span>
    </div>
  );
}
