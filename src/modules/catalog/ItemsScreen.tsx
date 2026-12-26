import React, { useMemo, useState } from 'react';
import { View, Image } from 'react-native';
import { Screen, Group, Divider, Row, Txt, Button, Field, Chips, Loading, Empty, ErrorBox, Sheet, useToast, color as C, space, useLayout } from '../../ui';
import { useT } from '../../lib/i18n';
import { useQuery, invalidate } from '../../lib/query';
import { friendlyError } from '../../lib/errors';
import { rupees, todayIST } from '../../lib/format';
import { downloadText, pickTextFile, canPickFile } from '../../lib/fileio';
import { INVENTORY_LIVE } from '../../lib/features';
import { shareItemPrice } from './share';
import type { Role } from '../shop/api';
import { Item, listItems, createItems, priceAfterDiscount, isLowStock, isOutOfStock } from './api';
import { itemsToCsv, itemsCsvTemplate, parseItemsCsv, ParsedItems } from './itemsCsv';

export function ItemsScreen({ shopId, role, onAdd, onEdit, onInventory }: { shopId: string; role: Role; onAdd: () => void; onEdit: (item: Item) => void; onInventory?: () => void }) {
  const t = useT();
  const { wide } = useLayout();
  const { data, loading, error, reload, refreshing } = useQuery(`items:${shopId}:${role}`, () => listItems(shopId, role));
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<string>('__all');
  const [detail, setDetail] = useState<Item | null>(null);
  const [parsed, setParsed] = useState<ParsedItems | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const isAdmin = role === 'admin';

  const exportCsv = () => {
    const items = data ?? [];
    if (!items.length) { toast.error(t('items_none_export')); return; }
    downloadText(`items-${todayIST()}.csv`, itemsToCsv(items, { withCost: isAdmin }));
  };
  const startImport = async () => {
    if (!canPickFile) { toast.error(t('import_web_only')); return; }
    const file = await pickTextFile();
    if (!file) return;
    setParsed(parseItemsCsv(file.text));
  };
  const confirmImport = async () => {
    if (!parsed?.inputs.length) return;
    setBusy(true);
    try {
      const n = await createItems(shopId, parsed.inputs);
      invalidate('items', 'home');
      setParsed(null);
      toast.ok(t('import_done', { n }));
      reload();
    } catch (e) { toast.error(friendlyError(e)); } finally { setBusy(false); }
  };

  const cats = useMemo(() => [...new Set((data ?? []).map((i) => i.category).filter(Boolean))].sort(), [data]);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (data ?? []).filter((i) => (cat === '__all' || i.category === cat) && (!s || i.name.toLowerCase().includes(s) || (i.hsn ?? '').includes(s)));
  }, [data, q, cat]);

  return (
    <Screen title={t('items_title')} subtitle={data ? t('items_n', { n: data.length }) : undefined} onRefresh={reload} refreshing={refreshing}
      actions={isAdmin ? <Button title={t('add_item')} icon="plus" size={wide ? 'md' : 'sm'} onPress={onAdd} testID="add-item" /> : null}>
      <Field label={t('search_item_list')} value={q} onChangeText={setQ} returnKeyType="search" compact testID="items-search" />
      <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>
        {INVENTORY_LIVE && onInventory ? <Button title={t('inv_title')} icon="warehouse" variant="secondary" size="sm" onPress={onInventory} testID="items-inventory" /> : null}
        {isAdmin ? <Button title={t('import_excel')} icon="file-upload-outline" variant="secondary" size="sm" onPress={startImport} testID="items-import" /> : null}
        <Button title={t('export_excel')} icon="file-download-outline" variant="secondary" size="sm" onPress={exportCsv} testID="items-export" />
      </View>
      {cats.length > 1 ? <Chips scroll label={t('category')} value={cat} onChange={setCat} options={[{ value: '__all', label: t('all') }, ...cats.map((c) => ({ value: c, label: c }))]} /> : null}
      {error ? <ErrorBox message={friendlyError(error)} onRetry={reload} retryLabel={t('retry')} /> : null}
      {loading ? <Loading label={t('loading')} /> : data && data.length === 0 ? (
        <Empty icon="package-variant" title={t('no_items')} body={t('no_items_body')} action={isAdmin ? { title: t('add_item'), onPress: onAdd } : undefined} />
      ) : (
        <Group>
          {shown.map((i, idx) => {
            const after = priceAfterDiscount(i);
            const stockLabel = INVENTORY_LIVE && i.track_stock
              ? (isOutOfStock(i) ? t('stk_out') : t('inv_in_stock_n', { n: i.stock_qty, unit: i.unit }) + (isLowStock(i) ? `  ·  ${t('stk_low')}` : ''))
              : null;
            const sub = [i.category, i.unit, i.gst_rate ? `GST ${i.gst_rate}%` : null,
              isAdmin && i.buying_price != null ? t('cost', { amount: rupees(i.buying_price) }) : null, stockLabel].filter(Boolean).join('  ·  ');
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
      <Sheet visible={!!parsed} title={t('import_excel')} onClose={() => setParsed(null)} closeLabel={t('cancel')}
        footer={parsed?.inputs.length ? <Button title={t('import_add', { n: parsed.inputs.length })} full size="lg" loading={busy} onPress={confirmImport} testID="import-confirm" /> : undefined}>
        {parsed ? (
          <View style={{ gap: space.md }}>
            {parsed.inputs.length ? (
              <Txt>{t('import_ready', { n: parsed.inputs.length })}</Txt>
            ) : (
              <Txt c={C.lena}>{t('import_none')}</Txt>
            )}
            {parsed.inputs.slice(0, 5).map((it, k) => (
              <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.md }}>
                <Txt numberOfLines={1} style={{ flex: 1 }}>{it.name}</Txt>
                <Txt num c={C.muted}>{rupees(it.selling_price)}</Txt>
              </View>
            ))}
            {parsed.inputs.length > 5 ? <Txt v="tiny" c={C.muted}>{t('import_more', { n: parsed.inputs.length - 5 })}</Txt> : null}
            {parsed.errors.length ? (
              <View style={{ gap: 2 }}>
                {parsed.errors.slice(0, 8).map((e, k) => <Txt key={k} v="tiny" c={C.lena}>{e}</Txt>)}
                {parsed.errors.length > 8 ? <Txt v="tiny" c={C.muted}>{t('import_more_errors', { n: parsed.errors.length - 8 })}</Txt> : null}
              </View>
            ) : null}
            <Button title={t('import_template')} icon="file-outline" variant="ghost" size="sm" onPress={() => downloadText('items-template.csv', itemsCsvTemplate())} testID="import-template" />
          </View>
        ) : null}
      </Sheet>
      <Sheet visible={!!detail} title={detail?.name ?? ''} onClose={() => setDetail(null)} closeLabel={t('close')}>
        {detail ? (
          <View style={{ gap: space.md }}>
            {detail.image_path ? <Image source={{ uri: detail.image_path }} alt={detail.name} accessibilityLabel={detail.name} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 12, backgroundColor: C.sunk }} resizeMode="cover" /> : null}
            <Txt c={C.muted}>{[detail.category, detail.unit].join('  ·  ')}</Txt>
            <Txt v="title" num>{rupees(priceAfterDiscount(detail))}</Txt>
            {detail.discount_percent ? <Txt c={C.muted}>{rupees(detail.selling_price)}  −{detail.discount_percent}%</Txt> : null}
            <Button title={t('share_item')} icon="whatsapp" onPress={() => shareItemPrice(t, detail)} testID="share-item" />
          </View>
        ) : null}
      </Sheet>
    </Screen>
  );
}
