import { useQuery } from '@tanstack/react-query';

import { clinicsService, peekCachedClinic } from '@/features/clinic/services/clinics.service';
import { getMockClinicById, searchClinicsSync } from '@/shared/api/mock/clinics.mock';
import { queryKeys } from '@/shared/api/query-keys';
import type { ClinicFilters } from '@/shared/types/models';

export function useClinicsSearchQuery(filters: ClinicFilters = {}) {
  return useQuery({
    queryKey: queryKeys.clinics.search(filters as Record<string, unknown>),
    queryFn: () => clinicsService.search(filters),
    placeholderData: () => searchClinicsSync({ ...filters, limit: 50 }),
    staleTime: 0,
    refetchOnMount: 'always',
    retry: 0,
  });
}

export function useClinicDetailQuery(id: string) {
  return useQuery({
    queryKey: queryKeys.clinics.detail(id),
    queryFn: () => clinicsService.getById(id),
    enabled: Boolean(id),
    placeholderData: () => getMockClinicById(id) ?? peekCachedClinic(id),
    staleTime: 1000 * 60 * 10,
    retry: 0,
  });
}

export function useClinicCities() {
  return useQuery({
    queryKey: queryKeys.clinics.search({ cities: true }),
    queryFn: () => clinicsService.getCities(),
    staleTime: 1000 * 60 * 10,
  });
}
