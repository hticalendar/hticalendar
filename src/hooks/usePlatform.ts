import { useEffect, useState } from 'react';

export type AppPlatform = 'web' | 'ios' | 'android';

export interface PlatformInfo {
  platform: AppPlatform;
  isIOS: boolean;
  isAndroid: boolean;
  isMobile: boolean;
  isStandalone: boolean;
}

function detectPlatform(): PlatformInfo {
  if (typeof window === 'undefined') {
    return {
      platform: 'web',
      isIOS: false,
      isAndroid: false,
      isMobile: false,
      isStandalone: false,
    };
  }

  const ua = window.navigator.userAgent.toLowerCase();
  // iPadOS 13+ reports Macintosh UA with multi-touch points
  const isIPadOS =
    /macintosh/.test(ua) &&
    typeof navigator.maxTouchPoints === 'number' &&
    navigator.maxTouchPoints > 1;
  const isIOS = /iphone|ipad|ipod/.test(ua) || isIPadOS;
  const isAndroid = /android/.test(ua);
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;

  const platform: AppPlatform = isIOS ? 'ios' : isAndroid ? 'android' : 'web';

  return {
    platform,
    isIOS,
    isAndroid,
    isMobile: isIOS || isAndroid,
    isStandalone,
  };
}

export function usePlatform(): PlatformInfo {
  const [info, setInfo] = useState<PlatformInfo>(detectPlatform);

  useEffect(() => {
    const sync = () => {
      const next = detectPlatform();
      setInfo(next);
      document.documentElement.dataset.platform = next.platform;
      document.documentElement.dataset.standalone = next.isStandalone ? 'true' : 'false';
    };

    sync();

    const mq = window.matchMedia('(display-mode: standalone)');
    if (mq.addEventListener) {
      mq.addEventListener('change', sync);
      return () => mq.removeEventListener('change', sync);
    }
    return undefined;
  }, []);

  return info;
}
