import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import Toast from 'react-native-toast-message';

import { Text } from '@/shared/components/ui/Text';
import { getPrivacyPolicyUrl, getTermsOfUseUrl, openLegalUrl } from '@/shared/lib/legal-urls';

async function open(url: string, t: (key: string) => string) {
  try {
    await openLegalUrl(url);
  } catch {
    Toast.show({ type: 'error', text1: t('error.title'), text2: t('legal.openFailed') });
  }
}

export function LegalLinksFooter({ centered = true }: { centered?: boolean }) {
  const { t } = useTranslation('common');

  return (
    <View className={`gap-1 ${centered ? 'items-center' : ''}`}>
      <Text variant="caption" muted className={centered ? 'text-center' : ''}>
        {t('legal.consentHint')}
      </Text>
      <View className={`flex-row flex-wrap gap-x-2 gap-y-1 ${centered ? 'justify-center' : ''}`}>
        <Pressable onPress={() => open(getPrivacyPolicyUrl(), t)} accessibilityRole="link">
          <Text variant="caption" className="text-primary-600 dark:text-primary-400">
            {t('settings.privacyPolicy')}
          </Text>
        </Pressable>
        <Text variant="caption" muted>
          ·
        </Text>
        <Pressable onPress={() => open(getTermsOfUseUrl(), t)} accessibilityRole="link">
          <Text variant="caption" className="text-primary-600 dark:text-primary-400">
            {t('settings.termsOfUse')}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

export function LegalSettingsCard() {
  const { t } = useTranslation('common');

  return (
    <View className="gap-2">
      <Pressable
        accessibilityRole="button"
        onPress={() => open(getPrivacyPolicyUrl(), t)}
        className="active:opacity-80"
      >
        <View className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-800">
          <Text variant="titleSm">{t('settings.privacyPolicy')}</Text>
          <Text variant="caption" muted>
            {t('settings.privacyPolicySubtitle')}
          </Text>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        onPress={() => open(getTermsOfUseUrl(), t)}
        className="active:opacity-80"
      >
        <View className="rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-800">
          <Text variant="titleSm">{t('settings.termsOfUse')}</Text>
          <Text variant="caption" muted>
            {t('settings.termsOfUseSubtitle')}
          </Text>
        </View>
      </Pressable>
    </View>
  );
}