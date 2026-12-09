import { ReactNode, useState } from 'react';
import { LayoutChangeEvent, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Line, Path, Text as SvgText } from 'react-native-svg';

import { colors } from '../../constants/colors';

// Small SVG charts for the admin dashboard. One series each, in the primary colour (validated against the
// page and card surfaces). Hover (or tap) shows the value; every chart has a table view.

export type Point = { label: string; value: number };

const HEIGHT = 180;
const PAD = { top: 12, right: 12, bottom: 24, left: 36 };
const MARK = colors.primary;
const GRID = 'rgba(136, 144, 176, 0.18)';

/** Rounds the axis max up to a readable number and returns evenly spaced ticks. */
function niceTicks(max: number): number[] {
  if (max <= 4) {
    return [0, 1, 2, 3, 4].slice(0, Math.max(2, Math.ceil(max) + 1));
  }
  const step = Math.pow(10, Math.floor(Math.log10(max / 4)));
  const niceStep = [1, 2, 5, 10].map((m) => m * step).find((s) => max / s <= 4) ?? step * 10;
  const ticks: number[] = [];
  for (let v = 0; v < max + niceStep; v += niceStep) {
    ticks.push(v);
  }
  return ticks;
}

export function formatNumber(value: number): string {
  return value >= 10_000 ? `${Math.round(value / 1000)}k` : value.toLocaleString('en-US', { maximumFractionDigits: 1 });
}

/** A titled card with an optional "Table" toggle that lists every value. */
export function ChartCard({
  title,
  subtitle,
  data,
  valueLabel,
  children,
}: {
  title: string;
  subtitle?: string;
  data?: Point[];
  valueLabel?: string;
  children: ReactNode;
}) {
  const [showTable, setShowTable] = useState(false);

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={styles.flex}>
          <Text style={styles.cardTitle}>{title}</Text>
          {subtitle ? <Text style={styles.cardSubtitle}>{subtitle}</Text> : null}
        </View>
        {data ? (
          <Pressable onPress={() => setShowTable((v) => !v)} hitSlop={8}>
            <Text style={styles.tableToggle}>{showTable ? 'Chart' : 'Table'}</Text>
          </Pressable>
        ) : null}
      </View>
      {showTable && data ? (
        <ScrollView style={styles.table}>
          <View style={styles.tableRow}>
            <Text style={[styles.tableCell, styles.tableHead]}>Label</Text>
            <Text style={[styles.tableCell, styles.tableHead, styles.tableValue]}>{valueLabel ?? 'Value'}</Text>
          </View>
          {[...data].reverse().map((point) => (
            <View key={point.label} style={styles.tableRow}>
              <Text style={styles.tableCell}>{point.label}</Text>
              <Text style={[styles.tableCell, styles.tableValue]}>{formatNumber(point.value)}</Text>
            </View>
          ))}
        </ScrollView>
      ) : (
        children
      )}
    </View>
  );
}

function useWidth(): [number, (event: LayoutChangeEvent) => void] {
  const [width, setWidth] = useState(0);
  return [width, (event) => setWidth(event.nativeEvent.layout.width)];
}

function Axes({ width, ticks, scaleY, data }: { width: number; ticks: number[]; scaleY: (v: number) => number; data: Point[] }) {
  const xLabelIndexes = data.length > 2 ? [0, Math.floor((data.length - 1) / 2), data.length - 1] : data.map((_, i) => i);
  const plotWidth = width - PAD.left - PAD.right;
  const xAt = (i: number) => PAD.left + (data.length === 1 ? plotWidth / 2 : (i / (data.length - 1)) * plotWidth);

  return (
    <>
      {ticks.map((tick) => (
        <Line key={tick} x1={PAD.left} x2={width - PAD.right} y1={scaleY(tick)} y2={scaleY(tick)} stroke={GRID} strokeWidth={1} />
      ))}
      {ticks.map((tick) => (
        <SvgText key={`l${tick}`} x={PAD.left - 8} y={scaleY(tick) + 4} fontSize={11} fontFamily="Inter_400Regular" fill={colors.textMuted} textAnchor="end">
          {formatNumber(tick)}
        </SvgText>
      ))}
      {xLabelIndexes.map((i, n) => (
        <SvgText
          key={`x${i}`}
          x={xAt(i)}
          y={HEIGHT - 6}
          fontSize={11}
          fontFamily="Inter_400Regular"
          fill={colors.textMuted}
          textAnchor={n === 0 ? 'start' : n === xLabelIndexes.length - 1 ? 'end' : 'middle'}
        >
          {data[i].label}
        </SvgText>
      ))}
    </>
  );
}

function Tooltip({ x, width, point, valueLabel }: { x: number; width: number; point: Point; valueLabel: string }) {
  const left = Math.min(Math.max(x - 70, 0), width - 140);

  return (
    <View pointerEvents="none" style={[styles.tooltip, { left }]}>
      <Text style={styles.tooltipValue}>
        {formatNumber(point.value)} <Text style={styles.tooltipLabel}>{valueLabel}</Text>
      </Text>
      <Text style={styles.tooltipLabel}>{point.label}</Text>
    </View>
  );
}

/** Invisible full-height columns, one per point: hovering (or tapping) one selects that point. */
function HitColumns({ count, width, onSelect }: { count: number; width: number; onSelect: (i: number | null) => void }) {
  const plotWidth = width - PAD.left - PAD.right;
  const columnWidth = plotWidth / count;

  return (
    <View style={[StyleSheet.absoluteFill, styles.hitRow, { left: PAD.left, right: PAD.right }]}>
      {Array.from({ length: count }, (_, i) => (
        <Pressable
          key={i}
          style={{ width: columnWidth, height: '100%' }}
          onHoverIn={() => onSelect(i)}
          onHoverOut={() => onSelect(null)}
          onPress={() => onSelect(i)}
          accessibilityLabel={`Point ${i + 1}`}
        />
      ))}
    </View>
  );
}

/** Line with a light area fill and a crosshair; for totals over time. */
export function LineChart({ data, valueLabel }: { data: Point[]; valueLabel: string }) {
  const [width, onLayout] = useWidth();
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(...data.map((p) => p.value), 1);
  const ticks = niceTicks(max);
  const top = ticks[ticks.length - 1];
  const plotWidth = width - PAD.left - PAD.right;
  const plotHeight = HEIGHT - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (data.length === 1 ? plotWidth / 2 : (i / (data.length - 1)) * plotWidth);
  const y = (v: number) => PAD.top + plotHeight - (v / top) * plotHeight;
  const line = data.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i)},${y(p.value)}`).join(' ');
  const area = `${line} L${x(data.length - 1)},${y(0)} L${x(0)},${y(0)} Z`;

  return (
    <View style={styles.chart} onLayout={onLayout}>
      {width > 0 && data.length > 0 ? (
        <>
          <Svg width={width} height={HEIGHT}>
            <Axes width={width} ticks={ticks} scaleY={y} data={data} />
            <Path d={area} fill={MARK} fillOpacity={0.12} />
            <Path d={line} stroke={MARK} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
            {active !== null ? (
              <>
                <Line x1={x(active)} x2={x(active)} y1={PAD.top} y2={y(0)} stroke={colors.textMuted} strokeWidth={1} />
                <Path
                  d={`M${x(active) - 5},${y(data[active].value)} a5,5 0 1,0 10,0 a5,5 0 1,0 -10,0`}
                  fill={MARK}
                  stroke={colors.card}
                  strokeWidth={2}
                />
              </>
            ) : null}
          </Svg>
          <HitColumns count={data.length} width={width} onSelect={setActive} />
          {active !== null ? <Tooltip x={x(active)} width={width} point={data[active]} valueLabel={valueLabel} /> : null}
        </>
      ) : null}
    </View>
  );
}

/** Vertical bars with 4px rounded tops sitting on the baseline; for counts per day. */
export function BarChart({ data, valueLabel }: { data: Point[]; valueLabel: string }) {
  const [width, onLayout] = useWidth();
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(...data.map((p) => p.value), 1);
  const ticks = niceTicks(max);
  const top = ticks[ticks.length - 1];
  const plotWidth = width - PAD.left - PAD.right;
  const plotHeight = HEIGHT - PAD.top - PAD.bottom;
  const slot = plotWidth / Math.max(data.length, 1);
  const barWidth = Math.max(slot - 2, 1); // 2px gap between bars
  const y = (v: number) => PAD.top + plotHeight - (v / top) * plotHeight;
  const base = y(0);

  return (
    <View style={styles.chart} onLayout={onLayout}>
      {width > 0 && data.length > 0 ? (
        <>
          <Svg width={width} height={HEIGHT}>
            <Axes width={width} ticks={ticks} scaleY={y} data={data} />
            {data.map((p, i) => {
              if (p.value <= 0) {
                return null;
              }
              const left = PAD.left + i * slot + 1;
              const h = base - y(p.value);
              const r = Math.min(4, barWidth / 2, h);
              const d = `M${left},${base} V${base - h + r} Q${left},${base - h} ${left + r},${base - h} H${left + barWidth - r} Q${left + barWidth},${base - h} ${left + barWidth},${base - h + r} V${base} Z`;
              return <Path key={p.label} d={d} fill={MARK} fillOpacity={active === null || active === i ? 1 : 0.45} />;
            })}
          </Svg>
          <HitColumns count={data.length} width={width} onSelect={setActive} />
          {active !== null ? (
            <Tooltip x={PAD.left + active * slot + slot / 2} width={width} point={data[active]} valueLabel={valueLabel} />
          ) : null}
        </>
      ) : null}
    </View>
  );
}

/** Horizontal bars with the label and value written out; for categories (ranks, platforms, subjects). */
export function HorizontalBars({ data, emptyText = 'No data yet' }: { data: Point[]; emptyText?: string }) {
  const max = Math.max(...data.map((p) => p.value), 1);

  if (data.length === 0) {
    return <Text style={styles.empty}>{emptyText}</Text>;
  }

  return (
    <View style={styles.hbars}>
      {data.map((p) => (
        <View key={p.label} style={styles.hbarRow}>
          <Text style={styles.hbarLabel} numberOfLines={1}>
            {p.label}
          </Text>
          <View style={styles.hbarTrack}>
            {p.value > 0 ? <View style={[styles.hbarFill, { width: `${(p.value / max) * 100}%` }]} /> : null}
          </View>
          <Text style={styles.hbarValue}>{formatNumber(p.value)}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: {
    backgroundColor: colors.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    gap: 12,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  cardTitle: { fontFamily: 'Inter_700Bold', fontSize: 15, color: colors.textPrimary },
  cardSubtitle: { marginTop: 2, fontFamily: 'Inter_400Regular', fontSize: 12, color: colors.textMuted },
  tableToggle: { fontFamily: 'Inter_600SemiBold', fontSize: 12, color: colors.primary },
  chart: { height: HEIGHT },
  hitRow: { flexDirection: 'row' },
  tooltip: {
    position: 'absolute',
    top: 0,
    width: 140,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: colors.navy,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tooltipValue: { fontFamily: 'Inter_700Bold', fontSize: 14, color: colors.textPrimary },
  tooltipLabel: { fontFamily: 'Inter_400Regular', fontSize: 12, color: colors.textMuted },
  table: { maxHeight: HEIGHT },
  tableRow: { flexDirection: 'row', paddingVertical: 4, borderBottomWidth: 1, borderBottomColor: colors.border },
  tableCell: { flex: 1, fontFamily: 'Inter_400Regular', fontSize: 12, color: colors.textPrimary },
  tableHead: { fontFamily: 'Inter_600SemiBold', color: colors.textMuted },
  tableValue: { textAlign: 'right' },
  hbars: { gap: 8 },
  hbarRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  hbarLabel: { width: 110, fontFamily: 'Inter_500Medium', fontSize: 13, color: colors.textPrimary },
  hbarTrack: { flex: 1, height: 10 },
  hbarFill: { height: 10, borderTopRightRadius: 4, borderBottomRightRadius: 4, backgroundColor: MARK },
  hbarValue: { width: 48, textAlign: 'right', fontFamily: 'Inter_600SemiBold', fontSize: 13, color: colors.textPrimary },
  empty: { fontFamily: 'Inter_400Regular', fontSize: 13, color: colors.textMuted },
});
