import { Platform } from 'react-native';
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
  // Web only: the page is navigating to Google; app/auth-callback.tsx finishes the sign-in.
  | { status: 'redirecting' }
  | { status: 'error'; message: string };

const GENERIC_ERROR: GoogleAuthResult = { status: 'error', message: 'Something went wrong. Please try again.' };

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

/** Turns the URL Google/Supabase redirected back to into a session and picks the next screen. */
export async function completeGoogleSignIn(url: string): Promise<GoogleAuthResult> {
  try {
    const session = await createSessionFromUrl(url);

    if (!session) {
      return GENERIC_ERROR;
    }

    const destination = await resolvePostAuthDestination(session.user.id);

    return { status: 'success', destination };
  } catch {
    return GENERIC_ERROR;
  }
}

export async function signInWithGoogle(): Promise<GoogleAuthResult> {
  try {
    if (Platform.OS === 'web') {
      // A full-page redirect instead of a popup: popups get blocked, and the popup page would load
      // a route that never runs maybeCompleteAuthSession (web bundles are split per route).
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: `${window.location.origin}/auth-callback` },
      });

      return error ? GENERIC_ERROR : { status: 'redirecting' };
    }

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
      return GENERIC_ERROR;
    }

    return await completeGoogleSignIn(result.url);
  } catch {
    return GENERIC_ERROR;
  }
}
