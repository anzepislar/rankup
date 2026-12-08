# RankUp

A mobile app that turns school grades into a competition with friends. Log a grade, earn points, climb through seven ranks, and see how you compare on a friends or global leaderboard.

Built with React Native (Expo) and Supabase.

## Features

- **Grade logging.** Add grades (1–5) per subject. Each grade is worth points (1 → 1 pt, 5 → 15 pts).
- **Ranks.** Points move you through seven tiers, from Sleeper (0) to Legend (3000). Reaching a new rank shows a celebration screen with a share card you can save or post.
- **Leaderboards.** The Friends board ranks friends by grade average. The Global board shows the top 50 players by total points.
- **Friends and feed.** Send and accept friend requests. The home feed shows friends' new grades and updates live through Supabase Realtime.
- **Stats.** Per-subject averages and a week-over-week trend.
- **Auth.** Email/password or Google sign-in (OAuth via `expo-auth-session`), followed by profile and privacy setup.
- **Notifications.** Push token registration and a periodic local reminder to log grades.

## Tech stack

| Area       | Choice                                                  |
| ---------- | ------------------------------------------------------- |
| App        | Expo SDK 58, React Native, TypeScript                   |
| Navigation | Expo Router (file-based routes, route groups)           |
| Backend    | Supabase (Postgres, Auth, Realtime, Storage)            |
| Other      | `react-native-svg`, `expo-linear-gradient`, `react-native-view-shot` |

## Project structure

```
app/
  (auth)/         welcome, login, signup
  (onboarding)/   profile and privacy setup
  (tabs)/         home feed, grades, ranks, profile
  subject/[id]    grade history for one subject
components/       sheets, cards, rank badge, podium, tab bar
constants/        rank tiers, grade point values, colors
lib/              Supabase client, auth, friends, notifications, grade stats
types/            shared TypeScript types
```

The rank rules live in [`constants/ranks.ts`](constants/ranks.ts). Grade statistics live in [`lib/gradeStats.ts`](lib/gradeStats.ts).

## Running locally

```bash
npm install
npx expo start
```

Open the app in Expo Go or a development build on an iOS or Android device. Push notifications only work on a physical device.

The app connects to a hosted Supabase project. The key in `lib/supabase.ts` is a publishable client key, so it is safe to ship in the app.
