import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';

import { useBookAppointmentMutation } from '@/features/appointments/hooks/useAppointmentQueries';
import { BookingAuthCard } from '@/features/auth/components/BookingAuthCard';
import { BookingSlotPicker } from '@/features/patient/components/BookingSlotPicker';
import { ClinicVisitPlaceCard } from '@/features/patient/components/ClinicVisitPlaceCard';
import { useClinicDetailQuery } from '@/features/catalog/clinics/hooks/useClinicsQueries';
import { useDoctorAvailabilityQuery, useDoctorDetailQuery } from '@/features/catalog/doctors/hooks/useDoctorsQueries';
import { getClinicName } from '@/features/clinic/lib/formatters';
import { facilityBookingKind } from '@/shared/catalog/clinic-specialties';
import { visitReasonIdsForSpecialty } from '@/shared/catalog/visit-reasons';
import { formatDoctorTitle, formatSpecialty, generateBookingSlots } from '@/features/patient/lib/formatters';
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
import { useRouteIdParam } from '@/shared/navigation/routes';
import { useAuthStore, useLocaleStore } from '@/shared/stores';

export function BookAppointmentScreen() {
  const id = useRouteIdParam();
  const { t } = useTranslation(['patient', 'common']);
  const locale = useLocaleStore((s) => s.locale);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);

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
        onSuccess: () => router.replace('/(patient)/(tabs)/appointments' as never),
      },
    );
  });

  return (
    <Screen scroll padded={false} className="px-5">
      <Header showBack title={bookingTitle} />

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
              {facilityKind ? clinicName : formatDoctorTitle(doctor.firstName, doctor.lastName, t)}
            </Text>
            <Badge
              label={formatSpecialty(doctor.specialty, t)}
              className="bg-white"
              textClassName="text-slate-800"
            />
            {facilityKind ? (
              <Text variant="bodySm" className="px-4 text-center text-white/90">
                {t('booking.facilityHint')}
              </Text>
            ) : (
              <View className="flex-row items-center justify-center gap-1">
                <Icon name="location" size={14} color="#FFFFFF" />
                <Text variant="bodySm" className="text-center text-white/90">
                  {doctor.branchName}
                </Text>
              </View>
            )}
          </View>
        </Card>

        {facilityKind ? null : (
          <ClinicVisitPlaceCard clinicId={doctor.clinicId} branchLabel={doctor.branchName} />
        )}

        <Card className="gap-3">
          <Text variant="titleSm">{t('booking.selectSlot')}</Text>
          <BookingSlotPicker slots={slots} selectedSlot={selectedSlot} onSelect={handleSelectSlot} />
        </Card>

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
          <Button
            title={t('booking.confirm')}
            testID="booking-submit"
            onPress={onSubmit}
            loading={bookMutation.isPending}
            disabled={!selectedSlot}
            fullWidth
            size="lg"
          />
        ) : (
          <BookingAuthCard clinicId={doctor.clinicId} />
        )}
      </ScrollView>
    </Screen>
  );
}
