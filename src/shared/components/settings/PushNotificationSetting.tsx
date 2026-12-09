import { useEffect, useState } from 'react';
import { Pressable } from 'react-native';
import { useTranslation } from 'react-i18next';
import Toast from 'react-native-toast-message';

import { Row } from '@/shared/components/layout/Row';
import {
  getPushPermissionStatus,
  registerPushToken,
  requestPushPermissions,
  type PushPermissionStatus,
} from '@/shared/lib/push-notifications';
import { Text } from '@/shared/components/ui/Text';
import { useAuthStore } from '@/shared/stores';

export function PushNotificationSetting() {
  const { t } = useTranslation('common');
  const userId = useAuthStore((s) => s.user?.id);
  const [status, setStatus] = useState<PushPermissionStatus>('undetermined');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getPushPermissionStatus().then(setStatus);
  }, []);

  const statusLabel = {
    granted: t('settings.pushEnabled'),
    denied: t('settings.pushDisabled'),
    undetermined: t('settings.pushDisabled'),
    unsupported: t('settings.pushUnsupported'),
  }[status];

  const handlePress = async () => {
    if (status === 'unsupported' || busy) return;
    setBusy(true);
    try {
      const nextStatus = await requestPushPermissions();
      setStatus(nextStatus);
      if (nextStatus === 'granted' && userId) {
        await registerPushToken(userId);
        Toast.show({ type: 'success', text1: t('settings.pushEnabled') });
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Pressable
      onPress={() => {
        void handlePress();
      }}
      disabled={status === 'unsupported' || status === 'granted' || busy}
      className="active:opacity-70"
    >
      <Row className="items-center justify-between">
        <Text variant="bodySm" muted>
          {status === 'undetermined' ? t('settings.enablePushHint') : t('settings.pushStatus')}
        </Text>
        <Text variant="label" className="text-primary-600 dark:text-primary-400">
          {status === 'undetermined' ? t('settings.enablePush') : statusLabel}
        </Text>
      </Row>
    </Pressable>
  );
}
