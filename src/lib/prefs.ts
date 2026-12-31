import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

/** Small key-value store for app preferences (language, last bill type). */
export async function getPref(key: string): Promise<string | null> {
  try {
    if (Platform.OS === 'web') return globalThis.localStorage?.getItem(`pl.${key}`) ?? null;
    return await SecureStore.getItemAsync(`pl.${key}`);
  } catch { return null; }
}

export async function setPref(key: string, value: string): Promise<void> {
  try {
    if (Platform.OS === 'web') globalThis.localStorage?.setItem(`pl.${key}`, value);
    else await SecureStore.setItemAsync(`pl.${key}`, value);
  } catch { /* preferences are best effort */ }
}
