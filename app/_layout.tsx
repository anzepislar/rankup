import { useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import {
  useFonts,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
} from '@expo-google-fonts/inter';

import { supabase } from '../lib/supabase';
import {
  addNotificationListeners,
  DEFAULT_REMINDER_INTERVAL_DAYS,
  registerForPushNotifications,
  runSmartEngagementCheck,
} from '../lib/notifications';
import { registerServiceWorker } from '../lib/webPush';
import { DialogHost } from '../lib/dialog';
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
    return addNotificationListeners(incrementUnseen, (data) => {
      if (data.type === 'friend_request') {
        console.log('[notifications] navigating to home and opening notifications sheet');
        router.push('/(tabs)/home');
        openNotifications();
      } else if (data.type === 'friend_accepted') {
        console.log('[notifications] navigating to ranks screen');
        router.push('/(tabs)/ranks');
      }
    });
  }, [router, openNotifications, incrementUnseen]);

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
    if (Platform.OS === 'web') {
      registerServiceWorker();
    }
  }, []);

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
        <DialogHost />
      </AddGradeSheetProvider>
    </NotificationsSheetProvider>
  );
}
