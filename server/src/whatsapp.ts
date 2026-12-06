import { randomUUID } from 'node:crypto';

import { db } from './db.js';
import {
  clinicSendAvailability,
  clinicSessionSnapshot,
  connectClinicWhatsApp,
  disconnectClinicWhatsApp,
  recordOutbound,
  resumeLinkedClinicSessions,
  sendClinicWhatsApp,
} from './whatsapp/clinic-sessions.js';
import { digitsPhone } from './whatsapp/phone.js';
import { sendAppWhatsApp } from './whatsapp/provider.js';

export { resumeLinkedClinicSessions };

export { digitsPhone };

type QueuedAppointment = {
  id: string;
  clinicId: string;
  patientId: string;
  scheduledAt: string;
  branchName: string;
  doctor: { firstName: string; lastName: string };
};

type MessageRow = {
  id: string;
  appointment_id: string;
  clinic_id: string;
  patient_id: string;
  kind: string;
  body: string;
  status: string;
  scheduled_for: string | Date;
  sent_at: string | Date | null;
};

function iso(value: string | Date): string {
  return (value instanceof Date ? value : new Date(value)).toISOString();
}

function formatWhen(isoValue: string): string {
  return new Intl.DateTimeFormat('ar-EG', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(isoValue));
}

function dayWord(appointmentAt: string, reference: Date): string {
  const appointmentDay = new Date(appointmentAt);
  const referenceDay = new Date(reference);
  appointmentDay.setHours(0, 0, 0, 0);
  referenceDay.setHours(0, 0, 0, 0);
  const offset = Math.round((appointmentDay.getTime() - referenceDay.getTime()) / (24 * 60 * 60 * 1000));
  if (offset === 0) return 'النهاردة';
  if (offset === 1) return 'بكرة';
  return '';
}

function messageBody(
  appointment: QueuedAppointment,
  kind: 'request' | 'confirmation' | 'reminder' | 'cancellation' | 'reschedule',
  reference = new Date(),
): string {
  const doctor = `${appointment.doctor.firstName} ${appointment.doctor.lastName}`.trim();
  const when = formatWhen(appointment.scheduledAt);
  const place = `مع د. ${doctor}، ${when}، في ${appointment.branchName}`;
  if (kind === 'request') return `طلب الحجز وصل وبانتظار تأكيد العيادة. ${place}.`;
  if (kind === 'confirmation') return `تم تأكيد ميعادك ${place}.`;
  if (kind === 'cancellation') return `ميعادك ${when} مع د. ${doctor}، في ${appointment.branchName}، اتلغى.`;
  if (kind === 'reschedule') return `ميعادك اتغير إلى ${when} مع د. ${doctor}، في ${appointment.branchName}.`;
  const lead = dayWord(appointment.scheduledAt, reference);
  const whenWord = lead ? `ميعادك ${lead}` : 'ميعادك';
  return `تذكير: ${whenWord} مع د. ${doctor}، ${when}، في ${appointment.branchName}.`;
}

async function patientPhone(patientId: string): Promise<string> {
  const result = await db.query<{ phone: string | null; user_phone: string | null }>(
    `SELECT p.phone, u.phone AS user_phone
     FROM patients p
     LEFT JOIN users u ON u.id = p.user_id
     WHERE p.id = $1`,
    [patientId],
  );
  return digitsPhone(result.rows[0]?.phone || result.rows[0]?.user_phone || '');
}

async function clinicSender(clinicId: string): Promise<{ token: string; phoneNumberId: string } | null> {
  const result = await db.query<{ whatsapp_phone_number_id: string | null }>(
    'SELECT whatsapp_phone_number_id FROM clinics WHERE id = $1',
    [clinicId],
  );
  const phoneNumberId = (result.rows[0]?.whatsapp_phone_number_id || '').trim();
  const token = (process.env.WHATSAPP_TOKEN || '').trim();
  if (!phoneNumberId || !token) return null;
  return { token, phoneNumberId };
}

async function deliverMeta(body: string, to: string, clinicId: string): Promise<boolean> {
  const sender = await clinicSender(clinicId);
  if (!sender || !to) return false;
  const response = await fetch(`https://graph.facebook.com/v21.0/${sender.phoneNumberId}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${sender.token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to,
      type: 'text',
      text: { body },
    }),
  }).catch(() => undefined);
  return Boolean(response?.ok);
}

async function deliver(body: string, to: string, clinicId: string): Promise<boolean> {
  const destination = digitsPhone(to);
  if (!destination || !body.trim()) return false;
  if (await sendClinicWhatsApp(clinicId, destination, body)) return true;
  return deliverMeta(body, destination, clinicId);
}

async function markDelivery(id: string, sent: boolean, availability: 'ready' | 'offline' | 'unlinked'): Promise<void> {
  if (sent) {
    await db.query(`UPDATE whatsapp_messages SET status = 'sent', sent_at = now() WHERE id = $1`, [id]);
    return;
  }
  if (availability === 'offline') return;
  await db.query(`UPDATE whatsapp_messages SET status = 'failed', sent_at = NULL WHERE id = $1`, [id]);
}

async function deliverStored(id: string, body: string, to: string, clinicId: string): Promise<boolean> {
  const availability = await clinicSendAvailability(clinicId);
  const sent = availability === 'ready' ? await deliver(body, to, clinicId) : await deliverMeta(body, digitsPhone(to), clinicId);
  await markDelivery(id, sent, sent ? 'ready' : availability);
  return sent;
}

export async function deliverWhatsApp(body: string, to: string, clinicId: string): Promise<void> {
  await deliver(body, digitsPhone(to), clinicId);
}

export async function deliverAppWhatsApp(body: string, to: string): Promise<boolean> {
  return sendAppWhatsApp(body, to);
}

async function dispatchDue(): Promise<void> {
  const due = await db.query<{ id: string; body: string; to_phone: string | null; clinic_id: string }>(
    `SELECT id, body, to_phone, clinic_id FROM whatsapp_messages WHERE status = 'scheduled' AND scheduled_for <= now()`,
  );
  for (const row of due.rows) await deliverStored(row.id, row.body, row.to_phone || '', row.clinic_id);
}

let dispatchTimer: NodeJS.Timeout | null = null;

export function startClinicWhatsAppDispatch(): void {
  if (dispatchTimer) return;
  dispatchTimer = setInterval(() => {
    void dispatchDue().catch((error: unknown) => {
      const message = error instanceof Error ? error.message : 'unknown error';
      console.error('WhatsApp dispatch failed', message);
    });
  }, 60_000);
}

async function insertMessage(
  appointment: QueuedAppointment,
  kind: 'request' | 'confirmation' | 'reminder' | 'cancellation' | 'reschedule',
  id: string,
  body: string,
  status: 'sent' | 'scheduled',
  scheduledFor: string,
  to: string,
): Promise<void> {
  await db.query(
    `INSERT INTO whatsapp_messages (
       id, appointment_id, clinic_id, patient_id, kind, body, status, scheduled_for, sent_at, to_phone
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      id,
      appointment.id,
      appointment.clinicId,
      appointment.patientId,
      kind,
      body,
      status,
      scheduledFor,
      status === 'sent' ? scheduledFor : null,
      to,
    ],
  );
}

export async function queueAppointmentRequest(appointment: QueuedAppointment): Promise<void> {
  const existing = await db.query<{ id: string }>(
    `SELECT id FROM whatsapp_messages WHERE appointment_id = $1 AND kind = 'request' LIMIT 1`,
    [appointment.id],
  );
  if (existing.rows[0]) return;
  const to = await patientPhone(appointment.patientId);
  const now = new Date().toISOString();
  const body = messageBody(appointment, 'request');
  await insertMessage(appointment, 'request', `wa-${appointment.id}-request`, body, 'scheduled', now, to);
  await deliverStored(`wa-${appointment.id}-request`, body, to, appointment.clinicId);
}

export async function queueAppointmentWhatsApp(appointment: QueuedAppointment, resend = false): Promise<void> {
  const to = await patientPhone(appointment.patientId);
  const now = new Date();
  const confirmBody = messageBody(appointment, 'confirmation');
  const existing = await db.query<{ id: string; body: string }>(
    `SELECT id, body FROM whatsapp_messages WHERE appointment_id = $1 AND kind = 'confirmation' LIMIT 1`,
    [appointment.id],
  );
  if (!existing.rows[0]) {
    await insertMessage(appointment, 'confirmation', `wa-${appointment.id}-confirm`, confirmBody, 'scheduled', now.toISOString(), to);
    await deliverStored(`wa-${appointment.id}-confirm`, confirmBody, to, appointment.clinicId);
  } else if (resend && existing.rows[0].body !== confirmBody) {
    await db.query(
      `UPDATE whatsapp_messages SET body = $2, status = 'scheduled', sent_at = NULL, to_phone = $3 WHERE id = $1`,
      [existing.rows[0].id, confirmBody, to],
    );
    await deliverStored(existing.rows[0].id, confirmBody, to, appointment.clinicId);
  }

  const reminder = await db.query<{ id: string }>(
    `SELECT id FROM whatsapp_messages WHERE appointment_id = $1 AND kind = 'reminder' LIMIT 1`,
    [appointment.id],
  );
  if (!reminder.rows[0]) {
    const reminderAt = new Date(new Date(appointment.scheduledAt).getTime() - 24 * 60 * 60 * 1000);
    const reminderReference = reminderAt.getTime() <= now.getTime() ? now : reminderAt;
    await insertMessage(
      appointment,
      'reminder',
      `wa-${appointment.id}-remind`,
      messageBody(appointment, 'reminder', reminderReference),
      'scheduled',
      reminderAt.toISOString(),
      to,
    );
  }
  await dispatchDue();
}

export async function notifyAppointmentCancelled(appointment: QueuedAppointment): Promise<void> {
  await db.query(
    `DELETE FROM whatsapp_messages WHERE appointment_id = $1 AND kind = 'reminder' AND status = 'scheduled'`,
    [appointment.id],
  );
  const existing = await db.query<{ id: string }>(
    `SELECT id FROM whatsapp_messages WHERE appointment_id = $1 AND kind = 'cancellation' LIMIT 1`,
    [appointment.id],
  );
  if (existing.rows[0]) return;
  const to = await patientPhone(appointment.patientId);
  const now = new Date().toISOString();
  const body = messageBody(appointment, 'cancellation');
  await insertMessage(appointment, 'cancellation', `wa-${appointment.id}-cancel`, body, 'scheduled', now, to);
  await deliverStored(`wa-${appointment.id}-cancel`, body, to, appointment.clinicId);
}

export async function notifyAppointmentRescheduled(appointment: QueuedAppointment): Promise<void> {
  const to = await patientPhone(appointment.patientId);
  const now = new Date();
  const body = messageBody(appointment, 'reschedule');
  const rescheduleId = `wa-${appointment.id}-move-${randomUUID()}`;
  await insertMessage(appointment, 'reschedule', rescheduleId, body, 'scheduled', now.toISOString(), to);
  await deliverStored(rescheduleId, body, to, appointment.clinicId);

  const reminderAt = new Date(new Date(appointment.scheduledAt).getTime() - 24 * 60 * 60 * 1000);
  const reminderReference = reminderAt.getTime() <= now.getTime() ? now : reminderAt;
  await db.query(
    `UPDATE whatsapp_messages
     SET body = $2, status = 'scheduled', scheduled_for = $3, sent_at = NULL, to_phone = $4
     WHERE appointment_id = $1 AND kind = 'reminder'`,
    [appointment.id, messageBody(appointment, 'reminder', reminderReference), reminderAt.toISOString(), to],
  );
  await dispatchDue();
}

export async function seedWhatsAppMessages(): Promise<void> {
  const result = await db.query<{
    id: string;
    clinic_id: string;
    patient_id: string;
    branch_name: string;
    scheduled_at: string | Date;
    first_name: string;
    last_name: string;
  }>(
    `SELECT a.id, a.clinic_id, a.patient_id, a.branch_name, a.scheduled_at, d.first_name, d.last_name
     FROM appointments a
     JOIN doctors d ON d.id = a.doctor_id
     WHERE a.status IN ('confirmed', 'completed', 'in_progress')
       AND NOT EXISTS (
         SELECT 1 FROM whatsapp_messages m WHERE m.appointment_id = a.id AND m.kind = 'confirmation'
       )`,
  );
  for (const row of result.rows) {
    await queueAppointmentWhatsApp({
      id: row.id,
      clinicId: row.clinic_id,
      patientId: row.patient_id,
      scheduledAt: iso(row.scheduled_at),
      branchName: row.branch_name,
      doctor: { firstName: row.first_name, lastName: row.last_name },
    });
  }
}

export async function listAppointmentWhatsApp(appointmentId: string) {
  await dispatchDue();
  const appointment = await db.query<{ clinic_id: string; patient_id: string }>(
    'SELECT clinic_id, patient_id FROM appointments WHERE id = $1',
    [appointmentId],
  );
  const result = await db.query<MessageRow>(
    `SELECT * FROM whatsapp_messages WHERE appointment_id = $1 ORDER BY scheduled_for ASC`,
    [appointmentId],
  );
  const messages = result.rows.map((row) => ({
    id: row.id,
    appointmentId: row.appointment_id,
    clinicId: row.clinic_id,
    patientId: row.patient_id,
    kind: row.kind,
    body: row.body,
    status: row.status,
    scheduledFor: iso(row.scheduled_for),
    sentAt: row.sent_at ? iso(row.sent_at) : undefined,
  }));
  const clinicId = appointment.rows[0]?.clinic_id;
  const patientId = appointment.rows[0]?.patient_id;
  if (!clinicId || !patientId) return messages;
  const replies = await db.query<{
    id: string;
    body: string;
    created_at: string | Date;
    phone: string;
  }>(
    `SELECT id, body, created_at, phone
     FROM whatsapp_inbox
     WHERE clinic_id = $1 AND patient_id = $2 AND direction = 'inbound'
       AND (appointment_id = $3 OR appointment_id IS NULL)
     ORDER BY created_at ASC`,
    [clinicId, patientId, appointmentId],
  );
  return [
    ...messages,
    ...replies.rows.map((row) => ({
      id: row.id,
      appointmentId,
      clinicId,
      patientId,
      kind: 'reply',
      body: row.body,
      status: 'sent',
      scheduledFor: iso(row.created_at),
      sentAt: iso(row.created_at),
      fromPhone: row.phone,
    })),
  ];
}

function httpError(status: number, code: string, message: string): Error {
  return Object.assign(new Error(message), { status, code });
}

async function requireClinicAdmin(userId: string, clinicId: string): Promise<void> {
  if (!clinicId) throw httpError(400, 'VALIDATION_ERROR', 'اختار العيادة الأول');
  const clinic = await db.query<{ id: string }>('SELECT id FROM clinics WHERE id = $1', [clinicId]);
  if (!clinic.rows[0]) throw httpError(404, 'NOT_FOUND', 'Clinic not found');
  const membership = await db.query<{ role: string }>(
    `SELECT role FROM memberships WHERE user_id = $1 AND clinic_id = $2 AND role = 'admin'`,
    [userId, clinicId],
  );
  if (!membership.rows[0]) throw httpError(403, 'FORBIDDEN', 'ربط واتساب متاح لمدير العيادة فقط');
}

export async function clinicWhatsAppStatus(userId: string, clinicId: string) {
  await requireClinicAdmin(userId, clinicId);
  const saved = await db.query<{ whatsapp_phone: string | null }>(
    'SELECT whatsapp_phone FROM clinics WHERE id = $1',
    [clinicId],
  );
  const live = clinicSessionSnapshot(clinicId);
  const phone = live.phone || (saved.rows[0]?.whatsapp_phone || '').trim() || undefined;
  const replies = await db.query<{
    id: string;
    body: string;
    phone: string;
    created_at: string | Date;
    appointment_id: string | null;
    first_name: string | null;
    last_name: string | null;
  }>(
    `SELECT i.id, i.body, i.phone, i.created_at, i.appointment_id, p.first_name, p.last_name
     FROM whatsapp_inbox i
     LEFT JOIN patients p ON p.id = i.patient_id
     WHERE i.clinic_id = $1 AND i.direction = 'inbound'
     ORDER BY i.created_at DESC
     LIMIT 30`,
    [clinicId],
  );
  return {
    state: live.state === 'idle' && phone ? 'disconnected' : live.state,
    phone,
    qr: live.qr || undefined,
    error: live.error || undefined,
    replies: replies.rows.map((row) => ({
      id: row.id,
      body: row.body,
      phone: row.phone,
      patientName: `${row.first_name || ''} ${row.last_name || ''}`.trim() || undefined,
      appointmentId: row.appointment_id || undefined,
      createdAt: iso(row.created_at),
    })),
  };
}

export async function connectClinicWhatsAppLink(userId: string, clinicId: string) {
  await requireClinicAdmin(userId, clinicId);
  await connectClinicWhatsApp(clinicId);
  return clinicWhatsAppStatus(userId, clinicId);
}

export async function disconnectClinicWhatsAppLink(userId: string, clinicId: string) {
  await requireClinicAdmin(userId, clinicId);
  await disconnectClinicWhatsApp(clinicId);
  return clinicWhatsAppStatus(userId, clinicId);
}

export async function sendPrescriptionWhatsApp(userId: string, prescriptionId: string, base: string) {
  const result = await db.query<{
    id: string;
    status: string;
    number: string | null;
    deleted_at: string | Date | null;
    patient_id: string;
    clinic_id: string;
    clinic_name: string | null;
    clinic_name_ar: string | null;
    medications: string;
    patient_phone: string | null;
    user_phone: string | null;
    doctor_id: string;
    doctor_user_id: string | null;
  }>(
    `SELECT rx.id, rx.status, rx.number, rx.deleted_at, rx.patient_id, rx.doctor_id, rx.medications,
            v.clinic_id, c.name AS clinic_name, c.name_ar AS clinic_name_ar,
            p.phone AS patient_phone, u.phone AS user_phone, d.user_id AS doctor_user_id
     FROM prescriptions rx
     JOIN visits v ON v.id = rx.visit_id
     JOIN clinics c ON c.id = v.clinic_id
     JOIN patients p ON p.id = rx.patient_id
     JOIN doctors d ON d.id = rx.doctor_id
     LEFT JOIN users u ON u.id = p.user_id
     WHERE rx.id = $1`,
    [prescriptionId],
  );
  const row = result.rows[0];
  if (!row || row.deleted_at || row.status !== 'issued') {
    throw httpError(404, 'NOT_FOUND', 'الروشتة مش متاحة للإرسال');
  }
  const roles = await db.query<{ role: string }>(
    'SELECT role FROM memberships WHERE user_id = $1 AND clinic_id = $2',
    [userId, row.clinic_id],
  );
  const roleNames = roles.rows.map((item) => item.role);
  const staff =
    roleNames.includes('admin') ||
    roleNames.includes('secretary') ||
    (roleNames.includes('doctor') && (row.doctor_user_id === userId || row.doctor_id === userId));
  if (!staff) throw httpError(403, 'FORBIDDEN', 'الإرسال من رقم العيادة لفريق العيادة فقط');
  const to = digitsPhone(row.patient_phone || row.user_phone || '');
  if (!to) throw httpError(400, 'VALIDATION_ERROR', 'المريض من غير رقم موبايل');
  const availability = await clinicSendAvailability(row.clinic_id);
  if (availability !== 'ready') {
    throw httpError(409, 'WHATSAPP_NOT_LINKED', 'اربط واتساب العيادة الأول، وبعدين ابعت الروشتة');
  }
  let medications: { name?: string; dosage?: string; frequency?: string; duration?: string }[] = [];
  try {
    const parsed = JSON.parse(row.medications) as { name?: string; dosage?: string; frequency?: string; duration?: string }[];
    if (Array.isArray(parsed)) medications = parsed;
  } catch {
    medications = [];
  }
  const clinic = row.clinic_name_ar || row.clinic_name || '';
  const heading = row.number ? `روشتة رقم ${row.number}` : 'روشتة طبية';
  const lines = medications
    .map((item) => [item.name, item.dosage, item.frequency, item.duration].filter(Boolean).join(' — '))
    .filter(Boolean);
  const body = [heading, clinic, ...lines, `${base.replace(/\/$/, '')}/rx/${row.id}`].filter(Boolean).join('\n');
  const sent = await sendClinicWhatsApp(row.clinic_id, to, body);
  if (!sent) throw httpError(409, 'WHATSAPP_NOT_LINKED', 'واتساب العيادة مش متصل دلوقتي');
  await recordOutbound({
    clinicId: row.clinic_id,
    patientId: row.patient_id,
    phone: to,
    body,
    kind: 'prescription',
  });
  return { sent: true, phone: to };
}
