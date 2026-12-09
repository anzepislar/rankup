import { supabase } from './supabase';

// Browser push notifications (PWA). Phones use Expo push tokens instead; see lib/notifications.ts.
// Notifications are sent by the `send-push` Edge Function (supabase/functions/send-push).

const VAPID_PUBLIC_KEY = process.env.EXPO_PUBLIC_VAPID_PUBLIC_KEY;

export type WebPushStatus = 'granted' | 'denied' | 'undetermined' | 'unsupported';

export function isWebPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

/** iOS only supports web push once the app is added to the home screen, so a Safari tab is 'unsupported'. */
export function getWebPushStatus(): WebPushStatus {
  if (!isWebPushSupported()) {
    return 'unsupported';
  }

  return Notification.permission === 'default' ? 'undetermined' : Notification.permission;
}

export function registerServiceWorker(): void {
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch((error) => {
      console.warn('[webPush] service worker registration failed:', error);
    });
  }
}

function base64UrlToBytes(base64Url: string): Uint8Array<ArrayBuffer> {
  const base64 = (base64Url + '='.repeat((4 - (base64Url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));

  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }

  return bytes;
}

/**
 * Subscribes this browser and saves the subscription for the signed-in user.
 * Pass askPermission only from a tap handler: browsers (iOS Safari especially)
 * refuse permission prompts that don't come from a user action.
 */
export async function subscribeToWebPush(askPermission: boolean): Promise<boolean> {
  if (!isWebPushSupported()) {
    return false;
  }

  if (!VAPID_PUBLIC_KEY) {
    console.warn('[webPush] EXPO_PUBLIC_VAPID_PUBLIC_KEY is not set; skipping web push');
    return false;
  }

  if (Notification.permission === 'default' && askPermission) {
    await Notification.requestPermission();
  }

  if (Notification.permission !== 'granted') {
    return false;
  }

  registerServiceWorker();
  const registration = await navigator.serviceWorker.ready;
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: base64UrlToBytes(VAPID_PUBLIC_KEY),
    }));

  const { error } = await supabase.rpc('register_push_token', {
    p_kind: 'web',
    p_token: subscription.endpoint,
    p_web_subscription: subscription.toJSON(),
  });

  if (error) {
    console.warn('[webPush] saving subscription failed:', error);
    return false;
  }

  return true;
}
