import { StyleSheet, Text, View } from 'react-native';

import { colors } from '../constants/colors';
import { ArrowDownIcon, ArrowUpIcon } from './icons';

interface TrendBadgeProps {
  trend: number | null;
  size?: 'small' | 'large';
}

export function TrendBadge({ trend, size = 'small' }: TrendBadgeProps) {
  const fontSize = size === 'large' ? 14 : 12;

  if (trend === null || Math.abs(trend) < 0.05) {
    return <Text style={[styles.stable, { fontSize }]}>stable</Text>;
  }

  const isUp = trend > 0;

  return (
    <View style={styles.row}>
      {isUp ? <ArrowUpIcon size={fontSize} /> : <ArrowDownIcon size={fontSize} />}
      <Text style={[styles.value, { fontSize, color: isUp ? colors.success : colors.error }]}>
        {isUp ? '+' : ''}
        {trend.toFixed(1)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  value: {
    fontFamily: 'Inter_700Bold',
  },
  stable: {
    fontFamily: 'Inter_400Regular',
    color: colors.textMuted,
  },
});
