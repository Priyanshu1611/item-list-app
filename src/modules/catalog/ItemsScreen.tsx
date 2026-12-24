import React, { useMemo, useState } from 'react';
import { View, Image } from 'react-native';
import { Screen, Group, Divider, Row, Txt, Button, Field, Chips, Loading, Empty, ErrorBox, Sheet, color as C, space, useLayout } from '../../ui';
import { useT } from '../../lib/i18n';
import { useQuery } from '../../lib/query';
import { friendlyError } from '../../lib/errors';
import { rupees } from '../../lib/format';
import { sendWhatsApp } from '../../lib/share';
import type { Role } from '../shop/api';
import { Item, listItems, priceAfterDiscount } from './api';

export function ItemsScreen({ shopId, role, onAdd, onEdit }: { shopId: string; role: Role; onAdd: () => void; onEdit: (item: Item) => void }) {
  const t = useT();
  const { wide } = useLayout();
  const { data, loading, error, reload, refreshing } = useQuery(`items:${shopId}:${role}`, () => listItems(shopId, role));
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<string>('__all');
  const [detail, setDetail] = useState<Item | null>(null);
  const isAdmin = role === 'admin';

  const cats = useMemo(() => [...new Set((data ?? []).map((i) => i.category).filter(Boolean))].sort(), [data]);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (data ?? []).filter((i) => (cat === '__all' || i.category === cat) && (!s || i.name.toLowerCase().includes(s) || (i.hsn ?? '').includes(s)));
  }, [data, q, cat]);

  return (
    <Screen title={t('items_title')} subtitle={data ? t('items_n', { n: data.length }) : undefined} onRefresh={reload} refreshing={refreshing}
      actions={isAdmin ? <Button title={t('add_item')} icon="plus" size={wide ? 'md' : 'sm'} onPress={onAdd} testID="add-item" /> : null}>
      <Field label={t('search_item_list')} value={q} onChangeText={setQ} returnKeyType="search" compact testID="items-search" />
      {cats.length > 1 ? <Chips scroll label={t('category')} value={cat} onChange={setCat} options={[{ value: '__all', label: t('all') }, ...cats.map((c) => ({ value: c, label: c }))]} /> : null}
      {error ? <ErrorBox message={friendlyError(error)} onRetry={reload} retryLabel={t('retry')} /> : null}
      {loading ? <Loading label={t('loading')} /> : data && data.length === 0 ? (
        <Empty icon="package-variant" title={t('no_items')} body={t('no_items_body')} action={isAdmin ? { title: t('add_item'), onPress: onAdd } : undefined} />
      ) : (
        <Group>
          {shown.map((i, idx) => {
            const after = priceAfterDiscount(i);
            const sub = [i.category, i.unit, i.gst_rate ? `GST ${i.gst_rate}%` : null,
              isAdmin && i.buying_price != null ? t('cost', { amount: rupees(i.buying_price) }) : null].filter(Boolean).join('  ·  ');
            return (
              <View key={i.id}>
                {idx > 0 ? <Divider inset={space.lg} /> : null}
                <Row testID={`item-${i.name}`} title={i.name} subtitle={sub} onPress={() => (isAdmin ? onEdit(i) : setDetail(i))}
                  leading={i.image_path ? <Image source={{ uri: i.image_path }} alt="" accessibilityElementsHidden style={{ width: 44, height: 44, borderRadius: 8, backgroundColor: C.sunk }} accessibilityIgnoresInvertColors /> : undefined}
                  rightText={rupees(after)} rightSub={i.discount_percent ? `${rupees(i.selling_price)}  −${i.discount_percent}%` : undefined} chevron={isAdmin} />
              </View>
            );
          })}
        </Group>
      )}
      <Sheet visible={!!detail} title={detail?.name ?? ''} onClose={() => setDetail(null)} closeLabel={t('close')}>
        {detail ? (
          <View style={{ gap: space.md }}>
            {detail.image_path ? <Image source={{ uri: detail.image_path }} alt={detail.name} accessibilityLabel={detail.name} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 12, backgroundColor: C.sunk }} resizeMode="cover" /> : null}
            <Txt c={C.muted}>{[detail.category, detail.unit].join('  ·  ')}</Txt>
            <Txt v="title" num>{rupees(priceAfterDiscount(detail))}</Txt>
            {detail.discount_percent ? <Txt c={C.muted}>{rupees(detail.selling_price)}  −{detail.discount_percent}%</Txt> : null}
            {/* Shares the selling price, not the discounted one, as the owner asked. */}
            <Button title={t('share_item')} icon="whatsapp" onPress={() => sendWhatsApp(t('price_share', { name: detail.name, price: rupees(detail.selling_price) }) + (detail.image_path ? `\n${detail.image_path}` : ''))} />
          </View>
        ) : null}
      </Sheet>
    </Screen>
  );
}
