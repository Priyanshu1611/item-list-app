import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color as C, radius, space } from './theme';
import { Txt } from './Txt';
import { Button } from './Button';

type ToastMsg = { text: string; tone: 'ok' | 'error'; action?: { label: string; onPress: () => void } };
const Ctx = createContext<(m: ToastMsg) => void>(() => {});

/** Short confirmations ("Bill saved") at the top, so they never cover bottom action buttons. Announced to screen readers. */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [msg, setMsg] = useState<ToastMsg | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const insets = useSafeAreaInsets();
  const show = useCallback((m: ToastMsg) => {
    setMsg(m);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setMsg(null), m.action ? 6000 : 3200);
  }, []);
  return (
    <Ctx.Provider value={show}>
      {children}
      {msg ? (
        <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, top: insets.top + space.md, alignItems: 'center', paddingHorizontal: space.lg }}>
          <View accessibilityLiveRegion="polite" accessibilityRole="alert" style={{ backgroundColor: msg.tone === 'error' ? C.lena : C.ink, borderRadius: radius.md, paddingVertical: space.md, paddingHorizontal: space.lg, maxWidth: 520, flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <Txt c={C.white} style={{ flexShrink: 1 }}>{msg.text}</Txt>
            {msg.action ? <Button title={msg.action.label} size="sm" variant="brand" onPress={() => { msg.action!.onPress(); setMsg(null); }} /> : null}
          </View>
        </View>
      ) : null}
    </Ctx.Provider>
  );
}

export function useToast() {
  const show = useContext(Ctx);
  return {
    ok: (text: string, action?: ToastMsg['action']) => show({ text, tone: 'ok', action }),
    error: (text: string) => show({ text, tone: 'error' }),
  };
}
