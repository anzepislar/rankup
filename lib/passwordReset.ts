import * as Linking from 'expo-linking';

import { supabase } from './supabase';
import { showMessage } from './dialog';

/**
 * Emails a reset link that opens app/reset-password.tsx: <site>/reset-password on web,
 * rankup://reset-password in the phone app. Both must be in Supabase → Authentication → Redirect URLs.
 */
export async function requestPasswordReset(email: string): Promise<void> {
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: Linking.createURL('reset-password'),
  });

  if (error) {
    await showMessage('Error', error.message);
  } else {
    await showMessage('Check your email', 'We sent you a link to set a new password.');
  }
}
