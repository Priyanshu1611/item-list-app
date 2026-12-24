import React from 'react';
import { Pressable, ActivityIndicator, View, StyleProp, ViewStyle, Platform } from 'react-native';
import { color as C, radius, space } from './theme';
import { Txt } from './Txt';
import { Icon, IconName } from './Icon';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'brand';
type Size = 'md' | 'lg' | 'sm';

const look: Record<Variant, { bg: string; fg: string; border?: string; pressed: string }> = {
  primary: { bg: C.ink, fg: C.white, pressed: '#2B3846' },
  secondary: { bg: C.surface, fg: C.ink, border: C.line, pressed: C.sunk },
  ghost: { bg: 'transparent', fg: C.ink, pressed: C.sunk },
  danger: { bg: C.surface, fg: C.lena, border: '#E9B8B4', pressed: C.lenaWash },
  brand: { bg: C.brand, fg: C.white, pressed: C.brandPressed },
};
const pad: Record<Size, { h: number; px: number; text: 'bodyStrong' | 'smallStrong' }> = {
  sm: { h: 36, px: space.md, text: 'smallStrong' },
  md: { h: 46, px: space.lg, text: 'bodyStrong' },
  lg: { h: 54, px: space.xl, text: 'bodyStrong' },
};

export interface ButtonProps {
  title: string;
  onPress?: () => void;
  variant?: Variant;
  size?: Size;
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  full?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  testID?: string;
}

export function Button({ title, onPress, variant = 'primary', size = 'md', icon, loading, disabled, full, style, accessibilityLabel, testID }: ButtonProps) {
  const l = look[variant];
  const p = pad[size];
  const off = disabled || loading;
  return (
    <Pressable
      testID={testID}
      onPress={off ? undefined : onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      style={({ pressed, hovered, focused }: any) => [
        {
          minHeight: p.h, paddingHorizontal: p.px, borderRadius: radius.md,
          backgroundColor: pressed || hovered ? l.pressed : l.bg,
          borderWidth: l.border ? 1 : 0, borderColor: l.border,
          flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm,
          opacity: off && !loading ? 0.45 : 1,
          alignSelf: full ? 'stretch' : 'auto',
        },
        Platform.OS === 'web' && focused && { outlineColor: C.focus, outlineWidth: 2, outlineStyle: 'solid', outlineOffset: 2 } as any,
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={l.fg} size="small" /> : icon ? <Icon name={icon} size={20} c={l.fg} /> : null}
      <View><Txt v={p.text} c={l.fg} numberOfLines={1}>{title}</Txt></View>
    </Pressable>
  );
}

/** Round icon-only button with a required label for screen readers. */
export function IconButton({ icon, label, onPress, c = C.ink, size = 22, testID }: { icon: IconName; label: string; onPress: () => void; c?: string; size?: number; testID?: string }) {
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      style={({ pressed, hovered, focused }: any) => [
        { width: 44, height: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed || hovered ? C.sunk : 'transparent' },
        Platform.OS === 'web' && focused && { outlineColor: C.focus, outlineWidth: 2, outlineStyle: 'solid' } as any,
      ]}
    >
      <Icon name={icon} size={size} c={c} />
    </Pressable>
  );
}
