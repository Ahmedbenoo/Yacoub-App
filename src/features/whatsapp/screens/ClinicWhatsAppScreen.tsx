import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import QRCode from 'qrcode';
import Toast from 'react-native-toast-message';

import {
  useClinicWhatsAppQuery,
  useConnectClinicWhatsAppMutation,
  useDisconnectClinicWhatsAppMutation,
} from '@/features/whatsapp/hooks/useWhatsAppQueries';
import { normalizeApiError } from '@/shared/api/client';
import { Header } from '@/shared/components/layout/Header';
import { Screen } from '@/shared/components/layout/Screen';
import { Button } from '@/shared/components/ui/Button';
import { Card } from '@/shared/components/ui/Card';
import { Text } from '@/shared/components/ui/Text';
import { useAuthStore } from '@/shared/stores';

function linkFailure(error: unknown): string {
  const message = normalizeApiError(error).message;
  if (message === 'Network Error' || message.toLowerCase().includes('timeout') || message.toLowerCase().includes('network')) {
    return 'السيرفر فصل وهو بيفتح واتساب. استنى دقيقة وبعدين اضغط ربط تاني.';
  }
  return message;
}

function WhatsAppQr({ value }: { value: string }) {
  const qr = QRCode.create(value, { errorCorrectionLevel: 'M' });
  const size = qr.modules.size;
  const cell = 4;
  const rows = [];
  for (let row = 0; row < size; row += 1) {
    const cells = [];
    for (let col = 0; col < size; col += 1) {
      cells.push(
        <View
          key={`${row}-${col}`}
          style={{
            width: cell,
            height: cell,
            backgroundColor: qr.modules.get(row, col) ? '#0F172A' : '#FFFFFF',
          }}
        />,
      );
    }
    rows.push(
      <View key={row} style={{ flexDirection: 'row' }}>
        {cells}
      </View>,
    );
  }
  return <View style={{ padding: 12, backgroundColor: '#FFFFFF', alignSelf: 'center' }}>{rows}</View>;
}

export function ClinicWhatsAppScreen() {
  const { t } = useTranslation('admin');
  const clinicId = useAuthStore((s) => s.activeClinicId);
  const status = useClinicWhatsAppQuery(clinicId);
  const connect = useConnectClinicWhatsAppMutation(clinicId);
  const disconnect = useDisconnectClinicWhatsAppMutation(clinicId);
  const data = status.isSuccess ? status.data : undefined;
  const linking = connect.isPending || data?.state === 'starting';

  const summary = !data
    ? t('whatsapp.idle')
    : data.state === 'connected' && data.phone
      ? t('whatsapp.connected', { phone: data.phone })
      : data.phone
        ? t('whatsapp.disconnected', { phone: data.phone })
        : t('whatsapp.idle');

  return (
    <Screen scroll className="px-5">
      <Header showBack title={t('whatsapp.title')} />
      <View className="gap-4 pb-8 pt-2">
        {!clinicId ? <Text variant="body">{t('whatsapp.noClinic')}</Text> : null}
        <Card className="gap-3">
          <Text variant="body">{t('whatsapp.subtitle')}</Text>
          <Text variant="bodySm">{status.isError ? linkFailure(status.error) : summary}</Text>
          {data?.error ? <Text variant="caption">{data.error}</Text> : null}
          {data?.qr ? (
            <View className="items-center gap-2">
              <WhatsAppQr value={data.qr} />
              <Text variant="bodySm">{t('whatsapp.scan')}</Text>
            </View>
          ) : null}
          {data?.state === 'connected' || data?.state === 'qr' ? (
            <Button
              title={t('whatsapp.disconnect')}
              variant="outline"
              fullWidth
              loading={disconnect.isPending}
              onPress={() =>
                disconnect.mutate(undefined, {
                  onError: (error) => Toast.show({ type: 'error', text1: linkFailure(error) }),
                })
              }
            />
          ) : (
            <Button
              title={linking ? t('whatsapp.connecting') : t('whatsapp.connect')}
              fullWidth
              loading={linking}
              onPress={() =>
                connect.mutate(undefined, {
                  onError: (error) => Toast.show({ type: 'error', text1: linkFailure(error) }),
                })
              }
            />
          )}
        </Card>

        <Card className="gap-3">
          <Text variant="titleSm">{t('whatsapp.replies')}</Text>
          {(data?.replies.length ?? 0) === 0 ? <Text variant="bodySm">{t('whatsapp.emptyReplies')}</Text> : null}
          {(data?.replies ?? []).map((reply) => (
            <View key={reply.id} className="gap-1 border-t border-slate-100 pt-3 dark:border-slate-800">
              <Text variant="label">{reply.patientName || reply.phone}</Text>
              <Text variant="bodySm">{reply.body}</Text>
            </View>
          ))}
        </Card>
      </View>
    </Screen>
  );
}
