import { env } from '@/config/env';

export function getPrivacyPolicyUrl(): string {
  return env.privacyPolicyUrl;
}

export function getTermsOfUseUrl(): string {
  return env.termsOfUseUrl;
}

export async function openLegalUrl(url: string): Promise<void> {
  const { Linking } = await import('react-native');
  const can = await Linking.canOpenURL(url);
  if (!can) throw new Error('Cannot open URL');
  await Linking.openURL(url);
}