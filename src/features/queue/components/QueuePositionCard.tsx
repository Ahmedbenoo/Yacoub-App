import { useTranslation } from 'react-i18next';

import { useQueueQuery } from '@/features/billing/hooks/useBillingQueries';
import { Card } from '@/shared/components/ui/Card';
import { Text } from '@/shared/components/ui/Text';
import { AppointmentStatus } from '@/shared/types/enums';
import type { Appointment } from '@/shared/types/models/appointment';

export function QueuePositionCard({ appointment }: { appointment: Appointment }) {
  const { t } = useTranslation('appointments');
  const checkedIn = Boolean(appointment.queue && appointment.queue !== 'done');
  const showConfirmed =
    !checkedIn &&
    (appointment.status === AppointmentStatus.CONFIRMED ||
      appointment.status === AppointmentStatus.IN_PROGRESS);

  const queueQuery = useQueueQuery(checkedIn ? appointment.clinicId : undefined);

  if (!checkedIn && !showConfirmed) return null;

  if (showConfirmed) {
    return (
      <Card className="gap-1">
        <Text variant="label">{t('status.confirmed')}</Text>
        <Text variant="bodySm" muted>
          {t('queue.confirmedHint')}
        </Text>
      </Card>
    );
  }

  const waiting = (queueQuery.data ?? []).filter((item) => item.queue === 'waiting');
  const ahead = waiting.filter((item) => (item.queueNumber ?? 0) < (appointment.queueNumber ?? 0)).length;
  const place =
    appointment.queue === 'serving'
      ? t('queue.now')
      : queueQuery.data
        ? t('queue.position', { count: ahead + 1 })
        : appointment.queueNumber
          ? t('queue.ticket', { number: appointment.queueNumber })
          : t('queue.checkedInPatient');

  return (
    <Card className="items-center gap-1">
      <Text variant="label">{t('queue.checkedInPatient')}</Text>
      {appointment.queueNumber ? (
        <Text variant="bodySm" muted>
          {t('queue.ticket', { number: appointment.queueNumber })}
        </Text>
      ) : null}
      <Text variant="titleLg">{place}</Text>
      <Text variant="caption" muted>
        {t('queue.yourTurn')}
      </Text>
    </Card>
  );
}
