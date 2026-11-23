import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/shared/components/ui/Text';

export function AvailabilityNotice({ kind }: { kind: 'nurse' | 'doctor' }) {
  const { t } = useTranslation(kind === 'nurse' ? 'nursing' : 'homeVisit');
  return (
    <View className="rounded-2xl border border-teal-200 bg-teal-50 px-4 py-3 dark:border-teal-900 dark:bg-teal-950/40">
      <Text variant="bodySm">{t('availabilityNotice')}</Text>
    </View>
  );
}
