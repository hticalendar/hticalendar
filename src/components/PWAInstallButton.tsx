import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

function getShareableUrl(): string {
  const fallback = 'https://ais-pre-kwouxqfn7s6p4wycb7pen6-436401920894.asia-northeast1.run.app';
  if (typeof window === 'undefined') return fallback;
  const origin = window.location.origin;
  if (origin.includes('//ais-dev-')) return origin.replace('//ais-dev-', '//ais-pre-');
  return origin || fallback;
}

export function PWAInstallButton({
  compact = false,
  onDark = false,
}: {
  compact?: boolean;
  onDark?: boolean;
}) {
  const { isInstallable, isInstalled, isIOS, isAndroid, isMac, install } = usePWAInstall();
  const [showCard, setShowCard] = useState(false);
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');

  const shareUrl = getShareableUrl();
  const isPreviewHost =
    typeof window !== 'undefined' && window.location.hostname.startsWith('ais-dev-');

  useEffect(() => {
    if (!showCard || !shareUrl) return;
    let cancelled = false;
    QRCode.toDataURL(shareUrl, {
      width: 360,
      margin: 2,
      color: { dark: '#1E2677', light: '#FFFFFF' },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [showCard, shareUrl]);

  // Hide once already opened as an installed Desktop or Mobile app
  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      const ok = await install();
      if (!ok) setShowCard(true);
      return;
    }
    setShowCard(true);
  };

  const handleCopyLink = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        const input = document.createElement('input');
        input.value = shareUrl;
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

  const shortHint = isIOS
    ? 'Tap Share → Add to Home Screen'
    : isAndroid
    ? 'Tap Menu (⋮) → Install app'
    : isMac
    ? 'Click File → Add to Dock (Safari) or Install icon (Chrome)'
    : 'Click the Install icon in the browser address bar';

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex items-center gap-1.5 rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
          onDark
            ? 'border-white/30 bg-white/15 text-white hover:bg-white/25'
            : 'border-[#C8D1E8] bg-white text-[#1E2677] hover:bg-[#EEF1FC]'
        } ${compact ? 'px-2.5 py-1.5 text-xs font-semibold' : 'px-3 py-2 text-xs font-semibold'}`}
        title="Download HTI Calendar"
      >
        <Download className="w-3.5 h-3.5" />
        <span className={compact ? 'hidden sm:inline' : ''}>Download</span>
      </button>

      {showCard && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-[#181E2E]/45 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowCard(false)}
        >
          <div
            className="w-full max-w-xs bg-white border border-[#D5DCEF] rounded-2xl p-5 shadow-2xl text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 text-left">
                <img
                  src="/pwa-192x192.png"
                  alt="HTI Calendar"
                  referrerPolicy="no-referrer"
                  className="w-10 h-10 rounded-xl border border-[#E2E6EC] bg-white p-0.5 shrink-0"
                />
                <h3 className="font-display text-sm font-bold text-[#181E2E]">HTI Calendar</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCard(false)}
                className="p-1.5 rounded-lg text-[#738099] hover:text-[#181E2E] hover:bg-[#F1F4FA]"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isPreviewHost && (
              <p className="mt-3 text-[11px] font-medium text-[#92400E] bg-[#FEF3C7] border border-[#F59E0B] rounded-lg px-3 py-2 text-left">
                Publish the app first so the QR code and phone link go live (otherwise phones see a
                blank 404 page).
              </p>
            )}

            {isInstallable && (
              <button
                type="button"
                onClick={async () => {
                  const ok = await install();
                  if (ok) setShowCard(false);
                }}
                className="mt-4 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#E31E24] hover:bg-[#C8191E] rounded-xl transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>Download App</span>
              </button>
            )}

            <p className="mt-3 text-[11px] text-[#525E76] leading-relaxed">
              Optional — use HTI Calendar right in your browser anytime, or save a shortcut below.
            </p>

            <p className="mt-2.5 text-xs font-medium text-[#334155] bg-[#F4F6FC] border border-[#E2E7F5] rounded-lg px-3 py-2">
              {shortHint}
            </p>

            {qrDataUrl && (
              <div className="mt-4 flex flex-col items-center">
                <div className="p-2 bg-white rounded-xl border border-[#D5DCEF]">
                  <img src={qrDataUrl} alt="Scan to open on phone" className="w-36 h-36 block" />
                </div>
                <span className="mt-1.5 text-[11px] text-[#525E76]">Scan for mobile</span>
              </div>
            )}

            <button
              type="button"
              onClick={handleCopyLink}
              className="mt-4 w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#1E2677] bg-white border border-[#C8D1E8] hover:bg-[#EEF1FC] rounded-lg transition-colors"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#15803D]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Link Copied' : 'Copy Website Link'}</span>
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
