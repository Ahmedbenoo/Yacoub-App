import { Controller, type Control, type FieldPath, type FieldValues } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { MultiSelect } from '@/shared/components/form/MultiSelect';
import type { SelectOption } from '@/shared/components/form/Select';

interface FormMultiSelectProps<T extends FieldValues> {
  control: Control<T>;
  name: FieldPath<T>;
  label?: string;
  placeholder?: string;
  options: SelectOption[];
  searchable?: boolean;
  exclusiveValue?: string;
  disabled?: boolean;
}

export function FormMultiSelect<T extends FieldValues>({
  control,
  name,
  label,
  placeholder,
  options,
  searchable,
  exclusiveValue,
  disabled,
}: FormMultiSelectProps<T>) {
  const { t } = useTranslation('validation');

  return (
    <Controller
      control={control}
      name={name}
      render={({ field: { onChange, value }, fieldState: { error } }) => (
        <MultiSelect
          label={label}
          values={Array.isArray(value) ? value : []}
          onChange={onChange}
          options={options}
          placeholder={placeholder}
          searchable={searchable}
          exclusiveValue={exclusiveValue}
          disabled={disabled}
          error={error?.message ? t(error.message) : undefined}
        />
      )}
    />
  );
}