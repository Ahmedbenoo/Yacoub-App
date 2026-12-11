import { apiClient } from '@/shared/api/client';
import { env } from '@/config/env';
import { getMockDoctorById, mockDoctorsService } from '@/shared/api/mock/doctors.mock';
import { endpoints } from '@/shared/api/endpoints';
import { queryKeys } from '@/shared/api/query-keys';
import { HOME_VISIT_CATALOG_DOCTORS } from '@/features/patient/lib/home-visit-doctors';
import { normalizeDoctorList, normalizeDoctorProfile } from '@/shared/lib/doctor-experience';
import { queryClient } from '@/shared/lib/query-client';
import { getAuthToken } from '@/shared/stores';
import type { ApiResponse, PaginatedResponse } from '@/shared/types/models';
import type { DoctorAvailability } from '@/shared/types/models/availability';
import type { DoctorFilters, DoctorProfile } from '@/shared/types/models/doctor';

export function peekCachedDoctor(id: string): DoctorProfile | undefined {
  const direct = queryClient.getQueryData<DoctorProfile>(queryKeys.doctors.detail(id));
  if (direct?.id === id) return direct;
  const catalog = HOME_VISIT_CATALOG_DOCTORS.find((doctor) => doctor.id === id);
  if (catalog) return catalog;
  const mock = getMockDoctorById(id);
  if (mock) return mock;
  for (const query of queryClient.getQueryCache().getAll()) {
    const value = query.state.data as PaginatedResponse<DoctorProfile> | DoctorProfile[] | undefined;
    const list = Array.isArray(value) ? value : value?.data;
    if (!Array.isArray(list)) continue;
    const found = list.find((item) => item?.id === id);
    if (found) return found;
  }
  return undefined;
}

export const doctorsService = {
  list: async (filters: DoctorFilters = {}): Promise<PaginatedResponse<DoctorProfile>> => {
    const token = getAuthToken();
    const useMock = env.useMockApi && (!token || token.startsWith('mock-'));
    if (useMock) {
      const mock = await mockDoctorsService.list(filters);
      return { ...mock, data: normalizeDoctorList(mock.data) };
    }
    try {
      const response = await apiClient.get<ApiResponse<PaginatedResponse<DoctorProfile>>>(
        endpoints.doctors.list,
        { params: filters, timeout: 60_000 },
      );
      const payload = response.data.data;
      if (payload?.data?.length) {
        return { ...payload, data: normalizeDoctorList(payload.data) };
      }
      const mock = await mockDoctorsService.list(filters);
      return { ...mock, data: normalizeDoctorList(mock.data) };
    } catch {
      const mock = await mockDoctorsService.list(filters);
      return { ...mock, data: normalizeDoctorList(mock.data) };
    }
  },

  getById: async (id: string): Promise<DoctorProfile> => {
    const local = peekCachedDoctor(id);
    if (local) return normalizeDoctorProfile(local);
    const token = getAuthToken();
    const useMock = env.useMockApi && (!token || token.startsWith('mock-'));
    if (useMock) {
      return normalizeDoctorProfile(await mockDoctorsService.getById(id));
    }
    try {
      const response = await apiClient.get<ApiResponse<DoctorProfile>>(endpoints.doctors.detail(id), {
        timeout: 60_000,
      });
      return normalizeDoctorProfile(response.data.data);
    } catch {
      return normalizeDoctorProfile(await mockDoctorsService.getById(id));
    }
  },

  getAvailability: async (id: string): Promise<DoctorAvailability> => {
    const local = peekCachedDoctor(id);
    try {
      const response = await apiClient.get<ApiResponse<DoctorAvailability>>(
        endpoints.doctors.availability(id),
        { timeout: 4000 },
      );
      return response.data.data;
    } catch {
      if (!local) throw new Error('Could not load availability');
      return {
        doctorId: local.id,
        branchId: local.branchId,
        branchName: local.branchName,
        slotMinutes: 30,
        takenSlots: [],
        slots: [
          { dayOfWeek: 0, startTime: '09:00', endTime: '17:00' },
          { dayOfWeek: 1, startTime: '09:00', endTime: '17:00' },
          { dayOfWeek: 2, startTime: '09:00', endTime: '17:00' },
          { dayOfWeek: 3, startTime: '09:00', endTime: '17:00' },
          { dayOfWeek: 4, startTime: '09:00', endTime: '17:00' },
          { dayOfWeek: 5, startTime: '09:00', endTime: '17:00' },
        ],
      };
    }
  },

  getSpecialties: (): string[] => {
    if (env.useMockApi) return mockDoctorsService.getSpecialties();
    return [];
  },
};
