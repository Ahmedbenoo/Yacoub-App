import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';

import { Card } from '@/shared/components/ui/Card';
import { Text } from '@/shared/components/ui/Text';
import { walletsService } from '@/features/wallet/services/wallets.service';
import type { WalletTransaction } from '@/shared/api/mock/wallets.mock';

const PREVIEW_LIMIT = 3;

function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString('ar-EG', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function amountLabel(tx: WalletTransaction): string {
  const formatted = `${tx.amount.toLocaleString('en-US')} ج.م`;
  if (tx.status === 'rejected') return formatted;
  if (tx.status === 'pending') return formatted;
  const sign = tx.direction === 'in' ? '+' : '−';
  return `${sign}${formatted}`;
}

function amountClass(tx: WalletTransaction): string {
  if (tx.status === 'rejected') return 'text-rose-600';
  if (tx.status === 'pending') return 'text-amber-600';
  return tx.direction === 'in' ? 'text-emerald-600' : 'text-rose-600';
}

function TransactionRow({ tx }: { tx: WalletTransaction }) {
  return (
    <View className="gap-0.5 border-t border-slate-100 pt-3 dark:border-slate-700">
      <View className="flex-row items-start justify-between gap-3">
        <Text variant="bodySm" className="shrink text-right">
          {tx.title}
        </Text>
        <Text variant="label" className={amountClass(tx)} style={{ writingDirection: 'ltr' }}>
          {amountLabel(tx)}
        </Text>
      </View>
      <Text
        variant="caption"
        muted={tx.status !== 'rejected' && tx.status !== 'pending'}
        className={`text-right ${
          tx.status === 'rejected' ? 'text-rose-600' : tx.status === 'pending' ? 'text-amber-600' : ''
        }`}
      >
        {tx.subtitle}
      </Text>
      <Text variant="caption" muted className="text-right">
        {formatWhen(tx.createdAt)}
      </Text>
    </View>
  );
}

type WalletTransactionsCardProps =
  | { scope: 'clinic'; clinicId: string; allTransactionsHref?: string }
  | { scope: 'patient'; userId: string; allTransactionsHref?: string };

export function WalletTransactionsCard(props: WalletTransactionsCardProps) {
  const router = useRouter();
  const isClinic = props.scope === 'clinic';
  const scopeId = isClinic ? props.clinicId : props.userId;
  const href =
    props.allTransactionsHref ?? (isClinic ? '/(admin)/wallet-transactions' : undefined);

  const query = useQuery({
    queryKey: ['wallet-transactions', props.scope, scopeId],
    queryFn: () =>
      isClinic
        ? walletsService.listClinicTransactions(props.clinicId)
        : walletsService.listPatientTransactions(props.userId),
    enabled: Boolean(scopeId),
    staleTime: 0,
    refetchOnMount: 'always',
  });

  const items = query.data ?? [];
  const preview = items.slice(0, PREVIEW_LIMIT);
  const hasMore = items.length > PREVIEW_LIMIT;

  return (
    <Card className="gap-2">
      <View className="flex-row items-center justify-between gap-2">
        <Text variant="titleSm">المعاملات</Text>
        {hasMore && href ? (
          <Pressable onPress={() => router.push(href as never)} accessibilityRole="button">
            <Text variant="label" className="text-primary-600">
              كل المعاملات
            </Text>
          </Pressable>
        ) : null}
      </View>

      {query.isError ? (
        <Text variant="bodySm" className="text-right text-rose-600">
          تعذّر تحميل المعاملات — اسحب للتحديث أو جرّب تاني
        </Text>
      ) : preview.length === 0 ? (
        <Text variant="bodySm" muted className="text-right">
          مفيش معاملات مسجّلة لسه.
        </Text>
      ) : (
        preview.map((tx) => <TransactionRow key={tx.id} tx={tx} />)
      )}

      {hasMore && href ? (
        <Pressable
          onPress={() => router.push(href as never)}
          className="border-t border-slate-100 pt-3 dark:border-slate-700"
          accessibilityRole="button"
        >
          <Text variant="bodySm" className="text-center text-primary-600">
            عرض {items.length} معاملة
          </Text>
        </Pressable>
      ) : null}
    </Card>
  );
}

export function WalletTransactionsList({ items }: { items: WalletTransaction[] }) {
  if (items.length === 0) {
    return (
      <Text variant="bodySm" muted className="py-6 text-center">
        مفيش معاملات لعرضها.
      </Text>
    );
  }
  return (
    <Card className="gap-0">
      {items.map((tx) => (
        <TransactionRow key={tx.id} tx={tx} />
      ))}
    </Card>
  );
}