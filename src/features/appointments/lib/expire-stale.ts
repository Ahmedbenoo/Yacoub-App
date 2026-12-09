import { AppointmentStatus } from '@/shared/types/enums';
import type { Appointment } from '@/shared/types/models/appointment';

function appointmentEndMs(appointment: Appointment, nowMs = Date.now()): number {
  const durationMs = (appointment.durationMinutes ?? 30) * 60_000;
  return new Date(appointment.scheduledAt).getTime() + durationMs;
}

function isPastAppointmentEnd(appointment: Appointment, nowMs = Date.now()): boolean {
  return appointmentEndMs(appointment, nowMs) < nowMs;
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

/** مؤكَّد وانتهى الميعاد بدون تسجيل حضور → يُعرَض «لم يحضر». */
export function expireStaleConfirmedAppointment(appointment: Appointment, nowMs = Date.now()): Appointment {
  if (appointment.status !== AppointmentStatus.CONFIRMED) return appointment;
  if (!isPastAppointmentEnd(appointment, nowMs)) return appointment;
  if (appointment.queue || appointment.arrivedAt) return appointment;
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
  if (appointmentEndMs(appointment, nowMs) < nowMs) return false;
  return true;
}

export function applyStaleAppointmentExpiry(appointments: Appointment[]): Appointment[] {
  return appointments.map((item) => expireStaleAppointment(item));
}