import { randomUUID } from 'node:crypto';

import { db } from './db.js';
import { pushNotification } from './notifications.js';
import { rankStaffAlternatives, type RatedStaff } from './staff-suggestions.js';

function httpError(status: number, code: string, message: string): Error {
  return Object.assign(new Error(message), { status, code });
}

function iso(value: string | Date): string {
  return (value instanceof Date ? value : new Date(value)).toISOString();
}

type Row = {
  id: string;
  patient_user_id: string;
  patient_name: string;
  patient_phone: string | null;
  specialty: string;
  address: string;
  scheduled_at: string | Date;
  notes: string | null;
  status: string;
  price: number | null;
  doctor_id: string | null;
  doctor_name: string | null;
  preferred_doctor_id: string | null;
  preferred_doctor_name: string | null;
  created_at: string | Date;
  updated_at: string | Date;
};

function toPublic(row: Row) {
  return {
    id: row.id,
    patientUserId: row.patient_user_id,
    patientName: row.patient_name,
    patientPhone: row.patient_phone ?? undefined,
    specialty: row.specialty,
    address: row.address,
    scheduledAt: iso(row.scheduled_at),
    notes: row.notes ?? undefined,
    status: row.status,
    price: row.price ?? undefined,
    doctorId: row.doctor_id ?? undefined,
    doctorName: row.doctor_name ?? undefined,
    preferredDoctorId: row.preferred_doctor_id ?? undefined,
    preferredDoctorName: row.preferred_doctor_name ?? undefined,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

export async function homeVisitSetting(userId: string) {
  const result = await db.query<{ offers_home_visits: boolean | null }>(
    'SELECT offers_home_visits FROM doctors WHERE id = $1 OR user_id = $1 LIMIT 1',
    [userId],
  );
  if (!result.rows[0]) throw httpError(404, 'NOT_FOUND', 'Doctor profile was not found');
  return { enabled: result.rows[0].offers_home_visits === true };
}

export async function enableHomeVisits(userId: string) {
  const result = await db.query<{ id: string }>(
    `UPDATE doctors SET offers_home_visits = true, updated_at = now()
     WHERE id = $1 OR user_id = $1
     RETURNING id`,
    [userId],
  );
  if (!result.rows[0]) throw httpError(404, 'NOT_FOUND', 'Doctor profile was not found');
  return { enabled: true };
}

async function rolesFor(userId: string): Promise<string[]> {
  const result = await db.query<{ role: string }>('SELECT role FROM memberships WHERE user_id = $1', [userId]);
  return result.rows.map((row) => row.role);
}

export async function listHomeVisits(userId: string, filters: { patientUserId?: string; doctorId?: string }) {
  const roleNames = await rolesFor(userId);
  if (filters.doctorId || roleNames.includes('doctor')) {
    const doctorId = filters.doctorId || userId;
    if (doctorId !== userId && !roleNames.includes('admin') && !roleNames.includes('nursing_admin')) return [];
    const access = await homeVisitSetting(doctorId).catch(() => ({ enabled: false }));
    if (!access.enabled && doctorId === userId) return [];
    const result = await db.query<Row>(
      `SELECT * FROM home_visit_requests
       WHERE doctor_id = $1 AND status IN ('assigned', 'accepted', 'completed')
       ORDER BY created_at DESC`,
      [doctorId],
    );
    return result.rows.map(toPublic);
  }
  if (roleNames.includes('nursing_admin') || roleNames.includes('admin')) {
    const result = await db.query<Row>('SELECT * FROM home_visit_requests ORDER BY created_at DESC');
    return result.rows.map(toPublic);
  }
  const patientId = filters.patientUserId || userId;
  const result = await db.query<Row>(
    'SELECT * FROM home_visit_requests WHERE patient_user_id = $1 ORDER BY created_at DESC',
    [patientId],
  );
  return result.rows.map(toPublic);
}

export async function getHomeVisit(id: string) {
  const result = await db.query<Row>('SELECT * FROM home_visit_requests WHERE id = $1', [id]);
  if (!result.rows[0]) throw httpError(404, 'NOT_FOUND', 'Request was not found');
  return toPublic(result.rows[0]);
}

async function homeDoctorById(doctorId: string) {
  const result = await db.query<{
    id: string;
    user_id: string | null;
    first_name: string;
    last_name: string;
    rating: number | string | null;
    specialty: string;
    offers_home_visits: boolean | null;
  }>(
    `SELECT id, user_id, first_name, last_name, rating, specialty, offers_home_visits
     FROM doctors
     WHERE (id = $1 OR user_id = $1) AND coalesce(is_active, true) = true AND offers_home_visits = true
     LIMIT 1`,
    [doctorId],
  );
  return result.rows[0];
}

export async function isHomeDoctorAvailable(doctorId: string, scheduledAt: string, exceptId?: string): Promise<boolean> {
  const result = await db.query(
    `SELECT 1 FROM home_visit_requests
     WHERE (doctor_id = $1)
       AND status IN ('assigned', 'accepted')
       AND ($3::text IS NULL OR id <> $3)
       AND abs(extract(epoch from (scheduled_at - $2::timestamptz))) < 10800
     LIMIT 1`,
    [doctorId, scheduledAt, exceptId ?? null],
  );
  return !result.rows[0];
}

export async function homeVisitStaffSuggestions(id: string) {
  const current = await getHomeVisit(id);
  const doctors = await db.query<{
    id: string;
    user_id: string | null;
    first_name: string;
    last_name: string;
    rating: number | string | null;
    specialty: string;
  }>(
    `SELECT id, user_id, first_name, last_name, rating, specialty
     FROM doctors
     WHERE coalesce(is_active, true) = true AND offers_home_visits = true
     ORDER BY rating DESC`,
  );
  const pool: RatedStaff[] = [];
  for (const doctor of doctors.rows) {
    const staffId = doctor.user_id || doctor.id;
    const sameSpecialty = !current.specialty || doctor.specialty === current.specialty;
    pool.push({
      id: staffId,
      name: `${doctor.first_name} ${doctor.last_name}`.trim(),
      rating: Number(doctor.rating ?? 4.5),
      available: sameSpecialty && (await isHomeDoctorAvailable(staffId, current.scheduledAt, id)),
    });
  }
  const preferred = pool.find(
    (item) => item.id === current.preferredDoctorId || item.id === current.doctorId,
  );
  return rankStaffAlternatives(preferred, pool);
}

async function requireHomeVisitAdmin(userId: string) {
  const roleNames = await rolesFor(userId);
  if (!roleNames.includes('nursing_admin') && !roleNames.includes('admin')) {
    throw httpError(403, 'FORBIDDEN', 'Only Munjez admin can assign this visit');
  }
}

export async function createHomeVisit(
  userId: string,
  input: {
    patientName: string;
    patientPhone?: string;
    specialty: string;
    address: string;
    scheduledAt: string;
    notes?: string;
    preferredDoctorId?: string;
  },
) {
  const preferred = input.preferredDoctorId ? await homeDoctorById(input.preferredDoctorId) : undefined;
  const id = `home-${randomUUID()}`;
  await db.query(
    `INSERT INTO home_visit_requests (
       id, patient_user_id, patient_name, patient_phone, specialty, address, scheduled_at, notes, status,
       preferred_doctor_id, preferred_doctor_name
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'requested', $9, $10)`,
    [
      id,
      userId,
      input.patientName,
      input.patientPhone ?? null,
      preferred?.specialty ?? input.specialty,
      input.address,
      input.scheduledAt,
      input.notes ?? null,
      preferred ? preferred.user_id || preferred.id : null,
      preferred ? `${preferred.first_name} ${preferred.last_name}`.trim() : null,
    ],
  );
  return getHomeVisit(id);
}

export async function assignHomeVisit(userId: string, id: string, doctorId: string) {
  await requireHomeVisitAdmin(userId);
  const current = await getHomeVisit(id);
  if (current.status !== 'requested' && current.status !== 'assigned') {
    throw httpError(400, 'INVALID_STATUS', 'This request can no longer be assigned');
  }
  const doctor = await homeDoctorById(doctorId);
  if (!doctor) throw httpError(400, 'DOCTOR_NOT_FOUND', 'Choose a home-visit doctor');
  const staffId = doctor.user_id || doctor.id;
  if (!(await isHomeDoctorAvailable(staffId, current.scheduledAt, id))) {
    throw Object.assign(httpError(409, 'STAFF_UNAVAILABLE', 'This doctor is not available at the requested time'), {
      alternatives: await homeVisitStaffSuggestions(id),
    });
  }
  await db.query(
    `UPDATE home_visit_requests
     SET status = 'assigned', doctor_id = $2, doctor_name = $3, updated_at = now()
     WHERE id = $1`,
    [id, staffId, `${doctor.first_name} ${doctor.last_name}`.trim()],
  );
  await pushNotification({
    userId: staffId,
    type: 'system',
    messageKey: 'homeVisitAssigned',
    title: 'طلب كشف منزلي',
    body: `طلب جديد لـ ${current.patientName}`,
    data: { homeVisitId: id },
  });
  return getHomeVisit(id);
}

export async function confirmHomeVisit(userId: string, id: string, doctorId?: string) {
  await requireHomeVisitAdmin(userId);
  const current = await getHomeVisit(id);
  const targetId = doctorId || current.preferredDoctorId;
  if (!targetId) throw httpError(400, 'DOCTOR_REQUIRED', 'Choose a doctor');
  const assigned = await assignHomeVisit(userId, id, targetId);
  await pushNotification({
    userId: current.patientUserId,
    type: 'system',
    messageKey: 'homeVisitConfirmed',
    title: 'تم تأكيد الكشف المنزلي',
    body: 'إدارة منجز أكدت الحجز وهيتبعت للدكتور المناسب',
    data: { homeVisitId: id },
  });
  return assigned;
}

export async function acceptHomeVisit(userId: string, id: string, input: { doctorId: string; doctorName: string; price: number }) {
  const current = await getHomeVisit(id);
  if (current.status !== 'assigned' && current.status !== 'requested') {
    throw httpError(400, 'INVALID_STATUS', 'This request is no longer open');
  }
  if (current.status === 'assigned' && current.doctorId && current.doctorId !== userId) {
    throw httpError(403, 'FORBIDDEN', 'This visit is assigned to another doctor');
  }
  if (input.doctorId !== userId) throw httpError(403, 'FORBIDDEN', 'You can only accept as yourself');
  const access = await homeVisitSetting(userId);
  if (!access.enabled) throw httpError(403, 'FORBIDDEN', 'Home visits are not enabled');
  if (!Number.isFinite(input.price) || input.price <= 0) throw httpError(400, 'INVALID_PRICE', 'Enter a valid price');
  await db.query(
    `UPDATE home_visit_requests
     SET status = 'accepted', doctor_id = $2, doctor_name = $3, price = $4, updated_at = now()
     WHERE id = $1`,
    [id, input.doctorId, input.doctorName, Math.round(input.price)],
  );
  return getHomeVisit(id);
}

export async function completeHomeVisit(userId: string, id: string) {
  const current = await getHomeVisit(id);
  if (current.status !== 'accepted' || current.doctorId !== userId) {
    throw httpError(400, 'INVALID_STATUS', 'This request cannot be completed');
  }
  await db.query(`UPDATE home_visit_requests SET status = 'completed', updated_at = now() WHERE id = $1`, [id]);
  return getHomeVisit(id);
}
