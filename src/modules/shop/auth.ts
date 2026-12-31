import * as WebBrowser from 'expo-web-browser';
import * as AuthSession from 'expo-auth-session';
import { Platform } from 'react-native';
import { supabase } from '../../lib/supabase';

WebBrowser.maybeCompleteAuthSession();

/** Email sign-in (magic link). Works inside Instagram/WhatsApp webviews because the
 *  link in the email opens in the phone's real browser, sidestepping Google's
 *  embedded-webview block. Free on Supabase; creates the account on first use. */
export async function signInWithEmailLink(email: string) {
  const redirectTo = Platform.OS === 'web'
    ? `${window.location.origin}/app`
    : AuthSession.makeRedirectUri({ native: 'pricelist://' });
  const { error } = await supabase.auth.signInWithOtp({
    email: email.trim(),
    options: { emailRedirectTo: redirectTo, shouldCreateUser: true },
  });
  if (error) throw error;
}

export async function signInWithGoogle() {
  // On web, come back to the app on whichever address it is open on (localhost,
  // the Vercel URL, or a custom domain later). The site's root is the public home
  // page, so the app lives at /app. The address must also be listed in
  // Supabase Auth > URL configuration > Redirect URLs.
  const redirectTo = Platform.OS === 'web'
    ? `${window.location.origin}/app`
    : AuthSession.makeRedirectUri({ native: 'pricelist://' });

  if (Platform.OS === 'web') {
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } });
    if (error) throw error;
    return;
  }

  const { data, error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo, skipBrowserRedirect: true } });
  if (error) throw error;
  if (!data.url) throw new Error('Sign in did not start. Try again.');
  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type === 'success' && result.url) {
    const fragment = result.url.split('#')[1] ?? '';
    const params = Object.fromEntries(new URLSearchParams(fragment));
    if (params.access_token && params.refresh_token) {
      const { error: sessionError } = await supabase.auth.setSession({ access_token: params.access_token, refresh_token: params.refresh_token });
      if (sessionError) throw sessionError;
    }
  }
}
