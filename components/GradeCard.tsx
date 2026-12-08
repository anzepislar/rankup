import { StyleSheet, Text, View } from 'react-native';

import { colors } from '../constants/colors';
import { Grade } from '../types';

interface GradeCardProps {
  subjectName: string;
  grade: Grade;
  points: number;
}

export function GradeCard({ subjectName, grade, points }: GradeCardProps) {
  return (
    <View style={styles.card}>
      <Text style={styles.subject}>{subjectName}</Text>
      <Text style={styles.grade}>{grade}</Text>
      <Text style={styles.points}>+{points} pts</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 12,
    padding: 16,
  },
  subject: {
    color: colors.textPrimary,
    fontSize: 16,
    fontWeight: '600',
  },
  grade: {
    color: colors.textPrimary,
    fontSize: 24,
    fontWeight: '700',
  },
  points: {
    color: colors.textMuted,
    fontSize: 13,
  },
});
