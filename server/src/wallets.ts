import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { db, type AppDatabase, withTransaction } from './db.js';
import {
  isDataImageReadable,
  storeWalletReceipt,
  uploadRelativePath,
  uploadsRoot,
} from './files.js';
import { pushNotification } from './notifications.js';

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

async function ensureAccount(
  ownerKind: 'user' | 'clinic',
  ownerId: string,
  conn: AppDatabase = db,
): Promise<void> {
  await conn.query(
    `INSERT INTO wallet_accounts (id, owner_kind, owner_id, balance)
     VALUES ($1, $2, $3, 0)
     ON CONFLICT (owner_kind, owner_id) DO NOTHING`,
    [`wallet-${ownerKind}-${ownerId}`, ownerKind, ownerId],
  );
}

function topUpWalletTarget(row: Pick<TopUpRow, 'kind' | 'clinic_id' | 'user_id'>): {
  ownerKind: 'user' | 'clinic';
  ownerId: string;
} {
  const ownerKind = row.kind === 'clinic' ? 'clinic' : 'user';
  const ownerId = row.kind === 'clinic' ? String(row.clinic_id) : row.user_id;
  if (ownerKind === 'clinic' && !row.clinic_id) {
    throw httpError(400, 'INVALID_REQUEST', 'طلب شحن العيادة من غير عيادة');
  }
  return { ownerKind, ownerId };
}

async function creditTopUpBalance(conn: AppDatabase, row: TopUpRow): Promise<void> {
  const marker = await conn.query<{ balance_credited_at: string | null }>(
    `SELECT balance_credited_at FROM wallet_topup_requests WHERE id = $1 FOR UPDATE`,
    [row.id],
  );
  if (marker.rows[0]?.balance_credited_at) return;

  const { ownerKind, ownerId } = topUpWalletTarget(row);
  await ensureAccount(ownerKind, ownerId, conn);
  const credited = await conn.query<{ id: string }>(
    `UPDATE wallet_accounts
     SET balance = balance + $3, updated_at = now()
     WHERE owner_kind = $1 AND owner_id = $2
     RETURNING id`,
    [ownerKind, ownerId, Number(row.amount)],
  );
  if (!credited.rows[0]) {
    throw httpError(500, 'CREDIT_FAILED', 'تعذر إضافة الرصيد للمحفظة');
  }
  await conn.query(
    `UPDATE wallet_topup_requests
     SET balance_credited_at = now(), updated_at = now()
     WHERE id = $1 AND balance_credited_at IS NULL`,
    [row.id],
  );
}

async function approvedTopUpSum(ownerKind: 'user' | 'clinic', ownerId: string): Promise<number> {
  if (ownerKind === 'user') {
    const result = await db.query<{ total: string | number }>(
      `SELECT coalesce(sum(amount), 0) AS total
       FROM wallet_topup_requests
       WHERE kind = 'patient' AND user_id = $1 AND status = 'approved'`,
      [ownerId],
    );
    return Number(result.rows[0]?.total ?? 0);
  }
  const result = await db.query<{ total: string | number }>(
    `SELECT coalesce(sum(amount), 0) AS total
     FROM wallet_topup_requests
     WHERE kind = 'clinic' AND clinic_id = $1 AND status = 'approved'`,
    [ownerId],
  );
  return Number(result.rows[0]?.total ?? 0);
}

/** مصدر الحقيقة: رصيد المحفظة = مجموع الشحنات الموافق عليها (يصلح انحراف بعد اعتماد فاشل). */
export async function syncWalletBalanceForOwner(ownerKind: 'user' | 'clinic', ownerId: string): Promise<number> {
  await ensureAccount(ownerKind, ownerId);
  const expected = await approvedTopUpSum(ownerKind, ownerId);
  await db.query(
    `UPDATE wallet_accounts SET balance = $3, updated_at = now() WHERE owner_kind = $1 AND owner_id = $2`,
    [ownerKind, ownerId, expected],
  );
  await db.query(
    ownerKind === 'user'
      ? `UPDATE wallet_topup_requests
         SET balance_credited_at = coalesce(balance_credited_at, reviewed_at, now()), updated_at = now()
         WHERE kind = 'patient' AND user_id = $1 AND status = 'approved' AND balance_credited_at IS NULL`
      : `UPDATE wallet_topup_requests
         SET balance_credited_at = coalesce(balance_credited_at, reviewed_at, now()), updated_at = now()
         WHERE kind = 'clinic' AND clinic_id = $1 AND status = 'approved' AND balance_credited_at IS NULL`,
    [ownerId],
  );
  return expected;
}

export async function walletBalance(ownerKind: 'user' | 'clinic', ownerId: string): Promise<number> {
  return syncWalletBalanceForOwner(ownerKind, ownerId);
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
    receipt = storeWalletReceipt(input.receiptUrl.trim());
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
  const created = await getTopUpById(id);
  await notifyWalletTopUpSubmitted(created);
  return created;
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

type PublicTopUp = Awaited<ReturnType<typeof getTopUpById>>;

function walletNotificationData(topUp: PublicTopUp): Record<string, string> {
  const amount = Number(topUp.amount).toLocaleString('en-US');
  const data: Record<string, string> = {
    topUpId: topUp.id,
    amount,
    kind: topUp.kind,
    requesterName: topUp.name,
  };
  if (topUp.clinicId) data.clinicId = topUp.clinicId;
  return data;
}

async function listPlatformNotifierUserIds(): Promise<string[]> {
  const result = await db.query<{ id: string }>(
    `SELECT id FROM users
     WHERE COALESCE(is_platform_admin, false) = true
        OR platform_role IN ('super_admin', 'admin')`,
  );
  return result.rows.map((row) => row.id);
}

async function notifyWalletTopUpSubmitted(topUp: PublicTopUp): Promise<void> {
  const data = walletNotificationData(topUp);
  const amount = data.amount;
  const kindLabel = topUp.kind === 'clinic' ? 'عيادة' : 'مريض';

  await pushNotification({
    userId: topUp.userId,
    type: 'wallet',
    messageKey: 'walletTopUpSubmitted',
    title: 'طلب الشحن وصل',
    body: `طلب شحن ${amount} ج.م قيد مراجعة الإدارة`,
    data,
  });

  const admins = await listPlatformNotifierUserIds();
  for (const adminId of admins) {
    if (adminId === topUp.userId) continue;
    await pushNotification({
      userId: adminId,
      type: 'wallet',
      messageKey: 'walletTopUpPendingOps',
      title: 'طلب شحن جديد',
      body: `${topUp.name} · ${amount} ج.م · ${kindLabel}`,
      data: { ...data, kindLabel },
    });
  }
}

async function notifyWalletTopUpReviewed(topUp: PublicTopUp, outcome: 'approved' | 'rejected'): Promise<void> {
  const data = { ...walletNotificationData(topUp), status: outcome };
  const amount = data.amount;
  if (outcome === 'approved') {
    await pushNotification({
      userId: topUp.userId,
      type: 'wallet',
      messageKey: 'walletTopUpApproved',
      title: 'تم اعتماد الشحن',
      body: `اتضاف ${amount} ج.م لرصيد المحفظة`,
      data,
    });
    return;
  }
  await pushNotification({
    userId: topUp.userId,
    type: 'wallet',
    messageKey: 'walletTopUpRejected',
    title: 'طلب الشحن مرفوض',
    body: `طلب شحن ${amount} ج.م اترفض من الإدارة`,
    data,
  });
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

export async function listPatientTopUps(userId: string) {
  const result = await db.query<TopUpRow>(
    `SELECT id, kind, clinic_id, user_id, requester_name, amount, method, sender_number, receipt_url,
            status, created_at, reviewed_at
     FROM wallet_topup_requests
     WHERE user_id = $1 AND kind = 'patient'
     ORDER BY created_at DESC
     LIMIT 100`,
    [userId],
  );
  return result.rows.map(mapTopUp);
}

function topUpToWalletTransaction(item: ReturnType<typeof mapTopUp>, clinicId?: string) {
  return {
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
    status: item.status === 'pending' ? ('pending' as const) : item.status === 'approved' ? ('completed' as const) : ('rejected' as const),
    createdAt: item.createdAt,
  };
}

export async function listPatientWalletTransactions(userId: string) {
  const topups = await listPatientTopUps(userId);
  return topups.map((item) => topUpToWalletTransaction(item));
}

export async function listClinicWalletTransactions(clinicId: string, userId: string) {
  await assertClinicStaff(userId, clinicId);
  const topups = await listClinicTopUps(clinicId, userId);
  return topups.map((item) => topUpToWalletTransaction(item, clinicId));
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
  return result.rows.map((row) => {
    const mapped = mapTopUp(row);
    const stored = row.receipt_url?.trim() ?? '';
    const hasReceipt = Boolean(stored);
    const receiptAvailable = stored ? isReceiptReadable(stored) : false;
    return {
      ...mapped,
      userPhone: row.user_phone ?? undefined,
      clinicName: row.clinic_name ?? undefined,
      hasReceipt,
      receiptAvailable,
      receiptUrl: stored.startsWith('data:') ? undefined : mapped.receiptUrl,
    };
  });
}

function isReceiptReadable(stored: string): boolean {
  const value = stored.trim();
  if (!value) return false;
  if (value.startsWith('data:')) return isDataImageReadable(value);
  const relative = uploadRelativePath(value);
  if (relative) return existsSync(path.join(uploadsRoot, relative));
  return false;
}

export async function readTopUpReceiptImage(id: string): Promise<{ mime: string; body: Buffer } | null> {
  const result = await db.query<{ receipt_url: string | null }>(
    `SELECT receipt_url FROM wallet_topup_requests WHERE id = $1`,
    [id],
  );
  const stored = result.rows[0]?.receipt_url?.trim();
  if (!stored) return null;

  const dataMatch = stored.match(/^data:([^;,]+);base64,([\s\S]+)$/i);
  if (dataMatch?.[1] && dataMatch[2]) {
    const body = Buffer.from(dataMatch[2].replace(/\s/g, ''), 'base64');
    if (body.length > 0) return { mime: dataMatch[1], body };
  }

  const relative = uploadRelativePath(stored);
  if (relative) {
    const filePath = path.join(uploadsRoot, relative);
    if (!existsSync(filePath)) return null;
    const body = readFileSync(filePath);
    const ext = path.extname(filePath).toLowerCase();
    const mime =
      ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : ext === '.gif' ? 'image/gif' : 'image/jpeg';
    return { mime, body };
  }

  return null;
}

export async function approveTopUp(opsUserId: string, id: string) {
  await withTransaction(async (tx) => {
    const result = await tx.query<TopUpRow>(
      `SELECT id, kind, clinic_id, user_id, requester_name, amount, method, sender_number, receipt_url,
              status, created_at, reviewed_at
       FROM wallet_topup_requests WHERE id = $1 FOR UPDATE`,
      [id],
    );
    const row = result.rows[0];
    if (!row) throw httpError(404, 'NOT_FOUND', 'طلب الشحن مش موجود');
    if (row.status !== 'pending') throw httpError(409, 'ALREADY_REVIEWED', 'الطلب اتحسم قبل كده');

    await creditTopUpBalance(tx, row);

    await tx.query(
      `UPDATE wallet_topup_requests
       SET status = 'approved', reviewed_by = $2, reviewed_at = now(), updated_at = now()
       WHERE id = $1`,
      [id, opsUserId],
    );
  });
  const approved = await getTopUpById(id);
  const ownerKind = approved.kind === 'clinic' ? 'clinic' : 'user';
  const ownerId = approved.kind === 'clinic' ? String(approved.clinicId) : approved.userId;
  await syncWalletBalanceForOwner(ownerKind, ownerId);
  await notifyWalletTopUpReviewed(approved, 'approved');
  return approved;
}

/** طلبات «موافق عليها» من غير ما الرصيد اتضاف (إعادة تشغيل أو خطأ قديم) */
export async function repairUncreditedApprovedTopUps(): Promise<number> {
  const pendingCredit = await db.query<TopUpRow>(
    `SELECT id, kind, clinic_id, user_id, requester_name, amount, method, sender_number, receipt_url,
            status, created_at, reviewed_at
     FROM wallet_topup_requests
     WHERE status = 'approved' AND balance_credited_at IS NULL
     ORDER BY created_at ASC`,
  );
  let repaired = 0;
  for (const row of pendingCredit.rows) {
    try {
      await withTransaction(async (tx) => {
        const locked = await tx.query<TopUpRow>(
          `SELECT id, kind, clinic_id, user_id, requester_name, amount, method, sender_number, receipt_url,
                  status, created_at, reviewed_at
           FROM wallet_topup_requests
           WHERE id = $1 AND status = 'approved' AND balance_credited_at IS NULL
           FOR UPDATE`,
          [row.id],
        );
        const current = locked.rows[0];
        if (!current) return;
        await creditTopUpBalance(tx, current);
      });
      repaired += 1;
    } catch (error) {
      console.error('wallet top-up credit repair failed', row.id, error);
    }
  }
  return repaired;
}

/**
 * يصحح رصيد المحفظة = مجموع طلبات الشحن الموافق عليها فقط (طلب واحد = إضافة واحدة).
 * يعالج ازدواجية قديمة: اعتماد أضاف الرصيد ثم إصلاح الإقلاع أضافه مرة تانية.
 */
export async function reconcileWalletBalancesFromApprovals(): Promise<number> {
  let fixed = 0;

  const patientRows = await db.query<{ owner_id: string; balance: string | number; expected: string | number }>(
    `SELECT wa.owner_id,
            wa.balance,
            coalesce((
              SELECT sum(t.amount)
              FROM wallet_topup_requests t
              WHERE t.kind = 'patient' AND t.user_id = wa.owner_id AND t.status = 'approved'
            ), 0) AS expected
     FROM wallet_accounts wa
     WHERE wa.owner_kind = 'user'`,
  );
  for (const row of patientRows.rows) {
    const balance = Number(row.balance);
    const expected = Number(row.expected);
    if (Math.abs(balance - expected) < 0.01) continue;
    await db.query(
      `UPDATE wallet_accounts SET balance = $2, updated_at = now() WHERE owner_kind = 'user' AND owner_id = $1`,
      [row.owner_id, expected],
    );
    await db.query(
      `UPDATE wallet_topup_requests
       SET balance_credited_at = coalesce(balance_credited_at, reviewed_at, now()), updated_at = now()
       WHERE kind = 'patient' AND user_id = $1 AND status = 'approved' AND balance_credited_at IS NULL`,
      [row.owner_id],
    );
    fixed += 1;
  }

  const clinicRows = await db.query<{ owner_id: string; balance: string | number; expected: string | number }>(
    `SELECT wa.owner_id,
            wa.balance,
            coalesce((
              SELECT sum(t.amount)
              FROM wallet_topup_requests t
              WHERE t.kind = 'clinic' AND t.clinic_id = wa.owner_id AND t.status = 'approved'
            ), 0) AS expected
     FROM wallet_accounts wa
     WHERE wa.owner_kind = 'clinic'`,
  );
  for (const row of clinicRows.rows) {
    const balance = Number(row.balance);
    const expected = Number(row.expected);
    if (Math.abs(balance - expected) < 0.01) continue;
    await db.query(
      `UPDATE wallet_accounts SET balance = $2, updated_at = now() WHERE owner_kind = 'clinic' AND owner_id = $1`,
      [row.owner_id, expected],
    );
    await db.query(
      `UPDATE wallet_topup_requests
       SET balance_credited_at = coalesce(balance_credited_at, reviewed_at, now()), updated_at = now()
       WHERE kind = 'clinic' AND clinic_id = $1 AND status = 'approved' AND balance_credited_at IS NULL`,
      [row.owner_id],
    );
    fixed += 1;
  }

  return fixed;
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
  const rejected = await getTopUpById(id);
  await notifyWalletTopUpReviewed(rejected, 'rejected');
  return rejected;
}