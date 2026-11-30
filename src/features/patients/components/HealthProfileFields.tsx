import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useWatch, type Control } from 'react-hook-form';

import { FormMultiSelect } from '@/shared/components/form/FormMultiSelect';
import { FormSelect } from '@/shared/components/form/FormSelect';
import type { SelectOption } from '@/shared/components/form/Select';
import type { UpdateHealthProfilePayload } from '@/shared/types/models/patient';

export const BLOOD_TYPES = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;

const ALLERGY_KEYS = [
  'penicillin',
  'aspirin',
  'sulfa',
  'latex',
  'seafood',
  'nuts',
  'eggs',
  'milk',
  'dust',
  'pollen',
  'contrast',
  'none',
] as const;

const CONDITION_KEYS = [
  'diabetes',
  'hypertension',
  'asthma',
  'heart',
  'kidney',
  'liver',
  'thyroid',
  'epilepsy',
  'anemia',
  'obesity',
  'none',
] as const;

export type HealthProfileFormValues = {
  bloodType: string;
  allergies: string[];
  chronicConditions: string[];
};

export const emptyHealthProfileForm: HealthProfileFormValues = {
  bloodType: '',
  allergies: [],
  chronicConditions: [],
};

function mergeOptions(base: SelectOption[], selected: string[]): SelectOption[] {
  const known = new Set(base.map((option) => option.value));
  const extra = selected
    .filter((value) => value && !known.has(value))
    .map((value) => ({ value, label: value }));
  return [...base, ...extra];
}

export function healthProfileToForm(profile?: {
  bloodType?: string;
  allergies?: string[];
  chronicConditions?: string[];
}): HealthProfileFormValues {
  return {
    bloodType: profile?.bloodType ?? '',
    allergies: [...(profile?.allergies ?? [])],
    chronicConditions: [...(profile?.chronicConditions ?? [])],
  };
}

export function healthProfileFromForm(values: HealthProfileFormValues): UpdateHealthProfilePayload {
  const withoutNone = (items: string[]) => {
    const cleaned = items.filter(Boolean);
    return cleaned.includes('none') ? [] : cleaned;
  };

  return {
    bloodType: values.bloodType.trim(),
    allergies: withoutNone(values.allergies),
    chronicConditions: withoutNone(values.chronicConditions),
  };
}

export function HealthProfileFields({
  control,
  editable = true,
}: {
  control: Control<HealthProfileFormValues>;
  editable?: boolean;
}) {
  const { t } = useTranslation('patient');

  const allergyBase = useMemo(
    () =>
      ALLERGY_KEYS.map((key) => ({
        value: key,
        label: t(`profile.allergyOptions.${key}`),
      })),
    [t],
  );

  const conditionBase = useMemo(
    () =>
      CONDITION_KEYS.map((key) => ({
        value: key,
        label: t(`profile.conditionOptions.${key}`),
      })),
    [t],
  );

  const selectedAllergies = useWatch({ control, name: 'allergies' }) ?? [];
  const selectedConditions = useWatch({ control, name: 'chronicConditions' }) ?? [];
  const allergyOptions = useMemo(
    () => mergeOptions(allergyBase, selectedAllergies),
    [allergyBase, selectedAllergies],
  );
  const conditionOptions = useMemo(
    () => mergeOptions(conditionBase, selectedConditions),
    [conditionBase, selectedConditions],
  );

  return (
    <>
      <FormSelect
        control={control}
        name="bloodType"
        label={t('profile.bloodType')}
        placeholder={t('profile.bloodTypeUnset')}
        options={[
          { value: '', label: t('profile.bloodTypeUnset') },
          ...BLOOD_TYPES.map((type) => ({ value: type, label: type })),
        ]}
      />
      <FormMultiSelect
        control={control}
        name="allergies"
        label={t('profile.allergies')}
        placeholder={t('profile.multiSelectPlaceholder')}
        options={allergyOptions}
        exclusiveValue="none"
        disabled={!editable}
      />
      <FormMultiSelect
        control={control}
        name="chronicConditions"
        label={t('profile.conditions')}
        placeholder={t('profile.multiSelectPlaceholder')}
        options={conditionOptions}
        exclusiveValue="none"
        disabled={!editable}
      />
    </>
  );
}