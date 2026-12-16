import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { getBranchByName } from '@/features/admin/lib/branches';
import { useDoctorDetailQuery } from '@/features/catalog/doctors/hooks/useDoctorsQueries';
import { ClinicVisitPlaceCard } from '@/features/patient/components/ClinicVisitPlaceCard';
import { formatDoctorTitle } from '@/features/patient/lib/formatters';
import { Header } from '@/shared/components/layout/Header';
import { Screen } from '@/shared/components/layout/Screen';
import { DoctorProfileContent } from '@/shared/components/profile/DoctorProfileContent';
import { Button } from '@/shared/components/ui/Button';
import { ErrorState } from '@/shared/components/feedback/ErrorState';
import { Spinner } from '@/shared/components/feedback/Spinner';
import { facilityBookingKind } from '@/shared/catalog/clinic-specialties';
import { usePushOnce } from '@/shared/navigation/push-once';
import { getPatientDoctorBookHref, useRouteIdParam } from '@/shared/navigation/routes';

export function DoctorProfileScreen() {
  const id = useRouteIdParam();
  const { t } = useTranslation('patient');
  const { t: tAdmin } = useTranslation('admin');
  const pushOnce = usePushOnce();

  const { data: doctor, isLoading, isError, refetch } = useDoctorDetailQuery(id ?? '');

  if (!doctor && isLoading) {
    return (
      <Screen>
        <Spinner fullScreen />
      </Screen>
    );
  }

  if (!doctor) {
    return (
      <Screen>
        <Header showBack />
        <ErrorState message={t('search.error')} onRetry={() => refetch()} />
      </Screen>
    );
  }

  const branch = getBranchByName(doctor.branchName);
  const branchLabel = branch ? tAdmin(branch.labelKey) : doctor.branchName;
  const facilityKind = facilityBookingKind(doctor.specialty);
  const bookTitle =
    facilityKind === 'lab'
      ? t('booking.bookLab')
      : facilityKind === 'radiology'
        ? t('booking.bookRadiology')
        : t('booking.bookAppointment');

  return (
    <Screen scroll padded={false} className="px-5">
      <Header showBack title={formatDoctorTitle(doctor.firstName, doctor.lastName, t)} />

      <View className="gap-4 pb-10">
        <DoctorProfileContent doctor={doctor} />
        {facilityKind ? null : (
          <ClinicVisitPlaceCard clinicId={doctor.clinicId} branchLabel={branchLabel} />
        )}
        <Button
          title={bookTitle}
          testID="patient-book-appointment"
          onPress={() => pushOnce(getPatientDoctorBookHref(doctor.id))}
          fullWidth
          size="lg"
        />
      </View>
    </Screen>
  );
}
