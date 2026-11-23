import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { HomeVisitSummary } from '@/features/home-visit/components/HomeVisitSummary';
import {
  useConfirmHomeVisitMutation,
  useHomeVisitQuery,
  useHomeVisitSuggestionsQuery,
} from '@/features/home-visit/hooks/useHomeVisitQueries';
import { Spinner } from '@/shared/components/feedback/Spinner';
import { Header } from '@/shared/components/layout/Header';
import { Screen } from '@/shared/components/layout/Screen';
import { Button } from '@/shared/components/ui/Button';
import { Card } from '@/shared/components/ui/Card';
import { Text } from '@/shared/components/ui/Text';
import { useRouteIdParam } from '@/shared/navigation/routes';
import { HomeVisitStatus } from '@/shared/types/enums';

export function HomeVisitAdminDetailScreen() {
  const { t } = useTranslation('homeVisit');
  const id = useRouteIdParam();
  const { data, isLoading } = useHomeVisitQuery(id);
  const { data: suggestions } = useHomeVisitSuggestionsQuery(id);
  const confirm = useConfirmHomeVisitMutation();
  const [doctorId, setDoctorId] = useState('');

  useEffect(() => {
    if (doctorId) return;
    if (suggestions?.preferred?.available) {
      setDoctorId(suggestions.preferred.id);
      return;
    }
    const fallback = suggestions?.sameRating[0] ?? suggestions?.lowerRating[0];
    if (fallback) setDoctorId(fallback.id);
  }, [doctorId, suggestions]);

  const canConfirm = data?.status === HomeVisitStatus.REQUESTED;

  return (
    <Screen scroll className="px-5">
      <Header showBack title={t('adminTitle')} />
      <View className="gap-4 py-4">
        {isLoading || !data ? (
          <Spinner />
        ) : (
          <>
            <HomeVisitSummary request={data} />
            {canConfirm ? (
              <Card className="gap-3">
                <Text variant="label">{t('assignDoctor')}</Text>
                {suggestions?.preferred ? (
                  <SuggestionRow
                    label={t('preferredDoctor')}
                    name={suggestions.preferred.name}
                    rating={suggestions.preferred.rating}
                    available={suggestions.preferred.available}
                    selected={doctorId === suggestions.preferred.id}
                    onPress={() => suggestions.preferred?.available && setDoctorId(suggestions.preferred.id)}
                  />
                ) : null}
                {suggestions?.sameRating.length ? <Text variant="caption" muted>{t('sameRatingDoctors')}</Text> : null}
                {suggestions?.sameRating.map((doctor) => (
                  <SuggestionRow
                    key={doctor.id}
                    name={doctor.name}
                    rating={doctor.rating}
                    available={doctor.available}
                    selected={doctorId === doctor.id}
                    onPress={() => doctor.available && setDoctorId(doctor.id)}
                  />
                ))}
                {suggestions?.lowerRating.length ? <Text variant="caption" muted>{t('lowerRatingDoctors')}</Text> : null}
                {suggestions?.lowerRating.map((doctor) => (
                  <SuggestionRow
                    key={doctor.id}
                    name={doctor.name}
                    rating={doctor.rating}
                    available={doctor.available}
                    selected={doctorId === doctor.id}
                    onPress={() => doctor.available && setDoctorId(doctor.id)}
                  />
                ))}
                <Button
                  title={t('confirmAndSend')}
                  disabled={!doctorId}
                  loading={confirm.isPending}
                  onPress={() => confirm.mutate({ id, doctorId })}
                  fullWidth
                />
              </Card>
            ) : (
              <Text variant="bodySm" muted>
                {t('waitingDoctor')}
              </Text>
            )}
          </>
        )}
      </View>
    </Screen>
  );
}

function SuggestionRow({
  label,
  name,
  rating,
  available,
  selected,
  onPress,
}: {
  label?: string;
  name: string;
  rating: number;
  available: boolean;
  selected: boolean;
  onPress: () => void;
}) {
  const { t } = useTranslation('homeVisit');
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={!available}>
      <Card className={`gap-1 ${selected ? 'border-2 border-primary-600' : ''} ${available ? '' : 'opacity-50'}`}>
        {label ? <Text variant="caption" muted>{label}</Text> : null}
        <Text variant="label">
          {name} · {rating.toFixed(1)}
        </Text>
        <Text variant="caption" muted>
          {available ? t('staffAvailable') : t('staffBusy')}
        </Text>
      </Card>
    </Pressable>
  );
}
