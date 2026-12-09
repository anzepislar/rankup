import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { ErrorBoundary as RouterErrorBoundary, type ErrorBoundaryProps, Stack, useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { DarkTheme, ThemeProvider } from '@react-navigation/native';
import {
  useFonts,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
} from '@expo-google-fonts/inter';

import { colors } from '../constants/colors';
import { supabase } from '../lib/supabase';
import { addNotificationListeners, cancelLegacyReminder, registerForPushNotifications } from '../lib/notifications';
import { registerServiceWorker } from '../lib/webPush';
import { installErrorReporting, logError, useHeartbeat } from '../lib/telemetry';
import { DialogHost } from '../lib/dialog';
import { AddGradeSheetProvider } from '../lib/addGradeSheetContext';
import { NotificationsSheetProvider, useNotificationsSheet } from '../lib/notificationsSheetContext';

SplashScreen.preventAutoHideAsync();

// Without a theme React Navigation paints every screen light gray, which flashes white while a screen loads.
const THEME = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: colors.background,
    card: colors.navy,
    border: colors.border,
    primary: colors.primary,
  },
};
installErrorReporting();

/** A screen crashed while rendering: report it, then show Expo Router's standard error screen. */
export function ErrorBoundary(props: ErrorBoundaryProps) {
  useEffect(() => {
    logError(props.error, 'render');
  }, [props.error]);

  return <RouterErrorBoundary {...props} />;
}

async function isNotificationsEnabledForUser(userId: string): Promise<boolean> {
  const { data: profileData } = await supabase
    .from('profiles')
    .select('notifications_enabled')
    .eq('id', userId)
    .maybeSingle();

  return profileData?.notifications_enabled !== false;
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
    });

    return () => subscription.subscription.unsubscribe();
  }, []);

  // The grade reminder is sent by the server now; remove the local one older versions scheduled.
  useEffect(() => {
    cancelLegacyReminder();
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

  useHeartbeat();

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
    <ThemeProvider value={THEME}>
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
    </ThemeProvider>
  );
}
