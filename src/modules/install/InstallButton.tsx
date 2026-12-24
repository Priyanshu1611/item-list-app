import React, { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { Txt, Button, Sheet, color as C, space, radius } from '../../ui';
import { useT, Key } from '../../lib/i18n';

type InstallEvent = Event & { prompt: () => void; userChoice: Promise<{ outcome: string }> };
type Win = Window & { __mdbInstall?: InstallEvent | null };

const web = Platform.OS === 'web';
const ua = web ? navigator.userAgent : '';
const isIOS = web && (/iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
const isAndroid = /android/i.test(ua);
// Only Safari can open the iPhone install profile; other iPhone browsers are sent to Safari first.
const iosSafari = isIOS && /Safari\//.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|GSA\/|FBAN|FBAV|Instagram|Line\//.test(ua);
/** Apple configuration profile with a Web Clip: adds the MyDukanBook icon, full screen (web/landing). */
const PROFILE = '/MyDukanBook.mobileconfig';
const standalone = () => web && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);

const STEPS: Record<'ios' | 'iosx' | 'and' | 'pc', Key[]> = {
  ios: ['dl_ios1', 'dl_ios2', 'dl_ios3'],
  iosx: ['dl_iosx1', 'dl_iosx2'],
  and: ['dl_and1', 'dl_and2', 'dl_and3'],
  pc: ['dl_pc1', 'dl_pc2'],
};

/**
 * Web only: "Download app". Chrome and Edge give an install offer, caught early in the page head
 * (web/landing/pwa-head.html) as window.__mdbInstall; the button fires it at once. Where there is
 * none (iPhone, or Chrome hasn't offered yet) it shows the few taps the browser needs.
 */
export function InstallButton({ compact }: { compact?: boolean }) {
  const t = useT();
  const [installed, setInstalled] = useState(() => standalone());
  const [steps, setSteps] = useState(false);

  useEffect(() => {
    if (!web) return;
    const done = () => setInstalled(true);
    window.addEventListener('mdb-installed', done);
    return () => window.removeEventListener('mdb-installed', done);
  }, []);
  if (!web || installed) return null;

  const fire = (p: InstallEvent) => {
    (window as Win).__mdbInstall = null;
    p.prompt();
    p.userChoice.then((c) => { if (c.outcome === 'accepted') setInstalled(true); });
  };
  const press = () => {
    const w = window as Win;
    if (w.__mdbInstall) return fire(w.__mdbInstall);
    if (isIOS) { setSteps(true); if (iosSafari) window.location.href = PROFILE; return; }
    // Chrome sometimes offers a moment after load: wait briefly, then show the steps.
    let late = false;
    const timer = setTimeout(() => { late = true; setSteps(true); }, 1200);
    const on = () => { window.removeEventListener('mdb-installable', on); if (!late && w.__mdbInstall) { clearTimeout(timer); fire(w.__mdbInstall); } };
    window.addEventListener('mdb-installable', on);
  };
  const kind = isIOS ? (iosSafari ? 'ios' : 'iosx') : isAndroid ? 'and' : 'pc';
  return (
    <>
      <Button title={compact ? t('dl_short') : t('dl_app')} icon="download" size="sm" variant="brand" onPress={press}
        accessibilityLabel={t('dl_app')} testID="download-app" />
      <Sheet visible={steps} title={t('dl_title')} onClose={() => setSteps(false)} closeLabel={t('close')}>
        <View style={{ paddingHorizontal: space.xl, paddingBottom: space.lg, gap: space.md }} testID="download-steps">
          {STEPS[kind].map((k, i) => (
            <View key={k} style={{ flexDirection: 'row', gap: space.md, alignItems: 'center' }}>
              <View style={{ width: 32, height: 32, borderRadius: radius.pill, backgroundColor: C.mint, alignItems: 'center', justifyContent: 'center' }}>
                <Txt v="bodyStrong">{i + 1}</Txt>
              </View>
              <Txt style={{ flex: 1 }}>{t(k)}</Txt>
            </View>
          ))}
          {kind === 'ios' ? <Txt v="small" c={C.muted}>{t('dl_ios_note')}</Txt> : null}
          <Button title={t('dl_ok')} onPress={() => setSteps(false)} full />
        </View>
      </Sheet>
    </>
  );
}
