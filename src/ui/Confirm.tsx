import React, { createContext, useCallback, useContext, useState } from 'react';
import { View } from 'react-native';
import { Sheet } from './Sheet';
import { Txt } from './Txt';
import { Button } from './Button';
import { Field } from './Field';
import { color as C, space } from './theme';

interface Ask { title: string; body?: string; confirm: string; cancel: string; danger?: boolean; reasonLabel?: string }
type Resolver = (answer: { ok: boolean; reason?: string }) => void;
const Ctx = createContext<(a: Ask) => Promise<{ ok: boolean; reason?: string }>>(async () => ({ ok: false }));

/**
 * One confirmation dialog that behaves the same on web and phones
 * (Alert.alert with buttons does nothing on web, which broke delete before).
 */
export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [ask, setAsk] = useState<(Ask & { resolve: Resolver }) | null>(null);
  const [reason, setReason] = useState('');
  const confirm = useCallback((a: Ask) => new Promise<{ ok: boolean; reason?: string }>((resolve) => { setReason(''); setAsk({ ...a, resolve }); }), []);
  const close = (ok: boolean) => { ask?.resolve({ ok, reason: reason.trim() }); setAsk(null); };
  const needsReason = !!ask?.reasonLabel;
  return (
    <Ctx.Provider value={confirm}>
      {children}
      <Sheet visible={!!ask} title={ask?.title ?? ''} onClose={() => close(false)} closeLabel={ask?.cancel}>
        {ask?.body ? <Txt c={C.inkSoft} style={{ marginBottom: space.lg }}>{ask.body}</Txt> : null}
        {needsReason ? <Field label={ask!.reasonLabel!} value={reason} onChangeText={setReason} autoFocus testID="confirm-reason" /> : null}
        <View style={{ flexDirection: 'row', gap: space.md, justifyContent: 'flex-end' }}>
          <Button title={ask?.cancel ?? ''} variant="secondary" onPress={() => close(false)} testID="confirm-cancel" />
          <Button title={ask?.confirm ?? ''} variant={ask?.danger ? 'danger' : 'primary'} disabled={needsReason && !reason.trim()} onPress={() => close(true)} testID="confirm-ok" />
        </View>
      </Sheet>
    </Ctx.Provider>
  );
}

export const useConfirm = () => useContext(Ctx);
