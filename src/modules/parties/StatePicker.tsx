import React, { useMemo, useState } from 'react';
import { View, Pressable } from 'react-native';
import { Txt, Sheet, Field, Row, Divider, Icon, color as C, space, radius } from '../../ui';
import { useT } from '../../lib/i18n';
import { GST_STATES, stateName } from '../../lib/states';

export function StatePicker({ label, value, onChange }: { label: string; value: string | null; onChange: (code: string | null) => void }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const list = useMemo(() => GST_STATES.filter((s) => !q || s.name.toLowerCase().includes(q.toLowerCase()) || s.code === q), [q]);
  return (
    <View style={{ marginBottom: space.lg }}>
      <Txt v="smallStrong" c={C.inkSoft} style={{ marginBottom: space.xs }}>{label}</Txt>
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => setOpen(true)}
        style={{ minHeight: 48, borderRadius: radius.md, borderWidth: 1, borderColor: C.line, backgroundColor: C.surface, paddingHorizontal: space.md, flexDirection: 'row', alignItems: 'center' }}>
        <Txt style={{ flex: 1 }} c={value ? C.ink : C.faint}>{value ? `${stateName(value)} (${value})` : '—'}</Txt>
        <Icon name="chevron-down" c={C.muted} />
      </Pressable>
      <Sheet visible={open} title={label} onClose={() => setOpen(false)} closeLabel={t('close')}>
        <Field label={t('search')} value={q} onChangeText={setQ} autoFocus compact />
        <View style={{ backgroundColor: C.surface, borderRadius: 12, overflow: 'hidden' }}>
          {value ? <Row title="—" onPress={() => { onChange(null); setOpen(false); }} /> : null}
          {list.map((s, i) => (
            <View key={s.code}>
              {i > 0 || value ? <Divider inset={space.lg} /> : null}
              <Row title={s.name} rightText={s.code} rightColor={C.muted} onPress={() => { onChange(s.code); setOpen(false); setQ(''); }} />
            </View>
          ))}
        </View>
      </Sheet>
    </View>
  );
}
