import { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Text } from '@/shared/components/ui/Text';
import { Icon } from '@/shared/components/ui/Icon';
import { Button } from '@/shared/components/ui/Button';
import { cn } from '@/shared/lib/utils';
import { getStartTextAlign, useLayoutDirection } from '@/shared/hooks/useLayoutDirection';
import { useResolvedColorScheme } from '@/shared/hooks/useTheme';
import { useLocaleStore } from '@/shared/stores';
import { getTypedFontStyle } from '@/shared/theme/fonts';
import { typography } from '@/shared/theme/tokens';
import type { SelectOption } from '@/shared/components/form/Select';

interface MultiSelectProps {
  label?: string;
  values: string[];
  onChange: (values: string[]) => void;
  options: SelectOption[];
  placeholder?: string;
  error?: string;
  searchable?: boolean;
  /** عند اختيار هذه القيمة تُمسح الباقي (مثل «لا يوجد»). */
  exclusiveValue?: string;
  disabled?: boolean;
}

export function MultiSelect({
  label,
  values,
  onChange,
  options,
  placeholder,
  error,
  searchable = true,
  exclusiveValue,
  disabled = false,
}: MultiSelectProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string[]>(values);
  const [query, setQuery] = useState('');
  const { t } = useTranslation('common');
  const isRtl = useLocaleStore((s) => s.isRtl);
  const colorScheme = useResolvedColorScheme();
  const isDark = colorScheme === 'dark';
  const { forwardIconName, rowStyle, alignInlineStart } = useLayoutDirection();

  const selectedLabels = useMemo(() => {
    if (!values.length) return '';
    const map = new Map(options.map((option) => [option.value, option.label]));
    return values.map((value) => map.get(value) ?? value).join(isRtl ? '، ' : ', ');
  }, [options, values, isRtl]);

  const filteredOptions = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!searchable || !normalized) return options;
    return options.filter((option) => option.label.toLowerCase().includes(normalized));
  }, [options, query, searchable]);

  const openModal = () => {
    setDraft(values);
    setQuery('');
    setOpen(true);
  };

  const close = () => {
    setOpen(false);
    setQuery('');
  };

  const apply = () => {
    onChange(draft);
    close();
  };

  const toggle = (value: string, disabled?: boolean) => {
    if (disabled) return;
    setDraft((current) => {
      if (exclusiveValue && value === exclusiveValue) {
        return current.includes(exclusiveValue) ? [] : [exclusiveValue];
      }
      const base = exclusiveValue ? current.filter((item) => item !== exclusiveValue) : current;
      return base.includes(value) ? base.filter((item) => item !== value) : [...base, value];
    });
  };

  return (
    <View className="gap-1.5" style={{ direction: isRtl ? 'rtl' : 'ltr' }}>
      {label ? (
        <Text
          variant="label"
          muted
          style={{ textAlign: getStartTextAlign(isRtl), alignSelf: 'stretch', width: '100%' }}
        >
          {label}
        </Text>
      ) : null}

      <Pressable
        onPress={disabled ? undefined : openModal}
        disabled={disabled}
        style={rowStyle}
        className={cn(
          'min-h-[48px] flex-row items-center gap-2 rounded-xl border px-4 py-3',
          isDark ? 'border-slate-600 bg-slate-800' : 'border-slate-200 bg-white',
          error && 'border-status-error',
        )}
      >
        <Text
          variant="body"
          muted={!selectedLabels}
          numberOfLines={2}
          className="min-w-0 flex-1 shrink self-center"
          style={{
            textAlign: getStartTextAlign(isRtl),
            writingDirection: isRtl ? 'rtl' : 'ltr',
            textAlignVertical: 'center',
            includeFontPadding: false,
          }}
        >
          {selectedLabels || placeholder}
        </Text>
        <Icon name={forwardIconName} size={18} color="#94A3B8" />
      </Pressable>

      {error ? (
        <Text variant="caption" className="text-status-error">
          {error}
        </Text>
      ) : null}

      <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
        <Pressable className="flex-1 justify-end bg-black/40" onPress={close}>
          <Pressable
            className={cn('max-h-[75%] rounded-t-3xl px-5 pb-8 pt-4', isDark ? 'bg-slate-900' : 'bg-white')}
            onPress={(event) => event.stopPropagation()}
          >
            {label ? (
              <Text variant="titleSm" className="mb-4 text-center">
                {label}
              </Text>
            ) : null}

            {searchable ? (
              <View className="mb-3">
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder={t('select.searchPlaceholder')}
                  placeholderTextColor={isDark ? '#94A3B8' : '#64748B'}
                  textAlign={isRtl ? 'right' : 'left'}
                  className={cn(
                    'min-h-[48px] rounded-xl border px-4',
                    isDark ? 'border-slate-600 bg-slate-800 text-white' : 'border-slate-200 bg-slate-50 text-slate-900',
                  )}
                  style={{
                    fontSize: typography.bodySm.fontSize,
                    lineHeight: typography.bodySm.lineHeight,
                    writingDirection: isRtl ? 'rtl' : 'ltr',
                    includeFontPadding: false,
                    paddingVertical: 12,
                    ...getTypedFontStyle(isRtl, '400'),
                  }}
                />
              </View>
            ) : null}

            <ScrollView className="max-h-80" keyboardShouldPersistTaps="handled">
              {filteredOptions.length === 0 ? (
                <Text variant="bodySm" muted className="px-4 py-6 text-center">
                  {t('select.empty')}
                </Text>
              ) : (
                filteredOptions.map((option) => {
                  const isSelected = draft.includes(option.value);
                  return (
                    <Pressable
                      key={option.value}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: isSelected, disabled: option.disabled }}
                      disabled={option.disabled}
                      onPress={() => toggle(option.value, option.disabled)}
                      className={cn(
                        'mb-1 flex-row items-center gap-3 rounded-xl px-4 py-3',
                        option.disabled && 'opacity-50',
                        isSelected && (isDark ? 'bg-primary-900/40' : 'bg-primary-50'),
                      )}
                    >
                      <View
                        className={cn(
                          'h-5 w-5 items-center justify-center rounded-md border',
                          isSelected
                            ? 'border-primary-600 bg-primary-600'
                            : isDark
                              ? 'border-slate-500 bg-slate-800'
                              : 'border-slate-300 bg-white',
                        )}
                      >
                        {isSelected ? (
                          <Text variant="caption" className="font-bold text-white">
                            ✓
                          </Text>
                        ) : null}
                      </View>
                      <Text
                        variant="body"
                        style={alignInlineStart}
                        className={cn(
                          'min-w-0 flex-1',
                          isSelected && 'text-primary-700 dark:text-primary-300',
                          option.disabled && 'text-slate-400',
                        )}
                      >
                        {option.label}
                      </Text>
                    </Pressable>
                  );
                })
              )}
            </ScrollView>

            <Button title={t('done')} onPress={apply} fullWidth className="mt-4" />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}