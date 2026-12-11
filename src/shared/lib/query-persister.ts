import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';

export const asyncStoragePersister = createAsyncStoragePersister({
  storage: AsyncStorage,
  // v2 drops cached demo clinics/doctors that used to flash before the live API responded.
  key: 'clinify-query-cache-v3',
  throttleTime: 1000,
});
