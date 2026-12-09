// Web version of lib/notifications.ts. It doesn't import expo-notifications: on web that package
// only logs "not yet fully supported" warnings. Browser push goes through lib/webPush.ts and
// public/sw.js instead; the service worker handles notification taps.

import { getWebPushStatus, subscribeToWebPush, WebPushStatus } from './webPush';

export async function getNotificationPermissionStatus(): Promise<WebPushStatus> {
  return getWebPushStatus();
}

/** Pass fromUserAction only from a tap handler: browsers refuse permission prompts otherwise. */
export async function registerForPushNotifications(fromUserAction = false): Promise<string | null> {
  await subscribeToWebPush(fromUserAction);
  return null;
}

// Grade reminders come from the server (send-push, daily pg_cron job); browsers never scheduled local ones.
export async function cancelLegacyReminder(): Promise<void> {}

export type NotificationTapData = { type?: string };

export function addNotificationListeners(
  _onReceived: () => void,
  _onTapped: (data: NotificationTapData) => void
): () => void {
  return () => {};
}
