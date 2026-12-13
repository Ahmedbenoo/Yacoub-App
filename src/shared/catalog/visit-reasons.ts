import { findClinicSpecialty } from '@/shared/catalog/clinic-specialties';

/** Reason ids — labels live in i18n `patient.booking.visitReasons.*`. */
export const VISIT_REASON_IDS = {
  checkup: 'checkup',
  followUp: 'followUp',
  consultation: 'consultation',
  fever: 'fever',
  coughCold: 'coughCold',
  stomachPain: 'stomachPain',
  vaccination: 'vaccination',
  growthCheck: 'growthCheck',
  newbornFollowUp: 'newbornFollowUp',
  jaundice: 'jaundice',
  feedingIssue: 'feedingIssue',
  urinaryPain: 'urinaryPain',
  kidneyStone: 'kidneyStone',
  prostate: 'prostate',
  bloodPressure: 'bloodPressure',
  diabetes: 'diabetes',
  chestPain: 'chestPain',
  backPain: 'backPain',
  jointPain: 'jointPain',
  physioSession: 'physioSession',
  injuryRehab: 'injuryRehab',
  surgeryConsult: 'surgeryConsult',
  woundCare: 'woundCare',
  toothPain: 'toothPain',
  cleaning: 'cleaning',
  filling: 'filling',
  prenatal: 'prenatal',
  periodIssue: 'periodIssue',
  pregnancyFollowUp: 'pregnancyFollowUp',
  dietPlan: 'dietPlan',
  weightConsult: 'weightConsult',
  labTest: 'labTest',
  labResults: 'labResults',
  xray: 'xray',
  ultrasound: 'ultrasound',
  mriCt: 'mriCt',
  other: 'other',
} as const;

export type VisitReasonId = (typeof VISIT_REASON_IDS)[keyof typeof VISIT_REASON_IDS];

const COMMON: VisitReasonId[] = [
  VISIT_REASON_IDS.checkup,
  VISIT_REASON_IDS.followUp,
  VISIT_REASON_IDS.consultation,
];

const BY_SPECIALTY: Record<string, VisitReasonId[]> = {
  generalMedicine: [
    ...COMMON,
    VISIT_REASON_IDS.fever,
    VISIT_REASON_IDS.coughCold,
    VISIT_REASON_IDS.stomachPain,
    VISIT_REASON_IDS.bloodPressure,
  ],
  familyMedicine: [
    ...COMMON,
    VISIT_REASON_IDS.fever,
    VISIT_REASON_IDS.coughCold,
    VISIT_REASON_IDS.bloodPressure,
  ],
  internalMedicine: [
    ...COMMON,
    VISIT_REASON_IDS.bloodPressure,
    VISIT_REASON_IDS.diabetes,
    VISIT_REASON_IDS.chestPain,
    VISIT_REASON_IDS.stomachPain,
  ],
  pediatrics: [
    ...COMMON,
    VISIT_REASON_IDS.fever,
    VISIT_REASON_IDS.coughCold,
    VISIT_REASON_IDS.vaccination,
    VISIT_REASON_IDS.growthCheck,
  ],
  neonatology: [
    VISIT_REASON_IDS.newbornFollowUp,
    VISIT_REASON_IDS.jaundice,
    VISIT_REASON_IDS.feedingIssue,
    VISIT_REASON_IDS.vaccination,
    VISIT_REASON_IDS.growthCheck,
  ],
  urology: [
    ...COMMON,
    VISIT_REASON_IDS.urinaryPain,
    VISIT_REASON_IDS.kidneyStone,
    VISIT_REASON_IDS.prostate,
  ],
  physiotherapy: [
    VISIT_REASON_IDS.physioSession,
    VISIT_REASON_IDS.backPain,
    VISIT_REASON_IDS.jointPain,
    VISIT_REASON_IDS.injuryRehab,
    VISIT_REASON_IDS.followUp,
  ],
  generalSurgery: [
    VISIT_REASON_IDS.surgeryConsult,
    VISIT_REASON_IDS.followUp,
    VISIT_REASON_IDS.woundCare,
    VISIT_REASON_IDS.stomachPain,
  ],
  dentistry: [
    VISIT_REASON_IDS.toothPain,
    VISIT_REASON_IDS.cleaning,
    VISIT_REASON_IDS.filling,
    VISIT_REASON_IDS.checkup,
    VISIT_REASON_IDS.followUp,
  ],
  obstetricsGynecology: [
    VISIT_REASON_IDS.prenatal,
    VISIT_REASON_IDS.pregnancyFollowUp,
    VISIT_REASON_IDS.periodIssue,
    VISIT_REASON_IDS.consultation,
    VISIT_REASON_IDS.followUp,
  ],
  nutrition: [
    VISIT_REASON_IDS.dietPlan,
    VISIT_REASON_IDS.weightConsult,
    VISIT_REASON_IDS.diabetes,
    VISIT_REASON_IDS.followUp,
  ],
  clinicalPathology: [
    VISIT_REASON_IDS.labTest,
    VISIT_REASON_IDS.labResults,
    VISIT_REASON_IDS.followUp,
  ],
  radiology: [
    VISIT_REASON_IDS.xray,
    VISIT_REASON_IDS.ultrasound,
    VISIT_REASON_IDS.mriCt,
    VISIT_REASON_IDS.followUp,
  ],
};

const FALLBACK: VisitReasonId[] = [...COMMON];

/** Specialty-linked visit reason ids for patient booking (includes «other» last). */
export function visitReasonIdsForSpecialty(specialty?: string | null): VisitReasonId[] {
  const id = findClinicSpecialty(specialty ?? '')?.id;
  const base = (id && BY_SPECIALTY[id]) || FALLBACK;
  if (base.includes(VISIT_REASON_IDS.other)) return base;
  return [...base, VISIT_REASON_IDS.other];
}
