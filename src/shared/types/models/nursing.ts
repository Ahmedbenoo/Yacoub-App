import type { HomeNursingStatus, NurseVerification } from '@/shared/types/enums';

export interface HomeNursingRequest {
  id: string;
  patientUserId: string;
  patientName: string;
  patientPhone?: string;
  serviceId: string;
  serviceIds?: string[];
  address: string;
  scheduledAt: string;
  status: HomeNursingStatus;
  priceMin?: number;
  priceMax?: number;
  price?: number;
  patientNotified: boolean;
  nurseUserId?: string;
  nurseName?: string;
  preferredNurseUserId?: string;
  preferredNurseName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface NurseProfile {
  userId: string;
  email: string;
  phone?: string;
  firstName: string;
  lastName: string;
  proof: string;
  verification: NurseVerification;
  rating?: number;
  reviewCount?: number;
  yearsExperience?: number;
  bio?: string;
  gender?: 'male' | 'female';
  createdAt: string;
}

export interface StaffSuggestion {
  id: string;
  name: string;
  rating: number;
  available: boolean;
}

export interface StaffSuggestionSet {
  preferred?: StaffSuggestion;
  sameRating: StaffSuggestion[];
  lowerRating: StaffSuggestion[];
}

export interface CreateHomeNursingRequestPayload {
  patientUserId: string;
  patientName: string;
  patientPhone?: string;
  serviceId: string;
  serviceIds: string[];
  address: string;
  scheduledAt: string;
  preferredNurseUserId?: string;
}

export interface RegisterNursePayload {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  password: string;
  proof: string;
}
