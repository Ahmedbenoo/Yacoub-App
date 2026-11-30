import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuthStore } from '@/shared/stores';
import { Text } from '@/shared/components/ui/Text';
import { getSettingsPageHref } from '@/shared/navigation/routes';

export function LegalLinksFooter({ centered = true }: { centered?: boolean }) {
  const { t } = useTranslation('common');
  const activeRole = useAuthStore((s) => s.activeRole);

  const openPrivacy = () => {
    if (activeRole) {
      router.push(getSettingsPageHref(activeRole, 'privacy-policy'));
      return;
    }
    router.push('/(auth)/privacy-policy' as never);
  };

  const openTerms = () => {
    if (activeRole) {
      router.push(getSettingsPageHref(activeRole, 'terms-of-use'));
      return;
    }
    router.push('/(auth)/terms-of-use' as never);
  };

  return (
    <View className={`gap-1 ${centered ? 'items-center' : ''}`}>
      <Text variant="caption" muted className={centered ? 'text-center' : ''}>
        {t('legal.consentHint')}
      </Text>
      <View className={`flex-row flex-wrap gap-x-2 gap-y-1 ${centered ? 'justify-center' : ''}`}>
        <Pressable onPress={openPrivacy} accessibilityRole="link">
          <Text variant="caption" className="text-primary-600 dark:text-primary-400">
            {t('settings.privacyPolicy')}
          </Text>
        </Pressable>
        <Text variant="caption" muted>
          ·
        </Text>
        <Pressable onPress={openTerms} accessibilityRole="link">
          <Text variant="caption" className="text-primary-600 dark:text-primary-400">
            {t('settings.termsOfUse')}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}