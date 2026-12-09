import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import Svg, { Path } from 'react-native-svg';

import { colors } from '../../constants/colors';
import { RANKS } from '../../constants/ranks';
import { SHIELD_PATH, ShieldIcon, StarIcon } from '../../components/icons';
import { InstallPrompt } from '../../components/InstallPrompt';

const legendRank = RANKS[RANKS.length - 1];

function LegendBadge() {
  return (
    <View style={styles.badgeWrapper}>
      <View style={[styles.glow, styles.glowOuter]} />
      <View style={[styles.glow, styles.glowInner]} />
      <Svg width={200} height={200} viewBox="0 0 24 24">
        <Path d={SHIELD_PATH} fill={legendRank.color} />
        <Path d={SHIELD_PATH} fill={colors.navy} transform="translate(12 12) scale(0.82) translate(-12 -12)" />
      </Svg>
      <View style={styles.badgeContent} pointerEvents="none">
        <Text style={styles.badgeLabel}>RANK</Text>
        <View style={styles.badgeDivider} />
        <Text style={styles.badgeLetter}>L</Text>
        <View style={styles.badgeStars}>
          {Array.from({ length: 5 }).map((_, index) => (
            <StarIcon key={index} size={12} color={legendRank.color} />
          ))}
        </View>
      </View>
    </View>
  );
}

export default function WelcomeScreen() {
  const router = useRouter();

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.top}>
        <ShieldIcon size={72} />
        <Text style={styles.title}>RankUp</Text>
        <Text style={styles.subtitle}>Track grades. Compete with friends. Rise the ranks.</Text>
      </View>

      <View style={styles.middle}>
        <LegendBadge />
      </View>

      <InstallPrompt style={styles.installPrompt} />

      <View style={styles.buttons}>
        <Pressable style={styles.primaryButton} onPress={() => router.push('/(auth)/signup')}>
          <Text style={styles.primaryButtonText}>Get Started</Text>
        </Pressable>
        <Pressable style={styles.secondaryButton} onPress={() => router.push('/(auth)/login')}>
          <Text style={styles.secondaryButtonText}>Log In</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    paddingHorizontal: 16,
  },
  top: {
    alignItems: 'center',
    marginTop: 24,
  },
  title: {
    marginTop: 16,
    fontFamily: 'Inter_800ExtraBold',
    fontSize: 32,
    color: colors.textPrimary,
  },
  subtitle: {
    marginTop: 12,
    fontFamily: 'Inter_400Regular',
    fontSize: 15,
    lineHeight: 22,
    color: colors.textMuted,
    textAlign: 'center',
    maxWidth: 300,
  },
  middle: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeWrapper: {
    width: 200,
    height: 200,
    alignItems: 'center',
    justifyContent: 'center',
  },
  glow: {
    position: 'absolute',
    borderRadius: 999,
    backgroundColor: '#FFD700',
  },
  glowOuter: {
    width: 260,
    height: 260,
    opacity: 0.12,
  },
  glowInner: {
    width: 220,
    height: 220,
    opacity: 0.18,
  },
  badgeContent: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeLabel: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11,
    letterSpacing: 3,
    color: '#FFD700',
  },
  badgeDivider: {
    width: 40,
    height: 1,
    backgroundColor: 'rgba(255, 215, 0, 0.5)',
    marginTop: 6,
    marginBottom: 4,
  },
  badgeLetter: {
    fontFamily: 'Inter_800ExtraBold',
    fontSize: 56,
    color: '#FFD700',
    lineHeight: 64,
  },
  badgeStars: {
    flexDirection: 'row',
    gap: 4,
    marginTop: 4,
  },
  installPrompt: {
    marginBottom: 16,
  },
  buttons: {
    marginBottom: 8,
    gap: 12,
  },
  primaryButton: {
    height: 56,
    borderRadius: 14,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 16,
    color: colors.textPrimary,
  },
  secondaryButton: {
    height: 56,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: colors.primary,
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 16,
    color: colors.primary,
  },
});
