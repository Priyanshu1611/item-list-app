import React from 'react';
import { Modal, View, Pressable, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color as C, radius, space } from './theme';
import { Txt } from './Txt';
import { IconButton } from './Button';
import { useLayout } from './useLayout';

interface Props {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  closeLabel?: string;
}

/** Bottom sheet on phones, a centred panel on wide screens. Escape and the backdrop close it. */
export function Sheet({ visible, title, onClose, children, footer, closeLabel = 'Close' }: Props) {
  const { wide } = useLayout();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType={wide ? 'fade' : 'slide'} onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <View style={{ flex: 1, justifyContent: wide ? 'center' : 'flex-end', alignItems: 'center' }}>
          <Pressable accessibilityLabel={closeLabel} onPress={onClose} style={{ position: 'absolute', inset: 0, top: 0, left: 0, right: 0, bottom: 0, backgroundColor: C.overlay } as any} />
          <View
            accessibilityViewIsModal
            style={{
              backgroundColor: C.paper, width: '100%', maxWidth: wide ? 560 : undefined, maxHeight: wide ? '86%' : '92%',
              borderTopLeftRadius: radius.lg + 4, borderTopRightRadius: radius.lg + 4,
              borderBottomLeftRadius: wide ? radius.lg + 4 : 0, borderBottomRightRadius: wide ? radius.lg + 4 : 0,
              paddingBottom: wide ? space.lg : insets.bottom + space.sm,
            }}
          >
            {!wide ? <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: C.line, marginTop: space.sm }} /> : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: space.xl, paddingRight: space.sm, paddingTop: space.sm }}>
              <Txt v="heading" style={{ flex: 1 }} accessibilityRole="header">{title}</Txt>
              <IconButton icon="close" label={closeLabel} onPress={onClose} testID="sheet-close" />
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: space.xl, paddingBottom: space.lg }}>
              {children}
            </ScrollView>
            {footer ? <View style={{ paddingHorizontal: space.xl, paddingTop: space.sm }}>{footer}</View> : null}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
