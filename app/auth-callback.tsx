import { useEffect } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';

import { colors } from '../constants/colors';
import { completeGoogleSignIn } from '../lib/googleAuth';

// Web only: Google sign-in redirects back here (see signInWithGoogle in lib/googleAuth.ts).
export default function AuthCallbackScreen() {
  const router = useRouter();

  useEffect(() => {
    if (Platform.OS !== 'web') {
      router.replace('/');
      return;
    }

    completeGoogleSignIn(window.location.href).then((result) => {
      router.replace(result.status === 'success' ? result.destination : '/(auth)/login');
    });
  }, [router]);

  return (
    <View style={styles.container}>
      <ActivityIndicator color={colors.primary} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
});
