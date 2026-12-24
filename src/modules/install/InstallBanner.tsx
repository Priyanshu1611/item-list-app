import React, { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { Txt, Button, IconButton, color as C, space, radius } from '../../ui';
import { useT } from '../../lib/i18n';

type InstallEvent = Event & { prompt: () => void; userChoice: Promise<{ outcome: string }> };
const w = (Platform.OS === 'web' ? window : {}) as Window & { __mdbInstall?: InstallEvent | null; navigator: Navigator & { standalone?: boolean } };
const KEY = 'mdb.install.dismissed';

/**
 * Web only: offers "Add to home screen". Chrome's install offer is caught early in the page
 * head (web/landing/pwa-head.html) and kept on window.__mdbInstall; iPhone gets the Share-menu steps.
 */
export function InstallBanner() {
  const t = useT();
  const web = Platform.OS === 'web';
  const standalone = web && (window.matchMedia?.('(display-mode: standalone)').matches || w.navigator.standalone === true);
  const ios = web && /iphone|ipad|ipod/i.test(navigator.userAgent);
  const [offer, setOffer] = useState<InstallEvent | null>(web ? w.__mdbInstall ?? null : null);
  const [hidden, setHidden] = useState(() => !web || standalone || localStorage.getItem(KEY) === '1');

  useEffect(() => {
    if (!web) return;
    const on = () => setOffer(w.__mdbInstall ?? null);
    const done = () => setHidden(true);
    window.addEventListener('mdb-installable', on); window.addEventListener('mdb-installed', done);
    return () => { window.removeEventListener('mdb-installable', on); window.removeEventListener('mdb-installed', done); };
  }, [web]);

  if (hidden || (!offer && !ios)) return null;
  const dismiss = () => { localStorage.setItem(KEY, '1'); setHidden(true); };
  const install = async () => {
    if (!offer) return;
    offer.prompt();
    const c = await offer.userChoice;
    w.__mdbInstall = null; setOffer(null);
    if (c.outcome === 'accepted') setHidden(true);
  };
  return (
    <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'center', backgroundColor: C.surface, borderRadius: radius.lg, padding: space.md, paddingLeft: space.lg, borderWidth: 1, borderColor: C.line }} testID="install-banner">
      <View style={{ flex: 1, gap: space.sm }}>
        <Txt v="small">{offer ? t('install_body') : t('install_ios')}</Txt>
        {offer ? <Button title={t('install_btn')} icon="cellphone-arrow-down" size="sm" variant="secondary" onPress={install} style={{ alignSelf: 'flex-start' }} testID="install-app" /> : null}
      </View>
      <IconButton icon="close" label={t('close')} onPress={dismiss} />
    </View>
  );
}
