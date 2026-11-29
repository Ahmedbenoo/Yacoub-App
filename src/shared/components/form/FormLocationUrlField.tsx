import { Controller, type Control, type FieldPath, type FieldValues } from 'react-hook-form';

import { LocationUrlField } from '@/shared/components/form/LocationUrlField';

interface FormLocationUrlFieldProps<T extends FieldValues> {
  control: Control<T>;
  name: FieldPath<T>;
  label?: string;
  placeholder?: string;
}

export function FormLocationUrlField<T extends FieldValues>({
  control,
  name,
  label,
  placeholder,
}: FormLocationUrlFieldProps<T>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field: { onChange, value } }) => (
        <LocationUrlField
          label={label ?? ''}
          value={value ?? ''}
          onChangeText={onChange}
          placeholder={placeholder}
        />
      )}
    />
  );
}