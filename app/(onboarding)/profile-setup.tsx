import { useState } from 'react';
import {
  ActivityIndicator,
  Image,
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
import * as ImagePicker from 'expo-image-picker';

import { colors } from '../../constants/colors';
import { supabase } from '../../lib/supabase';
import { uploadAvatar } from '../../lib/avatarUpload';
import { CameraIcon, PlusIcon, ShieldIcon } from '../../components/icons';

const USERNAME_REGEX = /^[a-zA-Z0-9_]{3,}$/;

export default function ProfileSetupScreen() {
  const router = useRouter();
  const [avatarUri, setAvatarUri] = useState<string | null>(null);
  const [username, setUsername] = useState('');
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const isUsernameValid = USERNAME_REGEX.test(username);

  async function pickImage() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permission.granted) {
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });

    if (!result.canceled && result.assets.length > 0) {
      setAvatarUri(result.assets[0].uri);
    }
  }

  async function handleContinue() {
    if (!isUsernameValid) {
      return;
    }

    setUsernameError(null);
    setLoading(true);

    try {
      const { data: userData, error: userError } = await supabase.auth.getUser();

      if (userError || !userData.user) {
        throw userError ?? new Error('You must be signed in to continue.');
      }

      const userId = userData.user.id;

      const { data: existing, error: lookupError } = await supabase
        .from('profiles')
        .select('id')
        .eq('username', username)
        .neq('id', userId)
        .maybeSingle();

      if (lookupError) {
        throw lookupError;
      }

      if (existing) {
        setUsernameError('Username is already taken');
        setLoading(false);
        return;
      }

      const updatePayload: { username: string; avatar_url?: string } = { username };

      if (avatarUri) {
        updatePayload.avatar_url = await uploadAvatar(userId, avatarUri);
      }

      const { error: updateError } = await supabase.from('profiles').update(updatePayload).eq('id', userId);

      if (updateError) {
        throw updateError;
      }

      setLoading(false);
      router.replace('/(onboarding)/privacy-setup');
    } catch (error) {
      setLoading(false);
      setUsernameError(error instanceof Error ? error.message : 'Something went wrong');
    }
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <View style={styles.top}>
            <ShieldIcon size={28} />
            <View style={styles.progress}>
              <View style={[styles.progressPill, styles.progressPillActive]} />
              <View style={styles.progressPill} />
            </View>

            <Text style={styles.title}>Set Up Your Profile</Text>
            <Text style={styles.subtitle}>This is how friends will find you</Text>

            <Pressable onPress={pickImage} style={styles.avatarWrapper}>
              {avatarUri ? (
                <Image source={{ uri: avatarUri }} style={styles.avatarImage} />
              ) : (
                <View style={styles.avatarPlaceholder}>
                  <CameraIcon size={28} />
                  <Text style={styles.addPhotoText}>ADD PHOTO</Text>
                </View>
              )}
              <View style={styles.avatarBadge}>
                <PlusIcon size={14} />
              </View>
            </Pressable>

            <View style={[styles.inputWrapper, usernameError && styles.inputWrapperError]}>
              <Text style={styles.atSymbol}>@</Text>
              <TextInput
                style={styles.input}
                placeholder="username"
                placeholderTextColor={colors.textMuted}
                value={username}
                onChangeText={(text) => {
                  setUsername(text);
                  setUsernameError(null);
                }}
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>

            {usernameError ? (
              <Text style={styles.errorText}>{usernameError}</Text>
            ) : (
              <Text style={styles.helperText}>
                Username must be unique. Letters, numbers, and underscores only.
              </Text>
            )}
          </View>

          <Pressable
            style={[
              styles.primaryButton,
              (!isUsernameValid || loading) && styles.primaryButtonDisabled,
            ]}
            onPress={handleContinue}
            disabled={!isUsernameValid || loading}
          >
            {loading ? (
              <ActivityIndicator color={colors.textPrimary} />
            ) : (
              <Text style={styles.primaryButtonText}>Continue</Text>
            )}
          </Pressable>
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
    flexGrow: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingTop: 8,
    paddingBottom: 16,
  },
  top: {
    alignItems: 'center',
  },
  progress: {
    marginTop: 16,
    flexDirection: 'row',
    gap: 8,
  },
  progressPill: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
  },
  progressPillActive: {
    backgroundColor: colors.primary,
  },
  title: {
    marginTop: 24,
    fontFamily: 'Inter_800ExtraBold',
    fontSize: 26,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  subtitle: {
    marginTop: 8,
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    color: colors.textMuted,
    textAlign: 'center',
  },
  avatarWrapper: {
    marginTop: 40,
    width: 100,
    height: 100,
  },
  avatarPlaceholder: {
    width: 100,
    height: 100,
    borderRadius: 50,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.primary,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImage: {
    width: 100,
    height: 100,
    borderRadius: 50,
  },
  addPhotoText: {
    marginTop: 6,
    fontFamily: 'Inter_700Bold',
    fontSize: 10,
    letterSpacing: 0.5,
    color: colors.primary,
  },
  avatarBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.primary,
    borderWidth: 3,
    borderColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputWrapper: {
    marginTop: 40,
    width: '100%',
    height: 52,
    borderRadius: 12,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    gap: 10,
  },
  inputWrapperError: {
    borderColor: colors.error,
  },
  atSymbol: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 16,
    color: colors.textMuted,
  },
  input: {
    flex: 1,
    padding: 0,
    fontFamily: 'Inter_400Regular',
    fontSize: 15,
    color: colors.textPrimary,
  },
  helperText: {
    marginTop: 12,
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: colors.textMuted,
    textAlign: 'center',
  },
  errorText: {
    marginTop: 12,
    fontFamily: 'Inter_500Medium',
    fontSize: 12,
    color: colors.error,
    textAlign: 'center',
  },
  primaryButton: {
    height: 56,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonDisabled: {
    opacity: 0.5,
  },
  primaryButtonText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 16,
    color: colors.textPrimary,
  },
});
