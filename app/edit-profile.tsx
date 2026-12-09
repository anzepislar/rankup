import { useEffect, useState } from 'react';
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

import { colors } from '../constants/colors';
import { supabase } from '../lib/supabase';
import { uploadAvatar } from '../lib/avatarUpload';
import { getAvatarColor, getInitials } from '../lib/avatar';
import { CameraIcon, ChevronLeftIcon } from '../components/icons';
import { DialogHost, showMessage } from '../lib/dialog';

export default function EditProfileScreen() {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [avatarUri, setAvatarUri] = useState<string | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    async function load() {
      const { data: userData } = await supabase.auth.getUser();
      const user = userData.user;

      if (!user) {
        return;
      }

      setUserId(user.id);

      const { data } = await supabase
        .from('profiles')
        .select('username, avatar_url, full_name')
        .eq('id', user.id)
        .maybeSingle();

      if (data) {
        setUsername(data.username || '');
        setAvatarUrl(data.avatar_url);
        setFullName(data.full_name || '');
      }
    }

    load();
  }, []);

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

  async function handleSave() {
    if (!userId) {
      return;
    }

    setLoading(true);

    try {
      const updatePayload: { username: string; full_name: string; avatar_url?: string } = {
        username: username.trim(),
        full_name: fullName.trim(),
      };

      if (avatarUri) {
        updatePayload.avatar_url = await uploadAvatar(userId, avatarUri);
      }

      const { error } = await supabase.from('profiles').update(updatePayload).eq('id', userId);

      if (error) {
        throw error;
      }

      setLoading(false);
      await showMessage('Success', 'Profile updated.');
      router.back();
    } catch (error) {
      setLoading(false);
      showMessage('Error', error instanceof Error ? error.message : 'Something went wrong.');
    }
  }

  const displayedAvatar = avatarUri ?? avatarUrl;

  return (
    <View style={styles.flex}>
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
            <View style={styles.header}>
              <Pressable style={styles.backButton} onPress={() => router.back()} hitSlop={12}>
                <ChevronLeftIcon size={24} />
              </Pressable>
              <Text style={styles.headerTitle}>Edit Profile</Text>
              <Pressable style={styles.saveButton} onPress={handleSave} disabled={loading} hitSlop={12}>
                {loading ? (
                  <ActivityIndicator color={colors.primary} size="small" />
                ) : (
                  <Text style={styles.saveButtonText}>Save</Text>
                )}
              </Pressable>
            </View>

            <Pressable onPress={pickImage} style={styles.avatarWrapper}>
              <View style={[styles.avatarCircle, { backgroundColor: getAvatarColor(username || 'You') }]}>
                {displayedAvatar ? (
                  <Image source={{ uri: displayedAvatar }} style={StyleSheet.absoluteFill} />
                ) : (
                  <Text style={styles.avatarInitials}>{getInitials(username || 'You')}</Text>
                )}
              </View>
              <View style={styles.cameraBadge}>
                <CameraIcon size={16} color={colors.textPrimary} />
              </View>
            </Pressable>

            <View style={styles.inputWrapper}>
              <Text style={styles.atSymbol}>@</Text>
              <TextInput
                style={styles.input}
                placeholder="username"
                placeholderTextColor={colors.textMuted}
                value={username}
                onChangeText={setUsername}
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>

            <View style={[styles.inputWrapper, styles.plainInputWrapper]}>
              <TextInput
                style={styles.input}
                placeholder="Display name (optional)"
                placeholderTextColor={colors.textMuted}
                value={fullName}
                onChangeText={setFullName}
              />
            </View>

            <Pressable style={styles.primaryButton} onPress={handleSave} disabled={loading}>
              {loading ? (
                <ActivityIndicator color={colors.textPrimary} />
              ) : (
                <Text style={styles.primaryButtonText}>Save Changes</Text>
              )}
            </Pressable>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
      <DialogHost />
    </View>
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
  backButton: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  headerTitle: {
    fontFamily: 'Inter_800ExtraBold',
    fontSize: 20,
    color: colors.textPrimary,
  },
  saveButton: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  saveButtonText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 16,
    color: colors.primary,
  },
  avatarWrapper: {
    marginTop: 32,
    alignSelf: 'center',
    width: 80,
    height: 80,
  },
  avatarCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarInitials: {
    fontFamily: 'Inter_700Bold',
    fontSize: 26,
    color: colors.textPrimary,
  },
  cameraBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.primary,
    borderWidth: 3,
    borderColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputWrapper: {
    marginTop: 32,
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
  plainInputWrapper: {
    marginTop: 14,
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
  primaryButton: {
    marginTop: 32,
    height: 56,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 16,
    color: colors.textPrimary,
  },
});
