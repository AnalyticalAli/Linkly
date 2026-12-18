import { createClient } from '@supabase/supabase-js';
import * as SecureStore from 'expo-secure-store';
import { AppState, Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

/**
 * The one Supabase client. Null without a real project: the `local-dev` key belongs to the Node
 * preview server, which has no auth, so the app then runs signed-out on phone storage as before.
 */
export const supabase =
  url && key && key !== 'local-dev'
    ? createClient(url, key, {
        auth: {
          // The phone's keychain/keystore. Expo web has no secure store, so the browser's localStorage.
          // shortcut: SecureStore warns above 2048 bytes and a session is about that size; if it starts failing, keep an encryption key there and the session in localStorage.
          storage:
            Platform.OS === 'web'
              ? localStorage
              : { getItem: SecureStore.getItemAsync, setItem: SecureStore.setItemAsync, removeItem: SecureStore.deleteItemAsync },
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: false,
          // Magic links come back as linkly://?code=…, traded for a session in auth.ts.
          flowType: 'pkce',
        },
      })
    : null;

// Refresh tokens only while the app is in front, as Supabase recommends for React Native.
if (supabase && Platform.OS !== 'web') {
  AppState.addEventListener('change', (s) => (s === 'active' ? supabase.auth.startAutoRefresh() : supabase.auth.stopAutoRefresh()));
}
