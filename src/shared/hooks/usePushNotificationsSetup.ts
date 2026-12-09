import { useEffect } from 'react';
import { Platform } from 'react-native';
import { router } from 'expo-router';

import {
  addNotificationReceivedListener,
  addNotificationResponseListener,
  registerPushToken,
} from '@/shared/lib/push-notifications';
import { queryClient } from '@/shared/lib/query-client';
import { queryKeys } from '@/shared/api/query-keys';
import { getAppointmentHref } from '@/shared/navigation/routes';
import { useAuthStore } from '@/shared/stores';

export function usePushNotificationsSetup() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const userId = useAuthStore((s) => s.user?.id);

  useEffect(() => {
    if (!isAuthenticated || !userId || Platform.OS === 'web') return;

    void registerPushToken(userId).catch(() => undefined);
  }, [isAuthenticated, userId]);

  useEffect(() => {
    if (Platform.OS === 'web') return;

    const receivedSub = addNotificationReceivedListener(() => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
    });

    const responseSub = addNotificationResponseListener((response) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
      const data = response.notification.request.content.data ?? {};
      const appointmentId = data.appointmentId;
      const role = useAuthStore.getState().activeRole;

      if (typeof appointmentId === 'string' && role) {
        router.push(getAppointmentHref(role, appointmentId), { withAnchor: true });
      }
    });

    return () => {
      receivedSub?.remove();
      responseSub?.remove();
    };
  }, []);
}
