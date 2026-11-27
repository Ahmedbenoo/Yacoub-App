import { View } from 'react-native';

import { WalletPanel } from '@/features/wallet/components/WalletPanel';
import { Header } from '@/shared/components/layout/Header';
import { Screen } from '@/shared/components/layout/Screen';

export function AdminWalletScreen() {
  return (
    <Screen scroll className="px-5">
      <Header showBack title="المحفظة" />
      <View className="py-4 pb-8">
        <WalletPanel mode="admin" />
      </View>
    </Screen>
  );
}
