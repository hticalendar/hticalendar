import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Monitor,
  Share,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

type GuideTab = 'desktop' | 'android' | 'ios';

export function PWAInstallButton({
  compact = false,
  onDark = false,
}: {
  compact?: boolean;
  onDark?: boolean;
}) {
  const { isInstallable, isInstalled, isIOS, isAndroid, isMac, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [tab, setTab] = useState<GuideTab>('desktop');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (isIOS) setTab('ios');
    else if (isAndroid) setTab('android');
    else setTab('desktop');
  }, [isIOS, isAndroid]);

  // Hide once launched as an installed Desktop / Android / iPhone app
  if (isInstalled) return null;

  const currentUrl = typeof window !== 'undefined' ? window.location.origin : '';

  const handleCopyLink = async () => {
    if (!currentUrl) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(currentUrl);
      } else {
        const input = document.createElement('input');
        input.value = currentUrl;
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        document.body.removeChild(input);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const tabClass = (active: boolean) =>
    `flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
      active
        ? 'bg-[#1E2677] text-white shadow-xs'
        : 'text-[#525E76] hover:text-[#1E2677] hover:bg-white'
    }`;

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className={`inline-flex items-center gap-1.5 rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
          onDark
            ? 'border-white/30 bg-white/15 text-white hover:bg-white/25'
            : 'border-[#C8D1E8] bg-white text-[#1E2677] hover:bg-[#EEF1FC]'
        } ${compact ? 'px-2.5 py-1.5 text-xs font-semibold' : 'px-3 py-2 text-xs font-semibold'}`}
        title="Download HTI Calendar for Desktop, Android, or iPhone"
      >
        <Download className="w-3.5 h-3.5" />
        <span className={compact ? 'hidden sm:inline' : ''}>Download App</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-[#181E2E]/45 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md bg-white border border-[#D5DCEF] rounded-2xl p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/pwa-192x192.png"
                  alt="HTI Calendar icon"
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-xl border border-[#E2E6EC] bg-white p-0.5 shrink-0"
                />
                <div>
                  <h3 className="font-display text-base font-bold text-[#181E2E]">
                    Download HTI Calendar
                  </h3>
                  <p className="text-xs text-[#525E76] mt-0.5">
                    One app icon for Desktop, Android &amp; iPhone
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1.5 rounded-lg text-[#738099] hover:text-[#181E2E] hover:bg-[#F1F4FA]"
                aria-label="Close download dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Direct 1-click install button when supported by Chrome / Edge / Android */}
            {isInstallable && (
              <button
                type="button"
                onClick={async () => {
                  const installed = await install();
                  if (installed) setShowGuide(false);
                }}
                className="mt-4 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#E31E24] hover:bg-[#C8191E] rounded-xl transition-colors shadow-xs"
              >
                <Download className="w-4 h-4" />
                <span>
                  {isAndroid
                    ? 'Install Android App'
                    : isMac
                    ? 'Install Desktop App (Mac)'
                    : 'Install Desktop App'}
                </span>
              </button>
            )}

            {/* Platform Tabs */}
            <div className="mt-4 p-1 bg-[#EEF1F8] rounded-xl flex items-center gap-1">
              <button type="button" onClick={() => setTab('desktop')} className={tabClass(tab === 'desktop')}>
                <Monitor className="w-3.5 h-3.5" />
                <span>Desktop</span>
              </button>
              <button type="button" onClick={() => setTab('android')} className={tabClass(tab === 'android')}>
                <Smartphone className="w-3.5 h-3.5" />
                <span>Android</span>
              </button>
              <button type="button" onClick={() => setTab('ios')} className={tabClass(tab === 'ios')}>
                <Smartphone className="w-3.5 h-3.5" />
                <span>iPhone</span>
              </button>
            </div>

            {/* Instructions per Platform */}
            <div className="mt-4 bg-[#F7F8FC] border border-[#E6EAF4] rounded-xl p-4 text-sm text-[#334155]">
              {tab === 'desktop' && (
                <ol className="space-y-2.5">
                  <li className="flex items-start gap-2.5">
                    <span className="font-mono text-xs font-bold text-[#1E2677] mt-0.5">1.</span>
                    <span>
                      <strong>Chrome / Edge:</strong> Click the <strong>Install icon</strong> on the
                      right side of the address bar, or open menu (<strong>⋮</strong> / <strong>⋯</strong>)
                      → <strong>Install HTI Surgery Calendar</strong>.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="font-mono text-xs font-bold text-[#1E2677] mt-0.5">2.</span>
                    <span>
                      <strong>Safari (Mac):</strong> Click <strong>File</strong> →{' '}
                      <strong>Add to Dock</strong>.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="font-mono text-xs font-bold text-[#1E2677] mt-0.5">3.</span>
                    <span>
                      The <strong>HTI icon</strong> appears on your Desktop / Dock and opens as its
                      own standalone app window.
                    </span>
                  </li>
                </ol>
              )}

              {tab === 'android' && (
                <ol className="space-y-2.5">
                  <li className="flex items-start gap-2.5">
                    <span className="font-mono text-xs font-bold text-[#1E2677] mt-0.5">1.</span>
                    <span>
                      Open this link in <strong>Google Chrome</strong> on your phone.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="font-mono text-xs font-bold text-[#1E2677] mt-0.5">2.</span>
                    <span>
                      Tap the top-right menu (<strong>⋮</strong>) and tap{' '}
                      <strong>Install app</strong> (or <strong>Add to Home screen</strong>).
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="font-mono text-xs font-bold text-[#1E2677] mt-0.5">3.</span>
                    <span>
                      Tap <strong>Install</strong> — the <strong>HTI icon</strong> opens full-screen
                      like a native Android app.
                    </span>
                  </li>
                </ol>
              )}

              {tab === 'ios' && (
                <ol className="space-y-2.5">
                  <li className="flex items-start gap-2.5">
                    <span className="font-mono text-xs font-bold text-[#1E2677] mt-0.5">1.</span>
                    <span>
                      Open this link in <strong>Safari</strong> on your iPhone or iPad.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="font-mono text-xs font-bold text-[#1E2677] mt-0.5">2.</span>
                    <span>
                      Tap the{' '}
                      <span className="inline-flex items-center gap-1 font-semibold text-[#1E2677]">
                        <Share className="w-3.5 h-3.5" /> Share
                      </span>{' '}
                      button, then tap <strong>Add to Home Screen</strong>.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="font-mono text-xs font-bold text-[#1E2677] mt-0.5">3.</span>
                    <span>
                      Tap <strong>Add</strong> — the <strong>HTI icon</strong> appears on your Home
                      Screen and opens as an Apple app.
                    </span>
                  </li>
                </ol>
              )}
            </div>

            {/* Shareable Website Link Row */}
            {currentUrl && (
              <div className="mt-4 flex items-center gap-2 p-2 pl-3 rounded-lg bg-[#F7F8FC] border border-[#DCE2F4]">
                <span className="text-[11px] font-mono text-[#525E76] truncate flex-1">
                  {currentUrl}
                </span>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#1E2677] bg-white border border-[#C8D1E8] hover:bg-[#EEF1FC] rounded-md whitespace-nowrap shrink-0"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-[#15803D]" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copied' : 'Copy Link'}</span>
                </button>
              </div>
            )}

            {/* Footer */}
            <div className="mt-4 flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="px-4 py-2 text-xs font-semibold text-[#334155] bg-white border border-[#D5DBE5] hover:bg-[#F6F7F9] rounded-lg transition-colors whitespace-nowrap"
              >
                Continue on Website
              </button>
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
