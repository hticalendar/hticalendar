export const ALERT_PREF_KEY = 'hti-tomorrow-alert-enabled';

export function areDeviceAlertsEnabled(): boolean {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;
  try {
    return localStorage.getItem(ALERT_PREF_KEY) === 'true';
  } catch {
    return false;
  }
}

export async function showDeviceNotification(
  title: string,
  options: NotificationOptions
): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  const fullOptions: NotificationOptions = {
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    ...options,
  };

  // Prefer ServiceWorkerRegistration.showNotification (required on Android Chrome & installed PWAs)
  if ('serviceWorker' in navigator) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, fullOptions);
        return true;
      }
    } catch {
      // Fall back to direct Notification constructor below
    }
  }

  try {
    new Notification(title, fullOptions);
    return true;
  } catch {
    return false;
  }
}
