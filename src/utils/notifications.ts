export type NotificationPermissionState = 'granted' | 'denied' | 'default' | 'unsupported';

export function getNotificationPermissionState(): NotificationPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestPwaNotificationPermission(): Promise<NotificationPermissionState> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return Notification.permission;
  }
}

export function showPwaNotification(
  title: string,
  body: string,
  tag?: string
): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  try {
    const notificationOptions: NotificationOptions = {
      body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: tag || 'bamada-alert',
    };
    if ('serviceWorker' in navigator) {
      void navigator.serviceWorker
        .getRegistration()
        .then((reg) => {
          if (reg && typeof reg.showNotification === 'function') {
            return reg.showNotification(title, notificationOptions);
          }
          new Notification(title, notificationOptions);
          return undefined;
        })
        .catch(() => {
          try {
            new Notification(title, notificationOptions);
          } catch {
            // Ignore restricted browser context
          }
        });
    } else {
      new Notification(title, notificationOptions);
    }
  } catch {
    // Ignore restricted Notification constructor on unsupported browsers
  }
}
