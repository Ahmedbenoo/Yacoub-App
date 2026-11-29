import { View } from 'react-native';
import { useQuery } from '@tanstack/react-query';

import { WalletTransactionsList } from '@/features/wallet/components/WalletTransactionsCard';
import { Header } from '@/shared/components/layout/Header';
import { Screen } from '@/shared/components/layout/Screen';
import { walletsService } from '@/features/wallet/services/wallets.service';
import { useAuthStore } from '@/shared/stores';

export function AdminWalletTransactionsScreen() {
  const clinicId = useAuthStore((s) => s.activeClinicId) ?? useAuthStore((s) => s.user?.clinicId) ?? '';

  const query = useQuery({
    queryKey: ['wallet-transactions', 'clinic', clinicId],
    queryFn: () => walletsService.listClinicTransactions(clinicId),
    enabled: Boolean(clinicId),
  });

  return (
    <Screen scroll className="px-5">
      <Header showBack title="كل المعاملات" />
      <View className="py-4 pb-8">
        <WalletTransactionsList items={query.data ?? []} />
      </View>
    </Screen>
  );
}