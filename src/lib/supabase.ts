import 'react-native-url-polyfill/auto';
import * as SecureStore from 'expo-secure-store';
import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';


// expo-secure-store doesn't work on web — fall back to localStorage
const ExpoSecureStoreAdapter = {
  getItem: (key: string) => {
    if (Platform.OS === 'web') {
      return Promise.resolve(localStorage.getItem(key));
    }
    return SecureStore.getItemAsync(key);
  },
  setItem: (key: string, value: string) => {
    if (Platform.OS === 'web') {
      localStorage.setItem(key, value);
      return Promise.resolve();
    }
    return SecureStore.setItemAsync(key, value);
  },
  removeItem: (key: string) => {
    if (Platform.OS === 'web') {
      localStorage.removeItem(key);
      return Promise.resolve();
    }
    return SecureStore.deleteItemAsync(key);
  },
};

// The project URL and anon key are public by design: they ship inside every web and app build,
// and row level security in the database decides what each user may read or change.
// They are kept here so the web build on Vercel needs no extra settings. .env still wins for local tests.
const PUBLIC_URL = 'https://ekrlmaowarsqsfxecpcz.supabase.co';
const PUBLIC_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVrcmxtYW93YXJzcXNmeGVjcGN6Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU0OTM1NzIsImV4cCI6MjA5MTA2OTU3Mn0.n8780BrIJhRdjs8bhfoCqa-AWugIK3MPQmQgQ0QbDks';
export const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL || PUBLIC_URL;
export const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || PUBLIC_ANON_KEY;

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: ExpoSecureStoreAdapter,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: Platform.OS === 'web',
  },
});
