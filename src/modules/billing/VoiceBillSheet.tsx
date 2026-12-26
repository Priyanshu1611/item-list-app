import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Pressable } from 'react-native';
import { Sheet, Txt, Button, IconButton, Field, Divider, color as C, space, radius } from '../../ui';
import { useT } from '../../lib/i18n';
import { rupees, qty as fmtQty } from '../../lib/format';
import { canListen, listen, Listener } from '../../lib/speech';
import type { Item } from '../catalog/api';
import { VoiceLine, voiceToLines } from './voiceBill';

/**
 * Say the bill, check the lines, add them. The text box also takes typing or
 * the keyboard's own mic, so it works where the browser can't listen.
 */
export function VoiceBillSheet({ visible, items, onAdd, onClose }: {
  visible: boolean; items: Item[]; onAdd: (lines: VoiceLine[]) => void; onClose: () => void;
}) {
  const t = useT();
  const [text, setText] = useState('');
  const [on, setOn] = useState(false);
  const [err, setErr] = useState('');
  const [lang, setLang] = useState<'hi-IN' | 'en-IN'>('hi-IN');
  const [picked, setPicked] = useState<Record<number, string | null>>({});
  const [removed, setRemoved] = useState<Record<number, boolean>>({});
  const rec = useRef<Listener | null>(null);
  const can = useMemo(() => canListen(), []);

  useEffect(() => {
    if (!visible) { rec.current?.stop(); rec.current = null; setOn(false); setText(''); setErr(''); setPicked({}); setRemoved({}); }
  }, [visible]);

  const parsed = useMemo(() => voiceToLines(text, items), [text, items]);
  useEffect(() => { setPicked({}); setRemoved({}); }, [text]);
  const lines = parsed.map((l, i) => (i in picked ? { ...l, itemId: picked[i] } : l));
  const keep = lines.filter((_, i) => !removed[i]);
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);

  const start = () => {
    setErr('');
    const before = text ? text + ', ' : '';
    rec.current = listen(lang, (s) => setText(before + s), (e) => {
      rec.current = null; setOn(false);
      if (e === 'not-allowed' || e === 'service-not-allowed') setErr(t('vb_mic_denied'));
      else if (e && e !== 'no-speech' && e !== 'aborted') setErr(t('vb_failed'));
    });
    setOn(true);
  };
  const stop = () => { rec.current?.stop(); };

  return (
    <Sheet visible={visible} title={t('vb_title')} onClose={onClose} closeLabel={t('cancel')}
      footer={<Button title={t('vb_add', { n: keep.length })} size="lg" full disabled={!keep.length || on} onPress={() => onAdd(keep)} testID="vb-add" />}>
      <Txt v="small" c={C.muted}>{t('vb_hint')}</Txt>
      {can ? (
        <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'center' }}>
          {on
            ? <Button title={t('vb_listening')} icon="stop" variant="danger" size="lg" style={{ flex: 1 }} onPress={stop} testID="vb-stop" />
            : <Button title={text ? t('vb_more') : t('vb_speak')} icon="microphone" size="lg" style={{ flex: 1 }} onPress={start} testID="vb-mic" />}
          <Button title={lang === 'hi-IN' ? 'हिंदी' : 'English'} variant="secondary" size="lg" disabled={on} onPress={() => setLang(lang === 'hi-IN' ? 'en-IN' : 'hi-IN')} testID="vb-lang" />
        </View>
      ) : <Txt v="small" c={C.inkSoft}>{t('vb_no_mic')}</Txt>}
      {err ? <Txt v="smallStrong" c={C.lena}>{err}</Txt> : null}
      <Field label={t('vb_heard')} value={text} onChangeText={setText} multiline compact placeholder={t('vb_ph')} testID="vb-text" />
      {lines.length ? (
        <View style={{ backgroundColor: C.surface, borderRadius: radius.md, borderWidth: 1, borderColor: C.line, overflow: 'hidden' }} testID="vb-lines">
          {lines.map((l, i) => {
            if (removed[i]) return null;
            const it = l.itemId ? byId.get(l.itemId) : null;
            const rate = l.rate ?? it?.selling_price ?? null;
            const unit = l.unit ?? it?.unit ?? 'pcs';
            const options = [l.itemId, ...l.alts].filter(Boolean) as string[];
            const firstAlts = parsed[i].itemId ? [parsed[i].itemId!, ...parsed[i].alts] : [];
            return (
              <View key={i}>
                {i > 0 ? <Divider inset={space.md} /> : null}
                <View style={{ padding: space.md, gap: space.xs }} testID={`vb-line-${i}`}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Txt v="bodyStrong" numberOfLines={2}>{it ? it.name : l.spoken}</Txt>
                      <Txt v="small" c={it ? C.muted : C.lena}>
                        {[`${fmtQty(l.qty)} ${unit}`, rate !== null ? `× ${rupees(rate)}` : t('vb_no_rate'), it ? null : t('vb_new_item')].filter(Boolean).join('  ·  ')}
                      </Txt>
                    </View>
                    <IconButton icon="close" label={t('delete')} size={18} c={C.muted} onPress={() => setRemoved({ ...removed, [i]: true })} />
                  </View>
                  {firstAlts.length > 1 ? (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }}>
                      {firstAlts.map((id) => {
                        const sel = id === l.itemId;
                        return (
                          <Pressable key={id} onPress={() => setPicked({ ...picked, [i]: id })} accessibilityRole="radio" accessibilityState={{ checked: sel }} testID={`vb-alt-${i}-${id}`}
                            style={{ paddingHorizontal: space.md, paddingVertical: 6, borderRadius: radius.pill, borderWidth: 1, borderColor: sel ? C.ink : C.line, backgroundColor: sel ? C.ink : C.surface }}>
                            <Txt v="small" c={sel ? '#fff' : C.ink}>{byId.get(id)?.name}</Txt>
                          </Pressable>
                        );
                      })}
                    </View>
                  ) : null}
                  {options.length === 0 && false ? null : null}
                </View>
              </View>
            );
          })}
        </View>
      ) : null}
    </Sheet>
  );
}
