import { Image, StyleSheet, Text, View } from 'react-native';

import { colors } from '../constants/colors';
import { getAvatarColor, getInitials } from '../lib/avatar';
import { RankListEntry } from '../types';
import { RankBadge } from './RankBadge';

interface RankPodiumProps {
  entries: RankListEntry[];
  formatValue: (value: number) => string;
}

const AVATAR_SIZES = [64, 52, 48];
const BORDER_COLORS = ['#FFD700', '#c0c0c0', '#cd7f32'];
const BLOCK_HEIGHTS = [90, 70, 60];
const NUMBER_COLORS = ['#FFD700', '#aaaaaa', '#cd7f32'];

function PodiumSlot({
  entry,
  place,
  formatValue,
}: {
  entry?: RankListEntry;
  place: 0 | 1 | 2;
  formatValue: (value: number) => string;
}) {
  if (!entry) {
    return <View style={styles.slot} />;
  }

  const avatarSize = AVATAR_SIZES[place];

  return (
    <View style={styles.slot}>
      <Text style={styles.crown}>{place === 0 ? '👑' : ' '}</Text>

      <View style={{ width: avatarSize, height: avatarSize }}>
        <View
          style={[
            styles.avatarWrapper,
            {
              width: avatarSize,
              height: avatarSize,
              borderRadius: avatarSize / 2,
              borderColor: BORDER_COLORS[place],
              backgroundColor: getAvatarColor(entry.username),
            },
          ]}
        >
          {entry.avatarUrl ? (
            <Image source={{ uri: entry.avatarUrl }} style={StyleSheet.absoluteFill} />
          ) : (
            <Text style={styles.avatarInitials}>{getInitials(entry.username)}</Text>
          )}
        </View>
        <View style={styles.badgeOverlay}>
          <RankBadge rankName={entry.rankName} size={20} />
        </View>
      </View>

      <Text style={styles.username} numberOfLines={1}>
        {entry.username}
      </Text>
      <Text style={styles.value}>{formatValue(entry.value)}</Text>

      <View
        style={[
          styles.block,
          {
            height: BLOCK_HEIGHTS[place],
            borderColor: BORDER_COLORS[place],
            borderWidth: place === 1 ? 0 : 1.5,
          },
        ]}
      >
        <Text style={[styles.blockNumber, { color: NUMBER_COLORS[place] }]}>{place + 1}</Text>
      </View>
    </View>
  );
}

export function RankPodium({ entries, formatValue }: RankPodiumProps) {
  return (
    <View style={styles.row}>
      <PodiumSlot entry={entries[1]} place={1} formatValue={formatValue} />
      <PodiumSlot entry={entries[0]} place={0} formatValue={formatValue} />
      <PodiumSlot entry={entries[2]} place={2} formatValue={formatValue} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 12,
  },
  slot: {
    flex: 1,
    alignItems: 'center',
  },
  crown: {
    fontSize: 20,
    marginBottom: 4,
  },
  avatarWrapper: {
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarInitials: {
    fontFamily: 'Inter_700Bold',
    fontSize: 18,
    color: colors.textPrimary,
  },
  badgeOverlay: {
    position: 'absolute',
    bottom: -4,
    right: -4,
  },
  username: {
    marginTop: 8,
    fontFamily: 'Inter_700Bold',
    fontSize: 13,
    color: colors.textPrimary,
  },
  value: {
    marginTop: 2,
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: colors.textMuted,
  },
  block: {
    marginTop: 10,
    width: '100%',
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  blockNumber: {
    fontFamily: 'Inter_800ExtraBold',
    fontSize: 20,
  },
});
