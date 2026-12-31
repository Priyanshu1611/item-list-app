import React from 'react';
import { Pressable, View, Platform } from 'react-native';
import { color as C, space } from './theme';
import { Txt } from './Txt';
import { Icon, IconName } from './Icon';

interface Props {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  rightText?: string;
  rightColor?: string;
  rightSub?: string;
  icon?: IconName;
  onPress?: () => void;
  chevron?: boolean;
  testID?: string;
  leading?: React.ReactNode;
  accessibilityLabel?: string;
}

/** List row: highlights on press instead of shrinking. */
export function Row({ title, subtitle, right, rightText, rightColor = C.ink, rightSub, icon, onPress, chevron, testID, leading, accessibilityLabel }: Props) {
  const body = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 60, paddingVertical: space.sm, paddingHorizontal: space.lg }}>
      {leading ?? (icon ? <Icon name={icon} c={C.inkSoft} /> : null)}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt v="bodyStrong" numberOfLines={1}>{title}</Txt>
        {subtitle ? <Txt v="small" c={C.muted} numberOfLines={1}>{subtitle}</Txt> : null}
      </View>
      {right}
      {rightText !== undefined ? (
        <View style={{ alignItems: 'flex-end' }}>
          <Txt v="bodyStrong" c={rightColor} num>{rightText}</Txt>
          {rightSub ? <Txt v="tiny" c={rightColor === C.ink ? C.muted : rightColor}>{rightSub}</Txt> : null}
        </View>
      ) : null}
      {chevron ? <Icon name="chevron-right" c={C.faint} /> : null}
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed, hovered, focused }: any) => [
        { backgroundColor: pressed ? C.sunk : hovered ? '#F7F8F5' : C.surface },
        Platform.OS === 'web' && focused && { outlineColor: C.focus, outlineWidth: 2, outlineStyle: 'solid', outlineOffset: -2 } as any,
      ]}
    >
      {body}
    </Pressable>
  );
}
