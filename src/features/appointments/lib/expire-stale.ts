import { clinicDayKey, isClinicDayOnOrAfter } from '@/shared/lib/clinic-time';
import { AppointmentStatus } from '@/shared/types/enums';
import type { Appointment } from '@/shared/types/models/appointment';

function appointmentEndMs(appointment: Appointment): number {
  const durationMs = (appointment.durationMinutes ?? 30) * 60_000;
  return new Date(appointment.scheduledAt).getTime() + durationMs;
}

function isPastAppointmentEnd(appointment: Appointment, nowMs = Date.now()): boolean {
  return appointmentEndMs(appointment) < nowMs;
}

/** موعد لم يُؤكَّد وانتهى وقته → يُعرَض ملغى (يتزامن مع السيرفر بعد التحديث). */
export function expireStaleScheduledAppointment(appointment: Appointment, nowMs = Date.now()): Appointment {
  if (appointment.status !== AppointmentStatus.SCHEDULED) return appointment;
  if (!isPastAppointmentEnd(appointment, nowMs)) return appointment;
  return {
    ...appointment,
    status: AppointmentStatus.CANCELLED,
    awaiting: undefined,
  };
}

/**
 * مؤكَّد وخلص يوم العيادة من غير تسجيل حضور → «لم يحضر».
 * نبقي الموعد ظاهرًا طول يوم العيادة عشان التأكيد المتأخر وتسجيل الوصول يفضلوا شغالين.
 */
export function expireStaleConfirmedAppointment(appointment: Appointment, nowMs = Date.now()): Appointment {
  if (appointment.status !== AppointmentStatus.CONFIRMED) return appointment;
  if (appointment.queue || appointment.arrivedAt) return appointment;
  if (isClinicDayOnOrAfter(appointment.scheduledAt, new Date(nowMs))) return appointment;
  return { ...appointment, status: AppointmentStatus.NO_SHOW };
}

export function expireStaleAppointment(appointment: Appointment, nowMs = Date.now()): Appointment {
  let current = expireStaleScheduledAppointment(appointment, nowMs);
  current = expireStaleConfirmedAppointment(current, nowMs);
  return current;
}

export function isActiveAppointmentForBadge(appointment: Appointment, nowMs = Date.now()): boolean {
  const hidden = new Set([
    AppointmentStatus.CANCELLED,
    AppointmentStatus.COMPLETED,
    AppointmentStatus.NO_SHOW,
  ]);
  if (hidden.has(appointment.status)) return false;

  const day = new Date(nowMs);
  if (
    appointment.queue === 'waiting' ||
    appointment.queue === 'serving' ||
    appointment.status === AppointmentStatus.IN_PROGRESS
  ) {
    return clinicDayKey(appointment.arrivedAt ?? appointment.scheduledAt) === clinicDayKey(day);
  }

  // مؤكد / بانتظار التأكيد: يظهر في الشارة طول يوم الموعد أو لو لسه قادم
  if (
    appointment.status === AppointmentStatus.CONFIRMED ||
    appointment.status === AppointmentStatus.SCHEDULED
  ) {
    return isClinicDayOnOrAfter(appointment.scheduledAt, day);
  }

  return !isPastAppointmentEnd(appointment, nowMs);
}

export function applyStaleAppointmentExpiry(appointments: Appointment[]): Appointment[] {
  return appointments.map((item) => expireStaleAppointment(item));
}
