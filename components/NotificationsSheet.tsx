import { useEffect, useRef, useState } from 'react';
import { Animated, Modal, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors } from '../constants/colors';
import { supabase } from '../lib/supabase';
import { getAvatarColor, getInitials } from '../lib/avatar';
import { sendPushNotification } from '../lib/notifications';
import { BellIcon } from './icons';

interface FriendRequest {
  id: string;
  requesterId: string;
  username: string;
  avatarUrl: string | null;
  rankName: string;
}

interface FriendRequestRow {
  id: string;
  requester_id: string;
  profiles: { username: string; avatar_url: string | null; rank: string | null } | null;
}

interface NotificationsSheetProps {
  visible: boolean;
  onClose: () => void;
  userId: string | null;
  onRequestsChanged: () => void;
}

export function NotificationsSheet({ visible, onClose, userId, onRequestsChanged }: NotificationsSheetProps) {
  const translateY = useRef(new Animated.Value(0)).current;

  const [requests, setRequests] = useState<FriendRequest[]>([]);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!visible || !userId) {
      return;
    }

    translateY.setValue(0);
    setSuccessMessage(null);

    async function loadRequests() {
      const { data } = await supabase
        .from('friends')
        .select('id, requester_id, profiles!friends_requester_id_fkey(username, avatar_url, rank)')
        .eq('addressee_id', userId)
        .eq('status', 'pending');

      setRequests(
        (data as unknown as FriendRequestRow[] | null ?? [])
          .filter((row) => row.profiles?.username)
          .map((row) => ({
            id: row.id,
            requesterId: row.requester_id,
            username: row.profiles!.username as string,
            avatarUrl: row.profiles!.avatar_url,
            rankName: row.profiles!.rank || 'Sleeper',
          }))
      );
    }

    loadRequests();
  }, [visible, userId, translateY]);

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

  async function handleAccept(request: FriendRequest) {
    setRequests((prev) => prev.filter((item) => item.id !== request.id));

    const { error } = await supabase
      .from('friends')
      .update({ status: 'accepted' })
      .eq('requester_id', request.requesterId)
      .eq('addressee_id', userId ?? '');

    if (!error) {
      setSuccessMessage(`You are now friends with ${request.username}`);
      onRequestsChanged();
      setTimeout(() => setSuccessMessage(null), 3000);

      const { data: profilesData } = await supabase
        .from('profiles')
        .select('id, username, push_token')
        .in('id', [userId ?? '', request.requesterId]);

      const self = profilesData?.find((row) => row.id === userId);
      const requester = profilesData?.find((row) => row.id === request.requesterId);

      if (requester?.push_token) {
        await sendPushNotification(
          requester.push_token,
          'Friend Request Accepted! 🎉',
          `${self?.username ?? 'Someone'} accepted your friend request`,
          { type: 'friend_accepted', from_user_id: userId }
        );
      }
    }
  }

  async function handleDecline(request: FriendRequest) {
    setRequests((prev) => prev.filter((item) => item.id !== request.id));

    await supabase
      .from('friends')
      .update({ status: 'declined' })
      .eq('requester_id', request.requesterId)
      .eq('addressee_id', userId ?? '');

    onRequestsChanged();
  }

  const isEmpty = requests.length === 0;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose}>
        <Animated.View style={[styles.sheet, { transform: [{ translateY }] }]} onStartShouldSetResponder={() => true}>
          <View {...panResponder.panHandlers}>
            <View style={styles.handle} />
            <Text style={styles.title}>Notifications</Text>
            <View style={styles.divider} />
          </View>

          <View style={styles.content}>
            {successMessage ? <Text style={styles.successText}>{successMessage}</Text> : null}

            {isEmpty ? (
              <View style={styles.emptyState}>
                <BellIcon size={40} color={colors.border} />
                <Text style={styles.emptyText}>No notifications</Text>
              </View>
            ) : (
              <>
                <Text style={styles.sectionLabel}>Friend Requests</Text>
                {requests.map((request) => (
                  <View key={request.id} style={styles.requestRow}>
                    <View style={[styles.avatar, { backgroundColor: getAvatarColor(request.username) }]}>
                      <Text style={styles.avatarInitials}>{getInitials(request.username)}</Text>
                    </View>
                    <View style={styles.requestInfo}>
                      <Text style={styles.requestUsername}>{request.username}</Text>
                      <Text style={styles.requestRank}>{request.rankName}</Text>
                    </View>
                    <View style={styles.actionButtons}>
                      <Pressable style={styles.acceptButton} onPress={() => handleAccept(request)}>
                        <Text style={styles.acceptButtonText}>Accept</Text>
                      </Pressable>
                      <Pressable style={styles.declineButton} onPress={() => handleDecline(request)}>
                        <Text style={styles.declineButtonText}>Decline</Text>
                      </Pressable>
                    </View>
                  </View>
                ))}

                <Text style={[styles.sectionLabel, styles.sectionSpacing]}>Recent Activity</Text>
                <Text style={styles.noActivityText}>No new activity</Text>
              </>
            )}
          </View>
        </Animated.View>
      </Pressable>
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
    maxHeight: '80%',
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
  },
  successText: {
    marginBottom: 16,
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
    color: colors.success,
    textAlign: 'center',
  },
  sectionLabel: {
    fontFamily: 'Inter_700Bold',
    fontSize: 12,
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: colors.textMuted,
  },
  sectionSpacing: {
    marginTop: 24,
  },
  requestRow: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    fontFamily: 'Inter_700Bold',
    fontSize: 15,
    color: colors.textPrimary,
  },
  requestInfo: {
    flex: 1,
  },
  requestUsername: {
    fontFamily: 'Inter_700Bold',
    fontSize: 14,
    color: colors.textPrimary,
  },
  requestRank: {
    marginTop: 2,
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: colors.textMuted,
  },
  actionButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  acceptButton: {
    backgroundColor: colors.primary,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  acceptButtonText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
    color: colors.textPrimary,
  },
  declineButton: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  declineButtonText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
    color: colors.textMuted,
  },
  noActivityText: {
    marginTop: 12,
    textAlign: 'center',
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    color: colors.textMuted,
  },
  emptyState: {
    paddingVertical: 40,
    alignItems: 'center',
    gap: 12,
  },
  emptyText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    color: colors.textMuted,
  },
});
