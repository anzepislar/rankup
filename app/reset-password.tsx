import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useLinkingURL } from 'expo-linking';

import { colors } from '../constants/colors';
import { supabase } from '../lib/supabase';
import { createSessionFromUrl } from '../lib/googleAuth';
import { showMessage } from '../lib/dialog';
import { LockIcon, ShieldIcon } from '../components/icons';

type LinkState = 'checking' | 'ready' | 'invalid';

// Opened from the password reset email (see lib/passwordReset.ts). The link carries a one-time
// session in its URL; with it the user can set a new password.
export default function ResetPasswordScreen() {
  const router = useRouter();
  const linkingUrl = useLinkingURL();
  const [linkState, setLinkState] = useState<LinkState>('checking');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const url = Platform.OS === 'web' ? window.location.href : linkingUrl;

    if (!url) {
      return;
    }

    createSessionFromUrl(url)
      .then((session) => setLinkState(session ? 'ready' : 'invalid'))
      .catch(() => setLinkState('invalid'));
  }, [linkingUrl]);

  async function handleSave() {
    if (password.length < 6) {
      setErrorMessage('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirm) {
      setErrorMessage('Passwords do not match.');
      return;
    }

    setSaving(true);
    setErrorMessage(null);
    const { error } = await supabase.auth.updateUser({ password });
    setSaving(false);

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    await showMessage('Password updated', 'You are signed in with your new password.');
    router.replace('/');
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <ShieldIcon size={28} />
          </View>

          <Text style={styles.title}>New Password</Text>

          {linkState === 'checking' ? (
            <ActivityIndicator style={styles.spinner} color={colors.primary} />
          ) : linkState === 'invalid' ? (
            <>
              <Text style={styles.subtitle}>This link has expired or was already used. Request a new one.</Text>
              <Pressable style={[styles.primaryButton, styles.spaced]} onPress={() => router.replace('/(auth)/login')}>
                <Text style={styles.primaryButtonText}>Back to Log In</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Text style={styles.subtitle}>Choose a new password for your account</Text>

              <View style={[styles.inputWrapper, styles.spaced]}>
                <LockIcon size={20} />
                <TextInput
                  style={styles.input}
                  placeholder="New password"
                  placeholderTextColor={colors.textMuted}
                  value={password}
                  onChangeText={setPassword}
                  autoCapitalize="none"
                  secureTextEntry
                  autoComplete="new-password"
                />
              </View>

              <View style={styles.inputWrapper}>
                <LockIcon size={20} />
                <TextInput
                  style={styles.input}
                  placeholder="Confirm new password"
                  placeholderTextColor={colors.textMuted}
                  value={confirm}
                  onChangeText={setConfirm}
                  autoCapitalize="none"
                  secureTextEntry
                  autoComplete="new-password"
                />
              </View>

              <Pressable
                style={[styles.primaryButton, saving && styles.primaryButtonDisabled]}
                onPress={handleSave}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator color={colors.textPrimary} />
                ) : (
                  <Text style={styles.primaryButtonText}>Save Password</Text>
                )}
              </Pressable>

              {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 24,
    paddingBottom: 24,
  },
  header: {
    height: 44,
    marginTop: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    marginTop: 24,
    fontFamily: 'Inter_800ExtraBold',
    fontSize: 28,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  subtitle: {
    marginTop: 6,
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    color: colors.textMuted,
    textAlign: 'center',
  },
  spinner: {
    marginTop: 32,
  },
  spaced: {
    marginTop: 32,
  },
  inputWrapper: {
    height: 52,
    borderRadius: 12,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    gap: 10,
    marginBottom: 14,
  },
  input: {
    flex: 1,
    padding: 0,
    fontFamily: 'Inter_400Regular',
    fontSize: 15,
    color: colors.textPrimary,
  },
  primaryButton: {
    marginTop: 10,
    height: 56,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonDisabled: {
    opacity: 0.7,
  },
  primaryButtonText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 16,
    color: colors.textPrimary,
  },
  errorText: {
    marginTop: 12,
    fontFamily: 'Inter_500Medium',
    fontSize: 13,
    color: colors.error,
    textAlign: 'center',
  },
});
