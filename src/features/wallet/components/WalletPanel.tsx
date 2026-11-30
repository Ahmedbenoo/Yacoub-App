import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Toast from 'react-native-toast-message';

import { Button } from '@/shared/components/ui/Button';
import { Card } from '@/shared/components/ui/Card';
import { SegmentedControl } from '@/shared/components/ui/SegmentedControl';
import { Icon, type AppIconName } from '@/shared/components/ui/Icon';
import { Input } from '@/shared/components/ui/Input';
import { Text } from '@/shared/components/ui/Text';
import { WalletPendingTopUpsCard } from '@/features/wallet/components/WalletPendingTopUpsCard';
import { WalletTransactionsCard } from '@/features/wallet/components/WalletTransactionsCard';
import { prependPatientWalletTopUpCaches } from '@/features/wallet/lib/topup-transactions';
import { walletsService } from '@/features/wallet/services/wallets.service';
import {
  WALLET_TRANSFER_ACCOUNT_NAME,
  transferNumberForMethod,
  type WalletTopUpMethod,
  type WithdrawRequest,
  type WithdrawRequestStatus,
} from '@/shared/api/mock/wallets.mock';
import { copyToClipboard } from '@/shared/lib/copy-to-clipboard';
import { compressMedicalImage, pickMedicalImage } from '@/shared/lib/pick-medical-image';
import { useResolvedColorScheme } from '@/shared/hooks/useTheme';
import { themeBg } from '@/shared/lib/utils';
import { queryKeys } from '@/shared/api/query-keys';
import { useAuthStore } from '@/shared/stores';

interface WalletPanelProps {
  mode: 'self' | 'admin';
}

type WalletActionTab = 'topup' | 'withdraw';

const WALLET_TABS: { value: WalletActionTab; label: string }[] = [
  { value: 'topup', label: 'شحن' },
  { value: 'withdraw', label: 'سحب' },
];

function WalletActionTabs({
  value,
  onChange,
}: {
  value: WalletActionTab;
  onChange: (tab: WalletActionTab) => void;
}) {
  return <SegmentedControl options={WALLET_TABS} value={value} onChange={onChange} />;
}

const METHODS: { id: WalletTopUpMethod; label: string; icon: AppIconName }[] = [
  { id: 'instapay', label: 'إنستاباي', icon: 'instapay' },
  { id: 'wallet', label: 'محفظة', icon: 'wallet' },
];

function methodLabel(method: WalletTopUpMethod) {
  return METHODS.find((item) => item.id === method)?.label ?? method;
}

function TransferNumberRow({ method }: { method: WalletTopUpMethod }) {
  const transferNumber = transferNumberForMethod(method);
  const copyNumber = async () => {
    const ok = await copyToClipboard(transferNumber);
    Toast.show({
      type: ok ? 'success' : 'error',
      text1: ok ? 'اتنسخ الرقم' : 'مقدرناش ننسخ الرقم',
    });
  };

  return (
    <View>
      <Text variant="caption" muted className="text-right">
        {method === 'instapay' ? 'رقم إنستاباي' : 'رقم المحفظة'}
      </Text>
      <View className="mt-1 flex-row items-center justify-between gap-3">
        <Text variant="titleMd" className="shrink text-right" style={{ writingDirection: 'ltr' }}>
          {`\u2066${transferNumber}\u2069`}
        </Text>
        <Pressable
          onPress={() => void copyNumber()}
          accessibilityRole="button"
          accessibilityLabel="نسخ رقم التحويل"
          hitSlop={8}
          className="items-center justify-center p-1"
        >
          <Icon name="copy" size={22} color="#0D9488" />
        </Pressable>
      </View>
    </View>
  );
}

const WITHDRAW_STATUS: Record<WithdrawRequestStatus, string> = {
  pending: 'قيد التحويل',
  paid: 'اتحوّل',
  rejected: 'مرفوض — الرصيد رجع',
};

function WithdrawFormCard({
  title,
  subtitle,
  availableBalance,
  amount,
  setAmount,
  method,
  setMethod,
  destinationNumber,
  setDestinationNumber,
  onSubmit,
  submitting,
  submitLabel,
}: {
  title: string;
  subtitle: string;
  availableBalance: number;
  amount: string;
  setAmount: (v: string) => void;
  method: WalletTopUpMethod;
  setMethod: (v: WalletTopUpMethod) => void;
  destinationNumber: string;
  setDestinationNumber: (v: string) => void;
  onSubmit: () => void;
  submitting: boolean;
  submitLabel: string;
}) {
  const isDark = useResolvedColorScheme() === 'dark';
  const numeric = Number(amount);
  const insufficient = Number.isFinite(numeric) && numeric > availableBalance;

  return (
    <Card className="gap-3">
      <Text variant="titleSm">{title}</Text>
      <Text variant="bodySm" muted className="text-right leading-5">
        {subtitle}
      </Text>
      <Text variant="caption" muted className="text-right">
        المتاح للسحب: {availableBalance.toLocaleString('en-US')} ج.م (أقل طلب 50 ج.م)
      </Text>

      <Text variant="label" className="text-right">
        استلم على
      </Text>
      <View className="flex-row gap-2">
        {METHODS.map((option) => {
          const active = method === option.id;
          return (
            <Pressable
              key={option.id}
              onPress={() => setMethod(option.id)}
              className={`flex-1 flex-row items-center justify-center gap-2 rounded-xl py-3 ${
                active ? 'bg-primary-600' : themeBg(isDark, 'bg-slate-100', 'bg-slate-800')
              }`}
            >
              <Icon name={option.icon} size={18} color={active ? '#FFFFFF' : '#0D9488'} />
              <Text variant="label" className={active ? 'text-center text-white' : 'text-center'}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Input label="مبلغ السحب" keyboardType="number-pad" value={amount} onChangeText={setAmount} />
      <Input
        label="رقم المستلم (إنستاباي / محفظة)"
        keyboardType="phone-pad"
        value={destinationNumber}
        onChangeText={setDestinationNumber}
        placeholder="01xxxxxxxxx"
        style={{ writingDirection: 'ltr' }}
      />
      {insufficient ? (
        <Text variant="caption" className="text-right text-red-600">
          المبلغ أكبر من الرصيد الحالي
        </Text>
      ) : null}

      <Button
        title={submitLabel}
        onPress={onSubmit}
        loading={submitting}
        disabled={!amount || !destinationNumber || insufficient}
        fullWidth
      />
    </Card>
  );
}

function WithdrawHistoryCard({
  title,
  items,
}: {
  title: string;
  items: WithdrawRequest[];
}) {
  if (items.length === 0) return null;
  return (
    <Card className="gap-2">
      <Text variant="titleSm">{title}</Text>
      {items.map((item) => (
        <View key={item.id} className="gap-1 border-t border-slate-100 pt-3 dark:border-slate-700">
          <Text variant="bodySm">
            {item.amount.toLocaleString('en-US')} ج.م — {methodLabel(item.method)}
          </Text>
          <Text variant="caption" muted style={{ writingDirection: 'ltr' }} className="text-right">
            إلى {item.destinationNumber} · {WITHDRAW_STATUS[item.status]}
          </Text>
        </View>
      ))}
    </Card>
  );
}

function BalanceHero({ title, balance, loading }: { title: string; balance: number; loading?: boolean }) {
  const display = loading ? '—' : balance.toLocaleString('en-US');
  return (
    <View className="overflow-hidden rounded-3xl bg-primary-600 px-5 py-5">
      <View className="absolute -bottom-12 -left-10 h-36 w-36 rounded-full bg-white/10" />
      <View className="absolute -right-8 -top-10 h-28 w-28 rounded-full bg-white/10" />
      <View className="flex-row items-start justify-between">
        <View className="h-12 w-12 items-center justify-center rounded-2xl bg-white/20">
          <Icon name="wallet" size={24} color="#FFFFFF" />
        </View>
        <View className="items-end gap-1">
          <Text variant="label" className="text-white/80">
            {title}
          </Text>
          <Text variant="display" className="text-white">
            {display} ج.م
          </Text>
        </View>
      </View>
    </View>
  );
}

function TopUpFormCard({
  title,
  subtitle,
  amount,
  setAmount,
  method,
  setMethod,
  senderNumber,
  setSenderNumber,
  receiptUri,
  onPickReceipt,
  onSubmit,
  submitting,
  picking,
  submitLabel,
}: {
  title: string;
  subtitle: string;
  amount: string;
  setAmount: (v: string) => void;
  method: WalletTopUpMethod;
  setMethod: (v: WalletTopUpMethod) => void;
  senderNumber: string;
  setSenderNumber: (v: string) => void;
  receiptUri: string | null;
  onPickReceipt: (source: 'camera' | 'library') => void;
  onSubmit: () => void;
  submitting: boolean;
  picking: boolean;
  submitLabel: string;
}) {
  const isDark = useResolvedColorScheme() === 'dark';

  return (
    <Card className="gap-3">
      <Text variant="titleSm">{title}</Text>
      <Text variant="bodySm" muted className="text-right leading-5">
        {subtitle}
      </Text>

      <Text variant="label" className="text-right">
        طريقة الشحن
      </Text>
      <View className="flex-row gap-2">
        {METHODS.map((option) => {
          const active = method === option.id;
          return (
            <Pressable
              key={option.id}
              onPress={() => setMethod(option.id)}
              className={`flex-1 flex-row items-center justify-center gap-2 rounded-xl py-3 ${
                active ? 'bg-primary-600' : themeBg(isDark, 'bg-slate-100', 'bg-slate-800')
              }`}
            >
              <Icon name={option.icon} size={18} color={active ? '#FFFFFF' : '#0D9488'} />
              <Text variant="label" className={active ? 'text-center text-white' : 'text-center'}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View className={`rounded-xl px-4 py-3 gap-3 ${themeBg(isDark, 'bg-slate-50', 'bg-slate-800')}`}>
        <View>
          <Text variant="caption" muted className="text-right">
            اسم المستفيد
          </Text>
          <Text variant="titleSm" className="text-right">
            {WALLET_TRANSFER_ACCOUNT_NAME}
          </Text>
        </View>
        <TransferNumberRow method={method} />
        <Input
          label="المبلغ اللي هتحوّله"
          keyboardType="number-pad"
          value={amount}
          onChangeText={setAmount}
        />
      </View>
      <Input
        label="الرقم اللي حولت منه"
        keyboardType="phone-pad"
        value={senderNumber}
        onChangeText={setSenderNumber}
        placeholder="01xxxxxxxxx"
        style={{ writingDirection: 'ltr' }}
      />

      {receiptUri ? (
        <Image source={{ uri: receiptUri }} className="h-40 w-full rounded-2xl bg-slate-100" resizeMode="cover" />
      ) : (
        <Text variant="caption" muted className="text-right">
          ارفع صورة التحويل
        </Text>
      )}
      <View className="flex-row gap-2">
        <View className="flex-1">
          <Button title="كاميرا" variant="outline" onPress={() => onPickReceipt('camera')} />
        </View>
        <View className="flex-1">
          <Button title="المعرض" variant="outline" onPress={() => onPickReceipt('library')} />
        </View>
      </View>

      <Button
        title={submitLabel}
        onPress={onSubmit}
        loading={submitting || picking}
        disabled={!amount || !senderNumber || !receiptUri}
        fullWidth
      />
    </Card>
  );
}

export function WalletPanel({ mode }: WalletPanelProps) {
  const user = useAuthStore((s) => s.user);
  const clinicId = useAuthStore((s) => s.activeClinicId) ?? user?.clinicId ?? '';
  const queryClient = useQueryClient();
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<WalletTopUpMethod>('instapay');
  const [senderNumber, setSenderNumber] = useState('');
  const [receiptUri, setReceiptUri] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [walletTab, setWalletTab] = useState<WalletActionTab>('topup');
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawMethod, setWithdrawMethod] = useState<WalletTopUpMethod>('instapay');
  const [withdrawDestination, setWithdrawDestination] = useState('');
  const userId = user?.id ?? '';
  const displayName = `${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim() || 'العيادة';

  const balanceQuery = useQuery({
    queryKey: ['wallet', 'user', userId],
    queryFn: () => walletsService.getBalance(userId),
    enabled: mode === 'self' && Boolean(userId),
    staleTime: 0,
    refetchOnMount: 'always',
  });

  const clinicBalanceQuery = useQuery({
    queryKey: ['wallet', 'clinic', clinicId],
    queryFn: () => walletsService.getClinicBalance(clinicId),
    enabled: mode === 'admin' && Boolean(clinicId),
    staleTime: 0,
    refetchOnMount: 'always',
  });

  const clinicPendingQuery = useQuery({
    queryKey: ['wallet-requests', 'clinic', clinicId],
    queryFn: () => walletsService.listClinicTopUpRequests(clinicId),
    enabled: mode === 'admin' && Boolean(clinicId),
  });

  const patientTopUpsQuery = useQuery({
    queryKey: ['wallet-requests', 'patient', userId],
    queryFn: () => walletsService.listPatientTopUpRequests(userId),
    enabled: mode === 'self' && Boolean(userId),
    staleTime: 0,
    refetchOnMount: 'always',
  });

  const withdrawKind = mode === 'admin' ? ('clinic' as const) : ('patient' as const);

  const withdrawalsQuery = useQuery({
    queryKey: ['wallet-withdrawals', withdrawKind, clinicId, userId],
    queryFn: () =>
      walletsService.listWithdrawals({
        kind: withdrawKind,
        clinicId: mode === 'admin' ? clinicId : undefined,
        userId: mode === 'self' ? userId : undefined,
      }),
    enabled: mode === 'admin' ? Boolean(clinicId) : Boolean(userId),
  });

  const resetForm = () => {
    setAmount('');
    setSenderNumber('');
    setReceiptUri(null);
  };

  const resetWithdrawForm = () => {
    setWithdrawAmount('');
    setWithdrawDestination('');
  };

  const pickReceipt = async (source: 'camera' | 'library') => {
    setPicking(true);
    try {
      const uri = await pickMedicalImage(source);
      if (!uri) return;
      setReceiptUri(await compressMedicalImage(uri));
    } catch {
      Toast.show({ type: 'error', text1: 'مقدرناش نرفع الصورة' });
    } finally {
      setPicking(false);
    }
  };

  const requestTopUp = useMutation({
    mutationFn: () =>
      walletsService.requestTopUp({
        kind: mode === 'admin' ? 'clinic' : 'patient',
        clinicId: mode === 'admin' ? clinicId : undefined,
        userId,
        name: mode === 'admin' ? displayName : displayName,
        amount: Number(amount),
        method,
        senderNumber,
        receiptUri: receiptUri ?? undefined,
      }),
    onSuccess: (created) => {
      resetForm();
      const text =
        mode === 'admin'
          ? 'طلب شحن العيادة اتبعت — هنراجعه ونضيف الرصيد'
          : 'طلب الشحن اتبعت';
      Toast.show({ type: 'success', text1: text });
      queryClient.invalidateQueries({ queryKey: ['wallet', 'user', userId] });
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
      if (mode === 'admin') {
        queryClient.invalidateQueries({ queryKey: ['wallet-requests', 'clinic', clinicId] });
        queryClient.invalidateQueries({ queryKey: ['wallet-transactions', 'clinic', clinicId] });
      } else if (userId) {
        prependPatientWalletTopUpCaches(queryClient, userId, created);
        void queryClient.invalidateQueries({ queryKey: ['wallet-requests', 'patient', userId] });
        void queryClient.invalidateQueries({ queryKey: ['wallet-transactions', 'patient', userId] });
      }
    },
    onError: (error: { message?: string }) => {
      Toast.show({ type: 'error', text1: error?.message ?? 'المبلغ مش صحيح' });
    },
  });

  const requestWithdraw = useMutation({
    mutationFn: () =>
      walletsService.requestWithdraw({
        kind: withdrawKind,
        clinicId: mode === 'admin' ? clinicId : undefined,
        userId,
        amount: Number(withdrawAmount),
        method: withdrawMethod,
        destinationNumber: withdrawDestination,
      }),
    onSuccess: () => {
      resetWithdrawForm();
      queryClient.invalidateQueries({ queryKey: ['wallet'] });
      queryClient.invalidateQueries({ queryKey: ['wallet-withdrawals'] });
      if (mode === 'admin' && clinicId) {
        queryClient.invalidateQueries({ queryKey: ['wallet-transactions', 'clinic', clinicId] });
      } else if (userId) {
        queryClient.invalidateQueries({ queryKey: ['wallet-transactions', 'patient', userId] });
      }
      Toast.show({
        type: 'success',
        text1:
          mode === 'admin'
            ? 'طلب السحب اتبعت — هيتحوّل على الرقم خلال يوم عمل'
            : 'طلب السحب اتسجل — هيتحوّل على رقمك قريب',
      });
    },
    onError: (error: { message?: string }) => {
      Toast.show({ type: 'error', text1: error?.message ?? 'مقدرناش نسجّل السحب' });
    },
  });

  if (mode === 'admin') {
    const pendingClinic = (clinicPendingQuery.data ?? []).filter(
      (request) => (request as { status?: string }).status === 'pending',
    );
    const clinicBalance = clinicBalanceQuery.data ?? 0;
    const withdrawItems = withdrawalsQuery.data ?? [];

    return (
      <View className="gap-4">
        <BalanceHero
          title="رصيد العيادة الحالي"
          balance={clinicBalance}
          loading={clinicBalanceQuery.isLoading}
        />

        <WalletActionTabs value={walletTab} onChange={setWalletTab} />

        {!clinicId ? (
          <Card className="gap-2">
            <Text variant="bodySm" muted>
              اختار الفرع النشط من الإعدادات عشان تشحن أو تسحب من رصيد العيادة.
            </Text>
          </Card>
        ) : null}

        {walletTab === 'withdraw' && clinicId ? (
          <>
            <WithdrawFormCard
              title="سحب رصيد العيادة"
              subtitle="اسحب رصيد العيادة إلى حساب معتمد (إنستاباي أو محفظة موبايل). نراجع الطلب ونحوّل المبلغ خلال يوم عمل؛ الرصيد يُحجز مع الطلب لحين إتمام التحويل أو إلغائه."
              availableBalance={clinicBalance}
              amount={withdrawAmount}
              setAmount={setWithdrawAmount}
              method={withdrawMethod}
              setMethod={setWithdrawMethod}
              destinationNumber={withdrawDestination}
              setDestinationNumber={setWithdrawDestination}
              onSubmit={() => requestWithdraw.mutate()}
              submitting={requestWithdraw.isPending}
              submitLabel="اطلب سحب"
            />
            <WithdrawHistoryCard title="سجل طلبات السحب" items={withdrawItems} />
          </>
        ) : null}

        {walletTab === 'topup' && clinicId ? (
          <>
            <TopUpFormCard
              title="شحن رصيد العيادة"
              subtitle="حوّل المبلغ على حساب منجز طبي، ثم سجّل تفاصيل التحويل وأرفق الإيصال. يُضاف الرصيد لعيادتك بعد تأكيد الإدارة."
              amount={amount}
              setAmount={setAmount}
              method={method}
              setMethod={setMethod}
              senderNumber={senderNumber}
              setSenderNumber={setSenderNumber}
              receiptUri={receiptUri}
              onPickReceipt={(source) => void pickReceipt(source)}
              onSubmit={() => requestTopUp.mutate()}
              submitting={requestTopUp.isPending}
              picking={picking}
              submitLabel="اطلب شحن للعيادة"
            />
            <WalletPendingTopUpsCard
              items={pendingClinic.map((request) => ({
                id: request.id,
                amount: request.amount,
                method: request.method,
                senderNumber: request.senderNumber,
                createdAt: request.createdAt,
              }))}
            />
          </>
        ) : null}

        {clinicId ? <WalletTransactionsCard scope="clinic" clinicId={clinicId} /> : null}
      </View>
    );
  }

  const balance = balanceQuery.data ?? 0;
  const withdrawItems = withdrawalsQuery.data ?? [];
  const pendingPatient = (patientTopUpsQuery.data ?? []).filter((request) => {
    const status = (request as { status?: string }).status;
    return status === 'pending' || status === undefined;
  });

  return (
    <View className="gap-4">
      <BalanceHero title="رصيدك الحالي" balance={balance} loading={balanceQuery.isLoading} />

      <WalletActionTabs value={walletTab} onChange={setWalletTab} />

      {walletTab === 'withdraw' ? (
        <>
          <WithdrawFormCard
            title="سحب من المحفظة"
            subtitle="اطلب سحب رصيدك إلى رقمك المسجّل (إنستاباي أو محفظة). الحد الأدنى 50 ج.م، والمعالجة خلال يوم عمل."
            availableBalance={balance}
            amount={withdrawAmount}
            setAmount={setWithdrawAmount}
            method={withdrawMethod}
            setMethod={setWithdrawMethod}
            destinationNumber={withdrawDestination}
            setDestinationNumber={setWithdrawDestination}
            onSubmit={() => requestWithdraw.mutate()}
            submitting={requestWithdraw.isPending}
            submitLabel="اطلب سحب"
          />
          <WithdrawHistoryCard title="طلبات السحب" items={withdrawItems} />
        </>
      ) : (
        <>
          <TopUpFormCard
            title="شحن المحفظة"
            subtitle="حوّل على حساب منجز طبي، ثم أدخل المبلغ وارفع صورة الإيصال. يُضاف الرصيد لمحفظتك بعد المراجعة."
            amount={amount}
            setAmount={setAmount}
            method={method}
            setMethod={setMethod}
            senderNumber={senderNumber}
            setSenderNumber={setSenderNumber}
            receiptUri={receiptUri}
            onPickReceipt={(source) => void pickReceipt(source)}
            onSubmit={() => requestTopUp.mutate()}
            submitting={requestTopUp.isPending}
            picking={picking}
            submitLabel="اطلب شحن"
          />
          <WalletPendingTopUpsCard
            title="طلبات شحن المحفظة"
            subtitle="معلّقة لدى الإدارة"
            pendingNote="بانتظار موافقة منجز طبي — يُضاف الرصيد لمحفظتك بعد الاعتماد"
            items={pendingPatient.map((request) => ({
              id: (request as { id: string }).id,
              amount: Number((request as { amount: number }).amount),
              method: (request as { method: WalletTopUpMethod }).method,
              senderNumber: (request as { senderNumber: string }).senderNumber,
              createdAt: (request as { createdAt?: string }).createdAt,
            }))}
          />
        </>
      )}

      {userId ? (
        <WalletTransactionsCard scope="patient" userId={userId} allTransactionsHref="/(patient)/wallet-transactions" />
      ) : null}
    </View>
  );
}