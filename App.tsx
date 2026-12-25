import React from 'react';
import { View, ActivityIndicator, Platform } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts, Mukta_400Regular, Mukta_500Medium, Mukta_600SemiBold, Mukta_700Bold } from '@expo-google-fonts/mukta';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { I18nProvider, useT } from './src/lib/i18n';
import { ToastProvider, ConfirmProvider, ErrorBox, color as C } from './src/ui';
import { SessionProvider, useSession } from './src/app/session';
import { RouterProvider } from './src/app/router';
import { AppShell } from './src/app/AppShell';
import { LoginScreen } from './src/modules/shop/LoginScreen';
import { SetupScreen } from './src/modules/shop/SetupScreen';
import { logAppVisit, logJourney } from './src/lib/siteVisit';

function Gate() {
  const s = useSession();
  const t = useT();
  if (s.loading) return <Splash />;
  if (!s.session) return <LoginScreen />;
  if (s.error && !s.profile) return <View style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: C.paper }}><ErrorBox message={s.error} onRetry={s.refresh} retryLabel={t('retry')} /></View>;
  if (!s.profile?.business_id || !s.shop) return <SetupScreen email={s.session.user.email ?? ''} onDone={s.refresh} onSignOut={s.signOut} />;
  return <RouterProvider key={s.shop.id}><AppShell /></RouterProvider>;
}

function Splash() {
  return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: C.paper }}><ActivityIndicator color={C.ink} /></View>;
}

export default function App() {
  const [fontsLoaded, fontsError] = useFonts({ Mukta_400Regular, Mukta_500Medium, Mukta_600SemiBold, Mukta_700Bold, ...MaterialCommunityIcons.font });
  // If a font can't load, open the app with the system font instead of waiting forever.
  const fontsReady = fontsLoaded || !!fontsError;
  // Count the first load of the web app in the owner funnel (web only, once per session).
  React.useEffect(() => { logAppVisit(); logJourney('page_view', 'session'); }, []);
  // Web: show the focus ring only for keyboard users, so a tap/click leaves no box behind.
  React.useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const el = document.createElement('style');
    el.textContent = ':focus:not(:focus-visible){outline:none !important;}';
    document.head.appendChild(el);
    return () => { el.remove(); };
  }, []);
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      {!fontsReady ? <Splash /> : (
        <I18nProvider>
          <ToastProvider>
            <ConfirmProvider>
              <SessionProvider>
                <Gate />
              </SessionProvider>
            </ConfirmProvider>
          </ToastProvider>
        </I18nProvider>
      )}
    </SafeAreaProvider>
  );
}
