import { useCallback, useEffect, useState } from 'react';
import { FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import type { RealtimePostgresInsertPayload } from '@supabase/supabase-js';

import { colors } from '../../constants/colors';
import { RefreshControl } from '../../components/RefreshControl';
import { getNextRank, getProgressToNextRank, getRankForPoints } from '../../constants/ranks';
import { supabase } from '../../lib/supabase';
import { getAvatarColor, getInitials } from '../../lib/avatar';
import { formatRelativeTime } from '../../lib/time';
import { fetchAcceptedFriendIds, fetchPendingRequestCount, subscribeToFriendChanges } from '../../lib/friends';
import { useAddGradeSheet } from '../../lib/addGradeSheetContext';
import { useNotificationsSheet } from '../../lib/notificationsSheetContext';
import { AddFriendsSheet } from '../../components/AddFriendsSheet';
import { FeedItem } from '../../components/FeedItem';
import { NotificationsSheet } from '../../components/NotificationsSheet';
import { RankBadge } from '../../components/RankBadge';
import { BellIcon } from '../../components/icons';
import { InstallPrompt } from '../../components/InstallPrompt';
import { Skeleton, SkeletonRows } from '../../components/Skeleton';
import { FeedActivity, Grade } from '../../types';

interface FeedRow {
  id: string;
  user_id: string;
  subject: string;
  grade: Grade;
  points: number;
  created_at: string;
  profiles: { username: string; avatar_url: string | null } | null;
}

interface OwnProfile {
  username: string;
  avatarUrl: string | null;
  totalPoints: number;
}

async function fetchFeed(friendIds: string[]): Promise<FeedActivity[]> {
  if (friendIds.length === 0) {
    return [];
  }

  const { data, error } = await supabase
    .from('feed')
    .select('id, user_id, subject, grade, points, created_at, profiles(username, avatar_url)')
    .in('user_id', friendIds)
    .order('created_at', { ascending: false })
    .limit(20);

  if (error || !data) {
    return [];
  }

  return (data as unknown as FeedRow[]).map((row) => ({
    id: row.id,
    userId: row.user_id,
    username: row.profiles?.username || 'Unknown',
    avatarUrl: row.profiles?.avatar_url ?? null,
    subject: row.subject,
    grade: row.grade,
    points: row.points,
    createdAt: row.created_at,
  }));
}

export default function HomeScreen() {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [profile, setProfile] = useState<OwnProfile | null>(null);
  const [overallRank, setOverallRank] = useState<number | null>(null);
  const [friendIds, setFriendIds] = useState<string[]>([]);
  const [feedItems, setFeedItems] = useState<FeedActivity[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [pendingRequestCount, setPendingRequestCount] = useState(0);
  const [addFriendsVisible, setAddFriendsVisible] = useState(false);
  const { refreshKey } = useAddGradeSheet();
  const {
    visible: notificationsVisible,
    open: openNotifications,
    close: closeNotifications,
    unseenCount,
  } = useNotificationsSheet();

  const loadAll = useCallback(async () => {
    const { data: userData } = await supabase.auth.getUser();
    const user = userData.user;

    if (!user) {
      return;
    }

    setUserId(user.id);
    setPendingRequestCount(await fetchPendingRequestCount(user.id));

    const { data: profileData } = await supabase
      .from('profiles')
      .select('username, avatar_url, total_points')
      .eq('id', user.id)
      .maybeSingle();

    if (profileData) {
      const totalPoints = profileData.total_points ?? 0;

      setProfile({
        username: profileData.username || '',
        avatarUrl: profileData.avatar_url,
        totalPoints,
      });

      const { count } = await supabase
        .from('profiles')
        .select('id', { count: 'exact', head: true })
        .gt('total_points', totalPoints);

      setOverallRank((count ?? 0) + 1);
    }

    const ids = await fetchAcceptedFriendIds(user.id);
    setFriendIds(ids);
    setFeedItems(await fetchFeed(ids));
  }, []);

  useEffect(() => {
    setLoading(true);
    loadAll().finally(() => setLoading(false));
  }, [loadAll, refreshKey]);

  useEffect(() => {
    const channel = supabase
      .channel('home-feed')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'feed' },
        async (payload: RealtimePostgresInsertPayload<FeedRow>) => {
          const row = payload.new;

          if (row.user_id !== userId && !friendIds.includes(row.user_id)) {
            return;
          }

          const { data: friendProfile } = await supabase
            .from('profiles')
            .select('username, avatar_url')
            .eq('id', row.user_id)
            .maybeSingle();

          setFeedItems((prev) => [
            {
              id: row.id,
              userId: row.user_id,
              username: friendProfile?.username || 'Unknown',
              avatarUrl: friendProfile?.avatar_url ?? null,
              subject: row.subject,
              grade: row.grade,
              points: row.points,
              createdAt: row.created_at,
            },
            ...prev,
          ]);
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId, friendIds]);

  useEffect(() => {
    if (!userId) {
      return;
    }

    return subscribeToFriendChanges('home-badge', userId, async () => {
      setPendingRequestCount(await fetchPendingRequestCount(userId));
    });
  }, [userId]);

  async function handleRefresh() {
    setRefreshing(true);
    await loadAll();
    setRefreshing(false);
  }

  const totalPoints = profile?.totalPoints ?? 0;
  const currentRank = getRankForPoints(totalPoints);
  const nextRank = getNextRank(totalPoints);
  const progressPercent = getProgressToNextRank(totalPoints);
  const username = profile?.username || '';

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <FlatList
        data={feedItems}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <FeedItem
            username={item.username}
            avatarUrl={item.avatarUrl}
            subject={item.subject}
            grade={item.grade}
            timestamp={formatRelativeTime(item.createdAt)}
          />
        )}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        contentContainerStyle={styles.listContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.primary} />}
        ListHeaderComponent={
          <View>
            <View style={styles.topBar}>
              <Pressable
                onPress={() => router.push('/(tabs)/profile')}
                style={[styles.avatarCircle, { backgroundColor: getAvatarColor(username || 'You') }]}
              >
                {profile?.avatarUrl ? (
                  <Image source={{ uri: profile.avatarUrl }} style={styles.avatarImage} />
                ) : (
                  <Text style={styles.avatarInitials}>{getInitials(username || 'You')}</Text>
                )}
              </Pressable>

              <Text style={styles.headerTitle}>RankUp</Text>

              <Pressable style={styles.bellButton} onPress={openNotifications} hitSlop={8}>
                <BellIcon size={22} />
                {pendingRequestCount > 0 || unseenCount > 0 ? <View style={styles.bellDot} /> : null}
              </Pressable>
            </View>

            {!profile ? (
              <Skeleton height={96} style={styles.rankSkeleton} />
            ) : (
              <View style={styles.rankCard}>
                <RankBadge rankName={currentRank.name} size={48} />

                <View style={styles.rankCenter}>
                  <View style={styles.rankNameRow}>
                    <Text style={styles.rankName}>{currentRank.name}</Text>
                    <Text style={styles.rankPoints}>{totalPoints} pts</Text>
                  </View>
                  <View style={styles.progressTrack}>
                    <View style={[styles.progressFill, { width: `${progressPercent}%` }]} />
                  </View>
                  <Text style={styles.rankOverall}>{overallRank ? `Rank ${overallRank} overall` : ' '}</Text>
                </View>

                <Pressable onPress={() => router.push('/(tabs)/ranks')} style={styles.rankRight}>
                  <Text style={styles.pointsToNext}>
                    {nextRank ? `${nextRank.pointsRequired - totalPoints} to next` : 'Max rank'}
                  </Text>
                  <Text style={styles.nextRankLink}>{nextRank ? `${nextRank.name} →` : 'Leaderboard →'}</Text>
                </Pressable>
              </View>
            )}

            <InstallPrompt style={styles.installPrompt} />

            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Friend Activity</Text>
              <Text style={styles.seeAll}>See all</Text>
            </View>
          </View>
        }
        ListEmptyComponent={
          loading ? (
            <SkeletonRows count={4} />
          ) : (
            <View style={styles.emptyState}>
              <Text style={styles.emptyText}>Add friends to see their activity</Text>
              <Pressable style={styles.addFriendsButton} onPress={() => setAddFriendsVisible(true)}>
                <Text style={styles.addFriendsButtonText}>Add Friends</Text>
              </Pressable>
            </View>
          )
        }
      />

      <NotificationsSheet
        visible={notificationsVisible}
        onClose={closeNotifications}
        userId={userId}
        onRequestsChanged={async () => {
          if (userId) {
            setPendingRequestCount(await fetchPendingRequestCount(userId));
          }
        }}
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
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 24,
    flexGrow: 1,
  },
  separator: {
    height: 10,
  },
  topBar: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  avatarCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: {
    width: 36,
    height: 36,
  },
  avatarInitials: {
    fontFamily: 'Inter_700Bold',
    fontSize: 13,
    color: colors.textPrimary,
  },
  headerTitle: {
    fontFamily: 'Inter_800ExtraBold',
    fontSize: 20,
    color: colors.textPrimary,
  },
  bellButton: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellDot: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.error,
  },
  rankSkeleton: {
    marginTop: 16,
  },
  rankCard: {
    marginTop: 20,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 16,
    gap: 14,
  },
  rankCenter: {
    flex: 1,
  },
  rankNameRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  rankName: {
    fontFamily: 'Inter_700Bold',
    fontSize: 18,
    color: colors.textPrimary,
  },
  rankPoints: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    color: colors.textMuted,
  },
  progressTrack: {
    marginTop: 8,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.border,
    overflow: 'hidden',
  },
  progressFill: {
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.primary,
  },
  rankOverall: {
    marginTop: 8,
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: colors.textMuted,
  },
  rankRight: {
    alignItems: 'flex-end',
  },
  pointsToNext: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: colors.textMuted,
  },
  nextRankLink: {
    marginTop: 6,
    fontFamily: 'Inter_600SemiBold',
    fontSize: 12,
    color: colors.primary,
  },
  installPrompt: {
    marginTop: 16,
  },
  sectionHeader: {
    marginTop: 28,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 18,
    color: colors.textPrimary,
  },
  seeAll: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
    color: colors.primary,
  },
  emptyState: {
    marginTop: 40,
    alignItems: 'center',
    gap: 16,
  },
  emptyText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    color: colors.textMuted,
    textAlign: 'center',
  },
  addFriendsButton: {
    paddingHorizontal: 20,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addFriendsButtonText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 14,
    color: colors.textPrimary,
  },
});
