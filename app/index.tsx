import { useEffect, useState } from 'react';
import { Redirect } from 'expo-router';

import { supabase } from '../lib/supabase';
import { resolvePostAuthDestination } from '../lib/googleAuth';

type Destination = '/(auth)/welcome' | '/(onboarding)/profile-setup' | '/(tabs)/home';

// Signed-in users skip the welcome screen; the session is kept on the device by the Supabase client.
export default function Index() {
  const [destination, setDestination] = useState<Destination | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      const userId = data.session?.user.id;
      setDestination(userId ? await resolvePostAuthDestination(userId) : '/(auth)/welcome');
    });
  }, []);

  return destination ? <Redirect href={destination} /> : null;
}
