import { useCallback, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';

import { colors } from '../../constants/colors';
import { RefreshControl } from '../../components/RefreshControl';
import { GRADE_COLORS, getNextRank, getProgressToNextRank, getRankForPoints } from '../../constants/ranks';
import { supabase } from '../../lib/supabase';
import { average } from '../../lib/gradeStats';
import { getAvatarColor, getInitials } from '../../lib/avatar';
import { formatShortDate } from '../../lib/time';
import { RankBadge } from '../../components/RankBadge';
import { SettingsSheet } from '../../components/SettingsSheet';
import { Skeleton, SkeletonRows } from '../../components/Skeleton';
import { SettingsIcon } from '../../components/icons';
import { Grade } from '../../types';

interface OwnProfile {
  username: string;
  avatarUrl: string | null;
  totalPoints: number;
  isPublic: boolean;
  notificationsEnabled: boolean;
}

interface Stats {
  gradeCount: number;
  average: number;
  friendCount: number;
}

interface RecentGrade {
  id: string;
  grade: Grade;
  createdAt: string;
  subjectName: string;
}

interface RecentGradeRow {
  id: string;
  grade: Grade;
  created_at: string;
  subjects: { name: string } | null;
}

export default function ProfileScreen() {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [profile, setProfile] = useState<OwnProfile | null>(null);
  const [stats, setStats] = useState<Stats>({ gradeCount: 0, average: 0, friendCount: 0 });
  const [recentGrades, setRecentGrades] = useState<RecentGrade[]>([]);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const loadAll = useCallback(async () => {
    const { data: userData } = await supabase.auth.getUser();
    const user = userData.user;

    if (!user) {
      return;
    }

    setUserId(user.id);
    setUserEmail(user.email ?? null);

    const { data: profileData } = await supabase
      .from('profiles')
      .select('username, avatar_url, total_points, is_public, notifications_enabled')
      .eq('id', user.id)
      .maybeSingle();

    if (profileData) {
      setProfile({
        username: profileData.username || '',
        avatarUrl: profileData.avatar_url,
        totalPoints: profileData.total_points ?? 0,
        isPublic: profileData.is_public,
        notificationsEnabled: profileData.notifications_enabled ?? true,
      });
    }

    const { count: gradeCount } = await supabase
      .from('grades')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id);

    const { data: gradeValues } = await supabase.from('grades').select('grade').eq('user_id', user.id);

    const { count: friendCount } = await supabase
      .from('friends')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'accepted')
      .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`);

    setStats({
      gradeCount: gradeCount ?? 0,
      average: average(gradeValues ?? []),
      friendCount: friendCount ?? 0,
    });

    const { data: recentData } = await supabase
      .from('grades')
      .select('id, grade, created_at, subjects(name)')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(3);

    setRecentGrades(
      ((recentData as unknown as RecentGradeRow[] | null) ?? []).map((row) => ({
        id: row.id,
        grade: row.grade,
        createdAt: row.created_at,
        subjectName: row.subjects?.name ?? 'Unknown',
      })),
    );
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadAll();
    }, [loadAll]),
  );

  async function handleRefresh() {
    setRefreshing(true);
    await loadAll();
    setRefreshing(false);
  }

  const username = profile?.username || '';
  const totalPoints = profile?.totalPoints ?? 0;
  const currentRank = getRankForPoints(totalPoints);
  const nextRank = getNextRank(totalPoints);
  const progressPercent = getProgressToNextRank(totalPoints);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Profile</Text>
        <Pressable style={styles.settingsButton} onPress={() => setSettingsVisible(true)} hitSlop={8}>
          <SettingsIcon size={22} />
        </Pressable>
      </View>

      {!profile ? (
        <View style={[styles.scrollContent, { gap: 16 }]}>
          <Skeleton height={200} />
          <SkeletonRows count={3} height={72} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.primary} />
          }
        >
          <View style={styles.profileCard}>
            <View style={styles.avatarWrapper}>
              <View style={[styles.avatarCircle, { backgroundColor: getAvatarColor(username || 'You') }]}>
                {profile?.avatarUrl ? (
                  <Image source={{ uri: profile.avatarUrl }} style={StyleSheet.absoluteFill} />
                ) : (
                  <Text style={styles.avatarInitials}>{getInitials(username || 'You')}</Text>
                )}
              </View>
              <View style={styles.avatarBadge}>
                <RankBadge rankName={currentRank.name} size={28} />
              </View>
            </View>

            <Text style={styles.username}>{username}</Text>

            <View style={styles.rankRow}>
              <RankBadge rankName={currentRank.name} size={16} />
              <Text style={styles.rankNameText}>{currentRank.name}</Text>
              <Text style={styles.dotText}>·</Text>
              <Text style={styles.ptsText}>{totalPoints} pts</Text>
            </View>

            <View style={styles.cardDivider} />

            <View style={styles.statsRow}>
              <View style={styles.statCol}>
                <Text style={styles.statNumber}>{stats.gradeCount}</Text>
                <Text style={styles.statLabel}>GRADES</Text>
              </View>
              <View style={styles.statDividerV} />
              <View style={styles.statCol}>
                <Text style={styles.statNumber}>{stats.average.toFixed(1)}</Text>
                <Text style={styles.statLabel}>AVERAGE</Text>
              </View>
              <View style={styles.statDividerV} />
              <View style={styles.statCol}>
                <Text style={styles.statNumber}>{stats.friendCount}</Text>
                <Text style={styles.statLabel}>FRIENDS</Text>
              </View>
            </View>
          </View>

          <View style={styles.progressCard}>
            <View style={styles.progressTopRow}>
              <View style={styles.progressLeft}>
                <RankBadge rankName={currentRank.name} size={40} />
                <View>
                  <Text style={styles.progressRankName}>{currentRank.name}</Text>
                  <Text style={styles.progressPts}>{totalPoints} pts</Text>
                </View>
              </View>

              <View style={styles.progressRight}>
                <Text style={styles.progressToNext}>
                  {nextRank ? `${nextRank.pointsRequired - totalPoints} pts to next rank` : 'Max rank'}
                </Text>
                {nextRank ? <Text style={styles.progressNextName}>{nextRank.name}</Text> : null}
              </View>
            </View>

            <View style={styles.progressTrack}>
              <View style={[styles.progressFill, { width: `${progressPercent}%` }]} />
            </View>

            <View style={styles.progressFooterRow}>
              <Text style={styles.progressFooterText}>
                {totalPoints} / {nextRank ? nextRank.pointsRequired : currentRank.pointsRequired} pts
              </Text>
              <Text style={styles.progressFooterText}>{Math.round(progressPercent)}%</Text>
            </View>
          </View>

          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Recent Grades</Text>
            <Pressable onPress={() => router.push('/(tabs)/grades')}>
              <Text style={styles.seeAll}>See all</Text>
            </Pressable>
          </View>

          {recentGrades.map((item) => (
            <View key={item.id} style={styles.gradeCard}>
              <View>
                <Text style={styles.gradeSubject}>{item.subjectName}</Text>
                <Text style={styles.gradeDate}>{formatShortDate(item.createdAt)}</Text>
              </View>
              <View style={[styles.gradeCircle, { borderColor: GRADE_COLORS[item.grade] }]}>
                <Text style={[styles.gradeNumber, { color: GRADE_COLORS[item.grade] }]}>{item.grade}</Text>
              </View>
            </View>
          ))}
        </ScrollView>
      )}

      <SettingsSheet
        visible={settingsVisible}
        onClose={() => setSettingsVisible(false)}
        userId={userId}
        userEmail={userEmail}
        isPublic={profile?.isPublic ?? true}
        notificationsEnabled={profile?.notificationsEnabled ?? true}
      />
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
  settingsButton: {
    position: 'absolute',
    right: 20,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  profileCard: {
    marginTop: 20,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
  },
  avatarWrapper: {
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
  avatarBadge: {
    position: 'absolute',
    bottom: -4,
    right: -4,
  },
  username: {
    marginTop: 12,
    fontFamily: 'Inter_700Bold',
    fontSize: 18,
    color: colors.textPrimary,
  },
  rankRow: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rankNameText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
    color: colors.primary,
  },
  dotText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    color: colors.textMuted,
  },
  ptsText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    color: colors.textMuted,
  },
  cardDivider: {
    marginTop: 16,
    marginBottom: 16,
    width: '100%',
    height: 1,
    backgroundColor: colors.border,
  },
  statsRow: {
    flexDirection: 'row',
    width: '100%',
  },
  statCol: {
    flex: 1,
    alignItems: 'center',
  },
  statDividerV: {
    width: 1,
    backgroundColor: colors.border,
  },
  statNumber: {
    fontFamily: 'Inter_700Bold',
    fontSize: 20,
    color: colors.textPrimary,
  },
  statLabel: {
    marginTop: 4,
    fontFamily: 'Inter_600SemiBold',
    fontSize: 10,
    letterSpacing: 0.5,
    color: colors.textMuted,
  },
  progressCard: {
    marginTop: 16,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 16,
  },
  progressTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  progressLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  progressRankName: {
    fontFamily: 'Inter_700Bold',
    fontSize: 14,
    color: colors.textPrimary,
  },
  progressPts: {
    marginTop: 2,
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: colors.textMuted,
  },
  progressRight: {
    alignItems: 'flex-end',
  },
  progressToNext: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: colors.textMuted,
  },
  progressNextName: {
    marginTop: 4,
    fontFamily: 'Inter_700Bold',
    fontSize: 12,
    color: colors.primary,
  },
  progressTrack: {
    marginTop: 16,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.border,
    overflow: 'hidden',
  },
  progressFill: {
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primary,
  },
  progressFooterRow: {
    marginTop: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  progressFooterText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
    color: colors.textMuted,
  },
  sectionHeader: {
    marginTop: 24,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 16,
    color: colors.textPrimary,
  },
  seeAll: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
    color: colors.primary,
  },
  gradeCard: {
    marginBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 16,
  },
  gradeSubject: {
    fontFamily: 'Inter_700Bold',
    fontSize: 15,
    color: colors.textPrimary,
  },
  gradeDate: {
    marginTop: 4,
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: colors.textMuted,
  },
  gradeCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gradeNumber: {
    fontFamily: 'Inter_700Bold',
    fontSize: 18,
  },
});
