import { randomUUID } from 'node:crypto';

import bcrypt from 'bcryptjs';
import express from 'express';

import { db, seedDemo } from './db.js';
import { seedDemoClinics } from './demo-clinics.js';
import {
  login,
  normalizePhone,
  setDemoStaffPasswords,
  setPasswordByPhone,
  userFromAccessToken,
  userPlatformRole,
  type PlatformRole,
} from './users.js';
import { getWhatsAppRuntimeStatus } from './whatsapp/provider.js';
import { approveTopUp, listTopUpsForOps, readTopUpReceiptImage, rejectTopUp } from './wallets.js';

function httpError(status: number, code: string, message: string): Error {
  return Object.assign(new Error(message), { status, code });
}

function iso(value: string | Date | null | undefined): string | undefined {
  if (!value) return undefined;
  return (value instanceof Date ? value : new Date(value)).toISOString();
}

async function count(sql: string, params: readonly unknown[] = []): Promise<number> {
  const result = await db.query<{ n: string | number }>(sql, params);
  return Number(result.rows[0]?.n ?? 0);
}

function bearerToken(header: string | undefined): string | undefined {
  if (!header?.startsWith('Bearer ')) return undefined;
  return header.slice('Bearer '.length).trim();
}

async function markPlatformRole(phoneInput: string, role: PlatformRole): Promise<boolean> {
  const phone = normalizePhone(phoneInput);
  const last10 = phoneInput.replace(/\D/g, '').slice(-10);
  const existing = await db.query<{ id: string; platform_role: string | null }>(
    `SELECT id, platform_role FROM users
     WHERE phone = $1
        OR ($2 <> '' AND right(regexp_replace(coalesce(phone, ''), '\\D', '', 'g'), 10) = $2)
     LIMIT 1`,
    [phone, last10],
  );
  if (!existing.rows[0]) return false;
  if (existing.rows[0].platform_role === 'super_admin' && role === 'admin') return true;
  await db.query(
    `UPDATE users SET is_platform_admin = true, platform_role = $2, updated_at = now() WHERE id = $1`,
    [existing.rows[0].id, role],
  );
  return true;
}

const DEMO_OPS_PHONE = '01092313496';
const DEMO_OPS_PASSWORD = 'password123';

export async function ensurePlatformAdmin(): Promise<void> {
  const phoneRaw = (process.env.OPS_ADMIN_PHONE ?? '').trim() || (seedDemo ? DEMO_OPS_PHONE : '');
  const phone = normalizePhone(phoneRaw);
  const password =
    process.env.OPS_ADMIN_PASSWORD?.trim() || (seedDemo && phoneRaw ? DEMO_OPS_PASSWORD : undefined);
  if (phone) {
    const found = await markPlatformRole(phone, 'super_admin');
    if (!found && password && password.length >= 8) {
      const id = `user-ops-${randomUUID()}`;
      const firstName = process.env.OPS_ADMIN_NAME?.trim() || 'Platform';
      await db.query(
        `INSERT INTO users (
           id, email, phone, password_hash, first_name, last_name, locale,
           is_email_verified, is_phone_verified, is_platform_admin, platform_role
         ) VALUES ($1, $2, $3, $4, $5, 'Admin', 'ar', true, true, true, 'super_admin')`,
        [id, `ops-${phone.replace(/\D/g, '')}@yacoub.local`, phone, await bcrypt.hash(password, 10), firstName],
      );
    } else if (found && password && password.length >= 8) {
      await setPasswordByPhone(phone, password);
    }
  }

  const staff = (process.env.OPS_STAFF_PHONES ?? '')
    .split(',')
    .map((item) => normalizePhone(item))
    .filter(Boolean);
  for (const staffPhone of staff) {
    await markPlatformRole(staffPhone, 'admin');
  }

  const keep = [phone, ...staff]
    .map((item) => item.replace(/\D/g, '').slice(-10))
    .filter(Boolean);
  if (keep.length === 0) return;
  const admins = await db.query<{ id: string; phone: string | null }>(
    `SELECT id, phone FROM users
     WHERE COALESCE(is_platform_admin, false) = true
        OR platform_role IN ('super_admin', 'admin')`,
  );
  for (const row of admins.rows) {
    const last10 = (row.phone ?? '').replace(/\D/g, '').slice(-10);
    if (last10 && keep.includes(last10)) continue;
    await db.query(
      `UPDATE users SET is_platform_admin = false, platform_role = NULL, updated_at = now() WHERE id = $1`,
      [row.id],
    );
  }
}

function weekChange(current: number, previous: number) {
  if (previous === 0) return current > 0 ? 100 : 0;
  return Math.round(((current - previous) / previous) * 100);
}

const dailySources = {
  users: {
    table: 'users',
    column: 'created_at',
    extra: `AND t.id NOT LIKE 'user-demo-%' AND t.id NOT LIKE 'user-spec-%'`,
  },
  clinics: {
    table: 'clinics',
    column: 'created_at',
    extra: `AND t.id NOT LIKE 'clinic-test-%' AND t.id NOT LIKE 'clinic-spec-%'`,
  },
  patients: {
    table: 'patients',
    column: 'created_at',
    extra: `AND t.id NOT LIKE 'user-demo-%' AND t.id NOT LIKE 'user-spec-%'`,
  },
  appointments: {
    table: 'appointments',
    column: 'created_at',
    extra: `AND t.id NOT LIKE 'appt-int-%' AND t.id NOT LIKE 'appt-ob-%' AND t.id NOT LIKE 'appt-ur-%' AND t.id NOT LIKE 'appt-%'`,
  },
} as const;

async function dailySeries(source: keyof typeof dailySources) {
  const spec = dailySources[source];
  const result = await db.query<{ day: string; n: string | number }>(
    `WITH days AS (
       SELECT generate_series(
         ((now() AT TIME ZONE 'Africa/Cairo')::date - 29),
         (now() AT TIME ZONE 'Africa/Cairo')::date,
         interval '1 day'
       )::date AS day
     )
     SELECT to_char(d.day, 'YYYY-MM-DD') AS day, count(t.id)::int AS n
     FROM days d
     LEFT JOIN ${spec.table} t
       ON (t.${spec.column} AT TIME ZONE 'Africa/Cairo')::date = d.day
       ${spec.extra}
     GROUP BY d.day
     ORDER BY d.day`,
  );
  return result.rows.map((row) => ({
    day: String(row.day).slice(0, 10),
    count: Number(row.n ?? 0),
  }));
}

async function overview() {
  const [usersDaily, clinicsDaily, patientsDaily, appointmentsDaily, totals] = await Promise.all([
    dailySeries('users'),
    dailySeries('clinics'),
    dailySeries('patients'),
    dailySeries('appointments'),
    db.query<{
      clinics: string | number;
      clinics_only: string | number;
      centers: string | number;
      clinics_active: string | number;
      clinics_pending: string | number;
      users: string | number;
      users_blocked: string | number;
      doctors: string | number;
      secretaries: string | number;
      patients: string | number;
      appointments_today: string | number;
      appointments_open: string | number;
      nursing_open: string | number;
      nurses_pending: string | number;
      home_visits_open: string | number;
      invoices_paid: string | number;
      invoices_open: string | number;
      invoices_paid_today: string | number;
      wallet_topups_pending: string | number;
    }>(
      `SELECT
         (SELECT count(*) FROM clinics) AS clinics,
         (SELECT count(*) FROM clinics WHERE coalesce(place_kind, 'clinic') <> 'center') AS clinics_only,
         (SELECT count(*) FROM clinics WHERE place_kind = 'center') AS centers,
         (SELECT count(*) FROM clinics WHERE is_active = true) AS clinics_active,
         (SELECT count(*) FROM clinics WHERE approval_status = 'pending') AS clinics_pending,
         (SELECT count(*) FROM users) AS users,
         (SELECT count(*) FROM users WHERE is_blocked = true) AS users_blocked,
         (SELECT count(*) FROM doctors) AS doctors,
         (SELECT count(*) FROM memberships WHERE role = 'secretary') AS secretaries,
         (SELECT count(*) FROM patients) AS patients,
         (SELECT count(*) FROM appointments
           WHERE (scheduled_at AT TIME ZONE 'Africa/Cairo')::date = (now() AT TIME ZONE 'Africa/Cairo')::date) AS appointments_today,
         (SELECT count(*) FROM appointments WHERE status IN ('scheduled', 'confirmed', 'in_progress')) AS appointments_open,
         (SELECT count(*) FROM nursing_requests WHERE status IN ('requested', 'priced', 'assigned', 'accepted')) AS nursing_open,
         (SELECT count(*) FROM nurse_profiles WHERE verification = 'pending') AS nurses_pending,
         (SELECT count(*) FROM home_visit_requests WHERE status IN ('requested', 'accepted')) AS home_visits_open,
         (SELECT coalesce(sum(amount), 0) FROM invoices WHERE status = 'paid') AS invoices_paid,
         (SELECT coalesce(sum(amount), 0) FROM invoices WHERE status <> 'paid') AS invoices_open,
         (SELECT coalesce(sum(amount), 0) FROM invoices
           WHERE status = 'paid'
             AND paid_at IS NOT NULL
             AND (paid_at AT TIME ZONE 'Africa/Cairo')::date = (now() AT TIME ZONE 'Africa/Cairo')::date) AS invoices_paid_today,
         (SELECT count(*) FROM wallet_topup_requests WHERE status = 'pending') AS wallet_topups_pending`,
    ),
  ]);

  const sumLast = (series: { count: number }[], from: number, to: number) =>
    series.slice(from, to).reduce((total, item) => total + item.count, 0);
  const row = totals.rows[0];
  const n = (value: string | number | undefined) => Number(value ?? 0);

  return {
    clinics: n(row?.clinics),
    clinicsOnly: n(row?.clinics_only),
    centers: n(row?.centers),
    clinicsActive: n(row?.clinics_active),
    clinicsPending: n(row?.clinics_pending),
    users: n(row?.users),
    usersBlocked: n(row?.users_blocked),
    doctors: n(row?.doctors),
    secretaries: n(row?.secretaries),
    patients: n(row?.patients),
    appointmentsToday: n(row?.appointments_today),
    appointmentsOpen: n(row?.appointments_open),
    nursingOpen: n(row?.nursing_open),
    nursesPending: n(row?.nurses_pending),
    homeVisitsOpen: n(row?.home_visits_open),
    invoicesPaid: n(row?.invoices_paid),
    invoicesOpen: n(row?.invoices_open),
    invoicesPaidToday: n(row?.invoices_paid_today),
    walletTopupsPending: n(row?.wallet_topups_pending),
    growth: {
      usersThisWeek: sumLast(usersDaily, 23, 30),
      usersChange: weekChange(sumLast(usersDaily, 23, 30), sumLast(usersDaily, 16, 23)),
      clinicsThisWeek: sumLast(clinicsDaily, 23, 30),
      clinicsChange: weekChange(sumLast(clinicsDaily, 23, 30), sumLast(clinicsDaily, 16, 23)),
      patientsThisWeek: sumLast(patientsDaily, 23, 30),
      patientsChange: weekChange(sumLast(patientsDaily, 23, 30), sumLast(patientsDaily, 16, 23)),
      appointmentsThisWeek: sumLast(appointmentsDaily, 23, 30),
      appointmentsChange: weekChange(sumLast(appointmentsDaily, 23, 30), sumLast(appointmentsDaily, 16, 23)),
      usersDaily,
      clinicsDaily,
      patientsDaily,
      appointmentsDaily,
    },
  };
}

async function listClinics(query?: string, kind?: string) {
  const q = query?.trim() ?? '';
  const like = `%${q}%`;
  const placeKind = kind === 'center' || kind === 'clinic' ? kind : '';
  const result = await db.query<{
    id: string;
    name: string;
    name_ar: string | null;
    phone: string | null;
    city: string | null;
    specialty: string | null;
    place_kind: string | null;
    is_active: boolean;
    approval_status: string | null;
    owner_user_id: string | null;
    owner_name: string | null;
    owner_phone: string | null;
    doctors: string | number;
    created_at: string;
  }>(
    `SELECT c.id, c.name, c.name_ar, c.phone, c.city, c.specialty, c.place_kind, c.is_active, c.approval_status,
            c.owner_user_id, c.created_at,
            trim(concat(coalesce(u.first_name, ''), ' ', coalesce(u.last_name, ''))) AS owner_name,
            u.phone AS owner_phone,
            (SELECT count(*) FROM doctors d WHERE d.clinic_id = c.id) AS doctors
     FROM clinics c
     LEFT JOIN users u ON u.id = c.owner_user_id
     WHERE ($1 = '' OR c.name ILIKE $2 OR c.name_ar ILIKE $2 OR coalesce(c.phone, '') ILIKE $2 OR coalesce(c.city, '') ILIKE $2)
       AND ($3 = '' OR coalesce(c.place_kind, 'clinic') = $3)
     ORDER BY c.created_at DESC`,
    [q, like, placeKind],
  );
  return result.rows.map((row) => ({
    id: row.id,
    name: row.name_ar || row.name,
    phone: row.phone,
    city: row.city,
    specialty: row.specialty,
    placeKind: row.place_kind === 'center' ? 'center' : 'clinic',
    isActive: row.is_active,
    approvalStatus: row.approval_status === 'pending' ? 'pending' : 'approved',
    ownerUserId: row.owner_user_id,
    ownerName: row.owner_name?.trim() || null,
    ownerPhone: row.owner_phone,
    doctors: Number(row.doctors),
    createdAt: iso(row.created_at),
  }));
}

async function setClinicActive(clinicId: string, active: boolean) {
  const row = await db.query<{ id: string }>('SELECT id FROM clinics WHERE id = $1', [clinicId]);
  if (!row.rows[0]) throw httpError(404, 'NOT_FOUND', 'العيادة غير موجودة');
  await db.query('UPDATE clinics SET is_active = $2, updated_at = now() WHERE id = $1', [clinicId, active]);
  await db.query('UPDATE doctors SET is_active = $2, updated_at = now() WHERE clinic_id = $1', [clinicId, active]);
  return { id: clinicId, isActive: active };
}

async function approveClinicOps(clinicId: string) {
  const row = await db.query<{ id: string }>('SELECT id FROM clinics WHERE id = $1', [clinicId]);
  if (!row.rows[0]) throw httpError(404, 'NOT_FOUND', 'العيادة غير موجودة');
  await db.query(
    `UPDATE clinics SET approval_status = 'approved', is_active = true, updated_at = now() WHERE id = $1`,
    [clinicId],
  );
  return { id: clinicId, approvalStatus: 'approved', isActive: true };
}

async function listUsers(query?: string) {
  const q = query?.trim() ?? '';
  const like = `%${q}%`;
  const users = await db.query<{
    id: string;
    email: string | null;
    phone: string | null;
    first_name: string;
    last_name: string;
    is_platform_admin: boolean;
    is_blocked: boolean;
    platform_role: string | null;
    created_at: string;
  }>(
    `SELECT id, email, phone, first_name, last_name, is_platform_admin, is_blocked, platform_role, created_at
     FROM users
     WHERE $1 = '' OR first_name ILIKE $2 OR last_name ILIKE $2 OR coalesce(phone, '') ILIKE $2 OR coalesce(email, '') ILIKE $2
     ORDER BY created_at DESC
     LIMIT 300`,
    [q, like],
  );
  const memberships = await db.query<{ user_id: string; role: string; clinic_id: string }>(
    'SELECT user_id, role, clinic_id FROM memberships',
  );
  const byUser = new Map<string, { role: string; clinicId: string }[]>();
  for (const item of memberships.rows) {
    const list = byUser.get(item.user_id) ?? [];
    list.push({ role: item.role, clinicId: item.clinic_id });
    byUser.set(item.user_id, list);
  }
  return users.rows.map((row) => ({
    id: row.id,
    name: `${row.first_name} ${row.last_name}`.trim(),
    email: row.email,
    phone: row.phone,
    isPlatformAdmin: row.is_platform_admin || row.platform_role === 'super_admin' || row.platform_role === 'admin',
    platformRole: row.platform_role === 'admin' ? 'admin' : row.is_platform_admin || row.platform_role === 'super_admin' ? 'super_admin' : null,
    isBlocked: row.is_blocked,
    roles: [...new Set((byUser.get(row.id) ?? []).map((item) => item.role))],
    createdAt: iso(row.created_at),
  }));
}

async function setUserBlocked(actorId: string, userId: string, blocked: boolean) {
  if (actorId === userId) throw httpError(400, 'SELF', 'ماينفعش توقف حسابك');
  const row = await db.query<{ id: string; is_platform_admin: boolean }>(
    'SELECT id, is_platform_admin FROM users WHERE id = $1',
    [userId],
  );
  if (!row.rows[0]) throw httpError(404, 'NOT_FOUND', 'المستخدم غير موجود');
  if (row.rows[0].is_platform_admin) throw httpError(403, 'FORBIDDEN', 'حساب إدارة المنصة ماينفعش يتوقف من هنا');
  await db.query('UPDATE users SET is_blocked = $2, updated_at = now() WHERE id = $1', [userId, blocked]);
  if (blocked) await db.query('DELETE FROM refresh_tokens WHERE user_id = $1', [userId]);
  return { id: userId, isBlocked: blocked };
}

async function listPatientsOps(query?: string) {
  const q = query?.trim() ?? '';
  const like = `%${q}%`;
  const result = await db.query<{
    id: string;
    first_name: string;
    last_name: string;
    phone: string | null;
    gender: string | null;
    is_active: boolean;
    clinic_id: string;
    clinic_name: string | null;
    created_at: string;
  }>(
    `SELECT p.id, p.first_name, p.last_name, p.phone, p.gender, p.is_active, p.clinic_id, p.created_at,
            coalesce(c.name_ar, c.name) AS clinic_name
     FROM patients p
     JOIN clinics c ON c.id = p.clinic_id
     WHERE $1 = '' OR p.first_name ILIKE $2 OR p.last_name ILIKE $2 OR coalesce(p.phone, '') ILIKE $2 OR coalesce(c.name_ar, c.name) ILIKE $2
     ORDER BY p.created_at DESC
     LIMIT 400`,
    [q, like],
  );
  return result.rows.map((row) => ({
    id: row.id,
    name: `${row.first_name} ${row.last_name}`.trim(),
    phone: row.phone,
    gender: row.gender,
    isActive: row.is_active,
    clinicId: row.clinic_id,
    clinicName: row.clinic_name,
    createdAt: iso(row.created_at),
  }));
}

async function listAppointmentsOps(filters: { clinicId?: string; status?: string; query?: string }) {
  const result = await db.query<{
    id: string;
    clinic_id: string;
    clinic_name: string | null;
    doctor_name: string;
    patient_name: string;
    patient_phone: string | null;
    scheduled_at: string;
    status: string;
    reason: string | null;
  }>(
    `SELECT a.id, a.clinic_id, c.name_ar AS clinic_name, a.status, a.scheduled_at, a.reason,
            trim(concat(d.first_name, ' ', d.last_name)) AS doctor_name,
            trim(concat(p.first_name, ' ', p.last_name)) AS patient_name,
            p.phone AS patient_phone
     FROM appointments a
     JOIN clinics c ON c.id = a.clinic_id
     JOIN doctors d ON d.id = a.doctor_id
     JOIN patients p ON p.id = a.patient_id
     WHERE ($1 = '' OR a.clinic_id = $1)
       AND ($2 = '' OR a.status = $2)
     ORDER BY a.scheduled_at DESC
     LIMIT 250`,
    [filters.clinicId?.trim() ?? '', filters.status?.trim() ?? ''],
  );
  const q = filters.query?.trim().toLowerCase() ?? '';
  return result.rows
    .map((row) => ({
      id: row.id,
      clinicId: row.clinic_id,
      clinicName: row.clinic_name,
      doctorName: row.doctor_name,
      patientName: row.patient_name,
      patientPhone: row.patient_phone,
      scheduledAt: iso(row.scheduled_at),
      status: row.status,
      reason: row.reason,
    }))
    .filter((row) => {
      if (!q) return true;
      return [row.patientName, row.doctorName, row.clinicName, row.patientPhone].some((value) =>
        (value ?? '').toLowerCase().includes(q),
      );
    });
}

async function cancelAppointmentOps(id: string) {
  const row = await db.query<{ id: string; status: string }>('SELECT id, status FROM appointments WHERE id = $1', [id]);
  if (!row.rows[0]) throw httpError(404, 'NOT_FOUND', 'الحجز غير موجود');
  if (row.rows[0].status === 'completed') throw httpError(400, 'INVALID_STATUS', 'الحجز المكتمل ماينفعش يتلغي');
  await db.query(
    `UPDATE appointments SET status = 'cancelled', updated_at = now() WHERE id = $1`,
    [id],
  );
  return { id, status: 'cancelled' };
}

async function listDoctorsOps(query?: string) {
  const q = query?.trim() ?? '';
  const like = `%${q}%`;
  const result = await db.query<{
    id: string;
    first_name: string;
    last_name: string;
    phone: string | null;
    specialty: string;
    is_active: boolean;
    clinic_id: string;
    clinic_name: string | null;
    offers_home_visits: boolean;
  }>(
    `SELECT d.id, d.first_name, d.last_name, d.phone, d.specialty, d.is_active, d.clinic_id, d.offers_home_visits,
            c.name_ar AS clinic_name
     FROM doctors d
     JOIN clinics c ON c.id = d.clinic_id
     WHERE $1 = '' OR d.first_name ILIKE $2 OR d.last_name ILIKE $2 OR d.specialty ILIKE $2 OR coalesce(d.phone, '') ILIKE $2
     ORDER BY d.last_name, d.first_name
     LIMIT 300`,
    [q, like],
  );
  return result.rows.map((row) => ({
    id: row.id,
    name: `${row.first_name} ${row.last_name}`.trim(),
    phone: row.phone,
    specialty: row.specialty,
    isActive: row.is_active,
    clinicId: row.clinic_id,
    clinicName: row.clinic_name,
    offersHomeVisits: row.offers_home_visits,
  }));
}

async function listSecretariesOps(query?: string) {
  const q = query?.trim() ?? '';
  const like = `%${q}%`;
  const result = await db.query<{
    user_id: string;
    first_name: string;
    last_name: string;
    phone: string | null;
    email: string | null;
    is_blocked: boolean;
    clinic_id: string;
    clinic_name: string | null;
    place_kind: string | null;
    created_at: string;
  }>(
    `SELECT u.id AS user_id, u.first_name, u.last_name, u.phone, u.email, u.is_blocked, u.created_at,
            m.clinic_id, coalesce(c.name_ar, c.name) AS clinic_name, c.place_kind
     FROM memberships m
     JOIN users u ON u.id = m.user_id
     JOIN clinics c ON c.id = m.clinic_id
     WHERE m.role = 'secretary'
       AND (
         $1 = ''
         OR u.first_name ILIKE $2
         OR u.last_name ILIKE $2
         OR coalesce(u.phone, '') ILIKE $2
         OR coalesce(c.name_ar, c.name) ILIKE $2
       )
     ORDER BY u.created_at DESC
     LIMIT 300`,
    [q, like],
  );
  return result.rows.map((row) => ({
    id: row.user_id,
    name: `${row.first_name} ${row.last_name}`.trim(),
    phone: row.phone,
    email: row.email,
    isBlocked: row.is_blocked,
    clinicId: row.clinic_id,
    clinicName: row.clinic_name,
    placeKind: row.place_kind === 'center' ? 'center' : 'clinic',
    createdAt: iso(row.created_at),
  }));
}

async function setDoctorActiveOps(id: string, active: boolean) {
  const result = await db.query<{ id: string }>(
    'UPDATE doctors SET is_active = $2, updated_at = now() WHERE id = $1 RETURNING id',
    [id, active],
  );
  if (!result.rows[0]) throw httpError(404, 'NOT_FOUND', 'الدكتور غير موجود');
  return { id, isActive: active };
}

async function listNursesOps() {
  const result = await db.query<{
    user_id: string;
    first_name: string;
    last_name: string;
    phone: string | null;
    verification: string;
    created_at: string;
  }>('SELECT user_id, first_name, last_name, phone, verification, created_at FROM nurse_profiles ORDER BY created_at DESC');
  return result.rows.map((row) => ({
    userId: row.user_id,
    name: `${row.first_name} ${row.last_name}`.trim(),
    phone: row.phone,
    verification: row.verification,
    createdAt: iso(row.created_at),
  }));
}

async function setNurseVerificationOps(userId: string, verification: string) {
  if (!['pending', 'approved', 'rejected'].includes(verification)) {
    throw httpError(400, 'VALIDATION_ERROR', 'حالة التحقق غير صحيحة');
  }
  const result = await db.query<{ user_id: string }>(
    'UPDATE nurse_profiles SET verification = $2 WHERE user_id = $1 RETURNING user_id',
    [userId, verification],
  );
  if (!result.rows[0]) throw httpError(404, 'NOT_FOUND', 'الممرض غير موجود');
  return { userId, verification };
}

async function listNursingOps() {
  const result = await db.query(
    `SELECT id, patient_name, patient_phone, service_id, address, scheduled_at, status, price, nurse_name, created_at
     FROM nursing_requests
     ORDER BY created_at DESC
     LIMIT 200`,
  );
  return result.rows;
}

async function priceNursingOps(id: string, price: number) {
  if (!Number.isFinite(price) || price <= 0) throw httpError(400, 'INVALID_PRICE', 'أدخل سعر صحيح');
  const row = await db.query<{ id: string; status: string }>('SELECT id, status FROM nursing_requests WHERE id = $1', [id]);
  if (!row.rows[0]) throw httpError(404, 'NOT_FOUND', 'الطلب غير موجود');
  if (!['requested', 'priced'].includes(row.rows[0].status)) {
    throw httpError(400, 'INVALID_STATUS', 'الطلب ده مش قابل للتسعير');
  }
  await db.query(
    `UPDATE nursing_requests SET price = $2, patient_notified = true, status = 'priced', updated_at = now() WHERE id = $1`,
    [id, Math.round(price)],
  );
  return { id, status: 'priced', price: Math.round(price) };
}

async function completeNursingOps(id: string) {
  const row = await db.query<{ id: string }>('SELECT id FROM nursing_requests WHERE id = $1', [id]);
  if (!row.rows[0]) throw httpError(404, 'NOT_FOUND', 'الطلب غير موجود');
  await db.query(
    `UPDATE nursing_requests SET status = 'completed', updated_at = now() WHERE id = $1`,
    [id],
  );
  return { id, status: 'completed' };
}

async function completeHomeVisitOps(id: string) {
  const row = await db.query<{ id: string }>('SELECT id FROM home_visit_requests WHERE id = $1', [id]);
  if (!row.rows[0]) throw httpError(404, 'NOT_FOUND', 'الزيارة غير موجودة');
  await db.query(
    `UPDATE home_visit_requests SET status = 'completed', updated_at = now() WHERE id = $1`,
    [id],
  );
  return { id, status: 'completed' };
}

async function cancelHomeVisitOps(id: string) {
  const row = await db.query<{ id: string; status: string }>('SELECT id, status FROM home_visit_requests WHERE id = $1', [id]);
  if (!row.rows[0]) throw httpError(404, 'NOT_FOUND', 'الزيارة غير موجودة');
  if (row.rows[0].status === 'completed') throw httpError(400, 'INVALID_STATUS', 'الزيارة المكتملة ماينفعش تتلغي');
  await db.query(
    `UPDATE home_visit_requests SET status = 'cancelled', updated_at = now() WHERE id = $1`,
    [id],
  );
  return { id, status: 'cancelled' };
}

async function setPatientActiveOps(id: string, active: boolean) {
  const row = await db.query<{ id: string }>('SELECT id FROM patients WHERE id = $1', [id]);
  if (!row.rows[0]) throw httpError(404, 'NOT_FOUND', 'المريض غير موجود');
  await db.query('UPDATE patients SET is_active = $2, updated_at = now() WHERE id = $1', [id, active]);
  return { id, isActive: active };
}

async function listInvoicesOps() {
  const totals = await db.query<{
    paid: string | number;
    open: string | number;
    today: string | number;
  }>(
    `SELECT
       coalesce(sum(amount) FILTER (WHERE status = 'paid'), 0) AS paid,
       coalesce(sum(amount) FILTER (WHERE status <> 'paid'), 0) AS open,
       coalesce(sum(amount) FILTER (
         WHERE status = 'paid' AND paid_at IS NOT NULL
           AND (paid_at AT TIME ZONE 'Africa/Cairo')::date = (now() AT TIME ZONE 'Africa/Cairo')::date
       ), 0) AS today
     FROM invoices`,
  );
  const rows = await db.query<{
    id: string;
    amount: number;
    status: string;
    payment_method: string | null;
    patient_name: string;
    doctor_name: string;
    clinic_name: string | null;
    paid_at: string | null;
    created_at: string;
  }>(
    `SELECT i.id, i.amount, i.status, i.payment_method, i.patient_name, i.doctor_name, i.paid_at, i.created_at,
            coalesce(c.name_ar, c.name) AS clinic_name
     FROM invoices i
     JOIN clinics c ON c.id = i.clinic_id
     ORDER BY i.created_at DESC
     LIMIT 200`,
  );
  const t = totals.rows[0];
  return {
    paid: Number(t?.paid ?? 0),
    open: Number(t?.open ?? 0),
    today: Number(t?.today ?? 0),
    invoices: rows.rows.map((row) => ({
      id: row.id,
      amount: Number(row.amount),
      status: row.status,
      paymentMethod: row.payment_method,
      patientName: row.patient_name,
      doctorName: row.doctor_name,
      clinicName: row.clinic_name,
      paidAt: iso(row.paid_at),
      createdAt: iso(row.created_at),
    })),
  };
}

async function listHomeVisitsOps() {
  const result = await db.query(
    `SELECT id, patient_name, patient_phone, specialty, address, scheduled_at, status, price, doctor_name, created_at
     FROM home_visit_requests
     ORDER BY created_at DESC
     LIMIT 200`,
  );
  return result.rows;
}

function sendError(res: express.Response, error: unknown, fallback: string) {
  const status = typeof error === 'object' && error && 'status' in error ? Number(error.status) : 500;
  const code = typeof error === 'object' && error && 'code' in error ? String(error.code) : 'UNKNOWN_ERROR';
  const message = error instanceof Error ? error.message : fallback;
  res.status(Number.isFinite(status) ? status : 500).json({ code, message });
}

function opsDataSource(): 'live' | 'local' {
  return process.env.DATABASE_URL?.trim() ? 'live' : 'local';
}

export const opsRouter = express.Router();

opsRouter.post('/login', async (req, res) => {
  const phone = typeof req.body?.phone === 'string' ? req.body.phone : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!phone || !password) {
    res.status(400).json({ code: 'VALIDATION_ERROR', message: 'رقم الموبايل وكلمة المرور مطلوبين' });
    return;
  }
  try {
    const session = await login(phone, password);
    const role = await userPlatformRole(session.user.id);
    if (!role) {
      res.status(403).json({ code: 'FORBIDDEN', message: 'الحساب ده مش حساب إدارة المنصة' });
      return;
    }
    res.json({
      success: true,
      data: {
        accessToken: session.accessToken,
        refreshToken: session.refreshToken,
        user: {
          id: session.user.id,
          firstName: session.user.firstName,
          lastName: session.user.lastName,
          phone: session.user.phone,
          role,
          dataSource: opsDataSource(),
        },
      },
    });
  } catch (error) {
    const code = typeof error === 'object' && error && 'code' in error ? String(error.code) : '';
    if (code === 'INVALID_CREDENTIALS') {
      res.status(401).json({ code, message: 'رقم الموبايل أو كلمة المرور غلط' });
      return;
    }
    sendError(res, error, 'تعذر تسجيل الدخول');
  }
});

function opsAccessToken(req: express.Request): string | undefined {
  const header = bearerToken(req.header('authorization'));
  if (header) return header;
  const query = req.query.token;
  return typeof query === 'string' && query.trim() ? query.trim() : undefined;
}

opsRouter.use(async (req, res, next) => {
  try {
    const token = opsAccessToken(req);
    if (!token) {
      res.status(401).json({ code: 'UNAUTHORIZED', message: 'Not authenticated' });
      return;
    }
    const user = await userFromAccessToken(token);
    const role = await userPlatformRole(user.id);
    if (!role) {
      res.status(403).json({ code: 'FORBIDDEN', message: 'الحساب ده مش حساب إدارة المنصة' });
      return;
    }
    res.locals.opsUserId = user.id;
    res.locals.opsRole = role;
    next();
  } catch (error) {
    sendError(res, error, 'Not authenticated');
  }
});

function requireSuper(res: express.Response): boolean {
  if (res.locals.opsRole !== 'super_admin') {
    res.status(403).json({ code: 'FORBIDDEN', message: 'الإجراء ده للسوبر أدمن فقط' });
    return false;
  }
  return true;
}

opsRouter.get('/me', async (_req, res) => {
  res.json({
    success: true,
    data: {
      id: res.locals.opsUserId,
      role: res.locals.opsRole,
      dataSource: opsDataSource(),
    },
  });
});

opsRouter.get('/whatsapp/status', async (_req, res) => {
  res.json({ success: true, data: getWhatsAppRuntimeStatus() });
});

opsRouter.get('/overview', async (_req, res) => {
  try {
    res.json({ success: true, data: await overview() });
  } catch (error) {
    sendError(res, error, 'تعذر تحميل النظرة العامة');
  }
});

opsRouter.get('/clinics', async (req, res) => {
  try {
    res.json({
      success: true,
      data: await listClinics(
        typeof req.query.q === 'string' ? req.query.q : '',
        typeof req.query.kind === 'string' ? req.query.kind : '',
      ),
    });
  } catch (error) {
    sendError(res, error, 'تعذر تحميل العيادات');
  }
});

opsRouter.post('/clinics/:id/activate', async (req, res) => {
  if (!requireSuper(res)) return;
  try {
    res.json({ success: true, data: await setClinicActive(req.params.id, true) });
  } catch (error) {
    sendError(res, error, 'تعذر تفعيل العيادة');
  }
});

opsRouter.post('/clinics/:id/deactivate', async (req, res) => {
  if (!requireSuper(res)) return;
  try {
    res.json({ success: true, data: await setClinicActive(req.params.id, false) });
  } catch (error) {
    sendError(res, error, 'تعذر إيقاف العيادة');
  }
});

opsRouter.post('/clinics/:id/approve', async (req, res) => {
  try {
    res.json({ success: true, data: await approveClinicOps(req.params.id) });
  } catch (error) {
    sendError(res, error, 'تعذر اعتماد العيادة');
  }
});

opsRouter.get('/users', async (req, res) => {
  try {
    res.json({ success: true, data: await listUsers(typeof req.query.q === 'string' ? req.query.q : '') });
  } catch (error) {
    sendError(res, error, 'تعذر تحميل المستخدمين');
  }
});

opsRouter.get('/patients', async (req, res) => {
  try {
    res.json({ success: true, data: await listPatientsOps(typeof req.query.q === 'string' ? req.query.q : '') });
  } catch (error) {
    sendError(res, error, 'تعذر تحميل المرضى');
  }
});

opsRouter.post('/users/:id/block', async (req, res) => {
  if (!requireSuper(res)) return;
  try {
    res.json({ success: true, data: await setUserBlocked(String(res.locals.opsUserId), req.params.id, true) });
  } catch (error) {
    sendError(res, error, 'تعذر إيقاف الحساب');
  }
});

opsRouter.post('/users/:id/unblock', async (req, res) => {
  if (!requireSuper(res)) return;
  try {
    res.json({ success: true, data: await setUserBlocked(String(res.locals.opsUserId), req.params.id, false) });
  } catch (error) {
    sendError(res, error, 'تعذر فتح الحساب');
  }
});

opsRouter.get('/appointments', async (req, res) => {
  try {
    res.json({
      success: true,
      data: await listAppointmentsOps({
        clinicId: typeof req.query.clinicId === 'string' ? req.query.clinicId : '',
        status: typeof req.query.status === 'string' ? req.query.status : '',
        query: typeof req.query.q === 'string' ? req.query.q : '',
      }),
    });
  } catch (error) {
    sendError(res, error, 'تعذر تحميل الحجوزات');
  }
});

opsRouter.post('/appointments/:id/cancel', async (req, res) => {
  if (!requireSuper(res)) return;
  try {
    res.json({ success: true, data: await cancelAppointmentOps(req.params.id) });
  } catch (error) {
    sendError(res, error, 'تعذر إلغاء الحجز');
  }
});

opsRouter.get('/doctors', async (req, res) => {
  try {
    res.json({ success: true, data: await listDoctorsOps(typeof req.query.q === 'string' ? req.query.q : '') });
  } catch (error) {
    sendError(res, error, 'تعذر تحميل الدكاترة');
  }
});

opsRouter.get('/secretaries', async (req, res) => {
  try {
    res.json({ success: true, data: await listSecretariesOps(typeof req.query.q === 'string' ? req.query.q : '') });
  } catch (error) {
    sendError(res, error, 'تعذر تحميل السكرتارية');
  }
});

opsRouter.post('/doctors/:id/activate', async (req, res) => {
  if (!requireSuper(res)) return;
  try {
    res.json({ success: true, data: await setDoctorActiveOps(req.params.id, true) });
  } catch (error) {
    sendError(res, error, 'تعذر تفعيل الدكتور');
  }
});

opsRouter.post('/doctors/:id/deactivate', async (req, res) => {
  if (!requireSuper(res)) return;
  try {
    res.json({ success: true, data: await setDoctorActiveOps(req.params.id, false) });
  } catch (error) {
    sendError(res, error, 'تعذر إيقاف الدكتور');
  }
});

opsRouter.get('/nurses', async (_req, res) => {
  try {
    res.json({ success: true, data: await listNursesOps() });
  } catch (error) {
    sendError(res, error, 'تعذر تحميل التمريض');
  }
});

opsRouter.post('/nurses/:id/verify', async (req, res) => {
  const verification = typeof req.body?.verification === 'string' ? req.body.verification : '';
  try {
    res.json({ success: true, data: await setNurseVerificationOps(req.params.id, verification) });
  } catch (error) {
    sendError(res, error, 'تعذر تحديث حالة الممرض');
  }
});

opsRouter.get('/nursing', async (_req, res) => {
  try {
    res.json({ success: true, data: await listNursingOps() });
  } catch (error) {
    sendError(res, error, 'تعذر تحميل طلبات التمريض');
  }
});

opsRouter.post('/nursing/:id/price', async (req, res) => {
  const price = Number(req.body?.price);
  try {
    res.json({ success: true, data: await priceNursingOps(req.params.id, price) });
  } catch (error) {
    sendError(res, error, 'تعذر تسعير الطلب');
  }
});

opsRouter.post('/nursing/:id/complete', async (req, res) => {
  try {
    res.json({ success: true, data: await completeNursingOps(req.params.id) });
  } catch (error) {
    sendError(res, error, 'تعذر إنهاء الطلب');
  }
});

opsRouter.get('/home-visits', async (_req, res) => {
  try {
    res.json({ success: true, data: await listHomeVisitsOps() });
  } catch (error) {
    sendError(res, error, 'تعذر تحميل الزيارات المنزلية');
  }
});

opsRouter.post('/home-visits/:id/complete', async (req, res) => {
  try {
    res.json({ success: true, data: await completeHomeVisitOps(req.params.id) });
  } catch (error) {
    sendError(res, error, 'تعذر إنهاء الزيارة');
  }
});

opsRouter.post('/home-visits/:id/cancel', async (req, res) => {
  if (!requireSuper(res)) return;
  try {
    res.json({ success: true, data: await cancelHomeVisitOps(req.params.id) });
  } catch (error) {
    sendError(res, error, 'تعذر إلغاء الزيارة');
  }
});

opsRouter.post('/patients/:id/activate', async (req, res) => {
  if (!requireSuper(res)) return;
  try {
    res.json({ success: true, data: await setPatientActiveOps(req.params.id, true) });
  } catch (error) {
    sendError(res, error, 'تعذر تفعيل الملف');
  }
});

opsRouter.post('/patients/:id/deactivate', async (req, res) => {
  if (!requireSuper(res)) return;
  try {
    res.json({ success: true, data: await setPatientActiveOps(req.params.id, false) });
  } catch (error) {
    sendError(res, error, 'تعذر إيقاف الملف');
  }
});

opsRouter.post('/users/set-password', async (req, res) => {
  if (!requireSuper(res)) return;
  const phone = typeof req.body?.phone === 'string' ? req.body.phone : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!phone || password.length < 8) {
    res.status(400).json({ code: 'VALIDATION_ERROR', message: 'Phone and password are required' });
    return;
  }
  try {
    res.json({ success: true, data: await setPasswordByPhone(phone, password) });
  } catch (error) {
    sendError(res, error, 'تعذر تحديث كلمة المرور');
  }
});

opsRouter.post('/set-demo-passwords', async (_req, res) => {
  if (!requireSuper(res)) return;
  try {
    res.json({ success: true, data: await setDemoStaffPasswords('password123') });
  } catch (error) {
    sendError(res, error, 'تعذر تحديث كلمات مرور الحسابات التجريبية');
  }
});

opsRouter.post('/reseed-demo', async (_req, res) => {
  if (!requireSuper(res)) return;
  try {
    await seedDemoClinics({ force: true });
    const counts = await db.query<{ clinics: number; users: number; appointments: number }>(
      `SELECT
         (SELECT count(*)::int FROM clinics) AS clinics,
         (SELECT count(*)::int FROM users) AS users,
         (SELECT count(*)::int FROM appointments) AS appointments`,
    );
    res.json({ success: true, data: counts.rows[0] });
  } catch (error) {
    sendError(res, error, 'تعذر إعادة تجهيز البيانات التجريبية');
  }
});

opsRouter.get('/invoices', async (_req, res) => {
  try {
    res.json({ success: true, data: await listInvoicesOps() });
  } catch (error) {
    sendError(res, error, 'تعذر تحميل الفواتير');
  }
});

opsRouter.get('/wallet-topups', async (req, res) => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : 'pending';
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    res.json({ success: true, data: await listTopUpsForOps(status, q) });
  } catch (error) {
    sendError(res, error, 'تعذر تحميل طلبات الشحن');
  }
});

opsRouter.get('/wallet-topups/:id/receipt', async (req, res) => {
  try {
    const image = await readTopUpReceiptImage(req.params.id);
    if (!image) {
      res.status(404).json({ code: 'NOT_FOUND', message: 'صورة الإيصال غير متاحة' });
      return;
    }
    res.setHeader('Content-Type', image.mime);
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.send(image.body);
  } catch (error) {
    sendError(res, error, 'تعذر تحميل الإيصال');
  }
});

opsRouter.post('/wallet-topups/:id/approve', async (req, res) => {
  try {
    res.json({
      success: true,
      data: await approveTopUp(String(res.locals.opsUserId), req.params.id),
    });
  } catch (error) {
    sendError(res, error, 'تعذر اعتماد طلب الشحن');
  }
});

opsRouter.post('/wallet-topups/:id/reject', async (req, res) => {
  try {
    res.json({
      success: true,
      data: await rejectTopUp(String(res.locals.opsUserId), req.params.id),
    });
  } catch (error) {
    sendError(res, error, 'تعذر رفض طلب الشحن');
  }
});
