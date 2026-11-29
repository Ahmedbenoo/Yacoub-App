import { View } from 'react-native';

import { ClinicCoverCard } from '@/features/admin/components/ClinicCoverCard';
import { ClinicListingEditor } from '@/features/admin/components/ClinicListingEditor';
import { Header } from '@/shared/components/layout/Header';
import { Screen } from '@/shared/components/layout/Screen';

export function AdminClinicPageScreen() {
  return (
    <Screen scroll className="px-5">
      <Header showBack title="صفحة العيادة" />
      <View className="gap-4 pb-8 pt-2">
        <ClinicCoverCard />
        <ClinicListingEditor />
      </View>
    </Screen>
  );
}
