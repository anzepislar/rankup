import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';

import { supabase } from './supabase';

const PERMISSION_ASKED_KEY = 'rankup:notification-permission-asked';
export const DAILY_REMINDER_IDENTIFIER = 'rankup-engagement-reminder';
export const DEFAULT_REMINDER_INTERVAL_DAYS = 3;
export const ENGAGEMENT_REMINDER_TITLE = '📚 Time to update your grades!';
export const ENGAGEMENT_REMINDER_BODY = 'Your friends are competing. Don’t fall behind.';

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

export async function getNotificationPermissionStatus(): Promise<Notifications.PermissionStatus> {
  return (await Notifications.getPermissionsAsync()).status;
}

export async function registerForPushNotifications(): Promise<string | null> {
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
    await supabase.from('profiles').update({ push_token: token }).eq('id', user.id);
  }

  return token;
}

export async function fetchPushToken(userId: string): Promise<string | null> {
  const { data } = await supabase.from('profiles').select('push_token').eq('id', userId).maybeSingle();

  return data?.push_token ?? null;
}

export async function sendPushNotification(
  expoPushToken: string,
  title: string,
  body: string,
  data: Record<string, unknown> = {}
): Promise<void> {
  try {
    const response = await fetch('https://exp.host/push/send', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Accept-Encoding': 'gzip, deflate',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        to: expoPushToken,
        title,
        body,
        data,
      }),
    });

    const result = await response.json().catch(() => null);
    console.log('[notifications] sendPushNotification response:', JSON.stringify(result));
  } catch (error) {
    console.warn('[notifications] sendPushNotification failed to reach Expo push API:', error);
  }
}

function randomEveningTime(): { hour: number; minute: number } {
  return {
    hour: 16 + Math.floor(Math.random() * 4),
    minute: Math.floor(Math.random() * 60),
  };
}

export async function scheduleDailyReminder(intervalDays: number = DEFAULT_REMINDER_INTERVAL_DAYS): Promise<void> {
  await cancelDailyReminder();

  const { hour, minute } = randomEveningTime();

  const target = new Date();
  target.setHours(hour, minute, 0, 0);

  if (target.getTime() <= Date.now()) {
    target.setDate(target.getDate() + 1);
  }

  const msUntilFirstFire = target.getTime() - Date.now() + (intervalDays - 1) * 24 * 60 * 60 * 1000;

  await Notifications.scheduleNotificationAsync({
    identifier: DAILY_REMINDER_IDENTIFIER,
    content: {
      title: ENGAGEMENT_REMINDER_TITLE,
      body: ENGAGEMENT_REMINDER_BODY,
      data: { type: 'engagement_reminder' },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: Math.round(msUntilFirstFire / 1000),
      repeats: true,
    },
  });

  console.log(
    `[notifications] scheduled engagement reminder — next fire in ~${Math.round(
      msUntilFirstFire / 1000 / 60 / 60
    )}h, then every ${intervalDays}d`
  );
}

export async function cancelDailyReminder(): Promise<void> {
  await Notifications.cancelAllScheduledNotificationsAsync();
  console.log('[notifications] cancelled all scheduled local notifications');
}

async function fetchLastGradeDate(userId: string): Promise<Date | null> {
  const { data, error } = await supabase
    .from('grades')
    .select('created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  return new Date(data.created_at);
}

export async function runSmartEngagementCheck(
  userId: string,
  intervalDays: number = DEFAULT_REMINDER_INTERVAL_DAYS
): Promise<void> {
  const lastGradeDate = await fetchLastGradeDate(userId);
  const windowMs = intervalDays * 24 * 60 * 60 * 1000;
  const withinWindow = lastGradeDate !== null && Date.now() - lastGradeDate.getTime() < windowMs;

  console.log(
    `[notifications] smart engagement check — lastGrade: ${
      lastGradeDate ? lastGradeDate.toISOString() : 'none'
    }, intervalDays: ${intervalDays}, withinWindow: ${withinWindow}`
  );

  if (withinWindow) {
    console.log('[notifications] recent grade found — skipping reminder, rescheduling from today');
    await cancelDailyReminder();
    await scheduleDailyReminder(intervalDays);
    return;
  }

  const pending = await Notifications.getAllScheduledNotificationsAsync();
  const alreadyScheduled = pending.some((notification) => notification.identifier === DAILY_REMINDER_IDENTIFIER);

  if (alreadyScheduled) {
    console.log('[notifications] no recent grade — reminder already scheduled, leaving it as-is');
    return;
  }

  console.log('[notifications] no recent grade and none scheduled — ensuring reminder is scheduled');
  await scheduleDailyReminder(intervalDays);
}

export function notifyFriendRankUp(_username: string, _newRank: string): void {
  // Placeholder for v2 — will push "username just reached <rank>!" to friends.
}
