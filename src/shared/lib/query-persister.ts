import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';

export const asyncStoragePersister = createAsyncStoragePersister({
  storage: AsyncStorage,
  // v2 drops cached demo clinics/doctors that used to flash before the live API responded.
  // v4 drops any persisted fat Baby Clinic data URLs cached before pre-parse stripping.
  key: 'clinify-query-cache-v4',
  throttleTime: 1000,
});
