import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';

import { supabase } from './supabase';
import type { WebPushStatus } from './webPush';

const PERMISSION_ASKED_KEY = 'rankup:notification-permission-asked';
const LEGACY_REMINDER_IDENTIFIER = 'rankup-engagement-reminder';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

export async function hasAskedNotificationPermission(): Promise<boolean> {
  return (await AsyncStorage.getItem(PERMISSION_ASKED_KEY)) === 'true';
}

// Phones only; the web version is notifications.web.ts (importing expo-notifications on web only logs warnings).

export async function getNotificationPermissionStatus(): Promise<WebPushStatus> {
  return (await Notifications.getPermissionsAsync()).status as WebPushStatus;
}

/** fromUserAction only matters on web (see notifications.web.ts). */
export async function registerForPushNotifications(_fromUserAction = false): Promise<string | null> {
  if (!Device.isDevice) {
    return null;
  }

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'default',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }

  let { status } = await Notifications.getPermissionsAsync();

  if (status !== 'granted') {
    const alreadyAsked = await hasAskedNotificationPermission();

    if (alreadyAsked && status === 'denied') {
      return null;
    }

    const requested = await Notifications.requestPermissionsAsync();
    status = requested.status;
    await AsyncStorage.setItem(PERMISSION_ASKED_KEY, 'true');
  }

  if (status !== 'granted') {
    return null;
  }

  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;

  if (!projectId) {
    console.warn('registerForPushNotifications: no EAS projectId configured, skipping push token fetch');
    return null;
  }

  let token: string;

  try {
    token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  } catch (error) {
    console.warn('registerForPushNotifications: failed to get Expo push token', error);
    return null;
  }

  console.log('[notifications] registered push token:', token);

  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;

  if (user) {
    await supabase.rpc('register_push_token', { p_kind: 'expo', p_token: token });
  }

  return token;
}

/** Older app versions scheduled a repeating local grade reminder; the server sends it now (send-push). */
export async function cancelLegacyReminder(): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(LEGACY_REMINDER_IDENTIFIER);
}

export type NotificationTapData = { type?: string };

/** Calls onReceived when a notification arrives in the foreground and onTapped when one is tapped. */
export function addNotificationListeners(
  onReceived: () => void,
  onTapped: (data: NotificationTapData) => void
): () => void {
  const received = Notifications.addNotificationReceivedListener((notification) => {
    console.log('[notifications] notification received:', JSON.stringify(notification));
    onReceived();
  });

  const tapped = Notifications.addNotificationResponseReceivedListener((response) => {
    const data = response.notification.request.content.data as NotificationTapData;
    console.log('[notifications] notification tapped, data payload:', JSON.stringify(data));
    onTapped(data);
  });

  return () => {
    received.remove();
    tapped.remove();
  };
}
