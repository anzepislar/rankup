import { colors } from '../constants/colors';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export interface GradeStat {
  grade: number;
  createdAt: string;
}

export function average(records: { grade: number }[]): number {
  if (records.length === 0) {
    return 0;
  }

  return records.reduce((sum, record) => sum + record.grade, 0) / records.length;
}

export function weeklyTrend(records: GradeStat[]): number | null {
  const now = Date.now();

  const thisWeek = records.filter((record) => now - new Date(record.createdAt).getTime() <= WEEK_MS);
  const lastWeek = records.filter((record) => {
    const age = now - new Date(record.createdAt).getTime();
    return age > WEEK_MS && age <= WEEK_MS * 2;
  });

  if (thisWeek.length === 0 || lastWeek.length === 0) {
    return null;
  }

  return average(thisWeek) - average(lastWeek);
}

export function tierColorForAverage(avg: number): string {
  if (avg >= 4) {
    return colors.success;
  }
  if (avg >= 3) {
    return '#FFD700';
  }
  return colors.error;
}
