import { View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { ClinicSwitcher } from '@/features/clinic/components/ClinicSwitcher';
import { clinicsService } from '@/features/clinic/services/clinics.service';
import { useUserClinicsQuery } from '@/features/clinic/hooks/useClinicQueries';
import { Header } from '@/shared/components/layout/Header';
import { Screen } from '@/shared/components/layout/Screen';
import { Button } from '@/shared/components/ui/Button';
import { Text } from '@/shared/components/ui/Text';
import { useAuthStore } from '@/shared/stores';

export function AdminActiveClinicScreen() {
  const { t } = useTranslation('admin');
  const userId = useAuthStore((s) => s.user?.id);
  const { data: ownedClinics, isLoading } = useUserClinicsQuery();
  const canAddBranch = Boolean(
    userId &&
      (clinicsService.ownerHasCenter(userId) ||
        (ownedClinics ?? []).some((clinic) => !clinic.ownerUserId || clinic.ownerUserId === userId)),
  );

  return (
    <Screen scroll className="px-5">
      <Header showBack title="الفروع" />
      <View className="gap-4 pb-8 pt-2">
        {isLoading ? (
          <Text variant="bodySm" muted>
            ...
          </Text>
        ) : (
          <ClinicSwitcher compact />
        )}
        {canAddBranch ? (
          <Button
            title={t('clinic.add')}
            variant="primary"
            fullWidth
            onPress={() => router.push('/(admin)/clinic/create')}
          />
        ) : null}
      </View>
    </Screen>
  );
}
