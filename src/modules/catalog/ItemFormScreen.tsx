import React, { useMemo, useState } from 'react';
import { View, Image, Pressable, Switch, Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Screen, Field, Txt, Button, IconButton, Chips, Segmented, Icon, useToast, useConfirm, color as C, space, radius, useLayout } from '../../ui';
import { useT } from '../../lib/i18n';
import { invalidate, useQuery } from '../../lib/query';
import { friendlyError } from '../../lib/errors';
import { parseAmount, rupees } from '../../lib/format';
import { GST_RATES } from '../../lib/gstin';
import { INVENTORY_LIVE } from '../../lib/features';
import { shareItemPrice } from './share';
import { Item, UNITS, createItem, updateItem, deleteItem, uploadItemImage, listItems } from './api';

/** Owner-only form. Only the price is required; GST details sit in one section below. */
export function ItemFormScreen({ shopId, item, onDone }: { shopId: string; item?: Item | null; onDone: () => void }) {
  const t = useT();
  const toast = useToast();
  const confirm = useConfirm();
  const { wide } = useLayout();
  const { data: all } = useQuery(`items:${shopId}:admin`, () => listItems(shopId, 'admin'));
  const [name, setName] = useState(item?.name ?? '');
  const [category, setCategory] = useState(item?.category ?? 'Uncategorized');
  const [newCat, setNewCat] = useState('');
  const [selling, setSelling] = useState(item ? String(item.selling_price) : '');
  const [buying, setBuying] = useState(item?.buying_price != null ? String(item.buying_price) : '');
  const [disc, setDisc] = useState(item?.discount_percent ? String(item.discount_percent) : '');
  const [gst, setGst] = useState<number>(item?.gst_rate ?? 0);
  const [hsn, setHsn] = useState(item?.hsn ?? '');
  const [unit, setUnit] = useState(item?.unit ?? 'pcs');
  const [incl, setIncl] = useState(item?.price_includes_gst ?? true);
  const [trackStock, setTrackStock] = useState(item?.track_stock ?? false);
  const [reorder, setReorder] = useState(item?.reorder_level != null ? String(item.reorder_level) : '');
  const [image, setImage] = useState<string | null>(item?.image_path ?? null);
  const [newImage, setNewImage] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const cats = useMemo(() => [...new Set([...(all ?? []).map((i) => i.category), category].filter(Boolean))].sort(), [all, category]);
  const sp = parseAmount(selling); const bp = parseAmount(buying);
  const margin = sp && bp && sp > 0 ? Math.round(((sp - bp) / sp) * 1000) / 10 : null;

  const pick = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7 });
    if (!r.canceled && r.assets[0]) { setNewImage(r.assets[0].uri); setImage(r.assets[0].uri); }
  };

  const save = async () => {
    const e: Record<string, string> = {};
    if (!name.trim()) e.name = t('name_needed');
    if (sp === null || Number.isNaN(sp) || sp < 0) e.selling = t('price_needed');
    if (buying.trim() && (bp === null || Number.isNaN(bp) || bp < 0)) e.buying = t('price_needed');
    const d = disc.trim() ? Number(disc) : 0;
    if (Number.isNaN(d) || d < 0 || d > 100) e.disc = '0 – 100';
    if (hsn.trim() && !/^\d{4,8}$/.test(hsn.trim())) e.hsn = 'HSN: 4–8 digits';
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const input = {
        name: name.trim(), category: (newCat.trim() || category || 'Uncategorized'), selling_price: sp!, buying_price: buying.trim() ? bp : null,
        discount_percent: d, gst_rate: gst, hsn: hsn.trim() || null, unit, price_includes_gst: incl, image_path: newImage ? item?.image_path ?? null : image,
        ...(INVENTORY_LIVE ? { track_stock: trackStock, reorder_level: trackStock && reorder.trim() ? Number(reorder) : null } : {}),
      };
      const saved = item ? await updateItem(item.id, input) : await createItem(shopId, input);
      if (newImage) {
        try { const url = await uploadItemImage(shopId, saved.id, newImage); await updateItem(saved.id, { image_path: url }); }
        catch { toast.error(t('image_failed')); }
      }
      invalidate('items');
      toast.ok(t('item_saved'));
      onDone();
    } catch (err) { toast.error(friendlyError(err)); } finally { setBusy(false); }
  };

  const remove = async () => {
    if (!item) return;
    const a = await confirm({ title: t('delete_item', { name: item.name }), body: t('delete_item_body'), confirm: t('delete'), cancel: t('cancel'), danger: true });
    if (!a.ok) return;
    try { await deleteItem(item.id); invalidate('items'); onDone(); } catch (err) { toast.error(friendlyError(err)); }
  };

  const twoCol = wide ? { flexDirection: 'row' as const, gap: space.lg } : undefined;
  return (
    <Screen title={item ? t('edit_item') : t('add_item')} onBack={onDone} backLabel={t('back')} maxWidth={760}
      actions={item ? (
        <View style={{ flexDirection: 'row', gap: space.xs }}>
          {/* Owners share the saved selling price, the same message staff send. */}
          <IconButton icon="whatsapp" label={t('share_item')} onPress={() => shareItemPrice(t, item)} testID="share-item" />
          <IconButton icon="trash-can-outline" label={t('delete')} c={C.lena} onPress={remove} testID="delete-item" />
        </View>
      ) : null}
      footer={<View style={{ padding: space.lg, backgroundColor: C.paper, borderTopWidth: 1, borderColor: C.line }}><Button title={t('save')} size="lg" full loading={busy} onPress={save} testID="save-item" style={{ maxWidth: 760, width: '100%', alignSelf: 'center' }} /></View>}>
      <View style={{ flexDirection: 'row', gap: space.lg, alignItems: 'flex-start', marginBottom: space.lg }}>
        <Pressable onPress={pick} accessibilityRole="button" accessibilityLabel={t('add_photo')}
          style={{ width: 88, height: 88, borderRadius: radius.lg, backgroundColor: C.sunk, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
          {image ? <Image source={{ uri: image }} style={{ width: 88, height: 88 }} accessibilityLabel={t('photo')} alt={t('photo')} /> : <><Icon name="camera-plus-outline" c={C.muted} /><Txt v="tiny" c={C.muted}>{t('photo')}</Txt></>}
        </Pressable>
        <View style={{ flex: 1 }}>
          <Field label={t('item_name')} placeholder={t('item_name_ph')} value={name} onChangeText={setName} error={errors.name} autoCapitalize="words" testID="item-name" />
        </View>
      </View>
      <View style={twoCol}>
        <View style={{ flex: 1 }}><Field label={t('selling_price')} prefix="₹" value={selling} onChangeText={setSelling} keyboardType="decimal-pad" error={errors.selling} placeholder="0" testID="item-price" /></View>
        <View style={{ flex: 1 }}><Field label={t('buying_price')} prefix="₹" value={buying} onChangeText={setBuying} keyboardType="decimal-pad" error={errors.buying} placeholder="0"
          hint={margin !== null ? `${t('margin', { pct: margin })}  ·  ${t('buying_hint')}` : t('buying_hint')} testID="item-cost" /></View>
      </View>
      <Field label={t('discount_pct')} value={disc} onChangeText={setDisc} keyboardType="decimal-pad" error={errors.disc} placeholder="0" suffix="%" hint={sp && Number(disc) > 0 ? rupees(Math.round(sp * (100 - Number(disc))) / 100) : undefined} />
      <Txt v="smallStrong" c={C.inkSoft} style={{ marginBottom: space.sm }}>{t('category')}</Txt>
      <Chips label={t('category')} value={newCat.trim() ? null : category} onChange={(c) => { setCategory(c); setNewCat(''); }} options={cats.map((c) => ({ value: c, label: c }))} />
      <View style={{ height: space.md }} />
      <Field label={t('new_category')} value={newCat} onChangeText={setNewCat} placeholder="…" autoCapitalize="words" />

      <Txt v="heading" style={{ marginTop: space.lg, marginBottom: space.md }}>{t('more_options')}</Txt>
      <Txt v="smallStrong" c={C.inkSoft} style={{ marginBottom: space.sm }}>{t('gst_rate')}</Txt>
      <Chips label={t('gst_rate')} value={gst} onChange={setGst} options={GST_RATES.map((r) => ({ value: r, label: `${r}%` }))} testPrefix="gst" />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, marginVertical: space.lg }}>
        <View style={{ flex: 1 }}>
          <Txt v="bodyStrong">{t('price_incl')}</Txt>
          <Txt v="small" c={C.muted}>{t('price_incl_hint')}</Txt>
        </View>
        <Switch value={incl} onValueChange={setIncl} accessibilityLabel={t('price_incl')} trackColor={{ true: C.ink, false: C.line }} thumbColor={Platform.OS === 'android' ? C.white : undefined} />
      </View>
      <View style={twoCol}>
        <View style={{ flex: 1 }}><Field label={`${t('hsn')} (${t('optional')})`} value={hsn} onChangeText={setHsn} keyboardType="number-pad" error={errors.hsn} placeholder="e.g. 1006" /></View>
        <View style={{ flex: 1 }}>
          <Txt v="smallStrong" c={C.inkSoft} style={{ marginBottom: space.sm }}>{t('unit')}</Txt>
          <Chips label={t('unit')} value={unit} onChange={setUnit} options={UNITS.map((u) => ({ value: u, label: u }))} />
        </View>
      </View>
      {INVENTORY_LIVE ? (
        <>
          <View style={{ marginVertical: space.lg, gap: space.sm }}>
            <Txt v="bodyStrong">{t('track_stock')}</Txt>
            <Txt v="small" c={C.muted}>{t('track_stock_hint')}</Txt>
            <Segmented label={t('track_stock')} value={trackStock ? 'on' : 'off'} onChange={(v) => setTrackStock(v === 'on')}
              options={[{ value: 'off', label: t('no'), testID: 'track-stock-off' }, { value: 'on', label: t('yes'), testID: 'track-stock-on' }]} />
          </View>
          {trackStock ? (
            <Field label={`${t('reorder_level')} (${t('optional')})`} value={reorder} onChangeText={setReorder} keyboardType="decimal-pad" placeholder="0" suffix={unit} hint={t('reorder_hint')} testID="item-reorder" />
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}
