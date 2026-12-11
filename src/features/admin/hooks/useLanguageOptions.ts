import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { DOCTOR_LANGUAGES } from '@/shared/catalog/doctor-languages';
import type { SelectOption } from '@/shared/components/form/Select';
import { useLocaleStore } from '@/shared/stores';

export function useLanguageOptions(): SelectOption[] {
  const { t } = useTranslation('admin');
  const locale = useLocaleStore((s) => s.locale);

  return useMemo(
    () =>
      DOCTOR_LANGUAGES.map((language) => ({
        value: language,
        label: t(`doctors.languageOptions.${language}`),
      })).sort((a, b) => a.label.localeCompare(b.label, locale)),
    [locale, t],
  );
}
