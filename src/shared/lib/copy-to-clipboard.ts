import * as Clipboard from 'expo-clipboard';
import { Platform } from 'react-native';

export async function copyToClipboard(value: string): Promise<boolean> {
  const text = value.trim();
  if (!text) return false;

  if (Platform.OS === 'web') {
    const nav = globalThis.navigator;
    if (nav?.clipboard?.writeText) {
      await nav.clipboard.writeText(text);
      return true;
    }
    return false;
  }

  await Clipboard.setStringAsync(text);
  return true;
}