import React, { useState } from 'react';
import { View } from 'react-native';
import { Sheet, Field, Button, Txt, Divider, color as C, space } from '../../ui';
import { useT } from '../../lib/i18n';
import { invalidate } from '../../lib/query';
import { friendlyError } from '../../lib/errors';
import { parseAmount } from '../../lib/format';
import { Item, adjustStock, updateItem } from './api';

/** One-tap "track everything": turns stock tracking on for every item and lets the
 *  owner type the opening count for each in a quick list. Empty count = tracked at 0. */
export function InventorySetupSheet({ visible, items, onClose, onDone }: { visible: boolean; items: Item[]; onClose: () => void; onDone: () => void }) {
  const t = useT();
  const [qty, setQty] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const save = async () => {
    setError(''); setBusy(true);
    try {
      await Promise.all(items.map((i) => {
        const a = parseAmount(qty[i.id] ?? '');
        if (a && a > 0) return adjustStock(i.id, a, 'opening', t('stk_opening'));
        if (!i.track_stock) return updateItem(i.id, { track_stock: true });
        return Promise.resolve();
      }));
      invalidate('items', 'stock', 'home');
      onDone();
    } catch (e) { setError(friendlyError(e)); } finally { setBusy(false); }
  };

  return (
    <Sheet visible={visible} title={t('inv_setup_title')} onClose={onClose} closeLabel={t('close')}
      footer={<Button title={t('inv_setup_save')} full size="lg" loading={busy} onPress={save} testID="inv-setup-save" />}>
      <View style={{ gap: space.sm }}>
        <Txt v="small" c={C.muted} style={{ marginBottom: space.sm }}>{t('inv_setup_body')}</Txt>
        {items.map((i, idx) => (
          <View key={i.id}>
            {idx > 0 ? <Divider /> : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.xs }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt numberOfLines={1}>{i.name}</Txt>
                <Txt v="tiny" c={C.muted}>{i.unit}</Txt>
              </View>
              <View style={{ width: 120 }}>
                <Field label="" compact placeholder="0" suffix={i.unit} keyboardType="decimal-pad"
                  value={qty[i.id] ?? ''} onChangeText={(v) => setQty((q) => ({ ...q, [i.id]: v }))} testID={`inv-setup-${i.name}`} />
              </View>
            </View>
          </View>
        ))}
        {error ? <Txt c={C.lena} style={{ marginTop: space.sm }}>{error}</Txt> : null}
      </View>
    </Sheet>
  );
}
