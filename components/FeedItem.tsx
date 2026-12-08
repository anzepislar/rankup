import { Image, StyleSheet, Text, View } from 'react-native';

import { colors } from '../constants/colors';
import { GRADE_COLORS } from '../constants/ranks';
import { getAvatarColor, getInitials } from '../lib/avatar';
import { Grade } from '../types';

const GRADE_EMOJI: Record<Grade, string> = {
  5: '🔥',
  4: '⚡',
  3: '📚',
  2: '✏️',
  1: '😬',
};

interface FeedItemProps {
  username: string;
  avatarUrl?: string | null;
  subject: string;
  grade: Grade;
  timestamp: string;
}

export function FeedItem({ username, avatarUrl, subject, grade, timestamp }: FeedItemProps) {
  return (
    <View style={styles.container}>
      <View style={[styles.avatar, { backgroundColor: getAvatarColor(username) }]}>
        {avatarUrl ? (
          <Image source={{ uri: avatarUrl }} style={styles.avatarImage} />
        ) : (
          <Text style={styles.avatarInitials}>{getInitials(username)}</Text>
        )}
      </View>
      <View style={styles.textGroup}>
        <Text style={styles.username}>{username}</Text>
        <Text style={styles.activity}>
          got a {grade} in {subject} {GRADE_EMOJI[grade]}
        </Text>
        <Text style={styles.timestamp}>{timestamp}</Text>
      </View>
      <Text style={[styles.gradeNumber, { color: GRADE_COLORS[grade] }]}>{grade}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    gap: 12,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: {
    width: 44,
    height: 44,
  },
  avatarInitials: {
    fontFamily: 'Inter_700Bold',
    fontSize: 15,
    color: colors.textPrimary,
  },
  textGroup: {
    flex: 1,
  },
  username: {
    fontFamily: 'Inter_700Bold',
    fontSize: 15,
    color: colors.textPrimary,
  },
  activity: {
    marginTop: 2,
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    color: colors.textMuted,
  },
  timestamp: {
    marginTop: 6,
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
    color: colors.textMuted,
  },
  gradeNumber: {
    fontFamily: 'Inter_800ExtraBold',
    fontSize: 26,
  },
});
