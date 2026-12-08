import * as WebBrowser from 'expo-web-browser';
import { makeRedirectUri } from 'expo-auth-session';

import { supabase } from './supabase';
import { RANKS } from '../constants/ranks';

WebBrowser.maybeCompleteAuthSession();

const redirectTo = makeRedirectUri();

console.log('Google OAuth redirect URI (register this in Supabase + Google Cloud Console):', redirectTo);

type GoogleAuthResult =
  | { status: 'success'; destination: '/(onboarding)/profile-setup' | '/(tabs)/home' }
  | { status: 'cancelled' }
  | { status: 'error'; message: string };

async function createSessionFromUrl(url: string) {
  // Supabase returns tokens in the hash; merge it with the query string.
  const parsed = new URL(url, 'https://phony.example');
  const params = new URLSearchParams(parsed.search);
  new URLSearchParams(parsed.hash.replace(/^#/, '')).forEach((value, key) => params.set(key, value));

  const errorCode = params.get('errorCode');
  if (errorCode) {
    throw new Error(errorCode);
  }

  const access_token = params.get('access_token');
  const refresh_token = params.get('refresh_token');

  if (!access_token || !refresh_token) {
    return null;
  }

  const { data, error } = await supabase.auth.setSession({ access_token, refresh_token });

  if (error) {
    throw error;
  }

  return data.session;
}

async function resolvePostAuthDestination(
  userId: string
): Promise<'/(onboarding)/profile-setup' | '/(tabs)/home'> {
  const { data: profile } = await supabase.from('profiles').select('username').eq('id', userId).maybeSingle();

  if (!profile) {
    await supabase.from('profiles').insert({
      id: userId,
      username: '',
      is_public: true,
      total_points: 0,
      rank: RANKS[0].name,
    });

    return '/(onboarding)/profile-setup';
  }

  if (!profile.username) {
    return '/(onboarding)/profile-setup';
  }

  return '/(tabs)/home';
}

export async function signInWithGoogle(): Promise<GoogleAuthResult> {
  try {
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        skipBrowserRedirect: true,
      },
    });

    if (error || !data?.url) {
      throw error ?? new Error('Something went wrong. Please try again.');
    }

    const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);

    if (result.type === 'cancel' || result.type === 'dismiss') {
      return { status: 'cancelled' };
    }

    if (result.type !== 'success') {
      return { status: 'error', message: 'Something went wrong. Please try again.' };
    }

    const session = await createSessionFromUrl(result.url);

    if (!session) {
      return { status: 'error', message: 'Something went wrong. Please try again.' };
    }

    const destination = await resolvePostAuthDestination(session.user.id);

    return { status: 'success', destination };
  } catch {
    return { status: 'error', message: 'Something went wrong. Please try again.' };
  }
}
