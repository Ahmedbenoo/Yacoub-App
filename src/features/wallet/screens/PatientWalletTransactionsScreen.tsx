import { View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import { WalletTransactionsList } from '@/features/wallet/components/WalletTransactionsCard';
import { walletsService } from '@/features/wallet/services/wallets.service';
import { Header } from '@/shared/components/layout/Header';
import { Screen } from '@/shared/components/layout/Screen';
import { Spinner } from '@/shared/components/feedback/Spinner';
import { ErrorState } from '@/shared/components/feedback/ErrorState';
import { useAuthStore } from '@/shared/stores';

export function PatientWalletTransactionsScreen() {
  const userId = useAuthStore((s) => s.user?.id) ?? '';
  const { t: tc } = useTranslation('common');

  const query = useQuery({
    queryKey: ['wallet-transactions', 'patient', userId],
    queryFn: () => walletsService.listPatientTransactions(userId),
    enabled: Boolean(userId),
  });

  return (
    <Screen scroll className="px-5">
      <Header showBack title="كل المعاملات" />
      <View className="py-4 pb-8">
        {query.isLoading ? <Spinner /> : null}
        {query.isError ? (
          <ErrorState message="تعذّر تحميل المعاملات" onRetry={() => query.refetch()} retryLabel={tc('retry')} />
        ) : (
          <WalletTransactionsList items={query.data ?? []} />
        )}
      </View>
    </Screen>
  );
}