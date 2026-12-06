import { env } from '@/config/env';
import { apiClient } from '@/shared/api/client';
import { endpoints } from '@/shared/api/endpoints';
import { mockWhatsAppService } from '@/shared/api/mock/whatsapp.mock';
import { getAuthToken } from '@/shared/stores';
import type { ApiResponse } from '@/shared/types/models';
import type { ClinicWhatsAppStatus, WhatsAppMessage } from '@/shared/types/models/whatsapp';

function usesRealSession(): boolean {
  const token = getAuthToken();
  return !env.useMockApi || Boolean(token && !token.startsWith('mock-'));
}

export const whatsAppService = {
  listForAppointment: async (appointmentId: string): Promise<WhatsAppMessage[]> => {
    if (!usesRealSession()) return mockWhatsAppService.listForAppointment(appointmentId);
    const response = await apiClient.get<ApiResponse<WhatsAppMessage[]>>(endpoints.whatsapp.forAppointment(appointmentId));
    return response.data.data;
  },

  clinicStatus: async (): Promise<ClinicWhatsAppStatus> => {
    const response = await apiClient.get<ApiResponse<ClinicWhatsAppStatus>>(endpoints.whatsapp.clinic);
    return response.data.data;
  },

  connectClinic: async (): Promise<ClinicWhatsAppStatus> => {
    const response = await apiClient.post<ApiResponse<ClinicWhatsAppStatus>>(endpoints.whatsapp.connect);
    return response.data.data;
  },

  disconnectClinic: async (): Promise<ClinicWhatsAppStatus> => {
    const response = await apiClient.post<ApiResponse<ClinicWhatsAppStatus>>(endpoints.whatsapp.disconnect);
    return response.data.data;
  },

  sendPrescription: async (prescriptionId: string): Promise<{ sent: boolean; phone: string }> => {
    const response = await apiClient.post<ApiResponse<{ sent: boolean; phone: string }>>(
      endpoints.whatsapp.prescription(prescriptionId),
    );
    return response.data.data;
  },
};
