// Many visitors open our link from inside Instagram, WhatsApp, Facebook, etc.
// Google blocks OAuth sign-in in those embedded webviews ("disallowed_useragent"),
// so we detect them and steer the user to email sign-in or their real browser.
// Web-only signal; on native (real system browser via expo-web-browser) it's false.
const IN_APP = /(Instagram|FBAN|FBAV|FB_IAB|FBIOS|Messenger|Line\/|Snapchat|Twitter|musical_ly|TikTok|WhatsApp|GSA\/|; wv\)|\bwv\b)/i;

export function isInAppBrowser(): boolean {
  if (typeof navigator === 'undefined' || !navigator.userAgent) return false;
  return IN_APP.test(navigator.userAgent);
}
