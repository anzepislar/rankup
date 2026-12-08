import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors } from '../constants/colors';
import { supabase } from '../lib/supabase';
import { getAvatarColor, getInitials } from '../lib/avatar';
import { sendPushNotification } from '../lib/notifications';
import { RankBadge } from './RankBadge';
import { SearchIcon } from './icons';

type FriendStatus = 'none' | 'pending' | 'accepted';

interface SearchResult {
  id: string;
  username: string;
  avatarUrl: string | null;
  rankName: string;
}

interface AddFriendsSheetProps {
  visible: boolean;
  onClose: () => void;
}

export function AddFriendsSheet({ visible, onClose }: AddFriendsSheetProps) {
  const insets = useSafeAreaInsets();
  const translateY = useRef(new Animated.Value(0)).current;

  const [userId, setUserId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [statusMap, setStatusMap] = useState<Map<string, FriendStatus>>(new Map());
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!visible) {
      return;
    }

    setSearchTerm('');
    setResults([]);
    translateY.setValue(0);

    async function init() {
      const { data: userData } = await supabase.auth.getUser();
      const user = userData.user;

      if (!user) {
        return;
      }

      setUserId(user.id);

      const { data } = await supabase
        .from('friends')
        .select('requester_id, addressee_id, status')
        .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`);

      const map = new Map<string, FriendStatus>();

      (data ?? []).forEach((row) => {
        const otherId = row.requester_id === user.id ? row.addressee_id : row.requester_id;
        map.set(otherId, row.status === 'accepted' ? 'accepted' : 'pending');
      });

      setStatusMap(map);
    }

    init();
  }, [visible, translateY]);

  useEffect(() => {
    if (!visible || !userId) {
      return;
    }

    const term = searchTerm.trim();

    if (term.length === 0) {
      setResults([]);
      return;
    }

    const timeout = setTimeout(async () => {
      setLoading(true);

      const { data } = await supabase
        .from('profiles')
        .select('id, username, avatar_url, rank')
        .ilike('username', `%${term}%`)
        .neq('id', userId)
        .limit(20);

      setResults(
        (data ?? [])
          .filter((row) => row.username)
          .map((row) => ({
            id: row.id,
            username: row.username as string,
            avatarUrl: row.avatar_url,
            rankName: row.rank || 'Sleeper',
          }))
      );

      setLoading(false);
    }, 300);

    return () => clearTimeout(timeout);
  }, [searchTerm, visible, userId]);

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

  async function handleAddFriend(targetId: string) {
    if (!userId) {
      return;
    }

    const { error } = await supabase
      .from('friends')
      .insert({ requester_id: userId, addressee_id: targetId, status: 'pending' });

    if (error) {
      return;
    }

    setStatusMap((prev) => new Map(prev).set(targetId, 'pending'));

    const { data: profilesData } = await supabase
      .from('profiles')
      .select('id, username, push_token')
      .in('id', [userId, targetId]);

    const requester = profilesData?.find((row) => row.id === userId);
    const receiver = profilesData?.find((row) => row.id === targetId);

    if (receiver?.push_token) {
      await sendPushNotification(
        receiver.push_token,
        'New Friend Request 👋',
        `${requester?.username ?? 'Someone'} wants to be your friends on RankUp`,
        { type: 'friend_request', from_user_id: userId }
      );
    }
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.overlay} onPress={onClose}>
          <Animated.View
            style={[styles.sheet, { maxHeight: '75%' }, { transform: [{ translateY }] }]}
            onStartShouldSetResponder={() => true}
          >
            <View {...panResponder.panHandlers}>
              <View style={styles.handle} />
              <Text style={styles.title}>Add Friends</Text>
              <View style={styles.divider} />
            </View>

            <View style={styles.content}>
              <View style={styles.searchWrapper}>
                <SearchIcon size={18} />
                <TextInput
                  style={styles.searchInput}
                  placeholder="Search by username"
                  placeholderTextColor={colors.textMuted}
                  value={searchTerm}
                  onChangeText={setSearchTerm}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </View>
            </View>

            <FlatList
              data={results}
              keyExtractor={(item) => item.id}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={[styles.listContent, { paddingBottom: Math.max(insets.bottom, 20) }]}
              renderItem={({ item }) => {
                const status = statusMap.get(item.id) ?? 'none';

                return (
                  <View style={styles.resultRow}>
                    <View style={[styles.avatar, { backgroundColor: getAvatarColor(item.username) }]}>
                      {item.avatarUrl ? (
                        <Image source={{ uri: item.avatarUrl }} style={StyleSheet.absoluteFill} />
                      ) : (
                        <Text style={styles.avatarInitials}>{getInitials(item.username)}</Text>
                      )}
                    </View>

                    <View style={styles.resultInfo}>
                      <Text style={styles.resultName}>{item.username}</Text>
                      <View style={styles.resultRankRow}>
                        <RankBadge rankName={item.rankName} size={16} />
                        <Text style={styles.resultRankText}>{item.rankName}</Text>
                      </View>
                    </View>

                    {status === 'accepted' ? (
                      <Text style={styles.friendsText}>Friends</Text>
                    ) : status === 'pending' ? (
                      <Text style={styles.pendingText}>Pending</Text>
                    ) : (
                      <Pressable style={styles.addButton} onPress={() => handleAddFriend(item.id)}>
                        <Text style={styles.addButtonText}>Add</Text>
                      </Pressable>
                    )}
                  </View>
                );
              }}
              ListEmptyComponent={
                !loading && searchTerm.trim().length > 0 ? (
                  <Text style={styles.emptyText}>No users found</Text>
                ) : undefined
              }
            />
          </Animated.View>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
  },
  sheet: {
    backgroundColor: colors.card,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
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
  searchWrapper: {
    height: 52,
    borderRadius: 12,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    gap: 10,
  },
  searchInput: {
    flex: 1,
    padding: 0,
    fontFamily: 'Inter_400Regular',
    fontSize: 15,
    color: colors.textPrimary,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    gap: 12,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarInitials: {
    fontFamily: 'Inter_700Bold',
    fontSize: 14,
    color: colors.textPrimary,
  },
  resultInfo: {
    flex: 1,
  },
  resultName: {
    fontFamily: 'Inter_700Bold',
    fontSize: 14,
    color: colors.textPrimary,
  },
  resultRankRow: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  resultRankText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: colors.textMuted,
  },
  addButton: {
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  addButtonText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
    color: colors.primary,
  },
  friendsText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
    color: colors.success,
  },
  pendingText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    color: colors.textMuted,
  },
  emptyText: {
    marginTop: 24,
    textAlign: 'center',
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    color: colors.textMuted,
  },
});
