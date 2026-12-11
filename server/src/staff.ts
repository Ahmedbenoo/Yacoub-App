import { randomUUID } from 'node:crypto';

import bcrypt from 'bcryptjs';

import { db } from './db.js';
import {
  encodeLanguagesWithYears,
  readYearsFromLanguages,
  resolveYearsExperience,
  stripYearsLanguageTag,
} from './doctor-experience.js';
import { deliverWhatsApp, digitsPhone } from './whatsapp.js';

function httpError(status: number, code: string, message: string): Error {
  return Object.assign(new Error(message), { status, code });
}

function normalizePhone(input: string): string {
  const digits = input.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) return `+${digits.slice(2)}`;
  if (digits.startsWith('20') && digits.length >= 11) return `+${digits}`;
  if (digits.startsWith('0') && digits.length >= 10) return `+20${digits.slice(1)}`;
  if (digits.startsWith('1') && digits.length === 10) return `+20${digits}`;
  return `+${digits}`;
}

function displayPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('20') && digits.length >= 11) return `0${digits.slice(2)}`;
  return digits;
}

function staffEmail(phone: string, kind: 'doctor' | 'secretary'): string {
  return `${normalizePhone(phone).replace(/\D/g, '')}@${kind}.clinsync`;
}

function staffWelcomeMessage(input: {
  clinicName: string;
  phone: string;
  password: string;
  role: 'doctor' | 'secretary';
  personName: string;
}): string {
  const greeting = input.role === 'doctor' ? `د. ${input.personName}` : input.personName;
  return [
    `أهلاً ${greeting} 👋`,
    '',
    `اتضاف حسابك في ${input.clinicName}.`,
    '',
    'سجّل الدخول بالتفاصيل دي:',
    `اسم المستخدم: ${displayPhone(input.phone)}`,
    `كلمة المرور: ${input.password}`,
    '',
    'تقدر تغيّر كلمة المرور من البروفايل بعد الدخول.',
  ].join('\n');
}

async function rolesAt(userId: string, clinicId: string): Promise<string[]> {
  const result = await db.query<{ role: string }>('SELECT role FROM memberships WHERE user_id = $1 AND clinic_id = $2', [
    userId,
    clinicId,
  ]);
  return result.rows.map((row) => row.role);
}

async function requireAdmin(userId: string, clinicId: string): Promise<void> {
  const roles = await rolesAt(userId, clinicId);
  if (!roles.includes('admin')) throw httpError(403, 'FORBIDDEN', 'Only the clinic admin can do this');
}

async function resolveAdminClinicId(userId: string, clinicId: string): Promise<string> {
  if (clinicId) return clinicId;
  const membership = await db.query<{ clinic_id: string }>(
    `SELECT clinic_id FROM memberships WHERE user_id = $1 AND role = 'admin' LIMIT 1`,
    [userId],
  );
  if (membership.rows[0]?.clinic_id) return membership.rows[0].clinic_id;
  const owned = await db.query<{ id: string }>(
    `SELECT id FROM clinics WHERE owner_user_id = $1 AND is_active = true LIMIT 1`,
    [userId],
  );
  if (owned.rows[0]?.id) return owned.rows[0].id;
  throw httpError(400, 'CLINIC_REQUIRED', 'Clinic is required');
}

async function clinicName(clinicId: string): Promise<string> {
  const result = await db.query<{ name_ar: string | null; name: string }>(
    'SELECT name, name_ar FROM clinics WHERE id = $1',
    [clinicId],
  );
  return result.rows[0]?.name_ar || result.rows[0]?.name || 'العيادة';
}

async function enforceDoctorCap(clinicId: string): Promise<void> {
  const clinic = await db.query<{ owner_user_id: string | null }>(
    'SELECT owner_user_id FROM clinics WHERE id = $1',
    [clinicId],
  );
  const ownerId = clinic.rows[0]?.owner_user_id;
  if (!ownerId) return;
  const owned = await db.query<{ total: number }>(
    `SELECT count(*)::int AS total FROM clinics
     WHERE owner_user_id = $1 AND approval_status <> 'pending' AND is_active = true`,
    [ownerId],
  );
  if (Number(owned.rows[0]?.total ?? 0) > 2) return;
  const doctors = await db.query<{ total: number }>(
    'SELECT count(*)::int AS total FROM doctors WHERE clinic_id = $1 AND is_active = true',
    [clinicId],
  );
  if (Number(doctors.rows[0]?.total ?? 0) >= 3) {
    throw httpError(400, 'DOCTOR_LIMIT', 'العياده تقدر تسجل 3 دكاتره بس');
  }
}

async function credentialsMessage(input: {
  clinicId: string;
  clinicName: string;
  phone: string;
  password: string;
  role: 'doctor' | 'secretary';
  personName: string;
}): Promise<string> {
  const body = staffWelcomeMessage(input);
  const to = digitsPhone(input.phone);
  await db.query('INSERT INTO staff_whatsapp (id, to_phone, body) VALUES ($1, $2, $3)', [
    `staff-wa-${randomUUID()}`,
    to,
    body,
  ]);
  try {
    await deliverWhatsApp(body, to, input.clinicId);
  } catch {
    // Owner can still share the welcome message from the app.
  }
  return body;
}

async function defaultSlots(doctorId: string): Promise<void> {
  for (let day = 0; day < 7; day += 1) {
    await db.query(
      `INSERT INTO doctor_slots (id, doctor_id, day_of_week, start_time, end_time)
       VALUES ($1, $2, $3, '09:00', '17:00')`,
      [`${doctorId}-day-${day}`, doctorId, day],
    );
  }
}

type DoctorRow = {
  id: string;
  clinic_id: string;
  first_name: string;
  last_name: string;
  email: string | null;
  phone: string | null;
  specialty: string;
  bio: string | null;
  rating: number | string;
  review_count: number;
  years_experience: number;
  branch_id: string;
  branch_name: string;
  languages: string;
  share_percent: number | null;
  is_active: boolean;
  avatar_url?: string | null;
};

function toDoctor(row: DoctorRow) {
  const rawLanguages = (() => {
    try {
      return JSON.parse(row.languages) as string[];
    } catch {
      return [] as string[];
    }
  })();
  return {
    id: row.id,
    clinicId: row.clinic_id,
    firstName: row.first_name,
    lastName: row.last_name,
    email: row.email ?? '',
    phone: row.phone ?? undefined,
    specialty: row.specialty,
    bio: row.bio ?? undefined,
    rating: Number(row.rating),
    reviewCount: row.review_count,
    yearsExperience: resolveYearsExperience(Number(row.years_experience) || 0, rawLanguages),
    branchId: row.branch_id,
    branchName: row.branch_name,
    languages: stripYearsLanguageTag(rawLanguages),
    sharePercent: row.share_percent ?? undefined,
    isActive: row.is_active,
    avatarUrl: row.avatar_url ?? undefined,
  };
}

export async function createDoctor(
  actorId: string,
  clinicId: string,
  input: {
    firstName: string;
    lastName: string;
    phone?: string;
    password: string;
    specialty: string;
    branchName: string;
    languages: string[];
    yearsExperience?: number;
    bio?: string;
  },
) {
  await requireAdmin(actorId, clinicId);
  const phone = normalizePhone(input.phone ?? '');
  if (!phone) throw httpError(400, 'PHONE_REQUIRED', 'Phone is required');
  const clinic = await db.query<{ specialty: string | null; name: string }>(
    'SELECT specialty, name FROM clinics WHERE id = $1',
    [clinicId],
  );
  const specialty = clinic.rows[0]?.specialty || input.specialty;
  const existing = await db.query<{ id: string; password_hash: string }>(
    'SELECT id, password_hash FROM users WHERE phone = $1 OR email = $2',
    [phone, staffEmail(phone, 'doctor')],
  );
  const found = existing.rows[0];
  if (found) {
    const roles = await db.query<{ role: string }>('SELECT role FROM memberships WHERE user_id = $1', [found.id]);
    if (!roles.rows.some((row) => row.role === 'doctor')) {
      throw httpError(409, 'PHONE_EXISTS', 'An account with this phone already exists');
    }
    await db.query(
      `INSERT INTO memberships (id, user_id, clinic_id, role) VALUES ($1, $2, $3, 'doctor')
       ON CONFLICT (user_id, clinic_id, role) DO NOTHING`,
      [`mem-${randomUUID()}`, found.id, clinicId],
    );
    const doctor = await db.query<DoctorRow>('SELECT * FROM doctors WHERE id = $1 OR user_id = $1 LIMIT 1', [found.id]);
    if (!doctor.rows[0]) throw httpError(404, 'NOT_FOUND', 'Doctor not found');
    return { ...toDoctor(doctor.rows[0]), linkedExisting: true };
  }

  await enforceDoctorCap(clinicId);
  const chosenPassword = input.password.trim();
  if (chosenPassword.length < 8) throw httpError(400, 'PASSWORD_REQUIRED', 'Password must be at least 8 characters');
  const userId = `user-doctor-${randomUUID()}`;
  const email = staffEmail(phone, 'doctor');
  await db.query(
    `INSERT INTO users (
       id, email, phone, password_hash, first_name, last_name, locale, is_email_verified, is_phone_verified
     ) VALUES ($1, $2, $3, $4, $5, $6, 'ar', true, true)`,
    [userId, email, phone, await bcrypt.hash(chosenPassword, 10), input.firstName.trim(), input.lastName.trim()],
  );
  await db.query(`INSERT INTO memberships (id, user_id, clinic_id, role) VALUES ($1, $2, $3, 'doctor')`, [
    `mem-${randomUUID()}`,
    userId,
    clinicId,
  ]);
  const yearsExperience =
    input.yearsExperience == null ? 0 : Math.min(60, Math.max(0, Math.round(input.yearsExperience)));
  const languages = encodeLanguagesWithYears(
    input.languages.length ? input.languages : ['Arabic'],
    yearsExperience,
  );
  await db.query(
    `INSERT INTO doctors (
       id, user_id, clinic_id, first_name, last_name, email, phone, specialty, bio,
       branch_id, branch_name, languages, years_experience
     ) VALUES ($1, $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
    [
      userId,
      clinicId,
      input.firstName.trim(),
      input.lastName.trim(),
      email,
      phone,
      specialty,
      input.bio?.trim() || null,
      clinicId,
      input.branchName || clinic.rows[0]?.name || 'Clinic',
      JSON.stringify(languages),
      yearsExperience,
    ],
  );
  await defaultSlots(userId);
  const credentialsWhatsApp = await credentialsMessage({
    clinicId,
    clinicName: await clinicName(clinicId),
    phone,
    password: chosenPassword,
    role: 'doctor',
    personName: `${input.firstName} ${input.lastName}`.trim(),
  });
  const doctor = await db.query<DoctorRow>('SELECT * FROM doctors WHERE id = $1', [userId]);
  return { ...toDoctor(doctor.rows[0]), linkedExisting: false, credentialsWhatsApp };
}

export async function createSecretary(
  actorId: string,
  clinicId: string,
  input: { firstName: string; lastName: string; phone: string; password: string },
) {
  clinicId = await resolveAdminClinicId(actorId, clinicId);
  await requireAdmin(actorId, clinicId);
  const phone = normalizePhone(input.phone);
  if (!phone) throw httpError(400, 'PHONE_REQUIRED', 'Phone is required');
  const chosenPassword = input.password.trim();
  if (chosenPassword.length < 8) throw httpError(400, 'PASSWORD_REQUIRED', 'Password must be at least 8 characters');
  const existing = await db.query<{
    id: string;
    first_name: string;
    last_name: string;
    phone: string | null;
    email: string | null;
  }>('SELECT id, first_name, last_name, phone, email FROM users WHERE phone = $1', [phone]);
  if (existing.rows[0]) {
    const found = existing.rows[0];
    await db.query(
      `INSERT INTO memberships (id, user_id, clinic_id, role) VALUES ($1, $2, $3, 'secretary')
       ON CONFLICT (user_id, clinic_id, role) DO NOTHING`,
      [`mem-${randomUUID()}`, found.id, clinicId],
    );
    return {
      userId: found.id,
      email: found.email ?? staffEmail(phone, 'secretary'),
      phone: displayPhone(found.phone || phone),
      firstName: found.first_name,
      lastName: found.last_name,
      clinicId,
      linkedExisting: true,
    };
  }
  const userId = `user-secretary-${randomUUID()}`;
  const email = staffEmail(phone, 'secretary');
  await db.query(
    `INSERT INTO users (
       id, email, phone, password_hash, first_name, last_name, locale, is_email_verified, is_phone_verified
     ) VALUES ($1, $2, $3, $4, $5, $6, 'ar', true, true)`,
    [userId, email, phone, await bcrypt.hash(chosenPassword, 10), input.firstName.trim(), input.lastName.trim()],
  );
  await db.query(`INSERT INTO memberships (id, user_id, clinic_id, role) VALUES ($1, $2, $3, 'secretary')`, [
    `mem-${randomUUID()}`,
    userId,
    clinicId,
  ]);
  const credentialsWhatsApp = await credentialsMessage({
    clinicId,
    clinicName: await clinicName(clinicId),
    phone,
    password: chosenPassword,
    role: 'secretary',
    personName: `${input.firstName} ${input.lastName}`.trim(),
  });
  return {
    userId,
    email,
    phone: displayPhone(phone),
    firstName: input.firstName.trim(),
    lastName: input.lastName.trim(),
    clinicId,
    linkedExisting: false,
    credentialsWhatsApp,
  };
}

export async function listSecretaries(actorId: string) {
  const result = await db.query<SecretaryRow>(
    `SELECT u.id, u.first_name, u.last_name, u.phone, u.avatar_url, m.clinic_id, c.name AS clinic_name, c.name_ar AS clinic_name_ar
     FROM memberships m
     JOIN users u ON u.id = m.user_id
     JOIN clinics c ON c.id = m.clinic_id
     WHERE m.role = 'secretary'
       AND m.clinic_id IN (
         SELECT clinic_id FROM memberships WHERE user_id = $1 AND role = 'admin'
         UNION
         SELECT id FROM clinics WHERE owner_user_id = $1
       )
     ORDER BY u.first_name, u.last_name`,
    [actorId],
  );
  return result.rows.map(toSecretary);
}

type SecretaryRow = {
  id: string;
  first_name: string;
  last_name: string;
  phone: string | null;
  avatar_url: string | null;
  clinic_id: string;
  clinic_name: string;
  clinic_name_ar: string | null;
};

function toSecretary(row: SecretaryRow) {
  return {
    id: `${row.id}:${row.clinic_id}`,
    userId: row.id,
    firstName: row.first_name,
    lastName: row.last_name,
    phone: row.phone ? displayPhone(row.phone) : '',
    clinicId: row.clinic_id,
    clinicName: row.clinic_name,
    clinicNameAr: row.clinic_name_ar ?? undefined,
    avatarUrl: row.avatar_url ?? undefined,
  };
}

function secretaryLookupSql() {
  return `SELECT u.id, u.first_name, u.last_name, u.phone, u.avatar_url, m.clinic_id, c.name AS clinic_name, c.name_ar AS clinic_name_ar
     FROM memberships m
     JOIN users u ON u.id = m.user_id
     JOIN clinics c ON c.id = m.clinic_id
     WHERE m.role = 'secretary'
       AND (u.id = $2 OR u.id || ':' || m.clinic_id = $2)
       AND m.clinic_id IN (
         SELECT clinic_id FROM memberships WHERE user_id = $1 AND role = 'admin'
         UNION
         SELECT id FROM clinics WHERE owner_user_id = $1
       )
     ORDER BY u.first_name, u.last_name
     LIMIT 1`;
}

export async function getSecretary(actorId: string, secretaryId: string) {
  const result = await db.query<SecretaryRow>(secretaryLookupSql(), [actorId, secretaryId]);
  if (!result.rows[0]) throw httpError(404, 'NOT_FOUND', 'Secretary not found');
  return toSecretary(result.rows[0]);
}

export async function updateSecretary(
  actorId: string,
  secretaryId: string,
  input: { firstName?: string; lastName?: string; phone?: string; avatarUrl?: string },
) {
  const current = await getSecretary(actorId, secretaryId);
  const phone = input.phone ? normalizePhone(input.phone) : undefined;
  if (input.phone && !phone) throw httpError(400, 'PHONE_REQUIRED', 'Phone is required');
  if (phone) {
    const taken = await db.query<{ id: string }>('SELECT id FROM users WHERE phone = $1 AND id <> $2', [
      phone,
      current.userId,
    ]);
    if (taken.rows[0]) throw httpError(409, 'PHONE_EXISTS', 'An account with this phone already exists');
  }
  await db.query(
    `UPDATE users
     SET first_name = COALESCE($2, first_name),
         last_name = COALESCE($3, last_name),
         phone = COALESCE($4, phone),
         avatar_url = COALESCE($5, avatar_url),
         updated_at = now()
     WHERE id = $1`,
    [
      current.userId,
      input.firstName?.trim() || null,
      input.lastName?.trim() || null,
      phone || null,
      input.avatarUrl?.trim() || null,
    ],
  );
  return getSecretary(actorId, current.userId);
}

export async function removeSecretary(actorId: string, secretaryId: string) {
  const current = await getSecretary(actorId, secretaryId);
  await db.query(`DELETE FROM memberships WHERE user_id = $1 AND clinic_id = $2 AND role = 'secretary'`, [
    current.userId,
    current.clinicId,
  ]);
  return current;
}

export async function updateDoctor(
  actorId: string,
  clinicId: string,
  id: string,
  input: {
    specialty: string;
    phone?: string;
    bio?: string;
    branchName: string;
    languages: string[];
    yearsExperience?: number;
    sharePercent?: number;
    avatarUrl?: string;
  },
) {
  await requireAdmin(actorId, clinicId);
  const phone = input.phone ? normalizePhone(input.phone) : null;
  const share = input.sharePercent == null ? null : Math.min(100, Math.max(0, Math.round(input.sharePercent)));
  const years =
    input.yearsExperience == null
      ? readYearsFromLanguages(input.languages, 0)
      : Math.min(60, Math.max(0, Math.round(input.yearsExperience)));
  const languages = encodeLanguagesWithYears(input.languages, years);
  const avatar = input.avatarUrl?.trim() ? input.avatarUrl.trim() : null;
  const result = await db.query<DoctorRow>(
    `UPDATE doctors
     SET specialty = $2, phone = COALESCE($3, phone), bio = $4, branch_name = $5, languages = $6,
         share_percent = $7, years_experience = COALESCE($10, years_experience),
         avatar_url = COALESCE($9, avatar_url), updated_at = now()
     WHERE (id = $1 OR user_id = $1) AND clinic_id = $8
     RETURNING *`,
    [
      id,
      input.specialty,
      phone,
      input.bio?.trim() || null,
      input.branchName,
      JSON.stringify(languages),
      share,
      clinicId,
      avatar,
      years,
    ],
  );
  if (!result.rows[0]) throw httpError(404, 'NOT_FOUND', 'Doctor not found');
  return toDoctor(result.rows[0]);
}

export async function setDoctorActive(actorId: string, clinicId: string, id: string, active: boolean) {
  await requireAdmin(actorId, clinicId);
  const result = await db.query<DoctorRow>(
    `UPDATE doctors SET is_active = $2, updated_at = now()
     WHERE (id = $1 OR user_id = $1) AND clinic_id = $3 RETURNING *`,
    [id, active, clinicId],
  );
  if (!result.rows[0]) throw httpError(404, 'NOT_FOUND', 'Doctor not found');
  return toDoctor(result.rows[0]);
}
