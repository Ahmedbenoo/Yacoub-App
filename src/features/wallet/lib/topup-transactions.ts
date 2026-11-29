import type { QueryClient } from '@tanstack/react-query';

import type { WalletTopUpMethod, WalletTransaction } from '@/shared/api/mock/wallets.mock';

export type TopUpApiRow = {
  id: string;
  amount: number;
  method: WalletTopUpMethod;
  senderNumber: string;
  status: string;
  createdAt: string;
};

export function parseTopUpApiRow(raw: unknown): TopUpApiRow | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  if (typeof row.id !== 'string') return null;
  return {
    id: row.id,
    amount: Number(row.amount),
    method: (row.method === 'wallet' ? 'wallet' : 'instapay') as WalletTopUpMethod,
    senderNumber: String(row.senderNumber ?? row.sender_number ?? ''),
    status: String(row.status ?? 'pending'),
    createdAt: String(row.createdAt ?? row.created_at ?? new Date().toISOString()),
  };
}

export function topUpApiToTransaction(row: TopUpApiRow): WalletTransaction {
  const pending = row.status === 'pending';
  const approved = row.status === 'approved' || row.status === 'credited';
  const methodLabel = row.method === 'instapay' ? 'إنستاباي' : 'محفظة';
  return {
    id: row.id,
    title: pending ? 'طلب شحن' : approved ? 'شحن رصيد' : 'شحن مرفوض',
    subtitle: pending
      ? `${methodLabel} · قيد المراجعة`
      : approved
        ? `${methodLabel} · مكتمل`
        : 'مرفوض من الإدارة',
    amount: row.amount,
    direction: 'in',
    status: pending ? 'pending' : approved ? 'completed' : 'rejected',
    createdAt: row.createdAt,
  };
}

export function topUpsToTransactions(rows: unknown[]): WalletTransaction[] {
  return rows
    .map((row) => parseTopUpApiRow(row))
    .filter((row): row is TopUpApiRow => Boolean(row))
    .map(topUpApiToTransaction)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export function prependPatientWalletTopUpCaches(
  queryClient: QueryClient,
  userId: string,
  created: unknown,
): void {
  const row = parseTopUpApiRow(created);
  if (!row) return;
  const tx = topUpApiToTransaction(row);

  queryClient.setQueryData<WalletTransaction[]>(['wallet-transactions', 'patient', userId], (old) => {
    const prev = old ?? [];
    if (prev.some((item) => item.id === tx.id)) return prev;
    return [tx, ...prev];
  });

  queryClient.setQueryData<unknown[]>(['wallet-requests', 'patient', userId], (old) => {
    const prev = old ?? [];
    if (prev.some((item) => parseTopUpApiRow(item)?.id === row.id)) return prev;
    return [created, ...prev];
  });
}