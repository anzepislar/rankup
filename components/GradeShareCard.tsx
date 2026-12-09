import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Dimensions, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import ViewShot, { type ViewShotRef } from 'react-native-view-shot';

import { colors } from '../constants/colors';
import { GRADE_COLORS } from '../constants/ranks';
import { RankBadge } from './RankBadge';
import { CloseIcon, DownloadIcon, InstagramIcon, ShareIcon, ShieldIcon } from './icons';
import { Grade } from '../types';
import { saveImage, shareImage } from '../lib/shareImage';

const SCREEN_WIDTH = Dimensions.get('window').width;
const CARD_WIDTH = Math.min(SCREEN_WIDTH * 0.86, 360);

export interface GradeShareCardProps {
  grade: Grade;
  subject: string;
  pointsEarned: number;
  newAverage: number;
  username: string;
  rankName: string;
  date: string;
}

function GradeCardVisual({ grade, subject, pointsEarned, newAverage, username, rankName, date }: GradeShareCardProps) {
  const gradeColor = GRADE_COLORS[grade];

  return (
    <View style={[styles.card, { width: CARD_WIDTH, borderColor: `${gradeColor}40` }]}>
      <View style={styles.topRow}>
        <View style={styles.brandRow}>
          <ShieldIcon size={16} color="rgba(255,255,255,0.4)" arrowColor="rgba(255,255,255,0.4)" />
          <Text style={styles.brandText}>RankUp</Text>
        </View>
        <Text style={styles.topDateText}>{date}</Text>
      </View>

      <View style={styles.hero}>
        <View style={styles.gradeNumberWrapper}>
          <View style={styles.glowWrapper} pointerEvents="none">
            <View style={[styles.glow, { backgroundColor: gradeColor }]} />
          </View>
          <Text
            style={[
              styles.gradeNumber,
              { color: gradeColor, textShadowColor: `${gradeColor}cc` },
            ]}
          >
            {grade}
          </Text>
        </View>
        <View style={[styles.heroDivider, { backgroundColor: `${gradeColor}4d` }]} />
        <Text style={styles.subjectText}>{subject}</Text>
        <Text style={styles.heroDateText}>{date}</Text>
      </View>

      <View style={[styles.statsRow, { borderColor: 'rgba(255,255,255,0.06)' }]}>
        <View style={styles.statCol}>
          <Text style={[styles.statValue, { color: gradeColor }]}>+{pointsEarned} pts</Text>
          <Text style={styles.statLabel}>POINTS</Text>
        </View>
        <View style={[styles.statDivider, { backgroundColor: `${gradeColor}26` }]} />
        <View style={styles.statCol}>
          <Text style={styles.statValue}>{newAverage.toFixed(1)}</Text>
          <Text style={styles.statLabel}>AVERAGE</Text>
        </View>
        <View style={[styles.statDivider, { backgroundColor: `${gradeColor}26` }]} />
        <View style={styles.statCol}>
          <View style={styles.rankValueRow}>
            <Text style={styles.statValueSmall} numberOfLines={1}>
              {rankName}
            </Text>
            <RankBadge rankName={rankName} size={14} />
          </View>
          <Text style={styles.statLabel}>RANK</Text>
        </View>
      </View>

      <View style={styles.bottomBlock}>
        <Text style={styles.username}>{username}</Text>
        <Text style={styles.tagline}>Can you beat me? · Download RankUp</Text>
      </View>
    </View>
  );
}

interface GradeShareModalProps extends GradeShareCardProps {
  visible: boolean;
  onClose: () => void;
}

export function GradeShareModal({ visible, onClose, ...cardProps }: GradeShareModalProps) {
  const viewShotRef = useRef<ViewShotRef>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const capturedUri = useRef<string | null>(null);

  // Capture the card as soon as it's on screen. Browsers only allow navigator.share() right after a tap,
  // and rendering the card on web (html2canvas) after the tap took long enough to lose that permission.
  useEffect(() => {
    capturedUri.current = null;
    if (!visible) {
      return;
    }
    // ponytail: fixed delay for layout/fonts to settle; captureCard() still captures on demand if this hasn't run.
    const timer = setTimeout(() => {
      viewShotRef.current?.capture?.().then((uri) => (capturedUri.current = uri), () => {});
    }, 400);
    return () => clearTimeout(timer);
  }, [visible, cardProps.grade, cardProps.subject]);

  function showToast(message: string) {
    setToast(message);
    setTimeout(() => setToast(null), 2200);
  }

  async function captureCard(): Promise<string | null> {
    if (capturedUri.current) {
      return capturedUri.current;
    }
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

    const message = await saveImage(uri);
    setBusy(false);
    showToast(message);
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

    const message = await shareImage(uri);
    setBusy(false);

    if (message) {
      showToast(message);
    }
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <SafeAreaView style={styles.overlay} edges={['top', 'bottom']}>
        <ViewShot ref={viewShotRef} options={{ format: 'png', quality: 1 }} style={styles.cardWrapper}>
          <GradeCardVisual {...cardProps} />
        </ViewShot>

        {toast ? (
          <View style={styles.toast}>
            <Text style={styles.toastText}>{toast}</Text>
          </View>
        ) : null}

        <View style={styles.actions}>
          <Pressable style={[styles.actionButton, styles.actionButtonPrimary]} onPress={handleShare} disabled={busy}>
            <ShareIcon size={20} color={colors.textPrimary} />
            <Text style={styles.actionText}>Share</Text>
          </Pressable>

          <Pressable style={styles.actionButton} onPress={handleSaveToCameraRoll} disabled={busy}>
            <DownloadIcon size={20} color={colors.textPrimary} />
            <Text style={styles.actionText}>Save to Camera Roll</Text>
          </Pressable>

          {/* Opens the system share sheet; Instagram there offers Story, Feed or Message. */}
          <Pressable style={styles.actionButton} onPress={handleShare} disabled={busy}>
            <InstagramIcon size={20} color={colors.textPrimary} />
            <Text style={styles.actionText}>Share to Instagram Story</Text>
          </Pressable>

          <Pressable style={styles.cancelButton} onPress={onClose}>
            <Text style={styles.cancelText}>Not Now</Text>
          </Pressable>
        </View>

        {busy ? (
          <View style={styles.busyOverlay}>
            <ActivityIndicator color={colors.textPrimary} />
          </View>
        ) : null}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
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
  gradeNumberWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  glowWrapper: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  glow: {
    width: 160,
    height: 160,
    borderRadius: 80,
    opacity: 0.08,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  brandText: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 13,
    color: 'rgba(255,255,255,0.4)',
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
  gradeNumber: {
    fontSize: 96,
    fontFamily: 'Inter_800ExtraBold',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 20,
  },
  heroDivider: {
    marginTop: 8,
    width: 60,
    height: 1,
  },
  subjectText: {
    marginTop: 14,
    fontFamily: 'Inter_700Bold',
    fontSize: 22,
    letterSpacing: 0.5,
    color: colors.textPrimary,
    textAlign: 'center',
  },
  heroDateText: {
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
    color: colors.textPrimary,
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
