import React, { useState } from 'react';
import { View, ScrollView, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Txt, Button, Field, Icon, color as C, space, radius } from '../../ui';
import { useT } from '../../lib/i18n';
import { friendlyError } from '../../lib/errors';
import { createShop, joinShop } from './api';

export function SetupScreen({ email, onDone, onSignOut }: { email: string; onDone: () => void; onSignOut: () => void }) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<'create' | 'join'>('create');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setError('');
    if (mode === 'create' && !name.trim()) return setError(t('need_name'));
    if (mode === 'join' && !code.trim()) return setError(t('need_code'));
    setBusy(true);
    try {
      if (mode === 'create') await createShop(name.trim()); else await joinShop(code.trim());
      onDone();
    } catch (e) { setError(friendlyError(e)); } finally { setBusy(false); }
  };

  const Choice = ({ value, title, body, icon }: { value: 'create' | 'join'; title: string; body: string; icon: any }) => {
    const on = mode === value;
    return (
      <Pressable testID={`setup-${value}`} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => { setMode(value); setError(''); }}
        style={{ flexDirection: 'row', gap: space.md, padding: space.lg, borderRadius: radius.lg, backgroundColor: C.surface, borderWidth: 2, borderColor: on ? C.ink : 'transparent' }}>
        <Icon name={icon} c={on ? C.ink : C.muted} />
        <View style={{ flex: 1 }}>
          <Txt v="bodyStrong">{title}</Txt>
          <Txt v="small" c={C.muted}>{body}</Txt>
        </View>
      </Pressable>
    );
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.paper }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: space.xl, paddingTop: insets.top + space.xl }}>
      <View style={{ width: '100%', maxWidth: 480, alignSelf: 'center', gap: space.md }}>
        <Txt v="title">{t('setup_title')}</Txt>
        <Txt v="small" c={C.muted} style={{ marginBottom: space.md }}>{t('signed_in_as', { email })}</Txt>
        <Choice value="create" title={t('setup_create')} body={t('setup_create_body')} icon="storefront-outline" />
        <Choice value="join" title={t('setup_join')} body={t('setup_join_body')} icon="account-plus-outline" />
        <View style={{ marginTop: space.lg }}>
          {mode === 'create'
            ? <Field label={t('shop_name')} placeholder={t('shop_name_ph')} value={name} onChangeText={setName} error={error || null} onSubmitEditing={submit} returnKeyType="done" autoCapitalize="words" testID="shop-name" />
            : <Field label={t('join_code')} placeholder={t('join_code_ph')} value={code} onChangeText={(v) => setCode(v.toUpperCase())} error={error || null} autoCapitalize="characters" autoCorrect={false} onSubmitEditing={submit} returnKeyType="done" testID="join-code" />}
          <Button title={mode === 'create' ? t('create_shop') : t('join_shop')} size="lg" full loading={busy} onPress={submit} testID="setup-submit" />
          <Button title={t('sign_out')} variant="ghost" onPress={onSignOut} style={{ marginTop: space.md, alignSelf: 'center' }} />
        </View>
      </View>
    </ScrollView>
  );
}
