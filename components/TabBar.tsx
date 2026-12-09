import { ReactElement } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import type { BottomTabBarProps } from 'expo-router/js-tabs';

import { colors } from '../constants/colors';
import { useAddGradeSheet } from '../lib/addGradeSheetContext';
import { GradesIcon, HomeIcon, PlusIcon, RanksIcon, UserIcon } from './icons';

const ICONS: Record<string, (props: { color: string; size: number }) => ReactElement> = {
  home: ({ color, size }) => <HomeIcon size={size} color={color} />,
  grades: ({ color, size }) => <GradesIcon size={size} color={color} />,
  ranks: ({ color, size }) => <RanksIcon size={size} color={color} />,
  profile: ({ color, size }) => <UserIcon size={size} color={color} />,
};

const ICON_SIZE = 22;
const BASE_HEIGHT = 56;
const FAB_SIZE = 56;
const FAB_GAP = 20;

export function TabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const { open } = useAddGradeSheet();
  const height = BASE_HEIGHT + insets.bottom;

  return (
    <View style={[styles.container, { height }]}>
      <View style={styles.row}>
        {state.routes.map((route, index) => {
          const isFocused = state.index === index;
          const color = isFocused ? colors.primary : colors.textMuted;
          const label = descriptors[route.key].options.title ?? route.name;
          const renderIcon = ICONS[route.name];

          return (
            <Pressable
              key={route.key}
              style={styles.tabItem}
              onPress={() => {
                const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!isFocused && !event.defaultPrevented) {
                  navigateToTab(route.key);
                }
              }}
            >
              {renderIcon?.({ color, size: ICON_SIZE })}
              <Text style={[styles.label, { color }]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>

      <Pressable style={styles.fab} onPress={open} hitSlop={8}>
        <PlusIcon size={24} color={colors.textPrimary} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.navy,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    // Web: a drag starting on the bar would move the whole page (iOS Safari); taps still work.
    ...(Platform.OS === 'web' ? ({ touchAction: 'none' } as object) : null),
  },
  row: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  label: {
    fontSize: 10,
  },
  fab: {
    position: 'absolute',
    left: '50%',
    marginLeft: -FAB_SIZE / 2,
    top: -(FAB_SIZE + FAB_GAP),
    width: FAB_SIZE,
    height: FAB_SIZE,
    borderRadius: FAB_SIZE / 2,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 6,
  },
});
