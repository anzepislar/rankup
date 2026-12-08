import { View, ViewStyle } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Polygon, Rect, Stop, Text as SvgText } from 'react-native-svg';

import { RANKS, getRankGlowColor } from '../constants/ranks';
import { RankIconKey } from '../types';
import { STAR_PATH } from './icons';

interface RankBadgeProps {
  rankName: string;
  size?: number;
  glowIntensity?: number;
  style?: ViewStyle;
}

const HEXAGON_POINTS = '12,1 21,6.5 21,17.5 12,23 3,17.5 3,6.5';

const SPARKLE_PATH =
  'M12 6 C12.6 9.2 14.8 11.4 18 12 C14.8 12.6 12.6 14.8 12 18 C11.4 14.8 9.2 12.6 6 12 C9.2 11.4 11.4 9.2 12 6 Z';

const GRADIENT_PAIRS: Record<string, [string, string]> = {
  Sleeper: ['#b0b0b0', '#888888'],
  Grinder: ['#44ee44', '#22aa22'],
  Scholar: ['#5b6ef5', '#3344cc'],
  Brainiac: ['#aa44ff', '#7722cc'],
  Nerd: ['#FFD700', '#cc9900'],
  Genius: ['#ff6622', '#cc3300'],
};

function BadgeIcon({ icon }: { icon: RankIconKey }) {
  switch (icon) {
    case 'zzz':
      return (
        <>
          <SvgText x="10" y="15.5" fontSize="9" fontFamily="Inter_800ExtraBold" fill="#4a4a4a" textAnchor="middle">
            Z
          </SvgText>
          <SvgText x="16.5" y="9" fontSize="5" fontFamily="Inter_800ExtraBold" fill="#4a4a4a" textAnchor="middle">
            z
          </SvgText>
        </>
      );
    case 'star5':
      return <Path d={STAR_PATH} fill="#ffffff" transform="translate(12 12) scale(0.3) translate(-12 -12)" />;
    case 'book':
      return (
        <>
          <Rect x={8} y={7} width={8} height={10} rx={1} stroke="#ffffff" strokeWidth={1.1} fill="none" />
          <Path d="M9.5 10h5M9.5 12.3h5M9.5 14.6h3" stroke="#ffffff" strokeWidth={0.8} strokeLinecap="round" />
        </>
      );
    case 'brain':
      return (
        <>
          <Circle cx={9.6} cy={12} r={3.1} stroke="#ffffff" strokeWidth={1} fill="none" />
          <Circle cx={14.4} cy={12} r={3.1} stroke="#ffffff" strokeWidth={1} fill="none" />
          <Path d="M12 13.2v1.6" stroke="#ff4444" strokeWidth={1} strokeLinecap="round" />
        </>
      );
    case 'crown':
      return (
        <>
          <Path d="M7.5 10.5L9 8l2 1.8 1-1.8 1 1.8L15 8l1.5 2.5v1.3h-9z" fill="#ffffff" />
          <Circle cx={9.6} cy={15.2} r={1.6} stroke="#ffffff" strokeWidth={0.9} fill="none" />
          <Circle cx={14.4} cy={15.2} r={1.6} stroke="#ffffff" strokeWidth={0.9} fill="none" />
          <Path d="M11.2 15.2h1.6" stroke="#ffffff" strokeWidth={0.9} />
        </>
      );
    case 'bolt':
      return (
        <>
          <Path d="M13.2 7L9 13h2.6l-0.8 4.5L16 12h-2.6z" fill="#ffffff" />
          <Circle cx={8} cy={8} r={0.6} fill="rgba(255,255,255,0.5)" />
          <Circle cx={16} cy={8} r={0.6} fill="rgba(255,255,255,0.5)" />
        </>
      );
    case 'star8':
      return (
        <>
          <Path d={SPARKLE_PATH} fill="#ffffff" />
          <Path d={SPARKLE_PATH} fill="#ffffff" transform="rotate(45 12 12)" />
        </>
      );
    default:
      return null;
  }
}

export function RankBadge({ rankName, size = 48, glowIntensity = 0.7, style }: RankBadgeProps) {
  const rank = RANKS.find((candidate) => candidate.name === rankName) ?? RANKS[0];
  const gradientId = `rankBadgeGradient-${rankName}`;
  const isLegend = rank.name === 'Legend';
  const gradientStops = isLegend && rank.gradientColors ? rank.gradientColors : GRADIENT_PAIRS[rank.name] ?? [rank.color, rank.color];
  const shadowColor = isLegend ? getRankGlowColor(rank.name) : rank.color;

  return (
    <View
      style={[
        {
          width: size,
          height: size,
          shadowColor,
          shadowOffset: { width: 0, height: 0 },
          shadowOpacity: isLegend ? 1 : glowIntensity,
          shadowRadius: size / 3,
        },
        style,
      ]}
    >
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Defs>
          <LinearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
            {gradientStops.map((color, index) => (
              <Stop key={color} offset={`${(index / (gradientStops.length - 1)) * 100}%`} stopColor={color} />
            ))}
          </LinearGradient>
        </Defs>
        <Polygon points={HEXAGON_POINTS} fill={`url(#${gradientId})`} />
        <BadgeIcon icon={rank.icon} />
      </Svg>
    </View>
  );
}
