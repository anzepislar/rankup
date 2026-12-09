import { useEffect, useState } from 'react';
import { Image, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';

import { colors } from '../constants/colors';
import { ChevronLeftIcon, IosShareIcon } from '../components/icons';
import { isInstalled } from '../components/InstallPrompt';

// Web only: step-by-step "Add to Home Screen" guide for iPhone/iPad, opened from InstallPrompt.
// Screenshots live in public/install-ios/step-1.png … step-4.png; a missing one is simply not shown.

const STEPS = [
  {
    title: 'Tap ••• then Share',
    body: 'In Safari, tap ••• in the bottom right corner, then Share. On older iPhones, tap the Share button in the toolbar.',
  },
  {
    title: 'Tap “Add to Home Screen”',
    body: 'If you don’t see it, tap “View More” first, then scroll down.',
  },
  {
    title: 'Tap “Add”',
    body: 'Keep “Open as Web App” turned on, then tap Add in the top right corner.',
  },
  {
    title: 'Open RankUp from your Home Screen',
    body: 'Log in once more there and allow notifications. That’s it!',
  },
];

// Instagram, Facebook and TikTok open links in their own browser, which can't add to the Home Screen.
function isInAppBrowser(): boolean {
  return /Instagram|FBAN|FBAV|TikTok|musical_ly/i.test(navigator.userAgent);
}

function Screenshot({ step }: { step: number }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return null;
  }

  return (
    <Image
      source={{ uri: `/install-ios/step-${step}.png` }}
      style={styles.screenshot}
      resizeMode="contain"
      onError={() => setFailed(true)}
    />
  );
}

export default function InstallScreen() {
  const router = useRouter();
  const inAppBrowser = Platform.OS === 'web' && isInAppBrowser();

  // Opened from the Home Screen app (iOS can start it on the page it was added from): go to the app.
  useEffect(() => {
    if (Platform.OS !== 'web' || isInstalled()) {
      router.replace('/');
    }
  }, [router]);

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable
          style={styles.backButton}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          hitSlop={12}
        >
          <ChevronLeftIcon size={24} />
        </Pressable>
        <Text style={styles.headerTitle}>Install RankUp</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.intro}>
          Add RankUp to your Home Screen to use it like an app: full screen, and with notifications.
        </Text>

        {inAppBrowser ? (
          <View style={styles.warning}>
            <Text style={styles.warningTitle}>Open this page in Safari first</Text>
            <Text style={styles.warningBody}>
              You’re in Instagram’s (or another app’s) browser. Tap ••• in the corner and choose “Open in
              browser”, then follow the steps below.
            </Text>
          </View>
        ) : null}

        {STEPS.map((step, index) => (
          <View key={step.title} style={styles.step}>
            <View style={styles.stepHeader}>
              <View style={styles.stepNumber}>
                <Text style={styles.stepNumberText}>{index + 1}</Text>
              </View>
              <Text style={styles.stepTitle}>{step.title}</Text>
              {index === 0 ? <IosShareIcon size={20} /> : null}
            </View>
            <Text style={styles.stepBody}>{step.body}</Text>
            <Screenshot step={index + 1} />
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    height: 44,
    marginTop: 8,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backButton: {
    position: 'absolute',
    left: 20,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  headerTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 18,
    color: colors.textPrimary,
  },
  content: {
    padding: 20,
    gap: 16,
  },
  intro: {
    fontFamily: 'Inter_400Regular',
    fontSize: 15,
    lineHeight: 22,
    color: colors.textMuted,
  },
  warning: {
    padding: 16,
    borderRadius: 14,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.error,
    gap: 6,
  },
  warningTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 15,
    color: colors.error,
  },
  warningBody: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    lineHeight: 20,
    color: colors.textPrimary,
  },
  step: {
    padding: 16,
    borderRadius: 16,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 10,
  },
  stepHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stepNumber: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumberText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 14,
    color: colors.textPrimary,
  },
  stepTitle: {
    flex: 1,
    fontFamily: 'Inter_700Bold',
    fontSize: 16,
    color: colors.textPrimary,
  },
  stepBody: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    lineHeight: 20,
    color: colors.textMuted,
  },
  screenshot: {
    width: '70%',
    alignSelf: 'center',
    // iPhone screenshots are about 9:19.5.
    aspectRatio: 9 / 19.5,
    borderRadius: 12,
    backgroundColor: colors.background,
  },
});
