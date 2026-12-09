import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';

import { colors } from '../constants/colors';
import { supabase } from '../lib/supabase';
import { confirmAction, DialogHost, showMessage } from '../lib/dialog';
import {
  cancelDailyReminder,
  DEFAULT_REMINDER_INTERVAL_DAYS,
  getNotificationPermissionStatus,
  registerForPushNotifications,
  runSmartEngagementCheck,
} from '../lib/notifications';
import type { WebPushStatus } from '../lib/webPush';
import { BellIcon, ChevronRightIcon, KeyIcon, LockIcon, LogOutIcon, UserIcon } from './icons';

interface SettingsSheetProps {
  visible: boolean;
  onClose: () => void;
  userId: string | null;
  userEmail: string | null;
  isPublic: boolean;
  notificationsEnabled: boolean;
}

export function SettingsSheet({
  visible,
  onClose,
  userId,
  userEmail,
  isPublic,
  notificationsEnabled,
}: SettingsSheetProps) {
  const router = useRouter();
  const translateY = useRef(new Animated.Value(0)).current;

  const [publicValue, setPublicValue] = useState(isPublic);
  const [notificationsValue, setNotificationsValue] = useState(notificationsEnabled);
  const [pushStatus, setPushStatus] = useState<WebPushStatus | null>(null);

  useEffect(() => {
    if (visible) {
      translateY.setValue(0);
      setPublicValue(isPublic);
      setNotificationsValue(notificationsEnabled);
      getNotificationPermissionStatus().then(setPushStatus);
    }
  }, [visible, isPublic, notificationsEnabled, translateY]);

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesture) => gesture.dy > 5 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
      onPanResponderMove: (_, gesture) => {
        if (gesture.dy > 0) {
          translateY.setValue(gesture.dy);
        }
      },
      onPanResponderRelease: (_, gesture) => {
        if (gesture.dy > 120 || gesture.vy > 0.8) {
          onClose();
        }
        Animated.spring(translateY, { toValue: 0, useNativeDriver: true }).start();
      },
    })
  ).current;

  async function handleTogglePrivacy(value: boolean) {
    setPublicValue(value);

    if (!userId) {
      return;
    }

    const { error } = await supabase.from('profiles').update({ is_public: value }).eq('id', userId);

    if (error) {
      setPublicValue(!value);
    }
  }

  async function handleToggleNotifications(value: boolean) {
    setNotificationsValue(value);

    if (!userId) {
      return;
    }

    await supabase.from('profiles').update({ notifications_enabled: value }).eq('id', userId);

    if (value) {
      await registerForPushNotifications(true);
      await runSmartEngagementCheck(userId, DEFAULT_REMINDER_INTERVAL_DAYS);
      setPushStatus(await getNotificationPermissionStatus());
    } else {
      // The send-push function skips users with notifications_enabled = false, so tokens can stay.
      await cancelDailyReminder();
    }
  }

  async function handleEnableWebPush() {
    await registerForPushNotifications(true);
    setPushStatus(await getNotificationPermissionStatus());
  }

  function handleEditProfile() {
    onClose();
    router.push('/edit-profile');
  }

  async function sendPasswordReset(email: string) {
    const { error } = await supabase.auth.resetPasswordForEmail(email);

    if (error) {
      showMessage('Error', error.message);
    } else {
      showMessage('Check your email', 'A password reset link has been sent.');
    }
  }

  async function handleChangePassword() {
    if (!userEmail) {
      return;
    }

    if (await confirmAction('Reset Password', `Send a password reset link to ${userEmail}?`, 'Send')) {
      await sendPasswordReset(userEmail);
    }
  }

  async function handleLogout() {
    if (!(await confirmAction('Are you sure you want to log out?', undefined, 'Log Out', true))) {
      return;
    }

    await supabase.auth.signOut();
    onClose();
    router.replace('/(auth)/welcome');
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <Animated.View style={[styles.sheet, { transform: [{ translateY }] }]}>
          <View {...panResponder.panHandlers}>
            <View style={styles.handle} />
            <Text style={styles.title}>Settings</Text>
            <View style={styles.divider} />
          </View>

          <View style={styles.content}>
            <Pressable style={styles.row} onPress={handleEditProfile}>
              <UserIcon size={20} />
              <Text style={styles.rowLabel}>Edit Profile</Text>
              <ChevronRightIcon size={20} />
            </Pressable>

            <View style={styles.row}>
              <LockIcon size={20} />
              <Text style={styles.rowLabel}>Privacy</Text>
              <Switch
                value={publicValue}
                onValueChange={handleTogglePrivacy}
                trackColor={{ false: colors.border, true: colors.primary }}
                thumbColor={colors.textPrimary}
              />
            </View>

            <View style={styles.row}>
              <BellIcon size={20} color={colors.textMuted} />
              <Text style={styles.rowLabel}>Notifications</Text>
              <Switch
                value={notificationsValue}
                onValueChange={handleToggleNotifications}
                trackColor={{ false: colors.border, true: colors.primary }}
                thumbColor={colors.textPrimary}
              />
            </View>

            {pushStatus === 'denied' ? (
              <Text style={styles.notificationHint}>Enable notifications to stay competitive</Text>
            ) : null}

            {Platform.OS === 'web' && notificationsValue && pushStatus === 'undetermined' ? (
              <Pressable onPress={handleEnableWebPush}>
                <Text style={[styles.notificationHint, styles.notificationAction]}>
                  Tap to turn on notifications on this device
                </Text>
              </Pressable>
            ) : null}

            {Platform.OS === 'web' && pushStatus === 'unsupported' ? (
              <Text style={styles.notificationHint}>Add RankUp to your home screen to get notifications</Text>
            ) : null}

            <Pressable style={styles.row} onPress={handleChangePassword}>
              <KeyIcon size={20} />
              <Text style={styles.rowLabel}>Change Password</Text>
              <ChevronRightIcon size={20} />
            </Pressable>

            <View style={styles.thinDivider} />

            <Pressable style={styles.row} onPress={handleLogout}>
              <LogOutIcon size={20} />
              <Text style={styles.logoutLabel}>Log Out</Text>
            </Pressable>
          </View>
        </Animated.View>
      </View>
      <DialogHost />
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
  },
  sheet: {
    backgroundColor: colors.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingBottom: 32,
  },
  handle: {
    alignSelf: 'center',
    marginTop: 12,
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.textMuted,
  },
  title: {
    marginTop: 16,
    fontFamily: 'Inter_700Bold',
    fontSize: 18,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  divider: {
    marginTop: 16,
    height: 1,
    backgroundColor: colors.border,
  },
  content: {
    paddingHorizontal: 20,
    paddingTop: 20,
    gap: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 56,
    borderRadius: 12,
    backgroundColor: colors.background,
    paddingHorizontal: 16,
    gap: 12,
  },
  rowLabel: {
    flex: 1,
    fontFamily: 'Inter_400Regular',
    fontSize: 15,
    color: colors.textPrimary,
  },
  notificationHint: {
    marginTop: -2,
    marginBottom: 4,
    paddingHorizontal: 4,
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: colors.textMuted,
  },
  notificationAction: {
    color: colors.primary,
  },
  logoutLabel: {
    flex: 1,
    fontFamily: 'Inter_700Bold',
    fontSize: 15,
    color: colors.error,
  },
  thinDivider: {
    marginVertical: 4,
    height: 1,
    backgroundColor: colors.border,
  },
});
