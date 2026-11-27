import { randomUUID } from 'node:crypto';

import { db } from './db.js';
import { storeImage } from './files.js';

export type WalletTopUpMethod = 'instapay' | 'wallet';
export type WalletTopUpKind = 'patient' | 'clinic';
export type TopUpStatus = 'pending' | 'approved' | 'rejected';

function httpError(status: number, code: string, message: string): Error {
  return Object.assign(new Error(message), { status, code });
}

async function assertClinicStaff(userId: string, clinicId: string): Promise<void> {
  const result = await db.query<{ ok: number }>(
    `SELECT 1 AS ok FROM memberships
     WHERE user_id = $1 AND clinic_id = $2 AND role IN ('admin', 'doctor', 'secretary')
     LIMIT 1`,
    [userId, clinicId],
  );
  if (!result.rows[0]) throw httpError(403, 'FORBIDDEN', 'مش مسموح لك على العيادة دي');
}

async function ensureAccount(ownerKind: 'user' | 'clinic', ownerId: string): Promise<void> {
  await db.query(
    `INSERT INTO wallet_accounts (id, owner_kind, owner_id, balance)
     VALUES ($1, $2, $3, 0)
     ON CONFLICT (owner_kind, owner_id) DO NOTHING`,
    [`wallet-${ownerKind}-${ownerId}`, ownerKind, ownerId],
  );
}

export async function walletBalance(ownerKind: 'user' | 'clinic', ownerId: string): Promise<number> {
  await ensureAccount(ownerKind, ownerId);
  const result = await db.query<{ balance: string | number }>(
    `SELECT balance FROM wallet_accounts WHERE owner_kind = $1 AND owner_id = $2`,
    [ownerKind, ownerId],
  );
  return Number(result.rows[0]?.balance ?? 0);
}

export async function clinicWalletBalance(clinicId: string, userId: string): Promise<number> {
  await assertClinicStaff(userId, clinicId);
  return walletBalance('clinic', clinicId);
}

export async function createTopUpRequest(input: {
  userId: string;
  kind: WalletTopUpKind;
  clinicId?: string;
  name: string;
  amount: number;
  method: WalletTopUpMethod;
  senderNumber: string;
  receiptUrl?: string;
}) {
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    throw httpError(400, 'INVALID_AMOUNT', 'المبلغ لازم يكون اكبر من صفر');
  }
  if (!input.senderNumber.trim()) {
    throw httpError(400, 'INVALID_SENDER', 'اكتب رقم المرسل');
  }
  if (input.kind === 'clinic') {
    if (!input.clinicId) throw httpError(400, 'MISSING_CLINIC', 'العيادة مطلوبة');
    await assertClinicStaff(input.userId, input.clinicId);
  }
  if (!input.receiptUrl?.trim()) {
    throw httpError(400, 'MISSING_RECEIPT', 'ارفع صورة التحويل');
  }
  let receipt: string;
  try {
    receipt = storeImage(input.receiptUrl.trim(), 'wallet-receipts');
  } catch {
    throw httpError(400, 'INVALID_RECEIPT', 'صورة الإيصال مش صالحة');
  }
  const id = `topup-${randomUUID()}`;
  await db.query(
    `INSERT INTO wallet_topup_requests (
       id, kind, clinic_id, user_id, requester_name, amount, method, sender_number, receipt_url, status
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'pending')`,
    [
      id,
      input.kind,
      input.kind === 'clinic' ? input.clinicId : null,
      input.userId,
      input.name.trim() || '—',
      input.amount,
      input.method,
      input.senderNumber.trim(),
      receipt ?? null,
    ],
  );
  return getTopUpById(id);
}

async function getTopUpById(id: string) {
  const result = await db.query<TopUpRow>(
    `SELECT id, kind, clinic_id, user_id, requester_name, amount, method, sender_number, receipt_url,
            status, created_at, reviewed_at
     FROM wallet_topup_requests WHERE id = $1`,
    [id],
  );
  const row = result.rows[0];
  if (!row) throw httpError(404, 'NOT_FOUND', 'طلب الشحن مش موجود');
  return mapTopUp(row);
}

type TopUpRow = {
  id: string;
  kind: string;
  clinic_id: string | null;
  user_id: string;
  requester_name: string;
  amount: string | number;
  method: string;
  sender_number: string;
  receipt_url: string | null;
  status: string;
  created_at: string;
  reviewed_at: string | null;
};

function mapTopUp(row: TopUpRow) {
  return {
    id: row.id,
    kind: row.kind as WalletTopUpKind,
    clinicId: row.clinic_id ?? undefined,
    userId: row.user_id,
    name: row.requester_name,
    amount: Number(row.amount),
    method: row.method as WalletTopUpMethod,
    senderNumber: row.sender_number,
    receiptUrl: row.receipt_url ?? undefined,
    status: row.status as TopUpStatus,
    createdAt: new Date(row.created_at).toISOString(),
    reviewedAt: row.reviewed_at ? new Date(row.reviewed_at).toISOString() : undefined,
  };
}

export async function listClinicTopUps(clinicId: string, userId: string) {
  await assertClinicStaff(userId, clinicId);
  const result = await db.query<TopUpRow>(
    `SELECT id, kind, clinic_id, user_id, requester_name, amount, method, sender_number, receipt_url,
            status, created_at, reviewed_at
     FROM wallet_topup_requests
     WHERE clinic_id = $1 AND kind = 'clinic'
     ORDER BY created_at DESC
     LIMIT 100`,
    [clinicId],
  );
  return result.rows.map(mapTopUp);
}

export async function listClinicWalletTransactions(clinicId: string, userId: string) {
  await assertClinicStaff(userId, clinicId);
  const topups = await listClinicTopUps(clinicId, userId);
  return topups.map((item) => ({
    id: item.id,
    clinicId,
    title: item.status === 'pending' ? 'طلب شحن' : item.status === 'approved' ? 'شحن رصيد' : 'شحن مرفوض',
    subtitle:
      item.status === 'pending'
        ? `${item.method === 'instapay' ? 'إنستاباي' : 'محفظة'} · قيد المراجعة`
        : item.status === 'approved'
          ? `${item.method === 'instapay' ? 'إنستاباي' : 'محفظة'} · مكتمل`
          : 'مرفوض من الإدارة',
    amount: item.amount,
    direction: 'in' as const,
    status: item.status === 'pending' ? 'pending' : item.status === 'approved' ? 'completed' : 'rejected',
    createdAt: item.createdAt,
  }));
}

export async function countPendingTopUps(): Promise<number> {
  const result = await db.query<{ n: string | number }>(
    `SELECT count(*)::int AS n FROM wallet_topup_requests WHERE status = 'pending'`,
  );
  return Number(result.rows[0]?.n ?? 0);
}

export async function listTopUpsForOps(status?: string, q?: string) {
  const params: unknown[] = [];
  let where = 'WHERE 1=1';
  if (status && status !== 'all') {
    params.push(status);
    where += ` AND t.status = $${params.length}`;
  }
  if (q?.trim()) {
    params.push(`%${q.trim()}%`);
    const i = params.length;
    where += ` AND (
      t.requester_name ILIKE $${i}
      OR t.sender_number ILIKE $${i}
      OR u.phone ILIKE $${i}
      OR coalesce(c.name, '') ILIKE $${i}
      OR coalesce(c.name_ar, '') ILIKE $${i}
    )`;
  }
  const result = await db.query<
    TopUpRow & {
      user_phone: string | null;
      clinic_name: string | null;
    }
  >(
    `SELECT t.id, t.kind, t.clinic_id, t.user_id, t.requester_name, t.amount, t.method, t.sender_number,
            t.receipt_url, t.status, t.created_at, t.reviewed_at,
            u.phone AS user_phone, coalesce(c.name_ar, c.name) AS clinic_name
     FROM wallet_topup_requests t
     JOIN users u ON u.id = t.user_id
     LEFT JOIN clinics c ON c.id = t.clinic_id
     ${where}
     ORDER BY t.created_at DESC
     LIMIT 200`,
    params,
  );
  return result.rows.map((row) => ({
    ...mapTopUp(row),
    userPhone: row.user_phone ?? undefined,
    clinicName: row.clinic_name ?? undefined,
  }));
}

export async function approveTopUp(opsUserId: string, id: string) {
  const result = await db.query<TopUpRow>(
    `SELECT id, kind, clinic_id, user_id, requester_name, amount, method, sender_number, receipt_url,
            status, created_at, reviewed_at
     FROM wallet_topup_requests WHERE id = $1`,
    [id],
  );
  const row = result.rows[0];
  if (!row) throw httpError(404, 'NOT_FOUND', 'طلب الشحن مش موجود');
  if (row.status !== 'pending') throw httpError(409, 'ALREADY_REVIEWED', 'الطلب اتحسم قبل كده');

  const ownerKind = row.kind === 'clinic' ? 'clinic' : 'user';
  const ownerId = row.kind === 'clinic' ? String(row.clinic_id) : row.user_id;
  if (ownerKind === 'clinic' && !row.clinic_id) {
    throw httpError(400, 'INVALID_REQUEST', 'طلب شحن العيادة من غير عيادة');
  }
  await ensureAccount(ownerKind, ownerId);

  await db.query(
    `UPDATE wallet_topup_requests
     SET status = 'approved', reviewed_by = $2, reviewed_at = now(), updated_at = now()
     WHERE id = $1`,
    [id, opsUserId],
  );
  await db.query(
    `UPDATE wallet_accounts
     SET balance = balance + $3, updated_at = now()
     WHERE owner_kind = $1 AND owner_id = $2`,
    [ownerKind, ownerId, Number(row.amount)],
  );
  return getTopUpById(id);
}

export async function rejectTopUp(opsUserId: string, id: string) {
  const result = await db.query<{ status: string }>(
    `SELECT status FROM wallet_topup_requests WHERE id = $1`,
    [id],
  );
  const row = result.rows[0];
  if (!row) throw httpError(404, 'NOT_FOUND', 'طلب الشحن مش موجود');
  if (row.status !== 'pending') throw httpError(409, 'ALREADY_REVIEWED', 'الطلب اتحسم قبل كده');
  await db.query(
    `UPDATE wallet_topup_requests
     SET status = 'rejected', reviewed_by = $2, reviewed_at = now(), updated_at = now()
     WHERE id = $1`,
    [id, opsUserId],
  );
  return getTopUpById(id);
}