import React, { useState } from 'react';
import { View, ScrollView, Image } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Txt, Button, color as C, space, useLayout, Segmented } from '../../ui';
import { useI18n } from '../../lib/i18n';
import { friendlyError } from '../../lib/errors';
import { signInWithGoogle } from './auth';
import { InstallButton } from '../install/InstallButton';

/** The first screen. Shows what the app does in the shopkeeper's words, then one way in. */
export function LoginScreen() {
  const { t, lang, setLang } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const insets = useSafeAreaInsets();
  const { wide } = useLayout();

  const go = async () => {
    setError(''); setBusy(true);
    try { await signInWithGoogle(); } catch (e) { setError(friendlyError(e)); } finally { setBusy(false); }
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.paper }} contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + space.xl, paddingBottom: insets.bottom + space.xl, paddingHorizontal: space.xl, justifyContent: 'center' }}>
      <View style={{ width: '100%', maxWidth: 460, alignSelf: 'center' }}>
        <View style={{ alignSelf: 'flex-end', width: 180, marginBottom: space.xxl }}>
          <Segmented label={t('language')} value={lang} onChange={setLang} options={[{ value: 'en', label: 'English' }, { value: 'hi', label: 'हिन्दी' }]} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, marginBottom: space.xl }}>
          <Image source={require('../../../assets/logo-mark.png')} style={{ width: 44, height: 44 }} accessibilityIgnoresInvertColors />
          <Txt v="title">{t('app_name')}</Txt>
        </View>
        <Txt v={wide ? 'display' : 'title'} style={{ marginBottom: space.md }}>{t('login_title')}</Txt>
        <Txt c={C.inkSoft} style={{ marginBottom: space.xxl }}>{t('login_body')}</Txt>
        <Button title={busy ? t('login_wait') : t('login_google')} icon="google" size="lg" full loading={busy} onPress={go} testID="google-sign-in" />
        {error ? <Txt c={C.lena} style={{ marginTop: space.md }} accessibilityLiveRegion="polite">{error}</Txt> : null}
        <Txt v="small" c={C.muted} style={{ marginTop: space.lg }}>{t('login_terms')}</Txt>
        <View style={{ marginTop: space.xxl, alignItems: 'flex-start' }}><InstallButton /></View>
      </View>
    </ScrollView>
  );
}
