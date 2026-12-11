import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { ReportsList } from '@/features/admin/components/ReportsList';
import { useClinicReportsQuery } from '@/features/admin/hooks';
import { Header } from '@/shared/components/layout/Header';
import { Screen } from '@/shared/components/layout/Screen';
import { Text } from '@/shared/components/ui/Text';
import { ErrorState } from '@/shared/components/feedback/ErrorState';
import { Spinner } from '@/shared/components/feedback/Spinner';
import { useResolvedColorScheme } from '@/shared/hooks/useTheme';
import { cn, themeBg } from '@/shared/lib/utils';
import type { ClinicReport } from '@/shared/types/models/admin';

type ReportFilter = 'all' | 'daily' | 'monthly' | 'yearly';

function reportKind(report: ClinicReport): Exclude<ReportFilter, 'all'> {
  if (report.id.includes('-daily-')) return 'daily';
  if (report.id.includes('-yearly-')) return 'yearly';
  return 'monthly';
}

function FilterChip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const isDark = useResolvedColorScheme() === 'dark';

  return (
    <Pressable
      onPress={onPress}
      className={cn(
        'rounded-full px-3 py-2',
        selected ? 'bg-primary-600' : themeBg(isDark, 'bg-slate-100', 'bg-slate-700'),
      )}
    >
      <Text variant="caption" className={cn(selected ? 'text-white' : undefined)}>
        {label}
      </Text>
    </Pressable>
  );
}

export function AdminReportsScreen() {
  const { t } = useTranslation('admin');
  const { data: reports, isLoading, isError, refetch } = useClinicReportsQuery();
  const [filter, setFilter] = useState<ReportFilter>('all');

  const filtered = useMemo(() => {
    if (!reports) return [];
    if (filter === 'all') return reports;
    return reports.filter((report) => reportKind(report) === filter);
  }, [filter, reports]);

  return (
    <Screen scroll padded={false} className="px-5">
      <Header showBack title={t('reports.listTitle')} />

      <View className="gap-4 py-4">
        <View className="flex-row flex-wrap gap-2">
          <FilterChip label={t('reports.filterAll')} selected={filter === 'all'} onPress={() => setFilter('all')} />
          <FilterChip label={t('reports.filterDaily')} selected={filter === 'daily'} onPress={() => setFilter('daily')} />
          <FilterChip
            label={t('reports.filterMonthly')}
            selected={filter === 'monthly'}
            onPress={() => setFilter('monthly')}
          />
          <FilterChip
            label={t('reports.filterYearly')}
            selected={filter === 'yearly'}
            onPress={() => setFilter('yearly')}
          />
        </View>

        {isLoading && <Spinner />}
        {isError && <ErrorState message={t('reports.error')} onRetry={() => refetch()} />}
        {!isLoading && !isError && filtered.length === 0 && (
          <Text variant="bodySm" muted>
            {t('reports.empty')}
          </Text>
        )}
        {filtered.length > 0 && <ReportsList reports={filtered} />}
      </View>
    </Screen>
  );
}
