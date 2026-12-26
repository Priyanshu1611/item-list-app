import React, { forwardRef, useState } from 'react';
import { TextInput, TextInputProps, View, Platform } from 'react-native';
import { color as C, radius, space, type } from './theme';
import { Txt } from './Txt';

interface Props extends TextInputProps {
  label: string;
  error?: string | null;
  hint?: string;
  prefix?: string;
  suffix?: string;
  compact?: boolean;
}

/** Labelled input. The label stays visible (never placeholder-only) and errors sit under the field. */
export const Field = forwardRef<TextInput, Props>(function Field({ label, error, hint, prefix, suffix, compact, style, onFocus, onBlur, ...rest }, ref) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ marginBottom: compact ? space.sm : space.lg }}>
      <Txt v="smallStrong" c={C.inkSoft} style={{ marginBottom: space.xs }} nativeID={rest.nativeID ? rest.nativeID + '-label' : undefined}>{label}</Txt>
      <View
        style={{
          flexDirection: 'row', alignItems: 'center', minHeight: 48, borderRadius: radius.md,
          backgroundColor: C.surface, borderWidth: focused ? 2 : 1,
          borderColor: error ? C.lena : focused ? C.ink : C.line,
          paddingHorizontal: focused ? space.md - 1 : space.md,
        }}
      >
        {prefix ? <Txt c={C.muted} style={{ marginRight: space.xs }}>{prefix}</Txt> : null}
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          placeholderTextColor={C.faint}
          onFocus={(e) => { setFocused(true); onFocus?.(e); }}
          onBlur={(e) => { setFocused(false); onBlur?.(e); }}
          style={[type.body, { flex: 1, color: C.ink, paddingVertical: 10, minWidth: 0 }, Platform.OS === 'web' && ({ outlineStyle: 'none' } as any), style]}
          {...rest}
        />
        {suffix ? <Txt c={C.muted} style={{ marginLeft: space.xs }}>{suffix}</Txt> : null}
      </View>
      {error ? <Txt v="small" c={C.lena} style={{ marginTop: space.xs }} accessibilityLiveRegion="polite">{error}</Txt>
        : hint ? <Txt v="small" c={C.muted} style={{ marginTop: space.xs }}>{hint}</Txt> : null}
    </View>
  );
});
