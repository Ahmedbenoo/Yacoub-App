import { useCallback, useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';

import { useBookAppointmentMutation } from '@/features/appointments/hooks/useAppointmentQueries';
import { BookingAuthCard } from '@/features/auth/components/BookingAuthCard';
import { BookingSlotPicker } from '@/features/patient/components/BookingSlotPicker';
import { BookingStepper } from '@/features/patient/components/BookingStepper';
import { useClinicDetailQuery } from '@/features/catalog/clinics/hooks/useClinicsQueries';
import { useDoctorAvailabilityQuery, useDoctorDetailQuery } from '@/features/catalog/doctors/hooks/useDoctorsQueries';
import { getClinicName } from '@/features/clinic/lib/formatters';
import { facilityBookingKind } from '@/shared/catalog/clinic-specialties';
import { visitReasonIdsForSpecialty } from '@/shared/catalog/visit-reasons';
import {
  formatDoctorTitle,
  formatSlotTime,
  formatSpecialty,
  generateBookingSlots,
  getSlotDayKey,
} from '@/features/patient/lib/formatters';
import { bookingSchema, type BookingFormData } from '@/features/patient/schemas/booking.schemas';
import { Header } from '@/shared/components/layout/Header';
import { Screen } from '@/shared/components/layout/Screen';
import { Avatar } from '@/shared/components/ui/Avatar';
import { Badge } from '@/shared/components/ui/Badge';
import { Button } from '@/shared/components/ui/Button';
import { Card } from '@/shared/components/ui/Card';
import { Icon } from '@/shared/components/ui/Icon';
import { Text } from '@/shared/components/ui/Text';
import { FormInput } from '@/shared/components/form/FormInput';
import { FormSelect } from '@/shared/components/form/FormSelect';
import { ErrorState } from '@/shared/components/feedback/ErrorState';
import { Spinner } from '@/shared/components/feedback/Spinner';
import { useResolvedColorScheme } from '@/shared/hooks/useTheme';
import { useRouteIdParam } from '@/shared/navigation/routes';
import { useAuthStore, useLocaleStore } from '@/shared/stores';
import type { Appointment } from '@/shared/types/models/appointment';

export function BookAppointmentScreen() {
  const id = useRouteIdParam();
  const { t } = useTranslation(['patient', 'common', 'auth']);
  const locale = useLocaleStore((s) => s.locale);
  const isRtl = useLocaleStore((s) => s.isRtl);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const isDark = useResolvedColorScheme() === 'dark';
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [step, setStep] = useState(1);
  const [authOpen, setAuthOpen] = useState(false);
  const [booked, setBooked] = useState<Appointment | null>(null);

  const { data: doctor, isLoading: doctorLoading, isError: doctorError, refetch } = useDoctorDetailQuery(id ?? '');
  const { data: availability, isLoading: availLoading } = useDoctorAvailabilityQuery(id ?? '');
  const clinicQuery = useClinicDetailQuery(doctor?.clinicId ?? '');
  const bookMutation = useBookAppointmentMutation();

  const { control, handleSubmit, setValue } = useForm<BookingFormData>({
    resolver: zodResolver(bookingSchema),
    defaultValues: { scheduledAt: '', reason: '', notes: '' },
  });

  const reasonOptions = useMemo(() => {
    return visitReasonIdsForSpecialty(doctor?.specialty).map((id) => ({
      value: id,
      label: t(`booking.visitReasons.${id}`),
    }));
  }, [doctor?.specialty, t]);

  const handleDayChange = useCallback((dayKey: string) => {
    setSelectedDay(dayKey);
  }, []);

  useEffect(() => {
    if (!selectedDay || !selectedSlot) return;
    if (getSlotDayKey(selectedSlot) !== selectedDay) {
      setSelectedSlot(null);
      setValue('scheduledAt', '');
    }
  }, [selectedDay, selectedSlot, setValue]);

  if (doctorLoading || availLoading) {
    return (
      <Screen>
        <Spinner fullScreen />
      </Screen>
    );
  }

  if (doctorError || !doctor || !availability) {
    return (
      <Screen>
        <Header showBack />
        <ErrorState message={t('booking.error')} onRetry={() => refetch()} />
      </Screen>
    );
  }

  const slots = generateBookingSlots(availability.slots, locale, 60, {
    minutes: availability.slotMinutes,
    taken: availability.takenSlots,
  });
  const facilityKind = facilityBookingKind(doctor.specialty);
  const clinicName = clinicQuery.data ? getClinicName(clinicQuery.data, locale) : doctor.branchName;
  const bookingTitle =
    facilityKind === 'lab' ? t('booking.titleLab') : facilityKind === 'radiology' ? t('booking.titleRadiology') : t('booking.title');

  const handleSelectSlot = (scheduledAt: string) => {
    setSelectedSlot(scheduledAt);
    setValue('scheduledAt', scheduledAt, { shouldValidate: true });
  };

  const goBack = () => {
    if (step > 1) {
      setStep((current) => current - 1);
      return;
    }
    if (router.canGoBack()) router.back();
  };

  const onSubmit = handleSubmit((data) => {
    const reasonLabel = t(`booking.visitReasons.${data.reason}`, {
      defaultValue: data.reason,
    });
    bookMutation.mutate(
      {
        doctorId: doctor.id,
        branchId: doctor.branchId,
        scheduledAt: data.scheduledAt,
        durationMinutes: availability.slotMinutes,
        reason: reasonLabel,
        notes: data.notes,
      },
      {
        onSuccess: (appointment) => setBooked(appointment),
      },
    );
  });

  const placeName = facilityKind ? clinicName : formatDoctorTitle(doctor.firstName, doctor.lastName, t);

  if (booked) {
    const bookedDate = new Date(booked.scheduledAt);
    return (
      <Screen scroll padded={false} className="px-5">
        <Header title={t('booking.bookedTitle')} />
        <View className="gap-4 pb-10">
          <Card testID="booking-success-day-card" className="items-center gap-2 border-primary-600 bg-primary-600 py-6">
            <Text variant="caption" className="text-center text-white/90">
              {t('booking.bookedDay')}
            </Text>
            <Text variant="titleSm" className="text-center text-white">
              {new Intl.DateTimeFormat(locale, { weekday: 'long' }).format(bookedDate)}
            </Text>
            <Text variant="titleSm" className="text-center text-white" style={{ fontSize: 36, lineHeight: 42 }}>
              {bookedDate.getDate()}
            </Text>
            <Text variant="bodySm" className="text-center text-white/90">
              {new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(bookedDate)}
            </Text>
            <Text variant="bodySm" className="text-center text-white">
              {formatSlotTime(booked.scheduledAt, locale)}
            </Text>
            <Text variant="bodySm" className="px-4 text-center text-white/90">
              {placeName}
            </Text>
          </Card>
          <Button
            title={t('booking.viewAppointments')}
            testID="booking-view-appointments"
            onPress={() => router.replace('/(patient)/(tabs)/appointments' as never)}
            fullWidth
            size="lg"
          />
        </View>
      </Screen>
    );
  }
  const selectedDayLabel = selectedDay
    ? new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short' }).format(
        new Date(`${selectedDay}T00:00:00`),
      )
    : null;

  return (
    <Screen scroll padded={false} className="px-5">
      <Header showBack title={bookingTitle} onBack={goBack} />

      <ScrollView showsVerticalScrollIndicator={false} contentContainerClassName="gap-4 pb-10">
        <Card className="items-center gap-3 border-primary-600 bg-primary-600 py-6">
          {facilityKind ? (
            <View className="h-24 w-24 items-center justify-center rounded-full border-2 border-white bg-white/15">
              <Icon name={facilityKind === 'lab' ? 'lab' : 'radiology'} size={36} color="#FFFFFF" />
            </View>
          ) : (
            <Avatar
              firstName={doctor.firstName}
              lastName={doctor.lastName}
              size="xl"
              imageUrl={doctor.avatarUrl}
              className="h-24 w-24 border-2 border-white"
            />
          )}
          <View className="items-center gap-2">
            <Text variant="titleSm" className="text-center text-white">
              {placeName}
            </Text>
            <Badge
              label={formatSpecialty(doctor.specialty, t)}
              className="bg-white"
              textClassName="text-slate-800"
            />
            {facilityKind ? (
              <Text variant="bodySm" className="px-4 text-center text-white/90">
                {facilityKind === 'lab' ? t('booking.facilityHintLab') : t('booking.facilityHintRadiology')}
              </Text>
            ) : (
              <View className="flex-row items-center justify-center gap-1">
                <Icon name="location" size={14} color="#FFFFFF" />
                <Text variant="bodySm" className="text-center text-white/90">
                  {doctor.branchName}
                </Text>
              </View>
            )}
            {selectedDayLabel && step > 1 ? (
              <Text variant="caption" className="text-center text-white/90">
                {selectedDayLabel}
                {selectedSlot ? ` · ${formatSlotTime(selectedSlot, locale)}` : ''}
              </Text>
            ) : null}
          </View>
        </Card>

        <BookingStepper
          step={step}
          labels={[t('booking.stepDay'), t('booking.stepTime'), t('booking.stepDetails')]}
        />

        {step === 1 ? (
          <Card className="gap-3">
            <Text variant="titleSm">{t('booking.selectSlot')}</Text>
            <BookingSlotPicker
              slots={slots}
              selectedSlot={selectedSlot}
              onSelect={handleSelectSlot}
              mode="day"
              dayCards="single"
              dayKey={selectedDay ?? undefined}
              onDayChange={handleDayChange}
            />
            <Button
              title={t('common:next')}
              testID="booking-step-next"
              onPress={() => setStep(2)}
              disabled={!selectedDay || slots.length === 0}
              fullWidth
              size="lg"
            />
          </Card>
        ) : null}

        {step === 2 ? (
          <Card className="gap-3">
            <Text variant="titleSm">{t('booking.pickTime')}</Text>
            <BookingSlotPicker
              slots={slots}
              selectedSlot={selectedSlot}
              onSelect={handleSelectSlot}
              mode="time"
              dayKey={selectedDay ?? undefined}
            />
            <View className="flex-row gap-2">
              <View className="flex-1">
                <Button
                  title={t('common:back')}
                  testID="booking-step-back"
                  variant="outline"
                  onPress={() => setStep(1)}
                  fullWidth
                  size="lg"
                />
              </View>
              <View className="flex-1">
                <Button
                  title={t('common:next')}
                  testID="booking-step-next"
                  onPress={() => setStep(3)}
                  disabled={!selectedSlot}
                  fullWidth
                  size="lg"
                />
              </View>
            </View>
          </Card>
        ) : null}

        {step === 3 ? (
          <>
            <Card className="gap-3">
              <FormSelect
                control={control}
                name="reason"
                label={t('booking.reason')}
                placeholder={t('booking.reasonPlaceholder')}
                options={reasonOptions}
              />
              <FormInput control={control} name="notes" label={t('booking.notes')} />
            </Card>
            {isAuthenticated ? (
              <>
                <Button
                  title={t('common:back')}
                  testID="booking-step-back"
                  variant="outline"
                  onPress={() => setStep(2)}
                  fullWidth
                  size="lg"
                />
                <Button
                  title={t('booking.confirm')}
                  testID="booking-submit"
                  onPress={onSubmit}
                  loading={bookMutation.isPending}
                  disabled={!selectedSlot}
                  fullWidth
                  size="lg"
                />
              </>
            ) : (
              <>
                <View className="flex-row gap-2">
                  <View className="flex-1">
                    <Button
                      title={t('common:back')}
                      testID="booking-step-back"
                      variant="outline"
                      onPress={() => {
                        setAuthOpen(false);
                        setStep(2);
                      }}
                      fullWidth
                      size="lg"
                    />
                  </View>
                  <View className="flex-1">
                    <Button
                      title={t('auth:bookingAuth.submit')}
                      testID="booking-auth-open"
                      onPress={() => setAuthOpen(true)}
                      fullWidth
                      size="lg"
                    />
                  </View>
                </View>
              </>
            )}
          </>
        ) : null}
      </ScrollView>

      <Modal
        visible={authOpen && !isAuthenticated && step === 3}
        transparent
        animationType="fade"
        onRequestClose={() => setAuthOpen(false)}
      >
        <KeyboardAvoidingView
          className="flex-1"
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <Pressable
            className="flex-1 items-center justify-center bg-black/45 px-5"
            onPress={() => setAuthOpen(false)}
          >
            <Pressable
              testID="booking-auth-popup"
              className="max-h-[86%] w-full overflow-hidden rounded-2xl"
              style={{ backgroundColor: isDark ? '#0F172A' : '#FFFFFF', direction: isRtl ? 'rtl' : 'ltr' }}
              onPress={(event) => event.stopPropagation()}
            >
              <View className="items-end px-3 pt-3">
                <Pressable
                  testID="booking-auth-close"
                  onPress={() => setAuthOpen(false)}
                  accessibilityRole="button"
                  accessibilityLabel={t('common:close')}
                  hitSlop={8}
                  className="h-9 w-9 items-center justify-center rounded-full"
                  style={{ backgroundColor: isDark ? '#1E293B' : '#F1F5F9' }}
                >
                  <Icon name="close" size={18} color={isDark ? '#E2E8F0' : '#334155'} />
                </Pressable>
              </View>
              <ScrollView
                keyboardShouldPersistTaps="handled"
                showsVerticalScrollIndicator={false}
                contentContainerClassName="gap-3 px-3 pb-3"
              >
                <BookingAuthCard
                  clinicId={doctor.clinicId}
                  onAuthenticated={() => setAuthOpen(false)}
                />
              </ScrollView>
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>
    </Screen>
  );
}
