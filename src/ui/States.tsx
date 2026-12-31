import React from 'react';
import { View, ActivityIndicator } from 'react-native';
import { color as C, space } from './theme';
import { Txt } from './Txt';
import { Button } from './Button';
import { Icon, IconName } from './Icon';

export function Loading({ label }: { label: string }) {
  return (
    <View style={{ paddingVertical: space.xxxl, alignItems: 'center', gap: space.md }} accessibilityLabel={label}>
      <ActivityIndicator color={C.ink} />
      <Txt v="small" c={C.muted}>{label}</Txt>
    </View>
  );
}

export function Empty({ icon, title, body, action }: { icon: IconName; title: string; body?: string; action?: { title: string; onPress: () => void; testID?: string } }) {
  return (
    <View style={{ paddingVertical: space.xxxl, paddingHorizontal: space.xl, alignItems: 'center', gap: space.sm }}>
      <Icon name={icon} size={36} c={C.faint} />
      <Txt v="heading" center>{title}</Txt>
      {body ? <Txt c={C.muted} center style={{ maxWidth: 420 }}>{body}</Txt> : null}
      {action ? <Button title={action.title} onPress={action.onPress} style={{ marginTop: space.md }} testID={action.testID} /> : null}
    </View>
  );
}

export function ErrorBox({ message, onRetry, retryLabel }: { message: string; onRetry?: () => void; retryLabel: string }) {
  return (
    <View accessibilityLiveRegion="polite" style={{ backgroundColor: C.lenaWash, borderRadius: 12, padding: space.lg, marginTop: space.lg, gap: space.sm }}>
      <Txt v="bodyStrong" c={C.lena}>{message}</Txt>
      {onRetry ? <Button title={retryLabel} variant="secondary" size="sm" onPress={onRetry} style={{ alignSelf: 'flex-start' }} /> : null}
    </View>
  );
}
