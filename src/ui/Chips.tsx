import React from 'react';
import { Pressable, ScrollView, View, Platform } from 'react-native';
import { color as C, radius, space } from './theme';
import { Txt } from './Txt';

/** Single-choice chips that wrap (forms) or scroll sideways (filters). */
export function Chips<T extends string | number>({ options, value, onChange, scroll, label, testPrefix }: {
  options: { value: T; label: string }[]; value: T | null; onChange: (v: T) => void; scroll?: boolean; label: string; testPrefix?: string;
}) {
  const items = options.map((o) => {
    const on = o.value === value;
    return (
      <Pressable key={String(o.value)} testID={testPrefix ? `${testPrefix}-${o.value}` : undefined} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => onChange(o.value)}
        style={({ focused, hovered }: any) => [
          { minHeight: 36, paddingHorizontal: space.md, borderRadius: radius.pill, justifyContent: 'center',
            backgroundColor: on ? C.ink : hovered ? C.sunk : C.surface, borderWidth: 1, borderColor: on ? C.ink : C.line },
          Platform.OS === 'web' && focused && { outlineColor: C.focus, outlineWidth: 2, outlineStyle: 'solid' } as any,
        ]}>
        <Txt v="smallStrong" c={on ? C.white : C.inkSoft}>{o.label}</Txt>
      </Pressable>
    );
  });
  if (scroll) return <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="radiogroup" accessibilityLabel={label} contentContainerStyle={{ gap: space.sm, paddingVertical: 2 }}>{items}</ScrollView>;
  return <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>{items}</View>;
}
