import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Sheet, Field, Row, Divider, Button, Loading, color as C, space } from '../../ui';
import { useT } from '../../lib/i18n';
import { useQuery } from '../../lib/query';
import { Party, listParties } from './api';
import { PartyFormSheet } from './PartyForm';

/** Search saved customers, or add one without leaving the bill. */
export function PartyPicker({ visible, shopId, isAdmin, onClose, onPick }: { visible: boolean; shopId: string; isAdmin: boolean; onClose: () => void; onPick: (p: Party | null) => void }) {
  const t = useT();
  const { data, loading } = useQuery(visible ? `parties:${shopId}` : null, () => listParties(shopId));
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (data ?? []).filter((p) => !s || p.name.toLowerCase().includes(s) || (p.phone ?? '').replace(/\D/g, '').includes(s.replace(/\D/g, '') || '~')).slice(0, 50);
  }, [data, q]);
  return (
    <>
      <Sheet visible={visible && !adding} title={t('choose_customer')} onClose={onClose} closeLabel={t('close')}
        footer={<Button title={q.trim() ? `${t('add_customer')}: ${q.trim()}` : t('add_customer')} icon="account-plus-outline" variant="secondary" full onPress={() => setAdding(true)} testID="picker-add" />}>
        <Field label={t('search_party')} value={q} onChangeText={setQ} autoFocus compact testID="picker-search" />
        {loading ? <Loading label={t('loading')} /> : (
          <View style={{ backgroundColor: C.surface, borderRadius: 12, overflow: 'hidden' }}>
            <Row title={t('walk_in')} icon="account-outline" onPress={() => { onPick(null); onClose(); }} />
            {list.map((p) => (
              <View key={p.id}>
                <Divider inset={space.lg} />
                <Row testID={`pick-${p.name}`} title={p.name} subtitle={[p.phone, p.gstin].filter(Boolean).join('  ·  ')} icon={p.kind === 'supplier' ? 'truck-outline' : 'account'} onPress={() => { onPick(p); onClose(); setQ(''); }} />
              </View>
            ))}
          </View>
        )}
      </Sheet>
      <PartyFormSheet visible={visible && adding} shopId={shopId} isAdmin={isAdmin} initialName={q.trim()} onClose={() => setAdding(false)}
        onSaved={(p) => { setAdding(false); setQ(''); onPick(p); onClose(); }} />
    </>
  );
}
