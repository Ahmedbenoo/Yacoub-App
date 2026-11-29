import { sleep } from '@/shared/lib/utils';

/** أرقام استلام الشحن على منصة منجز طبي — إنستاباي منفصل عن محفظة الموبايل. */
export const WALLET_INSTAPAY_NUMBER = '01092313496';
export const WALLET_MOBILE_WALLET_NUMBER = '010668592701';
/** @deprecated استخدم transferNumberForMethod */
export const WALLET_TRANSFER_NUMBER = WALLET_INSTAPAY_NUMBER;
export const WALLET_TRANSFER_ACCOUNT_NAME = 'منجز طبي';

export function transferNumberForMethod(method: WalletTopUpMethod): string {
  return method === 'instapay' ? WALLET_INSTAPAY_NUMBER : WALLET_MOBILE_WALLET_NUMBER;
}

export type WalletTopUpMethod = 'instapay' | 'wallet';
export type WalletTopUpKind = 'patient' | 'clinic';

interface WalletAccount {
  key: string;
  balance: number;
}

export interface TopUpRequest {
  id: string;
  kind: WalletTopUpKind;
  clinicId?: string;
  userId: string;
  name: string;
  amount: number;
  method: WalletTopUpMethod;
  senderNumber: string;
  receiptUri?: string;
  status: 'pending' | 'credited';
  createdAt: string;
}

export type WithdrawRequestStatus = 'pending' | 'paid' | 'rejected';

export type WalletTransactionDirection = 'in' | 'out';

export interface WalletTransaction {
  id: string;
  clinicId?: string;
  title: string;
  subtitle: string;
  amount: number;
  direction: WalletTransactionDirection;
  status: 'pending' | 'completed' | 'rejected';
  createdAt: string;
}

export interface WithdrawRequest {
  id: string;
  kind: WalletTopUpKind;
  clinicId?: string;
  userId: string;
  amount: number;
  method: WalletTopUpMethod;
  destinationNumber: string;
  status: WithdrawRequestStatus;
  createdAt: string;
}

const accounts: WalletAccount[] = [];
const requests: TopUpRequest[] = [];
const withdrawals: WithdrawRequest[] = [];

function accountKeyForUser(userId: string): string {
  return `user:${userId}`;
}

function accountKeyForClinic(clinicId: string): string {
  return `clinic:${clinicId}`;
}

function accountFor(key: string): WalletAccount {
  const existing = accounts.find((item) => item.key === key);
  if (existing) return existing;
  const created = { key, balance: 0 };
  accounts.push(created);
  return created;
}

function patientTopUpToTransaction(request: TopUpRequest): WalletTransaction | null {
  if (request.kind !== 'patient') return null;
  const pending = request.status === 'pending';
  return {
    id: request.id,
    title: pending ? 'طلب شحن' : 'شحن رصيد',
    subtitle: pending
      ? `${request.method === 'instapay' ? 'إنستاباي' : 'محفظة'} · قيد المراجعة`
      : `${request.method === 'instapay' ? 'إنستاباي' : 'محفظة'} · مكتمل`,
    amount: request.amount,
    direction: 'in',
    status: pending ? 'pending' : 'completed',
    createdAt: request.createdAt,
  };
}

function patientWithdrawToTransaction(request: WithdrawRequest): WalletTransaction | null {
  if (request.kind !== 'patient') return null;
  const status =
    request.status === 'pending' ? 'pending' : request.status === 'paid' ? 'completed' : 'rejected';
  return {
    id: request.id,
    title: request.status === 'rejected' ? 'سحب مرفوض' : 'طلب سحب',
    subtitle:
      request.status === 'pending'
        ? `${request.method === 'instapay' ? 'إنستاباي' : 'محفظة'} · قيد التحويل`
        : request.status === 'paid'
          ? `إلى ${request.destinationNumber} · مكتمل`
          : 'رجّعنا الرصيد للمحفظة',
    amount: request.amount,
    direction: 'out',
    status,
    createdAt: request.createdAt,
  };
}

function topUpToTransaction(request: TopUpRequest): WalletTransaction | null {
  if (request.kind !== 'clinic' || !request.clinicId) return null;
  const pending = request.status === 'pending';
  return {
    id: request.id,
    clinicId: request.clinicId,
    title: pending ? 'طلب شحن' : 'شحن رصيد',
    subtitle: pending
      ? `${request.method === 'instapay' ? 'إنستاباي' : 'محفظة'} · قيد المراجعة`
      : `${request.method === 'instapay' ? 'إنستاباي' : 'محفظة'} · مكتمل`,
    amount: request.amount,
    direction: 'in',
    status: pending ? 'pending' : 'completed',
    createdAt: request.createdAt,
  };
}

function withdrawToTransaction(request: WithdrawRequest): WalletTransaction | null {
  if (request.kind !== 'clinic' || !request.clinicId) return null;
  const status =
    request.status === 'pending' ? 'pending' : request.status === 'paid' ? 'completed' : 'rejected';
  return {
    id: request.id,
    clinicId: request.clinicId,
    title: request.status === 'rejected' ? 'سحب مرفوض' : 'طلب سحب',
    subtitle:
      request.status === 'pending'
        ? `${request.method === 'instapay' ? 'إنستاباي' : 'محفظة'} · قيد التحويل`
        : request.status === 'paid'
          ? `إلى ${request.destinationNumber} · مكتمل`
          : 'رجّعنا الرصيد للمحفظة',
    amount: request.amount,
    direction: 'out',
    status,
    createdAt: request.createdAt,
  };
}

function accountKey(kind: WalletTopUpKind, userId: string, clinicId?: string): string {
  if (kind === 'clinic') {
    if (!clinicId?.trim()) throw { code: 'MISSING_CLINIC', message: 'اختر العيادة النشطة' };
    return accountKeyForClinic(clinicId);
  }
  return accountKeyForUser(userId);
}

export const mockWalletService = {
  async getBalance(userId: string): Promise<number> {
    await sleep(200);
    return accountFor(accountKeyForUser(userId)).balance;
  },

  async getClinicBalance(clinicId: string): Promise<number> {
    await sleep(200);
    return accountFor(accountKeyForClinic(clinicId)).balance;
  },

  async requestTopUp(input: {
    kind?: WalletTopUpKind;
    clinicId?: string;
    userId: string;
    name: string;
    amount: number;
    method: WalletTopUpMethod;
    senderNumber: string;
    receiptUri?: string;
  }): Promise<TopUpRequest> {
    await sleep(300);
    if (!Number.isFinite(input.amount) || input.amount <= 0) {
      throw { code: 'INVALID_AMOUNT', message: 'المبلغ لازم يكون اكبر من صفر' };
    }
    if (!input.senderNumber.trim()) {
      throw { code: 'INVALID_SENDER', message: 'اكتب الرقم اللي حولت منه' };
    }
    if (!input.receiptUri) {
      throw { code: 'MISSING_RECEIPT', message: 'ارفع صورة التحويل' };
    }
    const kind = input.kind ?? 'patient';
    if (kind === 'clinic' && !input.clinicId?.trim()) {
      throw { code: 'MISSING_CLINIC', message: 'اختر العيادة النشطة' };
    }
    const request: TopUpRequest = {
      id: `topup-${Date.now()}`,
      kind,
      clinicId: input.clinicId,
      userId: input.userId,
      name: input.name,
      amount: input.amount,
      method: input.method,
      senderNumber: input.senderNumber.trim(),
      receiptUri: input.receiptUri,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    requests.unshift(request);
    return request;
  },

  async listPatientTopUpRequests(userId: string): Promise<TopUpRequest[]> {
    await sleep(200);
    return requests.filter((item) => item.kind === 'patient' && item.userId === userId);
  },

  async listClinicTopUpRequests(clinicId: string): Promise<TopUpRequest[]> {
    await sleep(200);
    return requests.filter(
      (item) => item.kind === 'clinic' && item.clinicId === clinicId && item.status === 'pending',
    );
  },

  /** @deprecated استخدم listPatientTopUpRequests */
  async listRequests(userId = ''): Promise<TopUpRequest[]> {
    return this.listPatientTopUpRequests(userId);
  },

  async credit(id: string): Promise<TopUpRequest> {
    await sleep(300);
    const request = requests.find((item) => item.id === id);
    if (!request || request.status !== 'pending') {
      throw { code: 'NOT_FOUND', message: 'طلب الشحن مش موجود' };
    }
    request.status = 'credited';
    if (request.kind === 'clinic' && request.clinicId) {
      accountFor(accountKeyForClinic(request.clinicId)).balance += request.amount;
    } else {
      accountFor(accountKeyForUser(request.userId)).balance += request.amount;
    }
    return request;
  },

  async requestWithdraw(input: {
    kind: WalletTopUpKind;
    clinicId?: string;
    userId: string;
    amount: number;
    method: WalletTopUpMethod;
    destinationNumber: string;
  }): Promise<WithdrawRequest> {
    await sleep(300);
    if (!Number.isFinite(input.amount) || input.amount <= 0) {
      throw { code: 'INVALID_AMOUNT', message: 'المبلغ لازم يكون اكبر من صفر' };
    }
    if (input.amount < 50) {
      throw { code: 'MIN_AMOUNT', message: 'أقل مبلغ للسحب 50 ج.م' };
    }
    const destination = input.destinationNumber.trim();
    if (!destination) {
      throw { code: 'INVALID_DESTINATION', message: 'اكتب الرقم اللي هتستلم عليه' };
    }
    const key = accountKey(input.kind, input.userId, input.clinicId);
    const account = accountFor(key);
    if (account.balance < input.amount) {
      throw { code: 'INSUFFICIENT_BALANCE', message: 'الرصيد مش كفاية' };
    }
    account.balance -= input.amount;
    const request: WithdrawRequest = {
      id: `withdraw-${Date.now()}`,
      kind: input.kind,
      clinicId: input.clinicId,
      userId: input.userId,
      amount: input.amount,
      method: input.method,
      destinationNumber: destination,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    withdrawals.unshift(request);
    return request;
  },

  async listWithdrawals(input: {
    kind: WalletTopUpKind;
    clinicId?: string;
    userId?: string;
  }): Promise<WithdrawRequest[]> {
    await sleep(200);
    return withdrawals.filter((item) => {
      if (item.kind !== input.kind) return false;
      if (input.kind === 'clinic' && input.clinicId && item.clinicId !== input.clinicId) return false;
      if (input.kind === 'patient' && input.userId && item.userId !== input.userId) return false;
      return true;
    });
  },

  async markWithdrawPaid(id: string): Promise<WithdrawRequest> {
    await sleep(200);
    const request = withdrawals.find((item) => item.id === id);
    if (!request || request.status !== 'pending') {
      throw { code: 'NOT_FOUND', message: 'طلب السحب مش موجود' };
    }
    request.status = 'paid';
    return request;
  },

  async rejectWithdraw(id: string): Promise<WithdrawRequest> {
    await sleep(200);
    const request = withdrawals.find((item) => item.id === id);
    if (!request || request.status !== 'pending') {
      throw { code: 'NOT_FOUND', message: 'طلب السحب مش موجود' };
    }
    request.status = 'rejected';
    const key =
      request.kind === 'clinic' && request.clinicId
        ? accountKeyForClinic(request.clinicId)
        : accountKeyForUser(request.userId);
    accountFor(key).balance += request.amount;
    return request;
  },

  async listClinicTransactions(clinicId: string): Promise<WalletTransaction[]> {
    await sleep(200);
    const items: WalletTransaction[] = [];
    for (const request of requests) {
      const tx = topUpToTransaction(request);
      if (tx) items.push(tx);
    }
    for (const request of withdrawals) {
      const tx = withdrawToTransaction(request);
      if (tx) items.push(tx);
    }
    return items
      .filter((item) => item.clinicId === clinicId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },

  async listPatientTransactions(userId: string): Promise<WalletTransaction[]> {
    await sleep(200);
    const items: WalletTransaction[] = [];
    for (const request of requests) {
      if (request.userId !== userId) continue;
      const tx = patientTopUpToTransaction(request);
      if (tx) items.push(tx);
    }
    for (const request of withdrawals) {
      if (request.userId !== userId) continue;
      const tx = patientWithdrawToTransaction(request);
      if (tx) items.push(tx);
    }
    return items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },
};