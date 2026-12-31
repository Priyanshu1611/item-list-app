import React from 'react';
import { View, ScrollView, RefreshControl, KeyboardAvoidingView, Platform, StyleProp, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color as C, space, CONTENT_MAX } from './theme';
import { Txt } from './Txt';
import { IconButton } from './Button';
import { useLayout } from './useLayout';

interface Props {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  actions?: React.ReactNode;
  children: React.ReactNode;
  scroll?: boolean;
  onRefresh?: () => void;
  refreshing?: boolean;
  footer?: React.ReactNode;    // sticky bottom area (e.g. bill total bar)
  maxWidth?: number;
  contentStyle?: StyleProp<ViewStyle>;
  backLabel?: string;
}

/** Every screen: a plain header (title left, actions right), content, optional sticky footer. */
export function Screen({ title, subtitle, onBack, actions, children, scroll = true, onRefresh, refreshing, footer, maxWidth = CONTENT_MAX, contentStyle, backLabel = 'Back' }: Props) {
  const insets = useSafeAreaInsets();
  const { wide } = useLayout();
  const padX = wide ? space.xxl : space.lg;
  const header = (
    <View style={{ paddingTop: (wide ? space.lg : insets.top + space.sm), paddingBottom: space.sm, backgroundColor: C.paper }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs, maxWidth, width: '100%', alignSelf: 'center', paddingLeft: padX - (onBack ? space.sm : 0), paddingRight: padX }}>
        {onBack ? <IconButton icon="arrow-left" label={backLabel} onPress={onBack} testID="back" /> : null}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt v={wide ? 'title' : 'heading'} numberOfLines={1} accessibilityRole="header">{title}</Txt>
          {subtitle ? <Txt v="small" c={C.muted} numberOfLines={1}>{subtitle}</Txt> : null}
        </View>
        {actions ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>{actions}</View> : null}
      </View>
    </View>
  );
  const inner = <View style={[{ maxWidth, width: '100%', alignSelf: 'center', paddingHorizontal: padX, paddingBottom: space.xxl, gap: space.md }, contentStyle]}>{children}</View>;
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.paper }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {header}
      {scroll ? (
        <ScrollView
          style={{ flex: 1 }}
          keyboardShouldPersistTaps="handled"
          refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} /> : undefined}
        >
          {inner}
        </ScrollView>
      ) : <View style={{ flex: 1 }}>{inner}</View>}
      {footer ? <View style={{ paddingBottom: wide ? 0 : insets.bottom }}>{footer}</View> : null}
    </KeyboardAvoidingView>
  );
}

/** A quiet group: a small heading and rows separated by hairlines on one white surface. */
export function Group({ title, children, right, style }: { title?: string; children: React.ReactNode; right?: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ marginTop: space.xl }, style]}>
      {title || right ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', marginBottom: space.sm }}>
          {title ? <Txt v="smallStrong" c={C.muted}>{title}</Txt> : <View />}
          {right}
        </View>
      ) : null}
      <View style={{ backgroundColor: C.surface, borderRadius: 12, overflow: 'hidden' }}>{children}</View>
    </View>
  );
}

export function Divider({ inset = 0 }: { inset?: number }) {
  return <View style={{ height: 1, backgroundColor: C.line, marginLeft: inset }} />;
}
