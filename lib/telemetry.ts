import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';

import { supabase } from './supabase';

// Usage data for the admin dashboard (app/admin.tsx): session heartbeats and client errors.

type AppPlatform = 'web' | 'pwa' | 'ios' | 'android';

export function currentPlatform(): AppPlatform {
  if (Platform.OS === 'ios' || Platform.OS === 'android') {
    return Platform.OS;
  }

  const installed =
    typeof window !== 'undefined' &&
    (window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true);

  return installed ? 'pwa' : 'web';
}

/** While the app is open and in the foreground, tells the server once a minute (see heartbeat() in SQL). */
export function useHeartbeat(): void {
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null;

    async function beat() {
      const { data } = await supabase.auth.getSession();

      if (data.session) {
        await supabase.rpc('heartbeat', { p_platform: currentPlatform() });
      }
    }

    function start() {
      if (!timer) {
        beat();
        timer = setInterval(beat, 60_000);
      }
    }

    function stop() {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    }

    if (AppState.currentState === 'active') {
      start();
    }

    const subscription = AppState.addEventListener('change', (state) => (state === 'active' ? start() : stop()));

    return () => {
      stop();
      subscription.remove();
    };
  }, []);
}

// Each distinct message is sent once per app launch, and at most 20 in total, so a render loop can't flood.
const reported = new Set<string>();

/** Sends an error to the admin dashboard's Errors tab. Never throws. */
export function logError(error: unknown, source?: string): void {
  const err = error instanceof Error ? error : null;
  const message = err?.message ?? (error as { message?: string } | null)?.message ?? String(error);
  const fullMessage = source ? `${source}: ${message}` : message;

  if (reported.has(fullMessage) || reported.size >= 20) {
    return;
  }

  reported.add(fullMessage);

  supabase
    .rpc('log_error', {
      p_message: fullMessage,
      p_stack: err?.stack ?? null,
      p_platform: currentPlatform(),
      // Path only: the reset-password link carries a login token in its hash.
      p_url: Platform.OS === 'web' ? window.location.pathname : null,
    })
    .then(
      () => {},
      () => {}
    );
}

type GlobalErrorUtils = {
  getGlobalHandler: () => (error: unknown, isFatal?: boolean) => void;
  setGlobalHandler: (handler: (error: unknown, isFatal?: boolean) => void) => void;
};

/** Reports uncaught errors and unhandled promise rejections. Call once at startup. */
export function installErrorReporting(): void {
  if (Platform.OS === 'web') {
    window.addEventListener('error', (event) => logError(event.error ?? event.message, 'uncaught'));
    window.addEventListener('unhandledrejection', (event) => logError(event.reason, 'unhandled promise'));
    return;
  }

  const errorUtils = (globalThis as { ErrorUtils?: GlobalErrorUtils }).ErrorUtils;
  const previous = errorUtils?.getGlobalHandler();

  errorUtils?.setGlobalHandler((error, isFatal) => {
    logError(error, isFatal ? 'fatal' : 'uncaught');
    previous?.(error, isFatal);
  });
}
