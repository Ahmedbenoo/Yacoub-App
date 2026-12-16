import { View } from 'react-native';

import { Text } from '@/shared/components/ui/Text';
import { useResolvedColorScheme } from '@/shared/hooks/useTheme';
import { cn } from '@/shared/lib/utils';

interface BookingStepperProps {
  step: number;
  labels: string[];
}

export function BookingStepper({ step, labels }: BookingStepperProps) {
  const isDark = useResolvedColorScheme() === 'dark';

  return (
    <View className="flex-row items-start" accessibilityRole="tablist">
      {labels.map((label, index) => {
        const number = index + 1;
        const done = number < step;
        const current = number === step;
        const active = done || current;

        return (
          <View key={label} className="min-w-0 flex-1 items-center">
            <View className="w-full flex-row items-center">
              <View
                className={cn(
                  'h-0.5 flex-1',
                  index === 0 ? 'bg-transparent' : active ? 'bg-primary-600' : isDark ? 'bg-slate-700' : 'bg-slate-200',
                )}
              />
              <View
                className={cn(
                  'h-8 w-8 items-center justify-center rounded-full',
                  active ? 'bg-primary-600' : isDark ? 'bg-slate-700' : 'bg-slate-200',
                )}
              >
                <Text variant="label" className={active ? 'text-white' : undefined} muted={!active}>
                  {number}
                </Text>
              </View>
              <View
                className={cn(
                  'h-0.5 flex-1',
                  index === labels.length - 1
                    ? 'bg-transparent'
                    : done
                      ? 'bg-primary-600'
                      : isDark
                        ? 'bg-slate-700'
                        : 'bg-slate-200',
                )}
              />
            </View>
            <Text
              variant="caption"
              className={cn('mt-1 text-center', current && 'text-primary-700 dark:text-primary-300')}
              muted={!current}
              numberOfLines={1}
            >
              {label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}
