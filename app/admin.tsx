import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, Session } from '@supabase/supabase-js';

import { colors } from '../constants/colors';
import { formatRelativeTime } from '../lib/time';
import { BarChart, ChartCard, formatNumber, HorizontalBars, LineChart, Point } from '../components/admin/charts';

// Admin dashboard, for a desktop browser, behind its own email + password login. Only accounts in the
// `admins` table get data: every admin_* SQL function checks is_admin() (supabase/migrations/*_admin_dashboard.sql).
//
// A separate client with its own storage key, so signing in here doesn't replace the app's login in this
// browser (and logging out of the app doesn't lock the dashboard).
const supabase = createClient(process.env.EXPO_PUBLIC_SUPABASE_URL!, process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!, {
  auth: { storage: AsyncStorage, storageKey: 'rankup-admin-auth', autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
});

type Tab = 'overview' | 'users' | 'errors';

type Stats = {
  days: number;
  total_users: number;
  new_users: number;
  active_today: number;
  wau: number;
  mau: number;
  growth: { day: string; new: number; total: number }[];
  active: { day: string; users: number }[];
  grades_per_day: { day: string; grades: number }[];
  sessions: { count: number; avg_minutes: number; median_minutes: number; per_user_per_day: number };
  platforms: { platform: string; users: number }[];
  grades: { count: number; average: number };
  ranks: { rank: string; users: number }[];
  push_opt_in: number;
  friends: { requests: number; accepted: number; avg_per_user: number };
  top_subjects: { subject: string; grades: number }[];
  retention: { day: number; eligible: number; retained: number }[];
  errors_24h: number;
};

type AdminUser = {
  id: string;
  email: string;
  username: string | null;
  created_at: string;
  last_active: string | null;
  total_points: number;
  rank: string;
  grades: number;
  friends: number;
  platforms: string[] | null;
  push: boolean;
};

type ErrorGroup = {
  message: string;
  count: number;
  users: number;
  last_seen: string;
  first_seen: string;
  platforms: string[] | null;
  stack: string | null;
  url: string | null;
};

type ErrorReport = { id: number; message: string; platform: string | null; url: string | null; created_at: string; username: string | null };

const PLATFORM_NAMES: Record<string, string> = { web: 'Web (browser)', pwa: 'Installed web app', ios: 'iPhone app', android: 'Android app' };

function dayLabel(day: string): string {
  return new Date(day).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function percent(part: number, whole: number): string {
  return whole > 0 ? `${Math.round((part / whole) * 100)}%` : '–';
}

export default function AdminScreen() {
  const router = useRouter();
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [tab, setTab] = useState<Tab>('overview');

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    setAllowed(null);
    if (session) {
      supabase.rpc('is_admin').then(({ data }) => setAllowed(data === true));
    }
  }, [session]);

  // Lift the phone-width cap from public/index.html while this page is open.
  useEffect(() => {
    if (Platform.OS !== 'web') {
      return;
    }
    document.documentElement.classList.add('admin-wide');
    return () => document.documentElement.classList.remove('admin-wide');
  }, []);

  if (session === null) {
    return <AdminLogin />;
  }

  if (session === undefined || allowed === null) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (!allowed) {
    return <AdminLogin notAdmin />;
  }

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.pageContent}>
      <View style={styles.header}>
        <Pressable onPress={() => router.replace('/(tabs)/home')} hitSlop={8}>
          <Text style={styles.backLink}>← App</Text>
        </Pressable>
        <Text style={styles.title}>RankUp Admin</Text>
        <View style={styles.tabs}>
          {(['overview', 'users', 'errors'] as Tab[]).map((key) => (
            <Pressable key={key} style={[styles.tab, tab === key && styles.tabActive]} onPress={() => setTab(key)}>
              <Text style={[styles.tabText, tab === key && styles.tabTextActive]}>
                {key === 'overview' ? 'Overview' : key === 'users' ? 'Users' : 'Errors'}
              </Text>
            </Pressable>
          ))}
          <Pressable style={styles.tab} onPress={() => supabase.auth.signOut()}>
            <Text style={styles.tabText}>Sign out</Text>
          </Pressable>
        </View>
      </View>

      {tab === 'overview' ? <Overview onOpenErrors={() => setTab('errors')} /> : null}
      {tab === 'users' ? <Users /> : null}
      {tab === 'errors' ? <Errors /> : null}
    </ScrollView>
  );
}

function AdminLogin({ notAdmin = false }: { notAdmin?: boolean }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(notAdmin ? 'This account is not an admin.' : null);

  async function handleSignIn() {
    if (notAdmin) {
      await supabase.auth.signOut();
    }
    setBusy(true);
    setError(null);
    const { error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (signInError) {
      setError('Wrong email or password.');
    }
  }

  return (
    <View style={styles.center}>
      <View style={styles.loginCard}>
        <Text style={styles.title}>RankUp Admin</Text>
        <Text style={styles.cellMuted}>Sign in with the admin account.</Text>
        <TextInput
          style={styles.search}
          placeholder="Email"
          placeholderTextColor={colors.textMuted}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
        />
        <TextInput
          style={styles.search}
          placeholder="Password"
          placeholderTextColor={colors.textMuted}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="current-password"
          onSubmitEditing={handleSignIn}
        />
        <Pressable style={styles.moreButton} onPress={handleSignIn} disabled={busy}>
          {busy ? <ActivityIndicator color={colors.textPrimary} /> : <Text style={styles.tabTextActive}>Sign in</Text>}
        </Pressable>
        {error ? <Text style={styles.errorText}>{error}</Text> : null}
      </View>
    </View>
  );
}

function RangePicker({ value, options, onChange }: { value: number; options: number[]; onChange: (days: number) => void }) {
  return (
    <View style={styles.range}>
      {options.map((days) => (
        <Pressable key={days} style={[styles.rangeOption, value === days && styles.tabActive]} onPress={() => onChange(days)}>
          <Text style={[styles.tabText, value === days && styles.tabTextActive]}>{days === 1 ? '24 h' : `${days} days`}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function StatTile({ label, value, note, onPress }: { label: string; value: string; note?: string; onPress?: () => void }) {
  return (
    <Pressable style={styles.tile} onPress={onPress} disabled={!onPress}>
      <Text style={styles.tileLabel}>{label}</Text>
      <Text style={styles.tileValue}>{value}</Text>
      {note ? <Text style={styles.tileNote}>{note}</Text> : null}
    </Pressable>
  );
}

function ErrorText({ message }: { message: string }) {
  return <Text style={styles.errorText}>Couldn’t load: {message}</Text>;
}

function Overview({ onOpenErrors }: { onOpenErrors: () => void }) {
  const [days, setDays] = useState(30);
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    supabase.rpc('admin_stats', { p_days: days }).then(({ data, error: rpcError }) => {
      if (rpcError) {
        setError(rpcError.message);
      } else {
        setStats(data as Stats);
      }
    });
  }, [days]);

  if (error) {
    return <ErrorText message={error} />;
  }

  if (!stats) {
    return <ActivityIndicator style={styles.spinner} color={colors.primary} />;
  }

  const growth: Point[] = stats.growth.map((d) => ({ label: dayLabel(d.day), value: d.total }));
  const signups: Point[] = stats.growth.map((d) => ({ label: dayLabel(d.day), value: d.new }));
  const active: Point[] = stats.active.map((d) => ({ label: dayLabel(d.day), value: d.users }));
  const grades: Point[] = stats.grades_per_day.map((d) => ({ label: dayLabel(d.day), value: d.grades }));
  const range = `last ${stats.days} days`;

  return (
    <View style={styles.section}>
      <RangePicker value={days} options={[7, 30, 90]} onChange={setDays} />

      <View style={styles.tiles}>
        <StatTile label="Total users" value={formatNumber(stats.total_users)} note={`+${stats.new_users} in the ${range}`} />
        <StatTile label="Active today" value={formatNumber(stats.active_today)} note="opened the app or logged a grade" />
        <StatTile label="Weekly active" value={formatNumber(stats.wau)} note={`${percent(stats.wau, stats.total_users)} of users`} />
        <StatTile label="Monthly active" value={formatNumber(stats.mau)} note={`${percent(stats.mau, stats.total_users)} of users`} />
        <StatTile
          label="Avg session"
          value={`${stats.sessions.avg_minutes} min`}
          note={`median ${stats.sessions.median_minutes} min · ${stats.sessions.count} sessions`}
        />
        <StatTile label="Grades logged" value={formatNumber(stats.grades.count)} note={`average grade ${stats.grades.average}`} />
        <StatTile
          label="Push notifications on"
          value={formatNumber(stats.push_opt_in)}
          note={`${percent(stats.push_opt_in, stats.total_users)} of users`}
        />
        <StatTile label="Errors (24 h)" value={formatNumber(stats.errors_24h)} note="open the Errors tab →" onPress={onOpenErrors} />
      </View>

      <View style={styles.grid}>
        <View style={styles.gridItem}>
          <ChartCard title="User growth" subtitle={`Total accounts, ${range}`} data={growth} valueLabel="users">
            <LineChart data={growth} valueLabel="users" />
          </ChartCard>
        </View>
        <View style={styles.gridItem}>
          <ChartCard title="New signups" subtitle={`Per day, ${range}`} data={signups} valueLabel="signups">
            <BarChart data={signups} valueLabel="signups" />
          </ChartCard>
        </View>
        <View style={styles.gridItem}>
          <ChartCard title="Active users" subtitle="Per day: opened the app or logged a grade" data={active} valueLabel="users">
            <BarChart data={active} valueLabel="users" />
          </ChartCard>
        </View>
        <View style={styles.gridItem}>
          <ChartCard title="Grades logged" subtitle={`Per day, ${range}`} data={grades} valueLabel="grades">
            <BarChart data={grades} valueLabel="grades" />
          </ChartCard>
        </View>
        <View style={styles.gridItem}>
          <ChartCard title="Retention" subtitle="Users still active N days after signing up">
            {stats.retention.map((r) => (
              <View key={r.day} style={styles.retentionRow}>
                <Text style={styles.retentionDay}>Day {r.day}</Text>
                <Text style={styles.retentionValue}>{percent(r.retained, r.eligible)}</Text>
                <Text style={styles.retentionNote}>
                  {r.retained} of {r.eligible} eligible users
                </Text>
              </View>
            ))}
          </ChartCard>
        </View>
        <View style={styles.gridItem}>
          <ChartCard title="Rank distribution" subtitle="Users per rank, all time">
            <HorizontalBars data={stats.ranks.map((r) => ({ label: r.rank, value: r.users }))} />
          </ChartCard>
        </View>
        <View style={styles.gridItem}>
          <ChartCard title="Platforms" subtitle={`Users with a session, ${range}`}>
            <HorizontalBars
              data={stats.platforms.map((p) => ({ label: PLATFORM_NAMES[p.platform] ?? p.platform, value: p.users }))}
              emptyText="No sessions recorded yet. They start with this release."
            />
          </ChartCard>
        </View>
        <View style={styles.gridItem}>
          <ChartCard title="Top subjects" subtitle={`Grades logged, ${range}`}>
            <HorizontalBars data={stats.top_subjects.map((s) => ({ label: s.subject, value: s.grades }))} />
          </ChartCard>
        </View>
        <View style={styles.gridItem}>
          <ChartCard title="Friends" subtitle={`Friend requests, ${range}`}>
            <View style={styles.tiles}>
              <StatTile label="Requests sent" value={formatNumber(stats.friends.requests)} />
              <StatTile
                label="Accepted"
                value={formatNumber(stats.friends.accepted)}
                note={`${percent(stats.friends.accepted, stats.friends.requests)} of requests`}
              />
              <StatTile label="Friends per user" value={String(stats.friends.avg_per_user)} note="all time" />
            </View>
          </ChartCard>
        </View>
      </View>
    </View>
  );
}

const PAGE_SIZE = 50;

function Users() {
  const [search, setSearch] = useState('');
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (term: string, offset: number) => {
    setLoading(true);
    const { data, error: rpcError } = await supabase.rpc('admin_users', {
      p_search: term.trim() || null,
      p_limit: PAGE_SIZE,
      p_offset: offset,
    });
    setLoading(false);

    if (rpcError) {
      setError(rpcError.message);
      return;
    }

    const rows = (data ?? []) as AdminUser[];
    setUsers((prev) => (offset === 0 ? rows : [...prev, ...rows]));
    setHasMore(rows.length === PAGE_SIZE);
  }, []);

  useEffect(() => {
    const timeout = setTimeout(() => load(search, 0), 300);
    return () => clearTimeout(timeout);
  }, [search, load]);

  return (
    <View style={styles.section}>
      <TextInput
        style={styles.search}
        placeholder="Search by email or username"
        placeholderTextColor={colors.textMuted}
        value={search}
        onChangeText={setSearch}
        autoCapitalize="none"
      />
      {error ? <ErrorText message={error} /> : null}

      <View style={styles.tableCard}>
        <View style={[styles.row, styles.headRow]}>
          <Text style={[styles.cell, styles.cellWide, styles.headCell]}>User</Text>
          <Text style={[styles.cell, styles.headCell]}>Joined</Text>
          <Text style={[styles.cell, styles.headCell]}>Last active</Text>
          <Text style={[styles.cell, styles.headCell]}>Rank</Text>
          <Text style={[styles.cell, styles.cellNum, styles.headCell]}>Points</Text>
          <Text style={[styles.cell, styles.cellNum, styles.headCell]}>Grades</Text>
          <Text style={[styles.cell, styles.cellNum, styles.headCell]}>Friends</Text>
          <Text style={[styles.cell, styles.headCell]}>Platforms</Text>
          <Text style={[styles.cell, styles.headCell]}>Push</Text>
        </View>
        {users.map((user) => (
          <View key={user.id} style={styles.row}>
            <View style={[styles.cell, styles.cellWide]}>
              <Text style={styles.cellStrong}>{user.username || '(no username yet)'}</Text>
              <Text style={styles.cellMuted}>{user.email}</Text>
            </View>
            <Text style={styles.cell}>{new Date(user.created_at).toLocaleDateString('en-GB')}</Text>
            <Text style={styles.cell}>{user.last_active ? formatRelativeTime(user.last_active) : '–'}</Text>
            <Text style={styles.cell}>{user.rank}</Text>
            <Text style={[styles.cell, styles.cellNum]}>{formatNumber(user.total_points)}</Text>
            <Text style={[styles.cell, styles.cellNum]}>{user.grades}</Text>
            <Text style={[styles.cell, styles.cellNum]}>{user.friends}</Text>
            <Text style={styles.cell}>{user.platforms?.map((p) => PLATFORM_NAMES[p] ?? p).join(', ') || '–'}</Text>
            <Text style={styles.cell}>{user.push ? 'On' : 'Off'}</Text>
          </View>
        ))}
        {!loading && users.length === 0 ? <Text style={styles.emptyRow}>No users found.</Text> : null}
      </View>

      {loading ? <ActivityIndicator color={colors.primary} /> : null}
      {hasMore && !loading ? (
        <Pressable style={styles.moreButton} onPress={() => load(search, users.length)}>
          <Text style={styles.tabTextActive}>Load more</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function Errors() {
  const [days, setDays] = useState(7);
  const [data, setData] = useState<{ groups: ErrorGroup[]; recent: ErrorReport[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    supabase.rpc('admin_errors', { p_days: days }).then(({ data: result, error: rpcError }) => {
      if (rpcError) {
        setError(rpcError.message);
      } else {
        setData(result as { groups: ErrorGroup[]; recent: ErrorReport[] });
      }
    });
  }, [days]);

  return (
    <View style={styles.section}>
      <RangePicker value={days} options={[1, 7, 30, 90]} onChange={setDays} />
      {error ? <ErrorText message={error} /> : null}
      {!data && !error ? <ActivityIndicator color={colors.primary} /> : null}

      {data ? (
        <>
          <Text style={styles.sectionTitle}>Grouped by message</Text>
          <View style={styles.tableCard}>
            {data.groups.length === 0 ? <Text style={styles.emptyRow}>No errors in this period. 🎉</Text> : null}
            {data.groups.map((group) => (
              <Pressable
                key={group.message}
                style={styles.errorGroup}
                onPress={() => setOpen(open === group.message ? null : group.message)}
              >
                <View style={styles.errorHead}>
                  <Text style={styles.errorCount}>{group.count}×</Text>
                  <Text style={[styles.cellStrong, styles.flex]}>{group.message}</Text>
                </View>
                <Text style={styles.cellMuted}>
                  {group.users} {group.users === 1 ? 'user' : 'users'} · last {formatRelativeTime(group.last_seen)} · first{' '}
                  {formatRelativeTime(group.first_seen)}
                  {group.platforms?.length ? ` · ${group.platforms.map((p) => PLATFORM_NAMES[p] ?? p).join(', ')}` : ''}
                  {group.url ? ` · ${group.url}` : ''}
                </Text>
                {open === group.message ? (
                  <Text style={styles.stack} selectable>
                    {group.stack ?? 'No stack trace recorded.'}
                  </Text>
                ) : null}
              </Pressable>
            ))}
          </View>

          <Text style={styles.sectionTitle}>Latest reports</Text>
          <View style={styles.tableCard}>
            {data.recent.map((report) => (
              <View key={report.id} style={styles.row}>
                <Text style={styles.cell}>{formatRelativeTime(report.created_at)}</Text>
                <Text style={[styles.cell, styles.cellWide]} numberOfLines={2}>
                  {report.message}
                </Text>
                <Text style={styles.cell}>{report.username ?? 'signed out'}</Text>
                <Text style={styles.cell}>{report.platform ? PLATFORM_NAMES[report.platform] ?? report.platform : '–'}</Text>
                <Text style={styles.cell}>{report.url ?? '–'}</Text>
              </View>
            ))}
            {data.recent.length === 0 ? <Text style={styles.emptyRow}>Nothing yet.</Text> : null}
          </View>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  loginCard: {
    width: '100%',
    maxWidth: 380,
    padding: 24,
    gap: 14,
    borderRadius: 16,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  page: { flex: 1, backgroundColor: colors.background },
  pageContent: { padding: 24, gap: 20, width: '100%', maxWidth: 1280, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 20, flexWrap: 'wrap' },
  backLink: { fontFamily: 'Inter_600SemiBold', fontSize: 13, color: colors.textMuted },
  title: { fontFamily: 'Inter_800ExtraBold', fontSize: 24, color: colors.textPrimary },
  tabs: { flexDirection: 'row', gap: 6, marginLeft: 'auto' },
  tab: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, backgroundColor: colors.card },
  tabActive: { backgroundColor: colors.primary },
  tabText: { fontFamily: 'Inter_600SemiBold', fontSize: 13, color: colors.textMuted },
  tabTextActive: { fontFamily: 'Inter_600SemiBold', fontSize: 13, color: colors.textPrimary },
  section: { gap: 16 },
  sectionTitle: { fontFamily: 'Inter_700Bold', fontSize: 16, color: colors.textPrimary },
  spinner: { marginTop: 40 },
  range: { flexDirection: 'row', gap: 6 },
  rangeOption: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, backgroundColor: colors.card },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: {
    flexGrow: 1,
    flexBasis: 200,
    padding: 16,
    borderRadius: 14,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 4,
  },
  tileLabel: { fontFamily: 'Inter_500Medium', fontSize: 12, color: colors.textMuted },
  tileValue: { fontFamily: 'Inter_800ExtraBold', fontSize: 28, color: colors.textPrimary },
  tileNote: { fontFamily: 'Inter_400Regular', fontSize: 12, color: colors.textMuted },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  gridItem: { flexGrow: 1, flexBasis: 480, minWidth: 320 },
  retentionRow: { flexDirection: 'row', alignItems: 'baseline', gap: 12, paddingVertical: 6 },
  retentionDay: { width: 60, fontFamily: 'Inter_600SemiBold', fontSize: 13, color: colors.textMuted },
  retentionValue: { width: 60, fontFamily: 'Inter_800ExtraBold', fontSize: 20, color: colors.textPrimary },
  retentionNote: { fontFamily: 'Inter_400Regular', fontSize: 12, color: colors.textMuted },
  search: {
    height: 44,
    maxWidth: 420,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    color: colors.textPrimary,
  },
  tableCard: { borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.border, gap: 12 },
  headRow: { backgroundColor: colors.navy },
  cell: { flex: 1, fontFamily: 'Inter_400Regular', fontSize: 13, color: colors.textPrimary },
  cellWide: { flex: 2.2 },
  cellNum: { flex: 0.7, textAlign: 'right' },
  headCell: { fontFamily: 'Inter_600SemiBold', fontSize: 12, color: colors.textMuted },
  cellStrong: { fontFamily: 'Inter_600SemiBold', fontSize: 13, color: colors.textPrimary },
  cellMuted: { fontFamily: 'Inter_400Regular', fontSize: 12, color: colors.textMuted },
  emptyRow: { padding: 16, fontFamily: 'Inter_400Regular', fontSize: 13, color: colors.textMuted },
  moreButton: { alignSelf: 'center', paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10, backgroundColor: colors.primary },
  errorText: { fontFamily: 'Inter_500Medium', fontSize: 13, color: colors.error },
  errorGroup: { padding: 16, gap: 6, borderBottomWidth: 1, borderBottomColor: colors.border },
  errorHead: { flexDirection: 'row', gap: 10, alignItems: 'baseline' },
  errorCount: { fontFamily: 'Inter_800ExtraBold', fontSize: 15, color: colors.textPrimary, minWidth: 36 },
  stack: {
    marginTop: 6,
    padding: 12,
    borderRadius: 8,
    backgroundColor: colors.navy,
    fontFamily: Platform.OS === 'web' ? 'ui-monospace, Menlo, monospace' : 'Courier',
    fontSize: 11,
    lineHeight: 16,
    color: colors.textMuted,
  },
});
