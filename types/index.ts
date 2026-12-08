export type Grade = 1 | 2 | 3 | 4 | 5;

export type RankIconKey = 'zzz' | 'star5' | 'book' | 'brain' | 'crown' | 'bolt' | 'star8';

export interface RankTier {
  name: string;
  pointsRequired: number;
  color: string;
  emoji: string;
  icon: RankIconKey;
  isGradient?: boolean;
  gradientColors?: string[];
}

export interface UserProfile {
  id: string;
  username: string;
  fullName: string;
  avatarUrl: string | null;
  totalPoints: number;
  isPublic: boolean;
  createdAt: string;
}

export interface Subject {
  id: string;
  userId: string;
  name: string;
}

export interface GradeEntry {
  id: string;
  userId: string;
  subjectId: string;
  grade: Grade;
  points: number;
  createdAt: string;
}

export interface RankListEntry {
  userId: string;
  username: string;
  avatarUrl: string | null;
  rankName: string;
  value: number;
  isCurrentUser: boolean;
}

export interface FeedActivity {
  id: string;
  userId: string;
  username: string;
  avatarUrl: string | null;
  subject: string;
  grade: Grade;
  points: number;
  createdAt: string;
}
