import { View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { NursePickCard } from '@/features/nursing/components/NursePickCard';
import { NursingOrderCard } from '@/features/nursing/components/NursingOrderCard';
import { useNursesQuery, usePatientNursingRequestsQuery } from '@/features/nursing/hooks/useNursingQueries';
import { GuestAccountCard } from '@/features/patient/components/GuestAccountCard';
import { getPatientNursingNewHref } from '@/shared/navigation/routes';
import { NurseVerification } from '@/shared/types/enums';
import { EmptyState } from '@/shared/components/feedback/EmptyState';
import { Spinner } from '@/shared/components/feedback/Spinner';
import { Header } from '@/shared/components/layout/Header';
import { Screen } from '@/shared/components/layout/Screen';
import { Button } from '@/shared/components/ui/Button';
import { Text } from '@/shared/components/ui/Text';
import { useAuthStore } from '@/shared/stores';

export function PatientNursingListScreen() {
  const { t } = useTranslation('nursing');
  const user = useAuthStore((s) => s.user);
  const userId = user?.id;
  const { data, isLoading } = usePatientNursingRequestsQuery(userId);
  const { data: nurses } = useNursesQuery(Boolean(user));
  const trusted = (nurses ?? [])
    .filter((nurse) => nurse.verification === NurseVerification.APPROVED)
    .sort((left, right) => (right.rating ?? 0) - (left.rating ?? 0));

  if (!user) {
    return (
      <Screen className="px-5">
        <Header showBack title={t('title')} />
        <View className="py-4">
          <GuestAccountCard />
        </View>
      </Screen>
    );
  }

  return (
    <Screen scroll className="px-5">
      <Header showBack title={t('myRequests')} />
      <View className="gap-4 py-4">
        <Text variant="titleSm">{t('trustedNurses')}</Text>
        <Text variant="bodySm" muted>
          {t('trustedNursesHint')}
        </Text>
        {trusted.map((nurse) => (
          <NursePickCard key={nurse.userId} nurse={nurse} href={getPatientNursingNewHref(nurse.userId)} />
        ))}
        <Button
          title={t('requestAction')}
          onPress={() => router.push('/(patient)/nursing/new' as never)}
          fullWidth
        />
        {isLoading ? <Spinner /> : null}
        {!isLoading && (data?.length ?? 0) === 0 ? (
          <EmptyState title={t('emptyTitle')} description={t('emptyDescription')} />
        ) : null}
        {data?.map((request) => (
          <NursingOrderCard
            key={request.id}
            request={request}
            onPress={() => router.push(`/(patient)/nursing/${request.id}` as never)}
          />
        ))}
      </View>
    </Screen>
  );
}
