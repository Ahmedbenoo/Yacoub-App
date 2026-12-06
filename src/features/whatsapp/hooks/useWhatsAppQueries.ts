import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { whatsAppService } from '@/features/whatsapp/services/whatsapp.service';
import { queryKeys } from '@/shared/api/query-keys';

export function useAppointmentWhatsAppQuery(appointmentId: string) {
  return useQuery({
    queryKey: queryKeys.whatsapp.forAppointment(appointmentId),
    queryFn: () => whatsAppService.listForAppointment(appointmentId),
    enabled: Boolean(appointmentId),
  });
}

export function useClinicWhatsAppQuery(clinicId: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.whatsapp.clinic(clinicId ?? ''),
    queryFn: () => whatsAppService.clinicStatus(),
    enabled: Boolean(clinicId),
    refetchInterval: (query) => {
      const state = query.state.data?.state;
      return state === 'starting' || state === 'qr' ? 2000 : 15000;
    },
  });
}

export function useConnectClinicWhatsAppMutation(clinicId: string | null | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => whatsAppService.connectClinic(),
    onSuccess: (data) => {
      if (clinicId) queryClient.setQueryData(queryKeys.whatsapp.clinic(clinicId), data);
    },
  });
}

export function useDisconnectClinicWhatsAppMutation(clinicId: string | null | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => whatsAppService.disconnectClinic(),
    onSuccess: (data) => {
      if (clinicId) queryClient.setQueryData(queryKeys.whatsapp.clinic(clinicId), data);
    },
  });
}

export function useSendPrescriptionWhatsAppMutation() {
  return useMutation({
    mutationFn: (prescriptionId: string) => whatsAppService.sendPrescription(prescriptionId),
  });
}
