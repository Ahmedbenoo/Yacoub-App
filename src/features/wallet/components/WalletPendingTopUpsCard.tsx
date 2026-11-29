import { Image, View } from 'react-native';

import { Card } from '@/shared/components/ui/Card';
import { Icon } from '@/shared/components/ui/Icon';
import { Text } from '@/shared/components/ui/Text';
import type { WalletTopUpMethod } from '@/shared/api/mock/wallets.mock';
import { useLayoutDirection } from '@/shared/hooks/useLayoutDirection';
import { useResolvedColorScheme } from '@/shared/hooks/useTheme';
import { cn, themeBg } from '@/shared/lib/utils';

const instapayLogo = require('../../../../assets/images/instapay-logo.png');

export interface PendingTopUpItem {
  id: string;
  amount: number;
  method: WalletTopUpMethod;
  senderNumber: string;
  createdAt?: string;
}

function formatWhen(iso?: string) {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString('ar-EG', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function MethodBadge({ method }: { method: WalletTopUpMethod }) {
  const { rowStyle } = useLayoutDirection();

  if (method === 'instapay') {
    return (
      <Image
        source={instapayLogo}
        style={{ width: 118, height: 36 }}
        resizeMode="contain"
        accessibilityLabel="InstaPay"
        accessibilityIgnoresInvertColors
      />
    );
  }
  return (
    <View className="flex-row items-center gap-1.5 rounded-full bg-white/80 px-2.5 py-1 dark:bg-slate-800/80">
      <Icon name="wallet" size={16} color="#0D9488" />
      <Text variant="caption" className="font-semibold">
        محفظة
      </Text>
    </View>
  );
}

function PendingTopUpRow({ item, pendingNote }: { item: PendingTopUpItem; pendingNote: string }) {
  const isDark = useResolvedColorScheme() === 'dark';
  const { direction, rowStyle } = useLayoutDirection();
  const when = formatWhen(item.createdAt);

  return (
    <View
      className={cn(
        'gap-2.5 rounded-2xl border p-3.5',
        themeBg(isDark, 'border-amber-100 bg-amber-50/90', 'border-amber-900/50 bg-amber-950/25'),
      )}
      style={{ direction, width: '100%' }}
    >
      <View style={[rowStyle, { width: '100%', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }]}>
        <View style={{ flex: 1, alignItems: 'flex-start', gap: 8, minWidth: 0 }}>
          <View className="rounded-full bg-amber-100 px-2.5 py-1 dark:bg-amber-900/50">
            <Text variant="caption" className="font-bold text-amber-800 dark:text-amber-200">
              قيد المراجعة
            </Text>
          </View>
          <View style={[rowStyle, { alignItems: 'center', gap: 2, flexWrap: 'nowrap', flexShrink: 0 }]}>
            <Text
              variant="caption"
              muted
              numberOfLines={1}
              className="shrink-0 text-right"
              style={{ flexShrink: 0 }}
            >
              {`طريقة\u00a0الدفع\u00a0:`}
            </Text>
            <MethodBadge method={item.method} />
          </View>
          <View style={[rowStyle, { alignItems: 'center', gap: 6, flexWrap: 'nowrap' }]}>
            <Text
              variant="caption"
              muted
              numberOfLines={1}
              className="shrink-0 text-right"
              style={{ flexShrink: 0 }}
            >
              {`محول\u00a0من\u00a0:`}
            </Text>
            <Text variant="bodySm" style={{ writingDirection: 'ltr' }} className="shrink-0 text-right">
              {`\u2066${item.senderNumber}\u2069`}
            </Text>
          </View>
        </View>
        <View
          style={{
            direction: 'ltr',
            flexDirection: 'row',
            alignItems: 'baseline',
            gap: 6,
            flexShrink: 0,
            alignSelf: 'flex-start',
          }}
        >
          <Text
            variant="titleMd"
            className="text-amber-700 dark:text-amber-300"
            style={{ writingDirection: 'ltr' }}
            numberOfLines={1}
          >
            {item.amount.toLocaleString('en-US')}
          </Text>
          <Text variant="titleMd" className="text-amber-700 dark:text-amber-300" numberOfLines={1}>
            ج.م
          </Text>
        </View>
      </View>

      <View className={cn('rounded-xl px-3 py-2', themeBg(isDark, 'bg-white/70', 'bg-slate-900/40'))}>
        <Text variant="caption" className="text-center text-amber-800 dark:text-amber-200">
          {pendingNote}
        </Text>
        {when ? (
          <Text variant="caption" muted className="mt-1 text-center">
            {when}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

interface WalletPendingTopUpsCardProps {
  items: PendingTopUpItem[];
  title?: string;
  subtitle?: string;
  pendingNote?: string;
}

export function WalletPendingTopUpsCard({
  items,
  title = 'طلبات شحن العيادة',
  subtitle = 'معلّقة لدى الإدارة',
  pendingNote = 'بانتظار موافقة منجز طبي — يُضاف الرصيد للعيادة بعد الاعتماد',
}: WalletPendingTopUpsCardProps) {
  const { direction, rowStyle } = useLayoutDirection();
  if (items.length === 0) return null;

  return (
    <Card className="gap-3" style={{ direction, width: '100%' }}>
      <View style={[rowStyle, { width: '100%', justifyContent: 'space-between', alignItems: 'center', gap: 12 }]}>
        <View className="h-10 w-10 items-center justify-center rounded-2xl bg-amber-100 dark:bg-amber-900/40">
          <Icon name="clock" size={20} color="#D97706" />
        </View>
        <View style={{ flex: 1, alignItems: 'flex-start', gap: 2 }}>
          <Text variant="titleSm" className="text-right">
            {title}
          </Text>
          <Text variant="caption" muted className="text-right">
            {subtitle}
          </Text>
        </View>
        <View className="min-w-[28px] items-center justify-center rounded-full bg-amber-100 px-2.5 py-1 dark:bg-amber-900/40">
          <Text variant="caption" className="font-bold text-amber-800 dark:text-amber-200">
            {items.length}
          </Text>
        </View>
      </View>

      <View className="gap-2">
        {items.map((item) => (
          <PendingTopUpRow key={item.id} item={item} pendingNote={pendingNote} />
        ))}
      </View>
    </Card>
  );
}