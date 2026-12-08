import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  Easing,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import ViewShot, { type ViewShotRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import * as MediaLibrary from 'expo-media-library/legacy';

import { colors } from '../constants/colors';
import { getRankEmoji } from '../constants/ranks';
import { formatShortDate } from '../lib/time';
import { RankBadge } from './RankBadge';
import { CloseIcon, DownloadIcon, InstagramIcon, ShareIcon } from './icons';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');
const CARD_WIDTH = Math.min(SCREEN_WIDTH * 0.86, 360);
const PARTICLE_COUNT = 26;

export interface RankUpCelebrationProps {
  previousRank: string;
  newRank: string;
  rankColor: string;
  totalPoints: number;
  username: string;
  onClose: () => void;
}

function Particle({ color }: { color: string }) {
  const startX = useMemo(() => Math.random() * SCREEN_WIDTH, []);
  const size = useMemo(() => 4 + Math.random() * 4, []);
  const baseOpacity = useMemo(() => 0.3 + Math.random() * 0.5, []);
  const duration = useMemo(() => 4000 + Math.random() * 3000, []);
  const delay = useMemo(() => Math.random() * 4000, []);

  const translateY = useRef(new Animated.Value(SCREEN_HEIGHT + 20)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(translateY, { toValue: SCREEN_HEIGHT + 20, duration: 0, useNativeDriver: true }),
        Animated.timing(translateY, { toValue: -40, duration, easing: Easing.linear, useNativeDriver: true }),
      ])
    );

    const timeout = setTimeout(() => loop.start(), delay);

    return () => {
      clearTimeout(timeout);
      loop.stop();
    };
  }, []);

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.particle,
        {
          left: startX,
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
          opacity: baseOpacity,
          transform: [{ translateY }],
        },
      ]}
    />
  );
}

interface CelebrationOverlayProps {
  previousRank: string;
  newRank: string;
  rankColor: string;
  totalPoints: number;
  onShare: () => void;
  onContinue: () => void;
}

function CelebrationOverlay({
  previousRank,
  newRank,
  rankColor,
  totalPoints,
  onShare,
  onContinue,
}: CelebrationOverlayProps) {
  const backgroundOpacity = useRef(new Animated.Value(0)).current;
  const labelOpacity = useRef(new Animated.Value(0)).current;
  const labelTranslateY = useRef(new Animated.Value(-20)).current;
  const badgeScale = useRef(new Animated.Value(0)).current;
  const rankNameOpacity = useRef(new Animated.Value(0)).current;
  const emojiOpacity = useRef(new Animated.Value(0)).current;
  const transitionOpacity = useRef(new Animated.Value(0)).current;
  const statsOpacity = useRef(new Animated.Value(0)).current;
  const buttonsOpacity = useRef(new Animated.Value(0)).current;
  const buttonsTranslateY = useRef(new Animated.Value(40)).current;

  useEffect(() => {
    const sequenced = (delay: number, animation: Animated.CompositeAnimation) =>
      Animated.sequence([Animated.delay(delay), animation]);

    Animated.parallel([
      Animated.timing(backgroundOpacity, { toValue: 1, duration: 300, useNativeDriver: true }),
      sequenced(
        400,
        Animated.parallel([
          Animated.timing(labelOpacity, { toValue: 1, duration: 400, useNativeDriver: true }),
          Animated.timing(labelTranslateY, { toValue: 0, duration: 400, useNativeDriver: true }),
        ])
      ),
      sequenced(500, Animated.spring(badgeScale, { toValue: 1, damping: 9, stiffness: 120, useNativeDriver: true })),
      sequenced(900, Animated.timing(rankNameOpacity, { toValue: 1, duration: 400, useNativeDriver: true })),
      sequenced(1100, Animated.timing(emojiOpacity, { toValue: 1, duration: 400, useNativeDriver: true })),
      sequenced(1300, Animated.timing(transitionOpacity, { toValue: 1, duration: 400, useNativeDriver: true })),
      sequenced(1500, Animated.timing(statsOpacity, { toValue: 1, duration: 400, useNativeDriver: true })),
      sequenced(
        1700,
        Animated.parallel([
          Animated.timing(buttonsOpacity, { toValue: 1, duration: 400, useNativeDriver: true }),
          Animated.timing(buttonsTranslateY, { toValue: 0, duration: 400, useNativeDriver: true }),
        ])
      ),
    ]).start();
  }, []);

  const particles = useMemo(() => Array.from({ length: PARTICLE_COUNT }, (_, i) => i), []);

  return (
    <Modal visible transparent animationType="none" onRequestClose={onContinue}>
      <Animated.View style={[styles.celebrationRoot, { opacity: backgroundOpacity }]}>
        <View style={styles.celebrationGlowWrapper} pointerEvents="none">
          <View style={[styles.celebrationGlow, styles.celebrationGlowOuter, { backgroundColor: rankColor }]} />
          <View style={[styles.celebrationGlow, styles.celebrationGlowMid, { backgroundColor: rankColor }]} />
          <View style={[styles.celebrationGlow, styles.celebrationGlowInner, { backgroundColor: rankColor }]} />
        </View>

        {particles.map((i) => (
          <Particle key={i} color={rankColor} />
        ))}

        <SafeAreaView style={styles.celebrationContent} edges={['top', 'bottom']}>
          <View style={styles.celebrationCenter}>
            <Animated.Text
              style={[
                styles.rankedUpLabel,
                { opacity: labelOpacity, transform: [{ translateY: labelTranslateY }] },
              ]}
            >
              RANKED UP
            </Animated.Text>

            <View style={styles.badgeStack}>
              <View style={styles.badgeGlowWrapper} pointerEvents="none">
                <View style={[styles.badgeGlow, styles.badgeGlowOuter, { backgroundColor: rankColor }]} />
                <View style={[styles.badgeGlow, styles.badgeGlowInner, { backgroundColor: rankColor }]} />
              </View>
              <Animated.View
                style={[
                  { transform: [{ scale: badgeScale }] },
                  {
                    shadowColor: rankColor,
                    shadowOffset: { width: 0, height: 0 },
                    shadowOpacity: 1,
                    shadowRadius: 40,
                  },
                ]}
              >
                <RankBadge rankName={newRank} size={180} />
              </Animated.View>
            </View>

            <Animated.Text style={[styles.newRankName, { opacity: rankNameOpacity, color: rankColor }]}>
              {newRank}
            </Animated.Text>

            <Animated.Text style={[styles.rankEmoji, { opacity: emojiOpacity }]}>
              {getRankEmoji(newRank)}
            </Animated.Text>

            <Animated.View style={[styles.transitionRow, { opacity: transitionOpacity }]}>
              <Text style={styles.previousRankText}>{previousRank}</Text>
              <Text style={[styles.arrowText, { color: rankColor }]}> → </Text>
              <Text style={[styles.newRankSmallText, { color: rankColor }]}>{newRank}</Text>
            </Animated.View>

            <Animated.View style={{ opacity: statsOpacity }}>
              <Text style={styles.totalPointsText}>{totalPoints.toLocaleString()} pts</Text>
              <Text style={styles.milestoneText}>milestone reached</Text>
            </Animated.View>
          </View>

          <Animated.View
            style={[
              styles.celebrationButtons,
              { opacity: buttonsOpacity, transform: [{ translateY: buttonsTranslateY }] },
            ]}
          >
            <Pressable style={[styles.shareMomentButton, { backgroundColor: rankColor }]} onPress={onShare}>
              <Text style={styles.shareMomentButtonText}>Share this moment</Text>
            </Pressable>
            <Pressable style={styles.continueButton} onPress={onContinue}>
              <Text style={styles.continueButtonText}>Continue</Text>
            </Pressable>
          </Animated.View>
        </SafeAreaView>
      </Animated.View>
    </Modal>
  );
}

type RankUpShareData = Omit<RankUpCelebrationProps, 'onClose'>;

function RankUpCardVisual({ previousRank, newRank, rankColor, totalPoints, username }: RankUpShareData) {
  const today = useMemo(() => formatShortDate(new Date().toISOString()), []);

  return (
    <View style={[cardStyles.card, { width: CARD_WIDTH, borderColor: `${rankColor}40` }]}>
      <View style={cardStyles.topRow}>
        <Text style={[cardStyles.rankedUpLabel, { color: rankColor }]}>RANKED UP</Text>
        <Text style={cardStyles.topDateText}>{today}</Text>
      </View>

      <View style={cardStyles.hero}>
        <View style={cardStyles.badgeStack}>
          <View style={cardStyles.badgeGlowWrapper} pointerEvents="none">
            <View style={[cardStyles.badgeGlow, cardStyles.badgeGlowOuter, { backgroundColor: rankColor }]} />
            <View style={[cardStyles.badgeGlow, cardStyles.badgeGlowInner, { backgroundColor: rankColor }]} />
          </View>
          <View
            style={{
              shadowColor: rankColor,
              shadowOffset: { width: 0, height: 0 },
              shadowOpacity: 0.8,
              shadowRadius: 20,
            }}
          >
            <RankBadge rankName={newRank} size={100} />
          </View>
        </View>

        <View style={[cardStyles.heroDivider, { backgroundColor: `${rankColor}4d` }]} />

        <Text style={[cardStyles.newRankName, { color: rankColor }]}>{newRank}</Text>
        <Text style={cardStyles.rankEmoji}>{getRankEmoji(newRank)}</Text>
        <Text style={cardStyles.transitionText}>
          {previousRank} → {newRank}
        </Text>
      </View>

      <View style={[cardStyles.statsRow, { borderColor: 'rgba(255,255,255,0.06)' }]}>
        <View style={cardStyles.statCol}>
          <Text style={cardStyles.statValue}>{totalPoints.toLocaleString()}</Text>
          <Text style={cardStyles.statLabel}>TOTAL PTS</Text>
        </View>
        <View style={[cardStyles.statDivider, { backgroundColor: `${rankColor}26` }]} />
        <View style={cardStyles.statCol}>
          <View style={cardStyles.rankValueRow}>
            <Text style={[cardStyles.statValueSmall, { color: rankColor }]} numberOfLines={1}>
              {newRank}
            </Text>
            <RankBadge rankName={newRank} size={14} />
          </View>
          <Text style={cardStyles.statLabel}>NEW RANK</Text>
        </View>
        <View style={[cardStyles.statDivider, { backgroundColor: `${rankColor}26` }]} />
        <View style={cardStyles.statCol}>
          <Text style={[cardStyles.statValueSmall, { color: rankColor }]} numberOfLines={1}>
            ↑ Level Up
          </Text>
          <Text style={cardStyles.statLabel}>ACHIEVEMENT</Text>
        </View>
      </View>

      <View style={cardStyles.bottomBlock}>
        <Text style={cardStyles.username}>{username}</Text>
        <Text style={cardStyles.tagline}>Download RankUp to compete</Text>
      </View>
    </View>
  );
}

function RankUpShareModal({ previousRank, newRank, rankColor, totalPoints, username, onClose }: RankUpCelebrationProps) {
  const viewShotRef = useRef<ViewShotRef>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  function showToast(message: string) {
    setToast(message);
    setTimeout(() => setToast(null), 2200);
  }

  async function captureCard(): Promise<string | null> {
    try {
      const uri = await viewShotRef.current?.capture();
      return uri ?? null;
    } catch {
      return null;
    }
  }

  async function handleSaveToCameraRoll() {
    if (busy) {
      return;
    }

    setBusy(true);

    const uri = await captureCard();

    if (!uri) {
      setBusy(false);
      showToast('Something went wrong');
      return;
    }

    const permission = await MediaLibrary.requestPermissionsAsync();

    if (!permission.granted) {
      setBusy(false);
      showToast('Permission denied');
      return;
    }

    await MediaLibrary.saveToLibraryAsync(uri);
    setBusy(false);
    showToast('Saved to Camera Roll');
  }

  async function handleShare() {
    if (busy) {
      return;
    }

    setBusy(true);

    const uri = await captureCard();

    if (!uri) {
      setBusy(false);
      showToast('Something went wrong');
      return;
    }

    const available = await Sharing.isAvailableAsync();

    if (!available) {
      setBusy(false);
      showToast('Sharing is not available on this device');
      return;
    }

    await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png' });
    setBusy(false);
  }

  function handleInstagramShare() {
    showToast('Coming soon');
  }

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <SafeAreaView style={cardStyles.overlay} edges={['top', 'bottom']}>
        <ViewShot ref={viewShotRef} options={{ format: 'png', quality: 1 }} style={cardStyles.cardWrapper}>
          <RankUpCardVisual
            previousRank={previousRank}
            newRank={newRank}
            rankColor={rankColor}
            totalPoints={totalPoints}
            username={username}
          />
        </ViewShot>

        {toast ? (
          <View style={cardStyles.toast}>
            <Text style={cardStyles.toastText}>{toast}</Text>
          </View>
        ) : null}

        <View style={cardStyles.actions}>
          <Pressable
            style={[cardStyles.actionButton, cardStyles.actionButtonPrimary]}
            onPress={handleShare}
            disabled={busy}
          >
            <ShareIcon size={20} color={colors.textPrimary} />
            <Text style={cardStyles.actionText}>Share</Text>
          </Pressable>

          <Pressable style={cardStyles.actionButton} onPress={handleSaveToCameraRoll} disabled={busy}>
            <DownloadIcon size={20} color={colors.textPrimary} />
            <Text style={cardStyles.actionText}>Save to Camera Roll</Text>
          </Pressable>

          <Pressable style={cardStyles.actionButton} onPress={handleInstagramShare}>
            <InstagramIcon size={20} color="rgba(255,255,255,0.4)" />
            <Text style={[cardStyles.actionText, cardStyles.actionTextDisabled]}>Share to Instagram Story</Text>
          </Pressable>

          <Pressable style={cardStyles.cancelButton} onPress={onClose}>
            <Text style={cardStyles.cancelText}>Not Now</Text>
          </Pressable>
        </View>

        {busy ? (
          <View style={cardStyles.busyOverlay}>
            <ActivityIndicator color={colors.textPrimary} />
          </View>
        ) : null}
      </SafeAreaView>
    </Modal>
  );
}

export function RankUpCelebration({
  previousRank,
  newRank,
  rankColor,
  totalPoints,
  username,
  onClose,
}: RankUpCelebrationProps) {
  const [showShareCard, setShowShareCard] = useState(false);

  if (showShareCard) {
    return (
      <RankUpShareModal
        previousRank={previousRank}
        newRank={newRank}
        rankColor={rankColor}
        totalPoints={totalPoints}
        username={username}
        onClose={onClose}
      />
    );
  }

  return (
    <CelebrationOverlay
      previousRank={previousRank}
      newRank={newRank}
      rankColor={rankColor}
      totalPoints={totalPoints}
      onShare={() => setShowShareCard(true)}
      onContinue={onClose}
    />
  );
}

const styles = StyleSheet.create({
  particle: {
    position: 'absolute',
  },
  celebrationRoot: {
    flex: 1,
    backgroundColor: '#000000',
  },
  celebrationGlowWrapper: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  celebrationGlow: {
    position: 'absolute',
    borderRadius: 999,
  },
  celebrationGlowOuter: {
    width: SCREEN_WIDTH * 1.8,
    height: SCREEN_WIDTH * 1.8,
    opacity: 0.03,
  },
  celebrationGlowMid: {
    width: SCREEN_WIDTH * 1.1,
    height: SCREEN_WIDTH * 1.1,
    opacity: 0.08,
  },
  celebrationGlowInner: {
    width: SCREEN_WIDTH * 0.6,
    height: SCREEN_WIDTH * 0.6,
    opacity: 0.15,
  },
  celebrationContent: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 24,
  },
  celebrationCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankedUpLabel: {
    fontFamily: 'Inter_800ExtraBold',
    fontSize: 13,
    letterSpacing: 6,
    color: 'rgba(255,255,255,0.6)',
  },
  badgeStack: {
    marginTop: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeGlowWrapper: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeGlow: {
    position: 'absolute',
    borderRadius: 999,
  },
  badgeGlowOuter: {
    width: 280,
    height: 280,
    opacity: 0.25,
  },
  badgeGlowInner: {
    width: 200,
    height: 200,
    opacity: 0.35,
  },
  newRankName: {
    marginTop: 20,
    fontFamily: 'Inter_800ExtraBold',
    fontSize: 52,
  },
  rankEmoji: {
    marginTop: 4,
    fontSize: 36,
  },
  transitionRow: {
    marginTop: 20,
    flexDirection: 'row',
    alignItems: 'center',
  },
  previousRankText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    color: 'rgba(255,255,255,0.4)',
  },
  arrowText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 14,
  },
  newRankSmallText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 14,
  },
  totalPointsText: {
    marginTop: 24,
    fontFamily: 'Inter_700Bold',
    fontSize: 20,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  milestoneText: {
    marginTop: 4,
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: 'rgba(255,255,255,0.4)',
    textAlign: 'center',
  },
  celebrationButtons: {
    marginBottom: 8,
    gap: 12,
  },
  shareMomentButton: {
    height: 56,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareMomentButtonText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 16,
    color: colors.textPrimary,
  },
  continueButton: {
    height: 52,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  continueButtonText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 15,
    color: colors.textPrimary,
  },
});

const cardStyles = StyleSheet.create({
  cardWrapper: {
    marginTop: 56,
  },
  card: {
    backgroundColor: '#0d1117',
    borderRadius: 20,
    borderWidth: 1,
    overflow: 'hidden',
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 20,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rankedUpLabel: {
    fontFamily: 'Inter_800ExtraBold',
    fontSize: 11,
    letterSpacing: 5,
  },
  topDateText: {
    fontFamily: 'Inter_400Regular',
    fontSize: 12,
    color: 'rgba(255,255,255,0.3)',
  },
  hero: {
    marginTop: 24,
    alignItems: 'center',
  },
  badgeStack: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeGlowWrapper: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeGlow: {
    position: 'absolute',
    borderRadius: 999,
  },
  badgeGlowOuter: {
    width: 200,
    height: 200,
    opacity: 0.08,
  },
  badgeGlowInner: {
    width: 130,
    height: 130,
    opacity: 0.25,
  },
  heroDivider: {
    marginTop: 8,
    width: 60,
    height: 1,
  },
  newRankName: {
    marginTop: 14,
    fontFamily: 'Inter_800ExtraBold',
    fontSize: 36,
  },
  rankEmoji: {
    marginTop: 4,
    fontSize: 28,
  },
  transitionText: {
    marginTop: 6,
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    color: 'rgba(255,255,255,0.35)',
    textAlign: 'center',
  },
  statsRow: {
    marginTop: 28,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    borderTopWidth: 1,
    borderBottomWidth: 1,
  },
  statCol: {
    flex: 1,
    alignItems: 'center',
  },
  statDivider: {
    width: 1,
    height: 30,
  },
  statValue: {
    fontFamily: 'Inter_700Bold',
    fontSize: 18,
    color: colors.textPrimary,
  },
  statValueSmall: {
    fontFamily: 'Inter_700Bold',
    fontSize: 15,
  },
  statLabel: {
    marginTop: 4,
    fontFamily: 'Inter_600SemiBold',
    fontSize: 11,
    letterSpacing: 1,
    color: 'rgba(255,255,255,0.4)',
  },
  rankValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  bottomBlock: {
    marginTop: 24,
    alignItems: 'center',
  },
  username: {
    fontFamily: 'Inter_700Bold',
    fontSize: 15,
    letterSpacing: 0.5,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  tagline: {
    marginTop: 6,
    fontFamily: 'Inter_400Regular',
    fontSize: 11,
    color: 'rgba(255,255,255,0.25)',
    textAlign: 'center',
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.9)',
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingBottom: 16,
  },
  closeButton: {
    position: 'absolute',
    top: 16,
    right: 20,
    zIndex: 10,
  },
  toast: {
    position: 'absolute',
    top: 24,
    alignSelf: 'center',
    backgroundColor: colors.card,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
  },
  toastText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
    color: colors.textPrimary,
  },
  actions: {
    marginTop: 20,
    width: '85%',
    gap: 12,
  },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    height: 52,
    borderRadius: 14,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  actionButtonPrimary: {
    backgroundColor: colors.primary,
    borderWidth: 0,
  },
  actionText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 15,
    color: colors.textPrimary,
  },
  actionTextDisabled: {
    color: 'rgba(255,255,255,0.4)',
  },
  cancelButton: {
    marginTop: 4,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 14,
    color: 'rgba(255,255,255,0.3)',
  },
  busyOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
