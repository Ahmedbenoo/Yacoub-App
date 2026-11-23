import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { formatNursingPriceRange } from '@/shared/catalog/nursing-services';
import { NursingRequestSummary } from '@/features/nursing/components/NursingRequestSummary';
import {
  useAssignNurseMutation,
  useNursingRequestQuery,
  useNursingSuggestionsQuery,
  usePriceNursingRequestMutation,
} from '@/features/nursing/hooks/useNursingQueries';
import { Spinner } from '@/shared/components/feedback/Spinner';
import { Header } from '@/shared/components/layout/Header';
import { Screen } from '@/shared/components/layout/Screen';
import { Button } from '@/shared/components/ui/Button';
import { Card } from '@/shared/components/ui/Card';
import { Input } from '@/shared/components/ui/Input';
import { Text } from '@/shared/components/ui/Text';
import { useRouteIdParam } from '@/shared/navigation/routes';
import { HomeNursingStatus } from '@/shared/types/enums';

export function NursingAdminOrderDetailScreen() {
  const { t } = useTranslation('nursing');
  const id = useRouteIdParam();
  const { data, isLoading } = useNursingRequestQuery(id);
  const { data: suggestions } = useNursingSuggestionsQuery(id);
  const priceMutation = usePriceNursingRequestMutation();
  const assignMutation = useAssignNurseMutation();
  const [price, setPrice] = useState('');
  const [nurseUserId, setNurseUserId] = useState('');

  useEffect(() => {
    if (!data) return;
    setPrice(String(data.price ?? data.priceMin ?? ''));
  }, [data]);

  useEffect(() => {
    if (nurseUserId) return;
    const preferred = suggestions?.preferred;
    if (preferred?.available) {
      setNurseUserId(preferred.id);
      return;
    }
    const fallback = suggestions?.sameRating[0] ?? suggestions?.lowerRating[0];
    if (fallback) setNurseUserId(fallback.id);
  }, [nurseUserId, suggestions]);

  const canPrice = data?.status === HomeNursingStatus.REQUESTED || data?.status === HomeNursingStatus.PRICED;
  const canAssign = data?.status === HomeNursingStatus.PRICED || data?.status === HomeNursingStatus.DECLINED;

  return (
    <Screen scroll className="px-5">
      <Header showBack title={t('adminTitle')} />
      <View className="gap-4 py-4">
        {isLoading || !data ? (
          <Spinner />
        ) : (
          <>
            <NursingRequestSummary request={data} />

            {canPrice ? (
              <Card className="gap-3">
                {data.priceMin && data.priceMax ? (
                  <Text variant="bodySm" muted>
                    {t('expectedPrice')}: {formatNursingPriceRange(data.priceMin, data.priceMax)} {t('currency')}
                  </Text>
                ) : null}
                <Input
                  label={t('price')}
                  placeholder={t('pricePlaceholder')}
                  keyboardType="number-pad"
                  value={price}
                  onChangeText={setPrice}
                />
                <Button
                  title={t('notify')}
                  loading={priceMutation.isPending}
                  onPress={() => priceMutation.mutate({ id, price: Number(price || data.price) })}
                  fullWidth
                />
              </Card>
            ) : null}

            {data.preferredNurseName ? (
              <Text variant="bodySm">
                {t('patientChose')}: {data.preferredNurseName}
              </Text>
            ) : null}

            {canAssign ? (
              <Card className="gap-3">
                <Text variant="label">{t('verifiedNurses')}</Text>
                {suggestions?.preferred ? (
                  <SuggestionRow
                    label={t('preferredNurse')}
                    name={suggestions.preferred.name}
                    rating={suggestions.preferred.rating}
                    available={suggestions.preferred.available}
                    selected={nurseUserId === suggestions.preferred.id}
                    onPress={() => suggestions.preferred?.available && setNurseUserId(suggestions.preferred.id)}
                  />
                ) : null}
                {suggestions?.sameRating.length ? <Text variant="caption" muted>{t('sameRatingNurses')}</Text> : null}
                {suggestions?.sameRating.map((nurse) => (
                  <SuggestionRow
                    key={nurse.id}
                    name={nurse.name}
                    rating={nurse.rating}
                    available={nurse.available}
                    selected={nurseUserId === nurse.id}
                    onPress={() => nurse.available && setNurseUserId(nurse.id)}
                  />
                ))}
                {suggestions?.lowerRating.length ? <Text variant="caption" muted>{t('lowerRatingNurses')}</Text> : null}
                {suggestions?.lowerRating.map((nurse) => (
                  <SuggestionRow
                    key={nurse.id}
                    name={nurse.name}
                    rating={nurse.rating}
                    available={nurse.available}
                    selected={nurseUserId === nurse.id}
                    onPress={() => nurse.available && setNurseUserId(nurse.id)}
                  />
                ))}
                {!suggestions?.preferred && !suggestions?.sameRating.length && !suggestions?.lowerRating.length ? (
                  <Text variant="bodySm" muted>{t('noVerifiedNurses')}</Text>
                ) : null}
                <Button
                  title={t('sendNurse')}
                  disabled={!nurseUserId}
                  loading={assignMutation.isPending}
                  onPress={() => assignMutation.mutate({ id, nurseUserId })}
                  fullWidth
                />
              </Card>
            ) : null}

            {data.status === HomeNursingStatus.ASSIGNED ? (
              <Text variant="bodySm" muted>
                {t('waitingNurse')}
              </Text>
            ) : null}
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
  const { t } = useTranslation('nursing');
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
