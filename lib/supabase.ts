import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://ilaygcrrvjlhqaugkwrf.supabase.co';
const supabaseAnonKey = 'sb_publishable_7AO67Ep4Ks7M7QX9kOt8Pw_cFBmuPy2';

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});
