import { View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { HomeVisitCard } from '@/features/home-visit/components/HomeVisitCard';
import { useAdminHomeVisitsQuery } from '@/features/home-visit/hooks/useHomeVisitQueries';
import { NursingOrderCard } from '@/features/nursing/components/NursingOrderCard';
import { useAdminNursingRequestsQuery } from '@/features/nursing/hooks/useNursingQueries';
import { formatSpecialty } from '@/features/patient/lib/formatters';
import { EmptyState } from '@/shared/components/feedback/EmptyState';
import { Spinner } from '@/shared/components/feedback/Spinner';
import { Screen } from '@/shared/components/layout/Screen';
import { Text } from '@/shared/components/ui/Text';

export function NursingAdminOrdersScreen() {
  const { t } = useTranslation('nursing');
  const { t: tVisit } = useTranslation('homeVisit');
  const { t: tPatient } = useTranslation('patient');
  const { data, isLoading } = useAdminNursingRequestsQuery();
  const homeVisits = useAdminHomeVisitsQuery();

  return (
    <Screen scroll className="px-5">
      <Text variant="titleMd" className="py-3">
        {t('adminTitle')}
      </Text>
      <View className="gap-3 pb-6">
        {isLoading ? <Spinner /> : null}
        {!isLoading && (data?.length ?? 0) === 0 ? (
          <EmptyState title={t('emptyTitle')} description={t('emptyDescription')} />
        ) : null}
        {data?.map((request) => (
          <NursingOrderCard
            key={request.id}
            request={request}
            onPress={() => router.push(`/(nursing-admin)/request/${request.id}` as never)}
          />
        ))}
        <Text variant="titleSm" className="pt-4">
          {tVisit('adminTitle')}
        </Text>
        {homeVisits.isLoading ? <Spinner /> : null}
        {(homeVisits.data ?? []).map((request) => (
          <HomeVisitCard
            key={request.id}
            request={request}
            title={`${request.patientName} · ${formatSpecialty(request.specialty, tPatient)}`}
            onPress={() => router.push(`/(nursing-admin)/home-visit/${request.id}` as never)}
          />
        ))}
      </View>
    </Screen>
  );
}
