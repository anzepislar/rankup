import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { colors } from '../../constants/colors';
import { RefreshControl } from '../../components/RefreshControl';
import { GRADE_COLORS } from '../../constants/ranks';
import { supabase } from '../../lib/supabase';
import { average, tierColorForAverage, weeklyTrend } from '../../lib/gradeStats';
import { formatShortDate } from '../../lib/time';
import { useAddGradeSheet } from '../../lib/addGradeSheetContext';
import { TrendBadge } from '../../components/TrendBadge';
import { Skeleton, SkeletonRows } from '../../components/Skeleton';
import { AddGradeSheet } from '../../components/AddGradeSheet';
import { ChevronLeftIcon } from '../../components/icons';
import { Grade } from '../../types';

interface GradeRow {
  id: string;
  grade: Grade;
  note: string | null;
  createdAt: string;
}

export default function SubjectDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { refreshKey, notifySaved } = useAddGradeSheet();
  const [editing, setEditing] = useState<GradeRow | null>(null);
  const [editOpen, setEditOpen] = useState(false);

  const [subjectName, setSubjectName] = useState('');
  const [grades, setGrades] = useState<GradeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadAll = useCallback(async () => {
    if (!id) {
      return;
    }

    const { data: subjectData } = await supabase.from('subjects').select('name').eq('id', id).maybeSingle();

    if (subjectData) {
      setSubjectName(subjectData.name);
    }

    const { data: gradesData } = await supabase
      .from('grades')
      .select('id, grade, note, created_at')
      .eq('subject_id', id)
      .order('created_at', { ascending: false });

    setGrades(
      (gradesData ?? []).map((row) => ({
        id: row.id,
        grade: row.grade,
        note: row.note,
        createdAt: row.created_at,
      })),
    );
  }, [id]);

  useEffect(() => {
    setLoading(true);
    loadAll().finally(() => setLoading(false));
  }, [loadAll, refreshKey]);

  async function handleRefresh() {
    setRefreshing(true);
    await loadAll();
    setRefreshing(false);
  }

  const subjectAverage = average(grades);
  const trend = weeklyTrend(grades.map((grade) => ({ grade: grade.grade, createdAt: grade.createdAt })));

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable style={styles.backButton} onPress={() => router.back()} hitSlop={12}>
          <ChevronLeftIcon size={24} />
        </Pressable>
        <Text style={styles.headerTitle}>{subjectName}</Text>
      </View>

      <FlatList
        data={grades}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.primary} />}
        renderItem={({ item }) => (
          <Pressable
            style={styles.gradeRow}
            onPress={() => {
              setEditing(item);
              setEditOpen(true);
            }}
          >
            <Text style={styles.dateText}>{formatShortDate(item.createdAt)}</Text>
            <Text style={[styles.gradeNumber, { color: GRADE_COLORS[item.grade] }]}>{item.grade}</Text>
            {item.note ? (
              <Text style={styles.noteText} numberOfLines={1}>
                {item.note}
              </Text>
            ) : (
              <View style={styles.noteSpacer} />
            )}
          </Pressable>
        )}
        ListHeaderComponent={
          loading && grades.length === 0 ? (
            <Skeleton height={150} style={styles.averageCard} />
          ) : (
            <View style={styles.averageCard}>
              <View style={styles.averageTopRow}>
                <View>
                  <Text style={styles.averageNumber}>{subjectAverage.toFixed(1)}</Text>
                  <Text style={styles.averageLabel}>Subject Average</Text>
                </View>
                <View style={styles.averageTrendCol}>
                  <TrendBadge trend={trend} size="large" />
                  <Text style={styles.thisWeekText}>this week</Text>
                </View>
              </View>

              <View style={styles.segmentBar}>
                <View style={[styles.segment, { backgroundColor: tierColorForAverage(subjectAverage) }]} />
              </View>

              <Text style={styles.footerText}>{grades.length} grades</Text>
            </View>
          )
        }
        ListEmptyComponent={
          loading ? (
            <SkeletonRows count={5} height={44} />
          ) : (
            <View style={styles.emptyState}>
              <Text style={styles.emptyText}>No grades logged for this subject yet</Text>
            </View>
          )
        }
      />

      <AddGradeSheet
        visible={editOpen}
        onClose={() => setEditOpen(false)}
        edit={editing ? { id: editing.id, subject: subjectName, grade: editing.grade, note: editing.note } : undefined}
        onChanged={(deleted) => {
          // Deleting the last grade also deletes the subject.
          if (deleted && grades.length === 1) {
            router.back();
          }
          notifySaved();
        }}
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
  backButton: {
    position: 'absolute',
    left: 20,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  headerTitle: {
    fontFamily: 'Inter_700Bold',
    fontSize: 18,
    color: colors.textPrimary,
  },
  listContent: {
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  separator: {
    height: 1,
    backgroundColor: colors.border,
  },
  averageCard: {
    marginTop: 20,
    marginBottom: 20,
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
    height: 6,
  },
  segment: {
    flex: 1,
    borderRadius: 3,
  },
  footerText: {
    marginTop: 10,
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: colors.textMuted,
  },
  gradeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    gap: 12,
  },
  dateText: {
    width: 64,
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    color: colors.textMuted,
  },
  gradeNumber: {
    fontFamily: 'Inter_800ExtraBold',
    fontSize: 22,
  },
  noteText: {
    flex: 1,
    textAlign: 'right',
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    color: colors.textMuted,
  },
  noteSpacer: {
    flex: 1,
  },
  emptyState: {
    marginTop: 40,
    alignItems: 'center',
  },
  emptyText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    color: colors.textMuted,
    textAlign: 'center',
  },
});
