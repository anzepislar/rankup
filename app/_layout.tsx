import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import * as Notifications from 'expo-notifications';
import {
  useFonts,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
} from '@expo-google-fonts/inter';

import { supabase } from '../lib/supabase';
import { DEFAULT_REMINDER_INTERVAL_DAYS, registerForPushNotifications, runSmartEngagementCheck } from '../lib/notifications';
import { AddGradeSheetProvider } from '../lib/addGradeSheetContext';
import { NotificationsSheetProvider, useNotificationsSheet } from '../lib/notificationsSheetContext';

SplashScreen.preventAutoHideAsync();

async function isNotificationsEnabledForUser(userId: string): Promise<boolean> {
  const { data: profileData } = await supabase
    .from('profiles')
    .select('notifications_enabled')
    .eq('id', userId)
    .maybeSingle();

  return profileData?.notifications_enabled !== false;
}

async function runEngagementCheckForCurrentUser(): Promise<void> {
  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;

  if (!user) {
    console.log('[notifications] app foreground check: no signed-in user, skipping');
    return;
  }

  if (!(await isNotificationsEnabledForUser(user.id))) {
    console.log('[notifications] app foreground check: notifications disabled for user, skipping');
    return;
  }

  await runSmartEngagementCheck(user.id, DEFAULT_REMINDER_INTERVAL_DAYS);
}

function NotificationsRouter() {
  const router = useRouter();
  const { open: openNotifications, incrementUnseen } = useNotificationsSheet();
  const registeredUserId = useRef<string | null>(null);

  useEffect(() => {
    const { data: subscription } = supabase.auth.onAuthStateChange(async (_event, session) => {
      const user = session?.user;

      if (!user || registeredUserId.current === user.id) {
        return;
      }

      registeredUserId.current = user.id;

      if (!(await isNotificationsEnabledForUser(user.id))) {
        return;
      }

      await registerForPushNotifications();
      await runSmartEngagementCheck(user.id, DEFAULT_REMINDER_INTERVAL_DAYS);
    });

    return () => subscription.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    runEngagementCheckForCurrentUser();

    const appStateSubscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        console.log('[notifications] app foregrounded — running smart engagement check');
        runEngagementCheckForCurrentUser();
      }
    });

    return () => appStateSubscription.remove();
  }, []);

  useEffect(() => {
    const receivedSubscription = Notifications.addNotificationReceivedListener((notification) => {
      console.log('[notifications] notification received:', JSON.stringify(notification));
      incrementUnseen();
    });

    const responseSubscription = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data as { type?: string };
      console.log('[notifications] notification tapped, data payload:', JSON.stringify(data));

      if (data.type === 'friend_request') {
        console.log('[notifications] navigating to home and opening notifications sheet');
        router.push('/(tabs)/home');
        openNotifications();
      } else if (data.type === 'friend_accepted') {
        console.log('[notifications] navigating to ranks screen');
        router.push('/(tabs)/ranks');
      }
    });

    return () => {
      receivedSubscription.remove();
      responseSubscription.remove();
    };
  }, [router, openNotifications]);

  return null;
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_800ExtraBold,
  });

  useEffect(() => {
    if (fontsLoaded) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded]);

  if (!fontsLoaded) {
    return null;
  }

  return (
    <NotificationsSheetProvider>
      <AddGradeSheetProvider>
        <NotificationsRouter />
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(auth)" />
          <Stack.Screen name="(onboarding)" />
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="subject/[id]" />
          <Stack.Screen name="edit-profile" options={{ presentation: 'modal' }} />
        </Stack>
      </AddGradeSheetProvider>
    </NotificationsSheetProvider>
  );
}
