import { useCallback, useEffect, useState } from 'react';
import { FlatList, Image, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors } from '../../constants/colors';
import { supabase } from '../../lib/supabase';
import { average } from '../../lib/gradeStats';
import { fetchAcceptedFriendIds, subscribeToFriendChanges } from '../../lib/friends';
import { getAvatarColor, getInitials } from '../../lib/avatar';
import { sendPushNotification } from '../../lib/notifications';
import { AddFriendsSheet } from '../../components/AddFriendsSheet';
import { RankBadge } from '../../components/RankBadge';
import { RankPodium } from '../../components/RankPodium';
import { UserPlusIcon } from '../../components/icons';
import { RankListEntry } from '../../types';

type TabKey = 'friends' | 'global';

interface PinnedEntry extends RankListEntry {
  position: number;
}

interface Suggestion {
  id: string;
  username: string;
  avatarUrl: string | null;
  rankName: string;
}

function RankListRow({
  entry,
  position,
  valueText,
}: {
  entry: RankListEntry;
  position: number;
  valueText: string;
}) {
  return (
    <View style={[styles.listRow, entry.isCurrentUser && styles.listRowSelf]}>
      <Text style={styles.position}>{position}</Text>
      <View style={[styles.rowAvatar, { backgroundColor: getAvatarColor(entry.username) }]}>
        {entry.avatarUrl ? (
          <Image source={{ uri: entry.avatarUrl }} style={StyleSheet.absoluteFill} />
        ) : (
          <Text style={styles.rowAvatarInitials}>{getInitials(entry.username)}</Text>
        )}
      </View>
      <View style={styles.rowInfo}>
        <Text style={[styles.rowUsername, entry.isCurrentUser && styles.rowUsernameSelf]}>
          {entry.isCurrentUser ? `${entry.username} (you)` : entry.username}
        </Text>
        <View style={styles.rowRankLine}>
          <RankBadge rankName={entry.rankName} size={20} />
          <Text style={styles.rowRankText}>{entry.rankName}</Text>
        </View>
      </View>
      <Text style={styles.rowValue}>{valueText}</Text>
    </View>
  );
}

export default function RanksScreen() {
  const [activeTab, setActiveTab] = useState<TabKey>('friends');
  const [userId, setUserId] = useState<string | null>(null);
  const [friendsEntries, setFriendsEntries] = useState<RankListEntry[]>([]);
  const [globalEntries, setGlobalEntries] = useState<RankListEntry[]>([]);
  const [globalSelfEntry, setGlobalSelfEntry] = useState<PinnedEntry | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [addFriendsVisible, setAddFriendsVisible] = useState(false);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [sentRequestIds, setSentRequestIds] = useState<Set<string>>(new Set());

  const loadFriends = useCallback(async (uid: string) => {
    const friendIds = await fetchAcceptedFriendIds(uid);
    const allIds = [...friendIds, uid];

    const { data: profilesData } = await supabase
      .from('profiles')
      .select('id, username, avatar_url, rank')
      .in('id', allIds);

    const { data: gradesData } = await supabase.from('grades').select('user_id, grade').in('user_id', allIds);

    const entries: RankListEntry[] = (profilesData ?? [])
      .filter((profile) => profile.username)
      .map((profile) => {
        const userGrades = (gradesData ?? []).filter((grade) => grade.user_id === profile.id);

        return {
          userId: profile.id,
          username: profile.username as string,
          avatarUrl: profile.avatar_url,
          rankName: profile.rank || 'Sleeper',
          value: average(userGrades),
          isCurrentUser: profile.id === uid,
        };
      })
      .sort((a, b) => b.value - a.value);

    setFriendsEntries(entries);
  }, []);

  const loadGlobal = useCallback(async (uid: string) => {
    const { data: topData } = await supabase
      .from('profiles')
      .select('id, username, avatar_url, rank, total_points')
      .order('total_points', { ascending: false })
      .limit(50);

    const topEntries: RankListEntry[] = (topData ?? [])
      .filter((profile) => profile.username)
      .map((profile) => ({
        userId: profile.id,
        username: profile.username as string,
        avatarUrl: profile.avatar_url,
        rankName: profile.rank || 'Sleeper',
        value: profile.total_points ?? 0,
        isCurrentUser: profile.id === uid,
      }));

    setGlobalEntries(topEntries);

    const isSelfInTop = topEntries.some((entry) => entry.userId === uid);

    if (isSelfInTop) {
      setGlobalSelfEntry(null);
      return;
    }

    const { data: selfProfile } = await supabase
      .from('profiles')
      .select('username, avatar_url, rank, total_points')
      .eq('id', uid)
      .maybeSingle();

    if (!selfProfile) {
      setGlobalSelfEntry(null);
      return;
    }

    const { count } = await supabase
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .gt('total_points', selfProfile.total_points ?? 0);

    setGlobalSelfEntry({
      userId: uid,
      username: selfProfile.username || 'You',
      avatarUrl: selfProfile.avatar_url,
      rankName: selfProfile.rank || 'Sleeper',
      value: selfProfile.total_points ?? 0,
      isCurrentUser: true,
      position: (count ?? 0) + 1,
    });
  }, []);

  const loadSuggestions = useCallback(async (uid: string) => {
    const { data: relations } = await supabase
      .from('friends')
      .select('requester_id, addressee_id')
      .or(`requester_id.eq.${uid},addressee_id.eq.${uid}`)
      .in('status', ['accepted', 'pending']);

    const excludeIds = new Set<string>([uid]);
    (relations ?? []).forEach((row) => {
      excludeIds.add(row.requester_id === uid ? row.addressee_id : row.requester_id);
    });

    const { data } = await supabase
      .from('profiles')
      .select('id, username, avatar_url, rank, total_points')
      .order('total_points', { ascending: false })
      .limit(50);

    const filtered: Suggestion[] = (data ?? [])
      .filter((profile) => profile.username && !excludeIds.has(profile.id))
      .slice(0, 5)
      .map((profile) => ({
        id: profile.id,
        username: profile.username as string,
        avatarUrl: profile.avatar_url,
        rankName: profile.rank || 'Sleeper',
      }));

    setSuggestions(filtered);
    setSentRequestIds(new Set());
  }, []);

  const loadAll = useCallback(async () => {
    const { data: userData } = await supabase.auth.getUser();
    const user = userData.user;

    if (!user) {
      return;
    }

    setUserId(user.id);
    await Promise.all([loadFriends(user.id), loadGlobal(user.id), loadSuggestions(user.id)]);
  }, [loadFriends, loadGlobal, loadSuggestions]);

  useEffect(() => {
    setLoading(true);
    loadAll().finally(() => setLoading(false));
  }, [loadAll]);

  useEffect(() => {
    if (!userId) {
      return;
    }

    return subscribeToFriendChanges('ranks-list', userId, loadAll);
  }, [userId, loadAll]);

  async function handleAddSuggestion(targetId: string) {
    if (!userId) {
      return;
    }

    setSentRequestIds((prev) => new Set(prev).add(targetId));

    const { error } = await supabase
      .from('friends')
      .insert({ requester_id: userId, addressee_id: targetId, status: 'pending' });

    if (error) {
      setSentRequestIds((prev) => {
        const next = new Set(prev);
        next.delete(targetId);
        return next;
      });
      return;
    }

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

  async function handleRefresh() {
    setRefreshing(true);
    await loadAll();
    setRefreshing(false);
  }

  const entries = activeTab === 'friends' ? friendsEntries : globalEntries;
  const podiumEntries = entries.slice(0, 3);
  const listEntries = entries.slice(3);
  const isEmpty = !loading && activeTab === 'friends' && friendsEntries.length <= 1;

  function formatPodiumValue(value: number) {
    return activeTab === 'friends' ? `${value.toFixed(1)} avg` : `${Math.round(value).toLocaleString()} pts`;
  }

  function formatListValue(value: number) {
    return activeTab === 'friends' ? value.toFixed(1) : Math.round(value).toLocaleString();
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Ranks</Text>
        <Pressable style={styles.addFriendButton} onPress={() => setAddFriendsVisible(true)}>
          <UserPlusIcon size={18} />
        </Pressable>
      </View>

      <View style={styles.tabPills}>
        <Pressable
          style={[styles.pill, activeTab === 'friends' && styles.pillActive]}
          onPress={() => setActiveTab('friends')}
        >
          <Text style={[styles.pillText, activeTab === 'friends' && styles.pillTextActive]}>Friends</Text>
        </Pressable>
        <Pressable
          style={[styles.pill, activeTab === 'global' && styles.pillActive]}
          onPress={() => setActiveTab('global')}
        >
          <Text style={[styles.pillText, activeTab === 'global' && styles.pillTextActive]}>Global</Text>
        </Pressable>
      </View>

      <FlatList
        data={listEntries}
        keyExtractor={(item) => item.userId}
        contentContainerStyle={styles.listContent}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.primary} />
        }
        ListHeaderComponent={
          !isEmpty ? (
            <View style={styles.podiumCard}>
              <RankPodium entries={podiumEntries} formatValue={formatPodiumValue} />
            </View>
          ) : undefined
        }
        renderItem={({ item, index }) => (
          <RankListRow entry={item} position={index + 4} valueText={formatListValue(item.value)} />
        )}
        ListEmptyComponent={
          !loading && activeTab === 'friends' ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyTitle}>No friends yet</Text>
              <Text style={styles.emptySubtitle}>Add friends to start competing</Text>
              <Pressable style={styles.emptyButton} onPress={() => setAddFriendsVisible(true)}>
                <Text style={styles.emptyButtonText}>Add Friends</Text>
              </Pressable>
            </View>
          ) : undefined
        }
        ListFooterComponent={
          <View>
            {activeTab === 'global' && globalSelfEntry ? (
              <View>
                <View style={styles.pinnedDivider} />
                <RankListRow
                  entry={globalSelfEntry}
                  position={globalSelfEntry.position}
                  valueText={formatListValue(globalSelfEntry.value)}
                />
              </View>
            ) : null}

            {activeTab === 'friends' && suggestions.length > 0 ? (
              <View style={styles.suggestionsSection}>
                <Text style={styles.suggestionsTitle}>People You May Know</Text>
                {suggestions.map((suggestion) => {
                  const isSent = sentRequestIds.has(suggestion.id);

                  return (
                    <View key={suggestion.id} style={styles.suggestionRow}>
                      <View
                        style={[styles.suggestionAvatar, { backgroundColor: getAvatarColor(suggestion.username) }]}
                      >
                        {suggestion.avatarUrl ? (
                          <Image source={{ uri: suggestion.avatarUrl }} style={StyleSheet.absoluteFill} />
                        ) : (
                          <Text style={styles.suggestionAvatarInitials}>{getInitials(suggestion.username)}</Text>
                        )}
                      </View>
                      <View style={styles.suggestionInfo}>
                        <Text style={styles.suggestionUsername}>{suggestion.username}</Text>
                        <Text style={styles.suggestionRank}>{suggestion.rankName}</Text>
                      </View>
                      {isSent ? (
                        <Text style={styles.pendingText}>Pending</Text>
                      ) : (
                        <Pressable
                          style={styles.suggestionAddButton}
                          onPress={() => handleAddSuggestion(suggestion.id)}
                        >
                          <Text style={styles.suggestionAddButtonText}>Add</Text>
                        </Pressable>
                      )}
                    </View>
                  );
                })}
              </View>
            ) : null}
          </View>
        }
      />

      <AddFriendsSheet visible={addFriendsVisible} onClose={() => setAddFriendsVisible(false)} />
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
  headerTitle: {
    fontFamily: 'Inter_800ExtraBold',
    fontSize: 20,
    color: colors.textPrimary,
  },
  addFriendButton: {
    position: 'absolute',
    right: 20,
    top: 0,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabPills: {
    marginTop: 20,
    marginHorizontal: 20,
    flexDirection: 'row',
    gap: 4,
  },
  pill: {
    flex: 1,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillActive: {
    backgroundColor: colors.primary,
  },
  pillText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
    color: colors.textMuted,
  },
  pillTextActive: {
    fontFamily: 'Inter_700Bold',
    color: colors.textPrimary,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  separator: {
    height: 10,
  },
  podiumCard: {
    marginTop: 20,
    marginBottom: 16,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 20,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    height: 60,
    paddingHorizontal: 16,
    gap: 12,
  },
  listRowSelf: {
    borderWidth: 1.5,
    borderColor: colors.primary,
  },
  position: {
    width: 16,
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    color: colors.textMuted,
  },
  rowAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  rowAvatarInitials: {
    fontFamily: 'Inter_700Bold',
    fontSize: 14,
    color: colors.textPrimary,
  },
  rowInfo: {
    flex: 1,
  },
  rowUsername: {
    fontFamily: 'Inter_700Bold',
    fontSize: 14,
    color: colors.textPrimary,
  },
  rowUsernameSelf: {
    color: colors.primary,
  },
  rowRankLine: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rowRankText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: colors.textMuted,
  },
  rowValue: {
    fontFamily: 'Inter_700Bold',
    fontSize: 16,
    color: colors.textPrimary,
  },
  pinnedDivider: {
    marginVertical: 10,
    height: 1,
    backgroundColor: colors.border,
  },
  emptyState: {
    marginTop: 40,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 16,
    color: colors.textMuted,
  },
  emptySubtitle: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    color: colors.textMuted,
  },
  emptyButton: {
    marginTop: 16,
    height: 44,
    paddingHorizontal: 24,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyButtonText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 14,
    color: colors.textPrimary,
  },
  suggestionsSection: {
    marginTop: 28,
  },
  suggestionsTitle: {
    marginBottom: 12,
    fontFamily: 'Inter_700Bold',
    fontSize: 14,
    color: colors.textPrimary,
  },
  suggestionRow: {
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 14,
    gap: 12,
  },
  suggestionAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  suggestionAvatarInitials: {
    fontFamily: 'Inter_700Bold',
    fontSize: 15,
    color: colors.textPrimary,
  },
  suggestionInfo: {
    flex: 1,
  },
  suggestionUsername: {
    fontFamily: 'Inter_700Bold',
    fontSize: 14,
    color: colors.textPrimary,
  },
  suggestionRank: {
    marginTop: 2,
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: colors.textMuted,
  },
  suggestionAddButton: {
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  suggestionAddButtonText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
    color: colors.primary,
  },
  pendingText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    color: colors.textMuted,
  },
});
