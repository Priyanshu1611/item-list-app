import { Linking, Platform, Share } from 'react-native';
import { whatsappNumber } from './format';

/** Opens WhatsApp with the text filled in, to a number if we have one. */
export async function sendWhatsApp(text: string, phone?: string | null) {
  const num = whatsappNumber(phone);
  const url = `https://wa.me/${num ?? ''}?text=${encodeURIComponent(text)}`;
  if (Platform.OS === 'web') { window.open(url, '_blank', 'noopener'); return; }
  try { await Linking.openURL(url); } catch { await Share.share({ message: text }); }
}

export async function shareText(text: string, title?: string) {
  if (Platform.OS === 'web') {
    const nav = navigator as any;
    if (nav.share) { try { await nav.share({ text, title }); return; } catch { /* cancelled */ } }
    await copyText(text);
    return 'copied';
  }
  await Share.share({ message: text, title });
}

export async function copyText(text: string) {
  if (Platform.OS === 'web') { await navigator.clipboard?.writeText(text); return; }
  await Share.share({ message: text });
}

export function callPhone(phone: string) {
  Linking.openURL(`tel:${phone.replace(/[^\d+]/g, '')}`);
}
