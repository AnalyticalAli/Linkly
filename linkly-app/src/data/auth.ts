import type { Session } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import { useSyncExternalStore } from 'react';
import { toast } from '../components/toast';
import { forgetPushToken } from './reminders.ts';
import { supabase } from './supabase.ts';

type Auth = { ready: boolean; session: Session | null };

let state: Auth = { ready: !supabase, session: null };
const listeners = new Set<() => void>();
const set = (next: Auth) => {
  state = next;
  for (const listener of listeners) listener();
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const get = () => state;

/** `signedIn` is also true when Supabase isn't configured, so local-only mode needs no account. */
export function useAuth() {
  const { ready, session } = useSyncExternalStore(subscribe, get, get);
  return { ready, session, enabled: !!supabase, signedIn: !supabase || !!session };
}

/** Follows the session and magic links. Returns a stop function, like startIncoming. */
export function startAuth() {
  if (!supabase) return () => {};
  const auth = supabase.auth;
  // Fires once right away with the stored session (INITIAL_SESSION), then on every change.
  const { data } = auth.onAuthStateChange((_event, session) => set({ ready: true, session }));

  // A magic link opens linkly://?code=…; trade the code for a session.
  // shortcut: PKCE links only work on the phone that asked; if that confuses people, send only the code and delete this.
  const follow = (url: string | null) => {
    const code = url ? Linking.parse(url).queryParams?.code : null;
    if (typeof code !== 'string') return;
    void auth.exchangeCodeForSession(code).then(({ error }) => {
      if (error) toast.error('That sign-in link has expired or was opened on another device. Ask for a new code.');
    });
  };
  void Linking.getInitialURL().then(follow);
  const link = Linking.addEventListener('url', ({ url }) => follow(url));

  return () => {
    data.subscription.unsubscribe();
    link.remove();
  };
}

/** Emails a one-time code; the same email carries a magic link if the template includes one. */
export async function sendCode(email: string) {
  const { error } = await supabase!.auth.signInWithOtp({ email, options: { emailRedirectTo: Linking.createURL('/') } });
  if (error) throw error;
}

export async function verifyCode(email: string, token: string) {
  const { error } = await supabase!.auth.verifyOtp({ email, token, type: 'email' });
  if (error) throw error;
}

// shortcut: the local library isn't kept per user, so the next account on this phone sees it; upgrade with per-user keys or the Supabase repository.
export async function signOut() {
  await forgetPushToken();
  const { error } = (await supabase?.auth.signOut()) ?? {};
  if (error) toast.error("Couldn't sign out. Check your connection and try again.");
}

/** Deletes the signed-in user on the server (the delete-account function); their tables cascade. */
export async function deleteAccount() {
  const { error } = await supabase!.functions.invoke('delete-account', { method: 'POST' });
  if (error) {
    toast.error("Couldn't delete your account. Check your connection and try again.");
    return;
  }
  // The user no longer exists, so only drop the session on this phone; the router then shows sign-in.
  await supabase!.auth.signOut({ scope: 'local' });
  toast.success('Your account was deleted');
}
