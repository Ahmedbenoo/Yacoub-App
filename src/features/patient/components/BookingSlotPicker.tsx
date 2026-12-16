import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import {
  formatSlotTime,
  getDateDayKey,
  getSlotDayKey,
  groupBookingSlotsByDay,
} from '@/features/patient/lib/formatters';
import { Icon } from '@/shared/components/ui/Icon';
import { Text } from '@/shared/components/ui/Text';
import { useLayoutDirection } from '@/shared/hooks/useLayoutDirection';
import { useResolvedColorScheme } from '@/shared/hooks/useTheme';
import { cn, themeBg } from '@/shared/lib/utils';
import { useLocaleStore } from '@/shared/stores';
import type { BookingSlot } from '@/shared/types/models/doctor';

interface BookingSlotPickerProps {
  slots: BookingSlot[];
  selectedSlot: string | null;
  onSelect: (scheduledAt: string) => void;
  mode?: 'all' | 'day' | 'time';
  dayKey?: string;
  onDayChange?: (dayKey: string) => void;
  dayCards?: 'strip' | 'single';
}

function parseDayKey(key: string): Date {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function addMonths(date: Date, amount: number): Date {
  return new Date(date.getFullYear(), date.getMonth() + amount, 1);
}

const ARABIC_WEEKDAYS_FROM_SUNDAY = ['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س'];
const DAY_GAP = 8;
const VISIBLE_DAYS = 4;

function weekdayLabels(locale: string, weekStartsOn: number): string[] {
  return Array.from({ length: 7 }, (_, index) => {
    const dayIndex = (weekStartsOn + index) % 7;
    if (locale.startsWith('ar')) {
      return ARABIC_WEEKDAYS_FROM_SUNDAY[dayIndex];
    }

    const sunday = new Date(2024, 0, 7);
    const day = new Date(sunday);
    day.setDate(sunday.getDate() + dayIndex);
    return new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(day);
  });
}

function monthCells(year: number, month: number, weekStartsOn: number): (Date | null)[] {
  const first = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const leading = (first.getDay() - weekStartsOn + 7) % 7;
  const cells: (Date | null)[] = Array.from({ length: leading }, () => null);

  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push(new Date(year, month, day));
  }

  while (cells.length % 7 !== 0) {
    cells.push(null);
  }

  return cells;
}

function dayChipCaption(date: Date, locale: string, todayLabel: string, tomorrowLabel: string): string {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const offset = Math.round((date.getTime() - today.getTime()) / 86400000);
  if (offset === 0) return todayLabel;
  if (offset === 1) return tomorrowLabel;
  return new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(date);
}

export function BookingSlotPicker({
  slots,
  selectedSlot,
  onSelect,
  mode = 'all',
  dayKey,
  onDayChange,
  dayCards = 'strip',
}: BookingSlotPickerProps) {
  const { t } = useTranslation('patient');
  const locale = useLocaleStore((s) => s.locale);
  const isDark = useResolvedColorScheme() === 'dark';
  const { isRtl, backIconName, forwardIconName, rowStyle } = useLayoutDirection();
  const days = useMemo(() => groupBookingSlotsByDay(slots), [slots]);
  const availableKeys = useMemo(() => new Set(days.map((day) => day.key)), [days]);
  const [activeDay, setActiveDay] = useState(dayKey || days[0]?.key || '');
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [visibleMonth, setVisibleMonth] = useState(() =>
    startOfMonth(dayKey ? parseDayKey(dayKey) : days[0] ? parseDayKey(days[0].key) : new Date()),
  );
  const [stripWidth, setStripWidth] = useState(0);
  const chipWidth =
    stripWidth > 0 ? Math.floor((stripWidth - DAY_GAP * (VISIBLE_DAYS - 1)) / VISIBLE_DAYS) : 72;

  useEffect(() => {
    if (!days.length) {
      setActiveDay('');
      return;
    }

    const firstKey = days[0].key;
    const lastKey = days[days.length - 1].key;
    if (dayKey && dayKey >= firstKey && dayKey <= lastKey) {
      setActiveDay(dayKey);
      return;
    }
    setActiveDay((current) => (!current || current < firstKey || current > lastKey ? firstKey : current));
  }, [dayKey, days]);

  useEffect(() => {
    if (activeDay) onDayChange?.(activeDay);
  }, [activeDay, onDayChange]);

  useEffect(() => {
    if (!selectedSlot) return;
    const key = getSlotDayKey(selectedSlot);
    setActiveDay(key);
    setVisibleMonth(startOfMonth(parseDayKey(key)));
  }, [selectedSlot]);

  if (slots.length === 0) {
    return (
      <Text variant="bodySm" muted>
        {t('booking.noSlots')}
      </Text>
    );
  }

  const currentDay = days.find((day) => day.key === activeDay);
  const weekStartsOn = isRtl ? 6 : 0;
  const minMonth = startOfMonth(parseDayKey(days[0].key));
  const maxMonth = startOfMonth(parseDayKey(days[days.length - 1].key));
  const canGoPrev = visibleMonth.getTime() > minMonth.getTime();
  const canGoNext = visibleMonth.getTime() < maxMonth.getTime();
  const todayKey = getDateDayKey(new Date());
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const cells = monthCells(visibleMonth.getFullYear(), visibleMonth.getMonth(), weekStartsOn);
  const weeks = Array.from({ length: cells.length / 7 }, (_, index) => cells.slice(index * 7, index * 7 + 7));

  const handleToggleCalendar = () => {
    setCalendarOpen((open) => {
      if (!open && activeDay) {
        setVisibleMonth(startOfMonth(parseDayKey(activeDay)));
      }
      return !open;
    });
  };

  const handleSelectDay = (key: string, hasSlots: boolean) => {
    if (!hasSlots) return;
    setActiveDay(key);
    setVisibleMonth(startOfMonth(parseDayKey(key)));
    setCalendarOpen(false);
  };

  const handleSelectTime = (scheduledAt: string, available: boolean) => {
    if (!available) return;
    onSelect(scheduledAt);
  };

  const showDay = mode !== 'time';
  const showTime = mode !== 'day';

  return (
    <View className="gap-4">
      {showDay ? (
      <View className="gap-2.5">
        <View className="flex-row items-center justify-between">
          <View className="min-w-0 flex-1 pe-3">
            <Text variant="label" muted>
              {t('booking.pickDay')}
            </Text>
            {activeDay ? (
              <Text variant="caption" className="text-primary-700 dark:text-primary-300">
                {new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(parseDayKey(activeDay))}
              </Text>
            ) : null}
          </View>
          <Pressable
            testID="booking-calendar-toggle"
            accessibilityRole="button"
            accessibilityLabel={t('booking.openCalendar')}
            onPress={handleToggleCalendar}
            className={cn(
              'h-9 flex-row items-center gap-1.5 rounded-full px-3',
              calendarOpen
                ? 'bg-primary-600'
                : themeBg(isDark, 'bg-primary-50', 'bg-slate-800'),
            )}
          >
            <Icon name="calendar" size={16} color={calendarOpen ? '#FFFFFF' : '#0D9488'} />
            <Text
              variant="caption"
              className={calendarOpen ? 'text-white' : 'text-primary-700 dark:text-primary-300'}
            >
              {calendarOpen ? t('booking.changeDate') : t('booking.openCalendar')}
            </Text>
          </Pressable>
        </View>

        {dayCards === 'single' && activeDay ? (
          <View
            testID="booking-selected-day-card"
            className="items-center rounded-2xl bg-primary-600 px-4 py-5"
          >
            <Text variant="label" className="text-center text-white">
              {dayChipCaption(parseDayKey(activeDay), locale, t('booking.today'), t('booking.tomorrow'))}
            </Text>
            <Text
              variant="titleSm"
              className="text-center text-white"
              style={{ fontSize: 32, lineHeight: 38 }}
            >
              {parseDayKey(activeDay).getDate()}
            </Text>
            <Text variant="caption" className="text-center text-white/90">
              {new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(parseDayKey(activeDay))}
            </Text>
          </View>
        ) : null}

        {dayCards === 'strip' ? (
        <View className="overflow-hidden" onLayout={(event) => setStripWidth(event.nativeEvent.layout.width)}>
          <ScrollView
            horizontal
            nestedScrollEnabled
            showsHorizontalScrollIndicator={false}
            decelerationRate="fast"
            snapToInterval={chipWidth + DAY_GAP}
            snapToAlignment="start"
            disableIntervalMomentum
            contentContainerStyle={{ gap: DAY_GAP, alignItems: 'stretch' }}
          >
            {days.map((day) => {
              const date = parseDayKey(day.key);
              const selected = day.key === activeDay;
              return (
                <Pressable
                  key={day.key}
                  testID={`booking-day-chip-${day.key}`}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => handleSelectDay(day.key, true)}
                  style={{ width: chipWidth, height: 86 }}
                  className={cn(
                    'items-center justify-center rounded-2xl px-1',
                    selected
                      ? 'bg-primary-600'
                      : themeBg(isDark, 'bg-primary-50', 'bg-slate-800'),
                  )}
                >
                  <Text
                    variant="caption"
                    numberOfLines={1}
                    className={cn('text-center', selected ? 'text-white' : 'text-primary-800 dark:text-primary-200')}
                  >
                    {dayChipCaption(date, locale, t('booking.today'), t('booking.tomorrow'))}
                  </Text>
                  <Text
                    variant="titleSm"
                    className={cn('text-center', selected ? 'text-white' : 'text-slate-900 dark:text-slate-50')}
                    style={{ fontSize: 22, lineHeight: 28 }}
                  >
                    {date.getDate()}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
        ) : null}

        {calendarOpen ? (
          <View
            className={cn(
              'rounded-2xl border p-2',
              themeBg(isDark, 'border-slate-200 bg-slate-50', 'border-slate-700 bg-slate-800'),
            )}
          >
            <View className="mb-1 items-center justify-between" style={rowStyle}>
              <Pressable
                testID="booking-calendar-prev"
                accessibilityRole="button"
                accessibilityLabel={t('booking.prevMonth')}
                disabled={!canGoPrev}
                onPress={() => canGoPrev && setVisibleMonth((month) => addMonths(month, -1))}
                className="h-8 w-8 items-center justify-center rounded-full"
              >
                <Icon name={backIconName} size={18} color={canGoPrev ? (isDark ? '#F8FAFC' : '#0F172A') : '#CBD5E1'} />
              </Pressable>
              <Text variant="titleSm">
                {new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(visibleMonth)}
              </Text>
              <Pressable
                testID="booking-calendar-next"
                accessibilityRole="button"
                accessibilityLabel={t('booking.nextMonth')}
                disabled={!canGoNext}
                onPress={() => canGoNext && setVisibleMonth((month) => addMonths(month, 1))}
                className="h-8 w-8 items-center justify-center rounded-full"
              >
                <Icon name={forwardIconName} size={18} color={canGoNext ? (isDark ? '#F8FAFC' : '#0F172A') : '#CBD5E1'} />
              </Pressable>
            </View>

            <View className="mb-1" style={rowStyle}>
              {weekdayLabels(locale, weekStartsOn).map((label, index) => (
                <View key={`${label}-${index}`} className="flex-1 items-center">
                  <Text variant="caption" muted className="text-center">
                    {label}
                  </Text>
                </View>
              ))}
            </View>

            <View>
              {weeks.map((week, weekIndex) => (
                <View key={`week-${weekIndex}`} style={rowStyle}>
                  {week.map((cell, cellIndex) => {
                    if (!cell) {
                      return <View key={`empty-${weekIndex}-${cellIndex}`} className="h-9 flex-1" />;
                    }

                    const key = getDateDayKey(cell);
                    const hasSlots = availableKeys.has(key);
                    const isPast = cell < todayStart;
                    const selected = key === activeDay;
                    const isToday = key === todayKey;
                    const disabled = isPast || !hasSlots;

                    return (
                      <Pressable
                        key={key}
                        testID={`booking-day-${key}`}
                        accessibilityRole="button"
                        accessibilityLabel={key}
                        disabled={disabled}
                        onPress={() => handleSelectDay(key, hasSlots)}
                        className="relative h-9 flex-1 items-center justify-center"
                      >
                        <View
                          className={cn(
                            'h-8 w-8 items-center justify-center rounded-full',
                            selected && 'bg-primary-600',
                            !selected && isToday && 'border border-primary-600',
                            !selected && hasSlots && themeBg(isDark, 'bg-white', 'bg-slate-700'),
                          )}
                        >
                          <Text
                            variant="label"
                            className={cn(
                              selected && 'text-white',
                              disabled && !selected && themeBg(isDark, 'text-slate-300', 'text-slate-500'),
                            )}
                            muted={!selected && disabled}
                          >
                            {cell.getDate()}
                          </Text>
                        </View>
                        {hasSlots && !selected ? (
                          <View className="absolute bottom-0.5 h-1 w-1 rounded-full bg-primary-600" />
                        ) : null}
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </View>
          </View>
        ) : null}
      </View>
      ) : null}

      {showTime ? (
      <View className="gap-2.5">
        <View className="flex-row items-center justify-between">
          <Text variant="label" muted>
            {t('booking.pickTime')}
          </Text>
          {selectedSlot ? (
            <Text variant="caption" className="text-primary-700 dark:text-primary-300">
              {formatSlotTime(selectedSlot, locale)}
            </Text>
          ) : null}
        </View>
        {currentDay ? (
          <View className="flex-row flex-wrap gap-2">
            {currentDay.slots.map((slot) => {
              const selected = selectedSlot === slot.scheduledAt;
              const available = slot.available !== false;
              const globalIndex = slots.findIndex((item) => item.scheduledAt === slot.scheduledAt);

              return (
                <Pressable
                  key={slot.scheduledAt}
                  testID={`booking-slot-${globalIndex}`}
                  disabled={!available}
                  accessibilityState={{ disabled: !available, selected }}
                  accessibilityLabel={
                    available
                      ? formatSlotTime(slot.scheduledAt, locale)
                      : `${formatSlotTime(slot.scheduledAt, locale)} ${t('booking.bookedSlot')}`
                  }
                  onPress={() => handleSelectTime(slot.scheduledAt, available)}
                  style={{ width: '23%', flexGrow: 1 }}
                  className={cn(
                    'items-center rounded-xl border py-2',
                    selected
                      ? 'border-primary-600 bg-primary-600'
                      : !available
                        ? themeBg(isDark, 'border-slate-100 bg-slate-100', 'border-slate-800 bg-slate-900')
                        : themeBg(isDark, 'border-slate-200 bg-white', 'border-slate-700 bg-slate-800'),
                  )}
                >
                  <Text
                    variant="label"
                    muted={!available && !selected}
                    className={cn(
                      selected && 'text-white',
                      !available && !selected && themeBg(isDark, 'text-slate-400', 'text-slate-500'),
                    )}
                  >
                    {formatSlotTime(slot.scheduledAt, locale)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : (
          <Text variant="bodySm" muted>
            {t('booking.noSlotsOnDay')}
          </Text>
        )}
      </View>
      ) : null}
    </View>
  );
}
