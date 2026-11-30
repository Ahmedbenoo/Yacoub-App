import {
  applyStaleAppointmentExpiry,
  expireStaleScheduledAppointment,
} from '@/features/appointments/lib/expire-stale';
import { env } from '@/config/env';
import { apiClient } from '@/shared/api/client';
import { mockAppointmentsService } from '@/shared/api/mock/appointments.mock';
import { endpoints } from '@/shared/api/endpoints';
import { getAuthToken, useAuthStore } from '@/shared/stores';
import type { ApiResponse, PaginatedResponse } from '@/shared/types/models';
import { AppointmentStatus } from '@/shared/types/enums';
import type {
  Appointment,
  AppointmentFilters,
  CreateAppointmentPayload,
  RescheduleAppointmentPayload,
} from '@/shared/types/models/appointment';

function matchesStatusFilter(
  appointment: Appointment,
  status?: AppointmentStatus | AppointmentStatus[],
): boolean {
  if (!status) return true;
  const allowed = Array.isArray(status) ? status : [status];
  return allowed.includes(appointment.status);
}

function usesRealSession(): boolean {
  const token = getAuthToken();
  return !env.useMockApi || Boolean(token && !token.startsWith('mock-'));
}

export const appointmentsService = {
  list: async (filters: AppointmentFilters = {}): Promise<PaginatedResponse<Appointment>> => {
    if (!usesRealSession()) return mockAppointmentsService.list(filters);
    const statusFilter = filters.status;
    const { status: _drop, ...apiParams } = filters;
    const response = await apiClient.get<ApiResponse<PaginatedResponse<Appointment>>>(
      endpoints.appointments.list,
      { params: statusFilter ? apiParams : filters },
    );
    const payload = response.data.data;
    let data = applyStaleAppointmentExpiry(payload.data ?? []);
    if (statusFilter) {
      data = data.filter((item) => matchesStatusFilter(item, statusFilter));
    }
    const limit = payload.meta?.limit ?? filters.limit ?? 20;
    return {
      ...payload,
      data,
      meta: {
        ...payload.meta,
        total: data.length,
        totalPages: Math.max(1, Math.ceil(data.length / limit)),
      },
    };
  },

  getById: async (id: string): Promise<Appointment> => {
    if (!usesRealSession()) return mockAppointmentsService.getById(id);
    const response = await apiClient.get<ApiResponse<Appointment>>(endpoints.appointments.detail(id));
    return expireStaleScheduledAppointment(response.data.data);
  },

  cancel: async (id: string): Promise<Appointment> => {
    if (!usesRealSession()) return mockAppointmentsService.cancel(id, useAuthStore.getState().user?.id);
    const response = await apiClient.post<ApiResponse<Appointment>>(endpoints.appointments.cancel(id));
    return response.data.data;
  },

  confirm: async (id: string): Promise<Appointment> => {
    if (!usesRealSession()) return mockAppointmentsService.confirm(id, useAuthStore.getState().user?.id);
    const response = await apiClient.post<ApiResponse<Appointment>>(endpoints.appointments.confirm(id));
    return response.data.data;
  },

  markNoShow: async (id: string): Promise<Appointment> => {
    if (!usesRealSession()) return mockAppointmentsService.markNoShow(id, useAuthStore.getState().user?.id);
    const response = await apiClient.post<ApiResponse<Appointment>>(endpoints.appointments.noShow(id));
    return response.data.data;
  },

  reschedule: async (id: string, payload: RescheduleAppointmentPayload): Promise<Appointment> => {
    if (!usesRealSession()) {
      return mockAppointmentsService.reschedule(
        id,
        payload.scheduledAt,
        payload.by,
        useAuthStore.getState().user?.id,
      );
    }
    const response = await apiClient.patch<ApiResponse<Appointment>>(
      endpoints.appointments.reschedule(id),
      payload,
    );
    return response.data.data;
  },

  create: async (payload: CreateAppointmentPayload): Promise<Appointment> => {
    const user = useAuthStore.getState().user;
    if (!user) throw { code: 'UNAUTHORIZED', message: 'Not authenticated' };
    if (!usesRealSession()) {
      return mockAppointmentsService.create(payload, payload.patientId ?? user.id, {
        firstName: user.firstName,
        lastName: user.lastName,
      });
    }
    const response = await apiClient.post<ApiResponse<Appointment>>(endpoints.appointments.create, payload);
    return response.data.data;
  },

  checkIn: async (id: string): Promise<Appointment> => {
    if (!usesRealSession()) return mockAppointmentsService.checkIn(id);
    const response = await apiClient.post<ApiResponse<Appointment>>(endpoints.appointments.checkIn(id));
    return response.data.data;
  },

  queue: async (clinicId: string): Promise<Appointment[]> => {
    if (!usesRealSession()) return mockAppointmentsService.queue(clinicId);
    const response = await apiClient.get<ApiResponse<Appointment[]>>(endpoints.appointments.queue, {
      params: { clinicId },
    });
    return response.data.data;
  },

  callNext: async (clinicId: string): Promise<Appointment[]> => {
    if (!usesRealSession()) return mockAppointmentsService.callNext(clinicId);
    const response = await apiClient.post<ApiResponse<Appointment[]>>(endpoints.appointments.callNext, {
      clinicId,
    });
    return response.data.data;
  },
};
