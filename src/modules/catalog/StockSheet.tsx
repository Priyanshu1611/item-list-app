import React, { useState } from 'react';
import { View } from 'react-native';
import { Sheet, Segmented, Field, Button, Txt, Divider, Loading, useToast, color as C, space, radius } from '../../ui';
import { useT } from '../../lib/i18n';
import { useQuery, invalidate } from '../../lib/query';
import { friendlyError } from '../../lib/errors';
import { shortDate, parseAmount } from '../../lib/format';
import { Item, StockMovement, adjustStock, listStockMovements, isLowStock, isOutOfStock } from './api';

const KIND_KEY: Record<string, string> = {
  opening: 'stk_opening', purchase: 'stk_received', sale: 'stk_sold', adjust: 'stk_adjusted', return: 'stk_returned', cancel: 'stk_bill_cancelled',
};

/** Per-item stock: current quantity, an Add/Reduce form, and the movement history. */
export function StockSheet({ item, onClose, onChanged }: { item: Item | null; onClose: () => void; onChanged: () => void }) {
  const t = useT();
  const toast = useToast();
  const [dir, setDir] = useState<'add' | 'reduce'>('add');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const moves = useQuery(item ? `stock:moves:${item.id}` : null, () => listStockMovements(item!.id));

  React.useEffect(() => { if (item) { setDir('add'); setAmount(''); setNote(''); } }, [item?.id]);

  const save = async () => {
    const a = parseAmount(amount);
    if (!a || a <= 0) { toast.error(t('stk_amount_needed')); return; }
    setBusy(true);
    try {
      await adjustStock(item!.id, dir === 'add' ? a : -a, 'adjust', note.trim() || null);
      invalidate('items', 'stock', 'home');
      toast.ok(t('stk_saved'));
      setAmount(''); setNote('');
      moves.reload();
      onChanged();
    } catch (e) { toast.error(friendlyError(e)); } finally { setBusy(false); }
  };

  const tone = item && isOutOfStock(item) ? C.lena : item && isLowStock(item) ? C.lena : C.ink;

  return (
    <Sheet visible={!!item} title={item?.name ?? ''} onClose={onClose} closeLabel={t('close')}
      footer={<Button title={t('save')} full size="lg" loading={busy} onPress={save} testID="stock-save" />}>
      {item ? (
        <View style={{ gap: space.lg }}>
          <View style={{ backgroundColor: C.surface, borderRadius: radius.lg, padding: space.lg, gap: 2 }}>
            <Txt v="small" c={C.muted}>{t('stk_in_stock')}</Txt>
            <Txt v="display" c={tone} num testID="stock-qty">{item.stock_qty} {item.unit}</Txt>
            {isOutOfStock(item) ? <Txt v="small" c={C.lena}>{t('stk_out')}</Txt>
              : isLowStock(item) ? <Txt v="small" c={C.lena}>{t('stk_low')}</Txt> : null}
          </View>
          <Segmented label={t('stk_change')} value={dir} onChange={setDir}
            options={[{ value: 'add', label: t('stk_add'), testID: 'stock-dir-add' }, { value: 'reduce', label: t('stk_reduce'), testID: 'stock-dir-reduce' }]} />
          <Field label={t('quantity')} suffix={item.unit} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" autoFocus testID="stock-amount" />
          <Field label={t('stk_reason')} value={note} onChangeText={setNote} placeholder={t('stk_reason_ph')} compact testID="stock-note" />
          <View style={{ gap: space.sm }}>
            <Txt v="smallStrong">{t('stk_history')}</Txt>
            {moves.loading && !moves.data ? <Loading label={t('loading')} /> : !moves.data?.length ? (
              <Txt v="small" c={C.muted}>{t('stk_no_history')}</Txt>
            ) : moves.data.map((m: StockMovement, i) => (
              <View key={m.id}>
                {i > 0 ? <Divider /> : null}
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: space.sm, gap: space.md }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Txt numberOfLines={1}>{t((KIND_KEY[m.kind] ?? 'stk_adjusted') as Parameters<typeof t>[0])}{m.source_ref ? `  ·  ${m.source_ref}` : ''}</Txt>
                    <Txt v="tiny" c={C.muted}>{[shortDate(m.created_at), m.note].filter(Boolean).join('  ·  ')}</Txt>
                  </View>
                  <Txt v="bodyStrong" num c={m.qty_change < 0 ? C.lena : C.mila}>{(m.qty_change > 0 ? '+' : '') + m.qty_change}</Txt>
                </View>
              </View>
            ))}
          </View>
        </View>
      ) : null}
    </Sheet>
  );
}
