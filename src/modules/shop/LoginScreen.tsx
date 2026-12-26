import React, { useEffect, useState } from 'react';
import { View, ScrollView, Image, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Txt, Button, Field, Icon, color as C, space, radius, useLayout, useToast, Segmented } from '../../ui';
import { useI18n } from '../../lib/i18n';
import { friendlyError } from '../../lib/errors';
import { isInAppBrowser } from '../../lib/inAppBrowser';
import { signInWithGoogle, signInWithEmailLink } from './auth';
import { InstallButton } from '../install/InstallButton';
import { DemoBillScreen } from '../demo/DemoBillScreen';
import { logJourney } from '../../lib/siteVisit';

/** The first screen. Shows what the app does, then the ways in: Google, or an
 *  email sign-in link that works even inside Instagram/WhatsApp in-app browsers. */
export function LoginScreen() {
  const { t, lang, setLang } = useI18n();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [email, setEmail] = useState('');
  const [emailBusy, setEmailBusy] = useState(false);
  const [sentTo, setSentTo] = useState('');
  const insets = useSafeAreaInsets();
  const { wide } = useLayout();
  const inApp = Platform.OS === 'web' && isInAppBrowser();
  const [demo, setDemo] = useState(false);
  // Logged here, not inside the demo, so modules/demo never pulls in the Supabase client.
  useEffect(() => { if (demo) logJourney('demo_open', 'session'); }, [demo]);

  const go = async () => {
    setError(''); setBusy(true);
    try { await signInWithGoogle(); } catch (e) { setError(friendlyError(e)); } finally { setBusy(false); }
  };

  const sendLink = async () => {
    const e = email.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) { setError(t('login_email_invalid')); return; }
    setError(''); setEmailBusy(true);
    try { await signInWithEmailLink(e); setSentTo(e); } catch (err) { setError(friendlyError(err)); } finally { setEmailBusy(false); }
  };

  const copyLink = async () => {
    try {
      const url = `${window.location.origin}/app`;
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(url);
      toast.ok(t('link_copied'));
    } catch { /* clipboard may be blocked in some in-app browsers */ }
  };

  const trust = [t('trust_free'), t('trust_nocard'), t('trust_private'), t('trust_delete')];

  if (demo) return <DemoBillScreen onExit={() => setDemo(false)} />;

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
        <Txt c={C.inkSoft} style={{ marginBottom: space.xl }}>{t('login_body')}</Txt>

        {sentTo ? (
          <View style={{ backgroundColor: C.milaWash, borderRadius: radius.lg, padding: space.lg, gap: space.sm }} testID="login-email-sent">
            <Icon name="email-check-outline" c={C.mila} />
            <Txt v="bodyStrong" c={C.mila}>{t('login_email_sent_title')}</Txt>
            <Txt v="small" c={C.inkSoft}>{t('login_email_sent', { email: sentTo })}</Txt>
          </View>
        ) : (
          <>
            {inApp ? (
              <View style={{ backgroundColor: C.brandWash, borderRadius: radius.lg, padding: space.lg, gap: space.sm, marginBottom: space.lg }} testID="login-inapp">
                <Txt v="bodyStrong" c={C.brandDeep}>{t('inapp_title')}</Txt>
                <Txt v="small" c={C.inkSoft}>{t('inapp_body')}</Txt>
                <Button title={t('copy_link')} icon="content-copy" size="sm" variant="secondary" onPress={copyLink} testID="login-copy-link" style={{ alignSelf: 'flex-start' }} />
              </View>
            ) : null}

            <Button title={busy ? t('login_wait') : t('login_google')} icon="google" size="lg" full loading={busy} onPress={go} testID="google-sign-in" />

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, marginVertical: space.lg }}>
              <View style={{ flex: 1, height: 1, backgroundColor: C.line }} />
              <Txt v="small" c={C.muted}>{t('login_or')}</Txt>
              <View style={{ flex: 1, height: 1, backgroundColor: C.line }} />
            </View>

            <Field label={t('login_email_label')} placeholder={t('login_email_ph')} value={email} onChangeText={setEmail}
              keyboardType="email-address" autoCapitalize="none" autoComplete="email" testID="login-email" />
            <Button title={t('login_email_btn')} icon="email-outline" variant="secondary" size="lg" full loading={emailBusy} onPress={sendLink} testID="login-email-send" style={{ marginTop: space.sm }} />
          </>
        )}

        {error ? <Txt c={C.lena} style={{ marginTop: space.md }} accessibilityLiveRegion="polite">{error}</Txt> : null}

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.xl }} testID="login-trust">
          {trust.map((item) => (
            <View key={item} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Icon name="check-circle" c={C.mila} size={14} />
              <Txt v="tiny" c={C.muted}>{item}</Txt>
            </View>
          ))}
        </View>

        <Txt v="small" c={C.muted} style={{ marginTop: space.lg }}>{t('login_terms')}</Txt>
        <Button title={t('try_demo')} icon="storefront-outline" variant="secondary" full onPress={() => setDemo(true)} testID="try-demo" style={{ marginTop: space.lg }} />
        <View style={{ marginTop: space.xl, alignItems: 'flex-start' }}><InstallButton /></View>
      </View>
    </ScrollView>
  );
}
