import React, { useState } from 'react';
import { View } from 'react-native';
import { Txt, Button, IconButton, Screen, Group, Divider, Row, useToast, color as C, space, radius } from '../../ui';
import { useI18n } from '../../lib/i18n';
import { rupees } from '../../lib/format';
import { printBill } from '../billing/print';
import { DEMO_ITEMS, DEMO_SHOP, buildDemoBill } from './demoData';

/** Try billing without an account: tap sample items, see the GST total, print. Nothing is saved. */
export function DemoBillScreen({ onExit }: { onExit: () => void }) {
  const { t } = useI18n();
  const toast = useToast();
  const [qtys, setQtys] = useState<number[]>(() => DEMO_ITEMS.map(() => 0));
  const [printing, setPrinting] = useState(false);
  const { invoice, lines } = buildDemoBill(qtys);
  const gstTotal = invoice.cgst_total + invoice.sgst_total + invoice.igst_total;

  const change = (index: number, by: number) => setQtys((q) => q.map((n, i) => (i === index ? Math.max(0, n + by) : n)));

  const print = async () => {
    setPrinting(true);
    try { await printBill(invoice, lines, 'a4'); } catch { toast.error(t('demo_print_failed')); } finally { setPrinting(false); }
  };

  const footer = (
    <View style={{ backgroundColor: C.mint, paddingHorizontal: space.lg, paddingVertical: space.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, width: '100%', maxWidth: 640, alignSelf: 'center' }}>
        <View style={{ flex: 1 }}>
          <Txt v="small">{t('demo_gst_incl', { amount: rupees(gstTotal) })}</Txt>
          <Txt v="title" num testID="demo-total">{rupees(invoice.grand_total)}</Txt>
        </View>
        <Button title={t('demo_print')} icon="printer-outline" size="lg" disabled={!lines.length} loading={printing} onPress={print} testID="demo-print" />
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1 }} testID="demo-screen">
      <Screen title={t('demo_title')} subtitle={DEMO_SHOP.name} onBack={onExit} backLabel={t('back')} footer={footer} maxWidth={640}>
        <View style={{ backgroundColor: C.brandWash, borderRadius: radius.lg, padding: space.lg, gap: space.md }}>
          <Txt c={C.brandDeep}>{t('demo_banner')}</Txt>
          <Button title={t('demo_save_cta')} icon="storefront-outline" variant="brand" size="lg" full onPress={onExit} testID="demo-signup" />
        </View>

        <Group title={t('demo_tap_items')} style={{ marginTop: space.sm }}>
          {DEMO_ITEMS.map((item, i) => (
            <View key={item.name}>
              {i > 0 ? <Divider /> : null}
              <Row
                title={item.name}
                subtitle={`GST ${item.gstRate}% · HSN ${item.hsn}`}
                rightText={rupees(item.price)}
                rightSub={qtys[i] ? `× ${qtys[i]}` : item.unit}
                icon="plus"
                onPress={() => change(i, 1)}
                testID={`demo-add-${i}`}
                accessibilityLabel={t('demo_add_item', { name: item.name, price: rupees(item.price) })}
              />
            </View>
          ))}
        </Group>

        <Group title={t('demo_your_bill')}>
          {lines.length ? DEMO_ITEMS.map((item, i) => (qtys[i] ? (
            <View key={item.name} style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingLeft: space.lg, paddingRight: space.sm, paddingVertical: space.xs }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt v="bodyStrong" numberOfLines={1}>{item.name}</Txt>
                <Txt v="small" c={C.muted} num>{`${qtys[i]} ${item.unit} × ${rupees(item.price)}`}</Txt>
              </View>
              <Txt v="bodyStrong" num>{rupees(qtys[i] * item.price)}</Txt>
              <IconButton icon="minus" label={t('demo_remove_item', { name: item.name })} onPress={() => change(i, -1)} testID={`demo-remove-${i}`} />
            </View>
          ) : null)) : (
            <Txt c={C.muted} style={{ padding: space.lg }}>{t('demo_empty')}</Txt>
          )}
        </Group>
      </Screen>
    </View>
  );
}
