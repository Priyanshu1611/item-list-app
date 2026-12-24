import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Sheet, Txt, Button, useToast, color as C, space, radius } from '../../ui';
import { useT } from '../../lib/i18n';
import { VOICE_MAX_SECONDS, Recorder, shareVoiceNote, startRecording } from '../../lib/voiceNote';

/**
 * Lets the shop record an udhaar reminder in their own voice and send it on
 * WhatsApp, followed by the usual text with the UPI pay link.
 * Web only: the khata screen shows the button only where recording works.
 */
export function VoiceReminderSheet({ visible, name, shop, amount, hasUpi, onSendText, onClose }: {
  visible: boolean; name: string; shop: string; amount: string; hasUpi: boolean;
  onSendText: () => void; onClose: () => void;
}) {
  const t = useT();
  const toast = useToast();
  const rec = useRef<Recorder | null>(null);
  const [state, setState] = useState<'idle' | 'recording' | 'done'>('idle');
  const [secs, setSecs] = useState(0);
  const [clip, setClip] = useState<{ blob: Blob; url: string } | null>(null);
  const [sent, setSent] = useState(false);

  const reset = () => {
    rec.current?.cancel(); rec.current = null;
    setClip((c) => { if (c) URL.revokeObjectURL(c.url); return null; });
    setState('idle'); setSecs(0); setSent(false);
  };
  useEffect(() => { if (!visible) reset(); }, [visible]);
  useEffect(() => () => reset(), []);

  const stop = async () => {
    const r = rec.current; rec.current = null;
    if (!r) return;
    const blob = await r.stop();
    if (blob.size < 44 + 16000) { setState('idle'); toast.error(t('voice_too_short')); return; } // under half a second
    setClip({ blob, url: URL.createObjectURL(blob) });
    setState('done');
  };
  const start = async () => {
    reset();
    try {
      rec.current = await startRecording((s) => { setSecs(Math.floor(s)); if (s >= VOICE_MAX_SECONDS) stop(); });
      setState('recording');
    } catch {
      toast.error(t('voice_mic_denied'));
    }
  };
  const send = async () => {
    if (!clip) return;
    const r = await shareVoiceNote(clip.blob, `${t('voice_file')}-${name}.wav`.replace(/[^\p{L}\p{N}.-]+/gu, '-'));
    if (r === 'downloaded') toast.ok(t('voice_downloaded'));
    if (r !== 'cancelled') setSent(true);
  };

  const script = t('voice_script', { name, shop, amount }) + ' ' + t(hasUpi ? 'voice_script_upi' : 'voice_script_end');

  return (
    <Sheet visible={visible} title={t('voice_title')} onClose={onClose} closeLabel={t('cancel')}>
      <Txt v="small" c={C.muted}>{t('voice_intro')}</Txt>
      <View style={{ backgroundColor: C.sunk, borderRadius: radius.md, padding: space.md }}>
        <Txt testID="voice-script">{script}</Txt>
      </View>
      {state === 'recording' ? (
        <Button title={`${t('voice_stop')}  ·  ${secs}s / ${VOICE_MAX_SECONDS}s`} icon="stop" variant="danger" size="lg" full onPress={stop} testID="voice-stop" />
      ) : state === 'idle' ? (
        <Button title={t('voice_record')} icon="microphone" size="lg" full onPress={start} testID="voice-record" />
      ) : null}
      {state === 'done' && clip ? (
        <View style={{ gap: space.md }}>
          {React.createElement('audio', { src: clip.url, controls: true, style: { width: '100%' }, 'data-testid': 'voice-preview' })}
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <Button title={t('voice_again')} icon="microphone" variant="secondary" style={{ flex: 1 }} onPress={start} testID="voice-again" />
            <Button title={t('voice_send')} icon="whatsapp" style={{ flex: 1.4 }} onPress={send} testID="voice-send" />
          </View>
          <View style={{ gap: space.sm, opacity: sent ? 1 : 0.75 }}>
            <Txt v="small" c={C.muted}>{t(hasUpi ? 'voice_step2_upi' : 'voice_step2')}</Txt>
            <Button title={t('remind')} icon="whatsapp" variant="secondary" full onPress={onSendText} testID="voice-send-text" />
          </View>
        </View>
      ) : null}
    </Sheet>
  );
}
