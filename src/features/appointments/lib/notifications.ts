import type { TFunction } from 'i18next';

import { formatDisplayDateTimeCompact, formatDisplayTime } from '@/shared/lib/datetime';
import type { NotificationType } from '@/shared/types/enums';
import type { Notification } from '@/shared/types/models/notification';

function looksLikeIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}T/.test(value);
}

function withLocalizedAppointmentTime(
  params: Record<string, string>,
  locale: string,
): Record<string, string> {
  const isoValue = params.scheduledAt || (params.time && looksLikeIsoDate(params.time) ? params.time : undefined);
  if (!isoValue) {
    return params;
  }
  const { time: _stale, ...rest } = params;
  return {
    ...rest,
    scheduledAt: isoValue,
    time: formatDisplayDateTimeCompact(isoValue, locale),
    timeOnly: formatDisplayTime(isoValue, locale),
  };
}

export function filterNotificationsByPreferences(
  notifications: Notification[],
  isCategoryEnabled: (type: NotificationType) => boolean,
): Notification[] {
  return notifications.filter((notification) => isCategoryEnabled(notification.type));
}

export function getNotificationCopy(
  notification: Notification,
  t: TFunction<'appointments'>,
  locale = 'ar',
): { title: string; body: string } {
  if (!notification.messageKey) {
    return { title: notification.title, body: notification.body };
  }

  const params = withLocalizedAppointmentTime(
    (notification.data ?? {}) as Record<string, string>,
    locale,
  );
  return {
    title: t(`notifications.items.${notification.messageKey}.title`, params),
    body: t(`notifications.items.${notification.messageKey}.body`, params),
  };
}
