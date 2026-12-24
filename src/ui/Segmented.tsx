import React from 'react';
import { Pressable, View, Platform } from 'react-native';
import { color as C, radius, space } from './theme';
import { Txt } from './Txt';

export interface SegOption<T extends string> { value: T; label: string; activeBg?: string; activeFg?: string; testID?: string }

/** Two to four mutually exclusive choices, e.g. GST bill / Non-GST bill. */
export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: SegOption<T>[]; onChange: (v: T) => void; label: string }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', backgroundColor: C.sunk, borderRadius: radius.md, padding: 3, gap: 3 }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            testID={o.testID}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            onPress={() => onChange(o.value)}
            style={({ focused }: any) => [
              { flex: 1, minHeight: 40, borderRadius: radius.md - 2, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.sm,
                backgroundColor: on ? o.activeBg ?? C.surface : 'transparent' },
              Platform.OS === 'web' && focused && { outlineColor: C.focus, outlineWidth: 2, outlineStyle: 'solid' } as any,
            ]}
          >
            <Txt v="smallStrong" c={on ? o.activeFg ?? C.ink : C.muted} numberOfLines={1}>{o.label}</Txt>
          </Pressable>
        );
      })}
    </View>
  );
}
