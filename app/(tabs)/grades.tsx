import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';

import { colors } from '../../constants/colors';
import { RefreshControl } from '../../components/RefreshControl';
import { supabase } from '../../lib/supabase';
import { average, tierColorForAverage, weeklyTrend } from '../../lib/gradeStats';
import { formatLastUpdated } from '../../lib/time';
import { useAddGradeSheet } from '../../lib/addGradeSheetContext';
import { TrendBadge } from '../../components/TrendBadge';
import { Skeleton, SkeletonRows } from '../../components/Skeleton';
import { ChevronRightIcon, PlusIcon } from '../../components/icons';

interface SubjectSummary {
  id: string;
  name: string;
  gradeCount: number;
  average: number;
  trend: number | null;
}

export default function GradesScreen() {
  const router = useRouter();
  const { open, refreshKey } = useAddGradeSheet();

  const [subjects, setSubjects] = useState<SubjectSummary[]>([]);
  const [overallAverage, setOverallAverage] = useState(0);
  const [overallTrend, setOverallTrend] = useState<number | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadAll = useCallback(async () => {
    const { data: userData } = await supabase.auth.getUser();
    const user = userData.user;

    if (!user) {
      return;
    }

    const { data: subjectsData } = await supabase.from('subjects').select('id, name').eq('user_id', user.id);
    const subjectRows = subjectsData ?? [];

    const { data: gradesData } = await supabase
      .from('grades')
      .select('subject_id, grade, created_at')
      .eq('user_id', user.id);

    const gradeRows = gradesData ?? [];

    const summaries: SubjectSummary[] = subjectRows.map((subject) => {
      const subjectGrades = gradeRows.filter((grade) => grade.subject_id === subject.id);

      return {
        id: subject.id,
        name: subject.name,
        gradeCount: subjectGrades.length,
        average: average(subjectGrades),
        trend: weeklyTrend(subjectGrades.map((grade) => ({ grade: grade.grade, createdAt: grade.created_at }))),
      };
    });

    setSubjects(summaries);
    setOverallAverage(average(gradeRows));
    setOverallTrend(weeklyTrend(gradeRows.map((grade) => ({ grade: grade.grade, createdAt: grade.created_at }))));

    const mostRecent = gradeRows.reduce<string | null>((latest, grade) => {
      if (!latest || grade.created_at > latest) {
        return grade.created_at;
      }
      return latest;
    }, null);

    setLastUpdatedAt(mostRecent);
  }, []);

  useEffect(() => {
    setLoading(true);
    loadAll().finally(() => setLoading(false));
  }, [loadAll, refreshKey]);

  async function handleRefresh() {
    setRefreshing(true);
    await loadAll();
    setRefreshing(false);
  }

  const isEmpty = !loading && subjects.length === 0;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>My Grades</Text>
        <Pressable style={styles.addButton} onPress={open}>
          <PlusIcon size={20} color={colors.textPrimary} />
        </Pressable>
      </View>

      {loading && subjects.length === 0 ? (
        <View style={styles.listContent}>
          <Skeleton height={170} style={styles.averageCard} />
          <View style={styles.sectionHeader} />
          <SkeletonRows count={4} height={76} />
        </View>
      ) : isEmpty ? (
        <View style={styles.emptyState}>
          <Text style={styles.emptyTitle}>No grades yet</Text>
          <Text style={styles.emptySubtitle}>Tap + to add your first grade</Text>
          <Pressable style={styles.emptyButton} onPress={open}>
            <PlusIcon size={20} color={colors.textPrimary} />
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={subjects}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.primary} />
          }
          renderItem={({ item }) => (
            <Pressable style={styles.subjectCard} onPress={() => router.push(`/subject/${item.id}`)}>
              <View style={[styles.accentBar, { backgroundColor: tierColorForAverage(item.average) }]} />
              <View style={styles.subjectContent}>
                <View style={styles.subjectInfo}>
                  <Text style={styles.subjectName}>{item.name}</Text>
                  <Text style={styles.subjectMeta}>{item.gradeCount} grades</Text>
                </View>
                <View style={styles.subjectStats}>
                  <Text style={styles.subjectAverage}>{item.average.toFixed(1)}</Text>
                  <TrendBadge trend={item.trend} />
                </View>
                <ChevronRightIcon size={20} />
              </View>
            </Pressable>
          )}
          ListHeaderComponent={
            <View>
              <View style={styles.averageCard}>
                <View style={styles.averageTopRow}>
                  <View>
                    <Text style={styles.averageNumber}>{overallAverage.toFixed(1)}</Text>
                    <Text style={styles.averageLabel}>Overall Average</Text>
                  </View>
                  <View style={styles.averageTrendCol}>
                    <TrendBadge trend={overallTrend} size="large" />
                    <Text style={styles.thisWeekText}>this week</Text>
                  </View>
                </View>

                <View style={styles.segmentBar}>
                  {subjects.map((subject) => (
                    <View
                      key={subject.id}
                      style={[styles.segment, { backgroundColor: tierColorForAverage(subject.average) }]}
                    />
                  ))}
                </View>

                <View style={styles.averageFooterRow}>
                  <Text style={styles.footerText}>{subjects.length} subjects tracked</Text>
                  <Text style={styles.footerText}>
                    {lastUpdatedAt ? `Last updated ${formatLastUpdated(lastUpdatedAt)}` : 'No grades yet'}
                  </Text>
                </View>
              </View>

              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Subjects</Text>
                <Text style={styles.sectionCount}>{subjects.length} total</Text>
              </View>
            </View>
          }
        />
      )}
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
  addButton: {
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
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  separator: {
    height: 10,
  },
  averageCard: {
    marginTop: 20,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 20,
  },
  averageTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  averageNumber: {
    fontFamily: 'Inter_800ExtraBold',
    fontSize: 48,
    color: colors.textPrimary,
  },
  averageLabel: {
    marginTop: 4,
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    color: colors.textMuted,
  },
  averageTrendCol: {
    alignItems: 'flex-end',
  },
  thisWeekText: {
    marginTop: 4,
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: colors.textMuted,
  },
  segmentBar: {
    marginTop: 20,
    flexDirection: 'row',
    gap: 4,
    height: 6,
  },
  segment: {
    flex: 1,
    borderRadius: 3,
  },
  averageFooterRow: {
    marginTop: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  footerText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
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
  sectionCount: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    color: colors.textMuted,
  },
  subjectCard: {
    flexDirection: 'row',
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
    overflow: 'hidden',
  },
  accentBar: {
    width: 3,
    alignSelf: 'stretch',
  },
  subjectContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 16,
  },
  subjectInfo: {
    flex: 1,
  },
  subjectName: {
    fontFamily: 'Inter_700Bold',
    fontSize: 15,
    color: colors.textPrimary,
  },
  subjectMeta: {
    marginTop: 4,
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: colors.textMuted,
  },
  subjectStats: {
    alignItems: 'flex-end',
  },
  subjectAverage: {
    fontFamily: 'Inter_800ExtraBold',
    fontSize: 24,
    color: colors.textPrimary,
  },
  emptyState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingBottom: 80,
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
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
