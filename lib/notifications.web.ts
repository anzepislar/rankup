// Web version of lib/notifications.ts. It doesn't import expo-notifications: on web that package
// only logs "not yet fully supported" warnings. Browser push goes through lib/webPush.ts and
// public/sw.js instead; the service worker handles notification taps.

import { getWebPushStatus, subscribeToWebPush, WebPushStatus } from './webPush';

export const DEFAULT_REMINDER_INTERVAL_DAYS = 3;

export async function getNotificationPermissionStatus(): Promise<WebPushStatus> {
  return getWebPushStatus();
}

/** Pass fromUserAction only from a tap handler: browsers refuse permission prompts otherwise. */
export async function registerForPushNotifications(fromUserAction = false): Promise<string | null> {
  await subscribeToWebPush(fromUserAction);
  return null;
}

// Browsers can't schedule local notifications.
// ponytail: web users get no grade reminder until the server-side cron (ROADMAP Phase 6).
export async function scheduleDailyReminder(_intervalDays?: number): Promise<void> {}
export async function cancelDailyReminder(): Promise<void> {}
export async function runSmartEngagementCheck(_userId: string, _intervalDays?: number): Promise<void> {}

export type NotificationTapData = { type?: string };

export function addNotificationListeners(
  _onReceived: () => void,
  _onTapped: (data: NotificationTapData) => void
): () => void {
  return () => {};
}
