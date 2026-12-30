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
  const { isInstallable, isInstalled, isIOS, isMobile, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Stay strictly on the web page on laptops/desktops (no app install prompt button)
  if (isInstalled || !isMobile) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className={`inline-flex items-center gap-1.5 rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
          onDark
            ? 'border-white/25 bg-white/10 text-white hover:bg-white/20'
            : 'border-[#D5DBE5] bg-white text-[#181E2E] hover:bg-[#F6F7F9]'
        } ${compact ? 'px-2.5 py-1.5 text-xs font-medium' : 'px-3 py-2 text-xs font-medium'}`}
        title="Optional: add HTI Calendar icon to your phone home screen"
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
                    HTI Calendar
                  </h3>
                  <p className="text-xs text-[#586276]">Use on web or add phone icon</p>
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
            ) : isInstallable ? (
              <p className="mt-4 text-sm text-[#334155]">
                You can keep using this calendar directly in your browser, or optionally add the HTI
                icon to your phone home screen.
              </p>
            ) : (
              <div className="mt-4 space-y-3 text-sm text-[#334155]">
                <p>
                  <strong>Android (Chrome):</strong> Tap the browser menu (<strong>⋮</strong>) and
                  select <strong>Add to Home screen</strong> or <strong>Install app</strong>.
                </p>
                <p>
                  <strong>iPhone / iPad (Safari):</strong> Tap <strong>Share</strong> then{' '}
                  <strong>Add to Home Screen</strong>.
                </p>
              </div>
            )}

            <div className="mt-5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="flex-1 px-4 py-2 text-sm font-medium text-[#334155] bg-white border border-[#D5DBE5] hover:bg-[#F6F7F9] rounded-lg transition-colors whitespace-nowrap"
              >
                Continue on Web
              </button>
              {isInstallable && (
                <button
                  type="button"
                  onClick={async () => {
                    setShowGuide(false);
                    await install();
                  }}
                  className="flex-1 px-4 py-2 text-sm font-medium text-white bg-[#232C8A] hover:bg-[#1A226F] rounded-lg transition-colors whitespace-nowrap"
                >
                  Add Icon
                </button>
              )}
            </div>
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
      className="fixed bottom-20 md:bottom-4 left-4 z-50 inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#FEF3C7] border border-[#F59E0B] text-xs font-medium text-[#92400E] shadow-md"
    >
      <WifiOff className="w-3.5 h-3.5" />
      <span>Offline mode — showing saved calendar data</span>
    </div>
  );
}
