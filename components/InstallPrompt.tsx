import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';

import { colors } from '../constants/colors';
import { CloseIcon, DownloadIcon, IosShareIcon } from './icons';

// Web only: invites visitors to install RankUp as an app. Hidden in the installed app and the phone app.
// Android/Chrome: Chrome's install event is caught early by an inline script in public/index.html
// (it can fire before this screen's code loads) and kept in window.__installPrompt.
// iPhone/iPad: Safari has no install prompt, so explain "Share → Add to Home Screen".

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

declare global {
  interface Window {
    __installPrompt?: InstallPromptEvent | null;
  }
}

const DISMISSED_KEY = 'rankup-install-prompt-dismissed';

function isInstalled(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIos(): boolean {
  // iPadOS reports itself as a Mac; the touch screen gives it away.
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function InstallPrompt({ style }: { style?: StyleProp<ViewStyle> }) {
  const [mode, setMode] = useState<'install' | 'ios' | null>(null);

  useEffect(() => {
    if (Platform.OS !== 'web' || isInstalled() || localStorage.getItem(DISMISSED_KEY)) {
      return;
    }

    if (isIos()) {
      setMode('ios');
      return;
    }

    const update = () => setMode(window.__installPrompt ? 'install' : null);
    update();
    window.addEventListener('installpromptready', update);
    window.addEventListener('appinstalled', update);

    return () => {
      window.removeEventListener('installpromptready', update);
      window.removeEventListener('appinstalled', update);
    };
  }, []);

  if (!mode) {
    return null;
  }

  function dismiss() {
    localStorage.setItem(DISMISSED_KEY, '1');
    setMode(null);
  }

  async function install() {
    const prompt = window.__installPrompt;

    if (!prompt) {
      return;
    }

    await prompt.prompt();
    await prompt.userChoice;
    window.__installPrompt = null; // Chrome allows each prompt event to be used once.
    setMode(null);
  }

  return (
    <View style={[styles.card, style]}>
      <View style={styles.textColumn}>
        <Text style={styles.title}>Get the RankUp app</Text>
        {mode === 'ios' ? (
          <Text style={styles.body}>
            Tap <IosShareIcon size={14} /> Share in Safari, then “Add to Home Screen”. You’ll get notifications too.
          </Text>
        ) : (
          <Text style={styles.body}>Install it on your device for full screen and notifications.</Text>
        )}
      </View>

      {mode === 'install' ? (
        <Pressable style={styles.installButton} onPress={install}>
          <DownloadIcon size={16} />
          <Text style={styles.installText}>Install</Text>
        </Pressable>
      ) : null}

      <Pressable onPress={dismiss} hitSlop={10} accessibilityLabel="Dismiss">
        <CloseIcon size={18} color={colors.textMuted} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 14,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  textColumn: {
    flex: 1,
    gap: 4,
  },
  title: {
    fontFamily: 'Inter_700Bold',
    fontSize: 14,
    color: colors.textPrimary,
  },
  body: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    lineHeight: 18,
    color: colors.textMuted,
  },
  installButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.primary,
  },
  installText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 13,
    color: colors.textPrimary,
  },
});
