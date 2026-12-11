import { env } from '@/config/env';
import { apiClient, normalizeApiError } from '@/shared/api/client';
import {
  approveClinic,
  getMockClinicById,
  listPendingClinics,
  mockClinicsService,
  ownerHasCenter,
  searchClinicsSync,
  setClinicLogo,
  updateClinicListing,
} from '@/shared/api/mock/clinics.mock';
import { mockDoctorsService } from '@/shared/api/mock/doctors.mock';
import { endpoints } from '@/shared/api/endpoints';
import { queryKeys } from '@/shared/api/query-keys';
import { isSafeClinicPhotoUrl } from '@/features/clinic/lib/formatters';
import { queryClient } from '@/shared/lib/query-client';
import { getAuthToken } from '@/shared/stores';
import { UserRole } from '@/shared/types/enums';
import type { ApiResponse, Clinic, ClinicFilters, PaginatedResponse } from '@/shared/types/models';
import type { AddOwnerClinicPayload } from '@/shared/types/models/admin';
import { ownerRegistrationMock } from '@/shared/api/mock/owner-registration.mock';

function usesRealClinicApi(): boolean {
  const token = getAuthToken();
  return !env.useMockApi || Boolean(token && !token.startsWith('mock-'));
}

// Clinic payloads include the cover, logo, and gallery. On Render that response
// can take well over the old 4s cutoff, which made the app treat the clinic as missing.
const CLINIC_REQUEST_TIMEOUT_MS = 60_000;

function isLabOrRadiologyClinic(clinic: Clinic) {
  return clinic.specialty === 'Clinical Pathology' || clinic.specialty === 'Radiology';
}

function emptyClinicPage(filters: ClinicFilters = {}): PaginatedResponse<Clinic> {
  const page = filters.page ?? 1;
  const limit = filters.limit ?? 20;
  return { data: [], meta: { page, limit, total: 0, totalPages: 1 } };
}

/** Drop oversized inline images before they enter React Query / Image views. */
function sanitizeClinic(clinic: Clinic): Clinic {
  // Cap gallery size: even "safe" data URLs add up when several decode at once on low-RAM phones.
  const photoUrls = (clinic.photoUrls ?? []).filter((url) => isSafeClinicPhotoUrl(url)).slice(0, 2);
  const logoUrl = isSafeClinicPhotoUrl(clinic.logoUrl) ? clinic.logoUrl : undefined;
  const photosUnchanged =
    photoUrls.length === (clinic.photoUrls?.length ?? 0) &&
    photoUrls.every((url, index) => url === clinic.photoUrls?.[index]);
  if (photosUnchanged && logoUrl === clinic.logoUrl) return clinic;
  return { ...clinic, photoUrls, logoUrl };
}

function sanitizeClinicPage(page: PaginatedResponse<Clinic>): PaginatedResponse<Clinic> {
  return { ...page, data: page.data.map(sanitizeClinic) };
}

function mergeLabAndRadiologyCatalog(page: PaginatedResponse<Clinic>): PaginatedResponse<Clinic> {
  // Only used for the offline mock catalog. Live API results must not mix in demo clinics.
  if (usesRealClinicApi()) return page;
  const extras = searchClinicsSync({ limit: 50 }).data.filter(
    (clinic) => isLabOrRadiologyClinic(clinic) && !page.data.some((item) => item.id === clinic.id),
  );
  if (!extras.length) return page;
  const data = [...page.data, ...extras];
  return {
    data,
    meta: { ...page.meta, total: data.length, limit: Math.max(page.meta.limit, data.length) },
  };
}

export function peekCachedClinic(id: string): Clinic | undefined {
  const direct = queryClient.getQueryData<Clinic>(queryKeys.clinics.detail(id));
  if (direct?.id === id) return direct;
  for (const query of queryClient.getQueryCache().getAll()) {
    const value = query.state.data as PaginatedResponse<Clinic> | Clinic[] | undefined;
    const list = Array.isArray(value) ? value : value?.data;
    if (!Array.isArray(list)) continue;
    const found = list.find((item) => item?.id === id);
    if (found) return found;
  }
  return undefined;
}

export const clinicsService = {
  listForUser: async (userId: string, role?: UserRole | null): Promise<Clinic[]> => {
    if (!usesRealClinicApi()) {
      const clinics = await mockClinicsService.listForUser(userId);
      if (role !== UserRole.DOCTOR) return clinics;
      const memberIds = mockDoctorsService.listMembershipClinicIds(userId);
      if (!memberIds.length) return clinics;
      return clinics.filter((clinic) => memberIds.includes(clinic.id));
    }
    const response = await apiClient.get<ApiResponse<Clinic[]>>(endpoints.clinics.list, {
      timeout: CLINIC_REQUEST_TIMEOUT_MS,
    });
    return (response.data.data ?? []).map(sanitizeClinic);
  },

  search: async (filters: ClinicFilters = {}): Promise<PaginatedResponse<Clinic>> => {
    if (!usesRealClinicApi()) return mockClinicsService.search(filters);
    const response = await apiClient.get<ApiResponse<PaginatedResponse<Clinic>>>(
      endpoints.clinics.search,
      { params: filters, timeout: CLINIC_REQUEST_TIMEOUT_MS },
    );
    const payload = response.data.data;
    if (Array.isArray(payload)) {
      return sanitizeClinicPage({
        data: payload,
        meta: { page: 1, limit: payload.length, total: payload.length, totalPages: 1 },
      });
    }
    if (payload?.data) return sanitizeClinicPage(payload);
    return emptyClinicPage(filters);
  },

  remove: async (id: string): Promise<void> => {
    await apiClient.delete(endpoints.clinics.detail(id));
  },

  getById: async (id: string): Promise<Clinic | null> => {
    if (!usesRealClinicApi()) {
      return getMockClinicById(id) ?? peekCachedClinic(id) ?? (await mockClinicsService.getById(id));
    }
    try {
      const response = await apiClient.get<ApiResponse<Clinic>>(endpoints.clinics.detail(id), {
        timeout: CLINIC_REQUEST_TIMEOUT_MS,
      });
      return response.data.data ? sanitizeClinic(response.data.data) : null;
    } catch (error) {
      if (normalizeApiError(error).code === 'NOT_FOUND') return null;
      throw error;
    }
  },

  getCities: async (): Promise<string[]> => {
    const response = await apiClient.get<ApiResponse<string[]>>(endpoints.clinics.cities);
    return response.data.data;
  },

  ownerHasCenter: (userId: string): boolean => {
    if (!userId) return false;
    if (env.useMockApi) return ownerHasCenter(userId);
    // Live: allow opening add-branch; API enforces ownership.
    return true;
  },

  listPending: async (ownerUserId: string): Promise<Clinic[]> => {
    if (!usesRealClinicApi()) return listPendingClinics(ownerUserId);
    const response = await apiClient.get<ApiResponse<Clinic[]>>(endpoints.clinics.pending);
    return response.data.data;
  },

  approve: async (id: string): Promise<Clinic> => {
    if (!usesRealClinicApi()) return approveClinic(id);
    const response = await apiClient.post<ApiResponse<Clinic>>(endpoints.clinics.detail(id));
    return response.data.data;
  },

  updateListing: async (
    clinicId: string,
    patch: {
      openingHours?: string;
      consultationFee?: number | null;
      locationUrl?: string;
      photoUrl?: string;
      coverUrl?: string;
      replacePhotoIndex?: number;
      replacePhotoUrl?: string;
      removePhotoIndex?: number;
      clearLogo?: boolean;
      street?: string;
      city?: string;
      specialty?: string;
    },
  ): Promise<Clinic> => {
    if (!usesRealClinicApi()) return updateClinicListing(clinicId, patch);
    const response = await apiClient.patch<ApiResponse<Clinic>>(endpoints.clinics.detail(clinicId), patch);
    return sanitizeClinic(response.data.data!);
  },

  setLogo: async (clinicId: string, logoUrl: string): Promise<Clinic> => {
    if (!usesRealClinicApi()) return setClinicLogo(clinicId, logoUrl);
    const response = await apiClient.patch<ApiResponse<Clinic>>(endpoints.clinics.detail(clinicId), {
      logoUrl,
    });
    return sanitizeClinic(response.data.data!);
  },

  addClinic: async (ownerUserId: string, payload: AddOwnerClinicPayload): Promise<Clinic> => {
    if (!usesRealClinicApi()) return ownerRegistrationMock.addClinic(ownerUserId, payload);
    const response = await apiClient.post<ApiResponse<Clinic>>(endpoints.clinics.list, payload);
    return sanitizeClinic(response.data.data!);
  },
};
