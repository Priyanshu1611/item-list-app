import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Sheet, Field, Row, Divider, Button, Loading, color as C, space } from '../../ui';
import { useT } from '../../lib/i18n';
import { useQuery } from '../../lib/query';
import { Party, listParties } from './api';
import { PartyFormSheet } from './PartyForm';

/** Search saved parties, or add one without leaving the screen. `kind` limits it to
 *  customers or suppliers (and hides the walk-in row), for the purchases flow. */
export function PartyPicker({ visible, shopId, isAdmin, kind, onClose, onPick }: { visible: boolean; shopId: string; isAdmin: boolean; kind?: Party['kind']; onClose: () => void; onPick: (p: Party | null) => void }) {
  const t = useT();
  const { data, loading } = useQuery(visible ? `parties:${shopId}` : null, () => listParties(shopId));
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (data ?? []).filter((p) => (!kind || p.kind === kind) && (!s || p.name.toLowerCase().includes(s) || (p.phone ?? '').replace(/\D/g, '').includes(s.replace(/\D/g, '') || '~'))).slice(0, 50);
  }, [data, q, kind]);
  const addLabel = kind === 'supplier' ? t('add_supplier') : t('add_customer');
  return (
    <>
      <Sheet visible={visible && !adding} title={kind === 'supplier' ? t('choose_supplier') : t('choose_customer')} onClose={onClose} closeLabel={t('close')}
        footer={<Button title={q.trim() ? `${addLabel}: ${q.trim()}` : addLabel} icon="account-plus-outline" variant="secondary" full onPress={() => setAdding(true)} testID="picker-add" />}>
        <Field label={t('search_party')} value={q} onChangeText={setQ} autoFocus compact testID="picker-search" />
        {loading ? <Loading label={t('loading')} /> : (
          <View style={{ backgroundColor: C.surface, borderRadius: 12, overflow: 'hidden' }}>
            {kind ? null : <Row title={t('walk_in')} icon="account-outline" onPress={() => { onPick(null); onClose(); }} />}
            {list.map((p) => (
              <View key={p.id}>
                <Divider inset={space.lg} />
                <Row testID={`pick-${p.name}`} title={p.name} subtitle={[p.phone, p.gstin].filter(Boolean).join('  ·  ')} icon={p.kind === 'supplier' ? 'truck-outline' : 'account'} onPress={() => { onPick(p); onClose(); setQ(''); }} />
              </View>
            ))}
          </View>
        )}
      </Sheet>
      <PartyFormSheet visible={visible && adding} shopId={shopId} isAdmin={isAdmin} initialName={q.trim()} initialKind={kind} onClose={() => setAdding(false)}
        onSaved={(p) => { setAdding(false); setQ(''); onPick(p); onClose(); }} />
    </>
  );
}
