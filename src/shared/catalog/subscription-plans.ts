export type SubscriptionPlanId = 'clinic' | 'center' | 'network';

export interface SubscriptionPlan {
  id: SubscriptionPlanId;
  monthly: number;
  name: { ar: string; en: string };
  detail: { ar: string; en: string };
  features: { ar: string[]; en: string[] };
}

export const CENTER_BRANCH_THRESHOLD = 2;

export function isTreatedAsCenter(clinicCount: number): boolean {
  return clinicCount > CENTER_BRANCH_THRESHOLD;
}

export const SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    id: 'clinic',
    monthly: 1000,
    name: { ar: 'عيادة', en: 'Clinic' },
    detail: {
      ar: 'لحد فرعين. أكتر من كده بتتعامل معاملة المركز',
      en: 'Up to two branches. More than that is treated as a center',
    },
    features: {
      ar: ['حتى فرعين', 'حتى 3 دكاترة', 'سكرتارية بلا حد'],
      en: ['Up to two branches', 'Up to 3 doctors', 'Unlimited secretaries'],
    },
  },
  {
    id: 'center',
    monthly: 1800,
    name: { ar: 'مركز', en: 'Center' },
    detail: {
      ar: 'لما العيادة يبقى ليها أكتر من فرعين. الفرع الجديد يفضل معلّق لحد الاعتماد',
      en: 'When a clinic has more than two branches. A new branch stays pending until approval',
    },
    features: {
      ar: ['أكتر من فرعين', 'تقارير مجمّعة للفروع', 'موظفين الحسابات'],
      en: ['More than two branches', 'Combined branch reports', 'Accounts staff'],
    },
  },
  {
    id: 'network',
    monthly: 2900,
    name: { ar: 'أكتر من فرعين', en: 'More than two branches' },
    detail: {
      ar: 'تقارير كل الفروع، وموظفين الحسابات',
      en: 'Reports for every branch, plus accounts staff',
    },
    features: {
      ar: ['كل الفروع', 'تقارير مجمّعة للفروع', 'موظفين الحسابات'],
      en: ['All branches', 'Combined branch reports', 'Accounts staff'],
    },
  },
];

export const SUBSCRIPTION_NOTE = {
  ar: 'من غير رسوم تأسيس. السنوي بسعر 10 شهور.',
  en: 'No setup fee. Annual price is 10 months.',
};

export function annualPrice(monthly: number): number {
  return monthly * 10;
}

export function formatEgp(amount: number): string {
  return `${amount.toLocaleString('en-US')} ج.م`;
}

export function planForClinicCount(count: number, _hasCenter = false): SubscriptionPlanId {
  if (isTreatedAsCenter(count)) return 'center';
  return 'clinic';
}

export function planById(id: SubscriptionPlanId): SubscriptionPlan {
  return SUBSCRIPTION_PLANS.find((plan) => plan.id === id) ?? SUBSCRIPTION_PLANS[0];
}
