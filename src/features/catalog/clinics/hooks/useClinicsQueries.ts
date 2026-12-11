import { useQuery } from '@tanstack/react-query';

import { env } from '@/config/env';
import { clinicsService, peekCachedClinic } from '@/features/clinic/services/clinics.service';
import { getMockClinicById, searchClinicsSync } from '@/shared/api/mock/clinics.mock';
import { queryKeys } from '@/shared/api/query-keys';
import type { ClinicFilters } from '@/shared/types/models';

export function useClinicsSearchQuery(filters: ClinicFilters = {}) {
  return useQuery({
    queryKey: queryKeys.clinics.search(filters as Record<string, unknown>),
    queryFn: () => clinicsService.search(filters),
    // Never flash demo clinics while the live API is loading.
    placeholderData: env.useMockApi ? () => searchClinicsSync({ ...filters, limit: 50 }) : undefined,
    // Persist + warm catalog should paint immediately; refresh in the background.
    staleTime: 1000 * 60 * 5,
    refetchOnMount: true,
    retry: 1,
  });
}

export function useClinicDetailQuery(id: string) {
  return useQuery({
    queryKey: queryKeys.clinics.detail(id),
    queryFn: () => clinicsService.getById(id),
    enabled: Boolean(id),
    placeholderData: () => (env.useMockApi ? getMockClinicById(id) : undefined) ?? peekCachedClinic(id),
    staleTime: 1000 * 60 * 10,
    retry: 1,
  });
}

export function useClinicCities() {
  return useQuery({
    queryKey: queryKeys.clinics.search({ cities: true }),
    queryFn: () => clinicsService.getCities(),
    staleTime: 1000 * 60 * 10,
  });
}
