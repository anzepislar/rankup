import { colors } from './colors';
import { Grade, RankTier } from '../types';

export const GRADE_COLORS: Record<Grade, string> = {
  5: colors.success,
  4: colors.primary,
  3: '#FFD700',
  2: '#ff8800',
  1: colors.error,
};

export const RANKS: RankTier[] = [
  { name: 'Sleeper', pointsRequired: 0, color: '#9a9a9a', emoji: '😴', icon: 'zzz' },
  { name: 'Grinder', pointsRequired: 30, color: '#44bb44', emoji: '💪', icon: 'star5' },
  { name: 'Scholar', pointsRequired: 100, color: '#5b6ef5', emoji: '📚', icon: 'book' },
  { name: 'Brainiac', pointsRequired: 250, color: '#9944ff', emoji: '🧠', icon: 'brain' },
  { name: 'Nerd', pointsRequired: 600, color: '#FFD700', emoji: '🤓', icon: 'crown' },
  { name: 'Genius', pointsRequired: 1200, color: '#ff6622', emoji: '💡', icon: 'bolt' },
  {
    name: 'Legend',
    pointsRequired: 3000,
    color: '#FFD700',
    emoji: '👑',
    icon: 'star8',
    isGradient: true,
    gradientColors: ['#ff4444', '#ff8800', '#FFD700', '#44bb44', '#5b6ef5', '#9944ff'],
  },
];

export const GRADE_POINTS: Record<Grade, number> = {
  1: 1,
  2: 3,
  3: 6,
  4: 10,
  5: 15,
};

export function getPointsForGrade(grade: Grade): number {
  return GRADE_POINTS[grade];
}

export function getRankForPoints(totalPoints: number): RankTier {
  let currentRank = RANKS[0];

  for (const rank of RANKS) {
    if (totalPoints >= rank.pointsRequired) {
      currentRank = rank;
    }
  }

  return currentRank;
}

export function getNextRank(totalPoints: number): RankTier | null {
  const currentRank = getRankForPoints(totalPoints);
  const currentIndex = RANKS.findIndex((rank) => rank.name === currentRank.name);

  return RANKS[currentIndex + 1] ?? null;
}

export function getProgressToNextRank(totalPoints: number): number {
  const currentRank = getRankForPoints(totalPoints);
  const nextRank = getNextRank(totalPoints);

  if (!nextRank) {
    return 100;
  }

  const pointsIntoCurrentRank = totalPoints - currentRank.pointsRequired;
  const pointsNeededForNextRank = nextRank.pointsRequired - currentRank.pointsRequired;

  return Math.min(100, Math.max(0, (pointsIntoCurrentRank / pointsNeededForNextRank) * 100));
}

const LEGEND_GLOW_COLOR = '#ff0044';

export function getRankGlowColor(rankName: string): string {
  if (rankName === 'Legend') {
    return LEGEND_GLOW_COLOR;
  }

  return RANKS.find((rank) => rank.name === rankName)?.color ?? RANKS[0].color;
}

export function getRankColor(rank: string): string {
  return RANKS.find((candidate) => candidate.name === rank)?.color ?? RANKS[0].color;
}

export function getRankEmoji(rank: string): string {
  return RANKS.find((candidate) => candidate.name === rank)?.emoji ?? RANKS[0].emoji;
}

export function getRankThreshold(rank: string): number {
  return RANKS.find((candidate) => candidate.name === rank)?.pointsRequired ?? RANKS[0].pointsRequired;
}
