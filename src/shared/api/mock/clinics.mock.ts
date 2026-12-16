import type { Clinic, ClinicFilters, PaginatedResponse } from '@/shared/types/models';
import { sleep } from '@/shared/lib/utils';

import { TEST_CLINIC_LOGO_URL } from './clinic-logo';
import { MOCK_CLINIC_IDS } from './constants';

const now = new Date().toISOString();

const mockClinics: Clinic[] = [
  {
    id: MOCK_CLINIC_IDS.MAIN,
    clinicId: MOCK_CLINIC_IDS.MAIN,
    name: 'Clinsync Main Clinic',
    nameAr: 'العيادة الرئيسية',
    slug: 'main-clinic',
    description: 'Full-service primary care clinic with specialists in cardiology, dermatology, and pediatrics.',
    descriptionAr: 'عيادة رعاية أولية فيها تخصصات القلب والجلدية والأطفال.',
    phone: '+20 2 1234 5678',
    email: 'main@clinic.com',
    logoUrl: TEST_CLINIC_LOGO_URL,
    address: {
      street: '15 Tahrir Square',
      streetAr: '15 ميدان التحرير',
      city: 'Cairo',
      cityAr: 'القاهرة',
      country: 'Egypt',
      countryAr: 'مصر',
    },
    isActive: true,
    specialty: 'General Medicine',
    consultationFee: 300,
    openingHours: 'السبت–الخميس، 10:00 ص – 10:00 م',
    locationUrl: 'https://www.google.com/maps/search/?api=1&query=Tahrir+Square+Cairo',
    rating: 4.8,
    reviewCount: 124,
    photoUrls: [
      'https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1516549655169-df83a0774514?auto=format&fit=crop&w=900&q=80',
    ],
    createdAt: now,
    updatedAt: now,
  },
  {
    id: MOCK_CLINIC_IDS.NORTH,
    clinicId: MOCK_CLINIC_IDS.NORTH,
    name: 'North Branch',
    nameAr: 'الفرع الشمالي',
    slug: 'north-branch',
    description: 'North branch offering family medicine and pediatrics.',
    descriptionAr: 'الفرع الشمالي فيه طب أسرة وأطفال.',
    phone: '+20 2 5555 0101',
    email: 'north@clinic.com',
    address: {
      street: '8 Abbas El Akkad',
      streetAr: '8 شارع عباس العقاد',
      city: 'Cairo',
      cityAr: 'القاهرة',
      country: 'Egypt',
      countryAr: 'مصر',
    },
    isActive: true,
    specialty: 'Pediatrics',
    consultationFee: 250,
    openingHours: 'السبت–الخميس، 9:00 ص – 5:00 م',
    locationUrl: 'https://www.google.com/maps/search/?api=1&query=Abbas+El+Akkad+Cairo',
    rating: 4.7,
    reviewCount: 58,
    photoUrls: ['https://images.unsplash.com/photo-1666214280557-f1b5022eb634?auto=format&fit=crop&w=900&q=80'],
    createdAt: now,
    updatedAt: now,
  },
  {
    id: MOCK_CLINIC_IDS.DOWNTOWN,
    clinicId: MOCK_CLINIC_IDS.DOWNTOWN,
    name: 'Downtown Branch',
    nameAr: 'فرع وسط البلد',
    slug: 'downtown-branch',
    description: 'Downtown branch offering orthopedics, internal medicine, and same-day appointments.',
    descriptionAr: 'فرع وسط البلد فيه عظام وباطنة، ومواعيد في نفس اليوم.',
    phone: '+20 2 8765 4321',
    email: 'downtown@clinic.com',
    address: {
      street: '42 Nile Corniche',
      streetAr: '42 كورنيش النيل',
      city: 'Cairo',
      cityAr: 'القاهرة',
      country: 'Egypt',
      countryAr: 'مصر',
    },
    isActive: true,
    specialty: 'Orthopedics',
    consultationFee: 400,
    openingHours: 'كل يوم، 12:00 م – 10:00 م',
    locationUrl: 'https://www.google.com/maps/search/?api=1&query=Nile+Corniche+Cairo',
    rating: 4.6,
    reviewCount: 41,
    photoUrls: ['https://images.unsplash.com/photo-1629909613654-28e377c37b09?auto=format&fit=crop&w=900&q=80'],
    createdAt: now,
    updatedAt: now,
  },
  {
    id: 'clinic-spec-lab-nour',
    clinicId: 'clinic-spec-lab-nour',
    name: 'Al Nour Lab',
    nameAr: 'معمل النور للتحاليل',
    slug: 'clinic-spec-lab-nour',
    phone: '+201571001601',
    email: '',
    address: {
      street: 'Nasr City',
      streetAr: 'مدينة نصر',
      city: 'Cairo',
      cityAr: 'القاهرة',
      country: 'Egypt',
      countryAr: 'مصر',
    },
    isActive: true,
    specialty: 'Clinical Pathology',
    consultationFee: 180,
    openingHours: '٩ صباحاً – ٥ مساءً',
    rating: 4.6,
    reviewCount: 42,
    photoUrls: ['https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?auto=format&fit=crop&w=900&q=80'],
    createdAt: now,
    updatedAt: now,
  },
  {
    id: 'clinic-spec-lab-shifa',
    clinicId: 'clinic-spec-lab-shifa',
    name: 'Al Shifa Lab',
    nameAr: 'معمل الشفاء',
    slug: 'clinic-spec-lab-shifa',
    phone: '+201571001621',
    email: '',
    address: {
      street: 'Heliopolis',
      streetAr: 'مصر الجديدة',
      city: 'Cairo',
      cityAr: 'القاهرة',
      country: 'Egypt',
      countryAr: 'مصر',
    },
    isActive: true,
    specialty: 'Clinical Pathology',
    consultationFee: 200,
    openingHours: '٩ صباحاً – ٥ مساءً',
    rating: 4.5,
    reviewCount: 31,
    photoUrls: ['https://images.unsplash.com/photo-1579154204601-01588f351e67?auto=format&fit=crop&w=900&q=80'],
    createdAt: now,
    updatedAt: now,
  },
  {
    id: 'clinic-spec-lab-borg',
    clinicId: 'clinic-spec-lab-borg',
    name: 'Al Borg Lab',
    nameAr: 'معمل البرج',
    slug: 'clinic-spec-lab-borg',
    phone: '+201571001641',
    email: '',
    address: {
      street: 'Maadi',
      streetAr: 'المعادي',
      city: 'Cairo',
      cityAr: 'القاهرة',
      country: 'Egypt',
      countryAr: 'مصر',
    },
    isActive: true,
    specialty: 'Clinical Pathology',
    consultationFee: 250,
    openingHours: '٩ صباحاً – ٥ مساءً',
    rating: 4.8,
    reviewCount: 88,
    photoUrls: ['https://images.unsplash.com/photo-1582719471384-894fbb16e074?auto=format&fit=crop&w=900&q=80'],
    createdAt: now,
    updatedAt: now,
  },
  {
    id: 'clinic-spec-lab-mokhtabar',
    clinicId: 'clinic-spec-lab-mokhtabar',
    name: 'Al Mokhtabar Lab',
    nameAr: 'معمل المختبر',
    slug: 'clinic-spec-lab-mokhtabar',
    phone: '+201571001661',
    email: '',
    address: {
      street: 'Downtown',
      streetAr: 'وسط البلد',
      city: 'Cairo',
      cityAr: 'القاهرة',
      country: 'Egypt',
      countryAr: 'مصر',
    },
    isActive: true,
    specialty: 'Clinical Pathology',
    consultationFee: 220,
    openingHours: '٩ صباحاً – ٥ مساءً',
    rating: 4.7,
    reviewCount: 64,
    photoUrls: ['https://images.unsplash.com/photo-1532187863486-abf9dbad1b69?auto=format&fit=crop&w=900&q=80'],
    createdAt: now,
    updatedAt: now,
  },
  {
    id: 'clinic-spec-radio-nour',
    clinicId: 'clinic-spec-radio-nour',
    name: 'Al Nour Radiology',
    nameAr: 'مركز النور للأشعة',
    slug: 'clinic-spec-radio-nour',
    phone: '+201571001681',
    email: '',
    address: {
      street: 'Nasr City',
      streetAr: 'مدينة نصر',
      city: 'Cairo',
      cityAr: 'القاهرة',
      country: 'Egypt',
      countryAr: 'مصر',
    },
    isActive: true,
    specialty: 'Radiology',
    consultationFee: 400,
    openingHours: '٩ صباحاً – ٥ مساءً',
    rating: 4.6,
    reviewCount: 39,
    photoUrls: ['https://images.unsplash.com/photo-1516549655169-df83a0774514?auto=format&fit=crop&w=900&q=80'],
    createdAt: now,
    updatedAt: now,
  },
  {
    id: 'clinic-spec-radio-shorouk',
    clinicId: 'clinic-spec-radio-shorouk',
    name: 'Al Shorouk MRI',
    nameAr: 'مركز الشروق للرنين',
    slug: 'clinic-spec-radio-shorouk',
    phone: '+201571001701',
    email: '',
    address: {
      street: 'El Shorouk',
      streetAr: 'الشروق',
      city: 'Cairo',
      cityAr: 'القاهرة',
      country: 'Egypt',
      countryAr: 'مصر',
    },
    isActive: true,
    specialty: 'Radiology',
    consultationFee: 550,
    openingHours: '٩ صباحاً – ٥ مساءً',
    rating: 4.8,
    reviewCount: 52,
    photoUrls: ['https://images.unsplash.com/photo-1530497610245-94d3c16cda28?auto=format&fit=crop&w=900&q=80'],
    createdAt: now,
    updatedAt: now,
  },
  {
    id: 'clinic-spec-radio-asema',
    clinicId: 'clinic-spec-radio-asema',
    name: 'Al Asema Radiology',
    nameAr: 'مركز العاصمة للأشعة',
    slug: 'clinic-spec-radio-asema',
    phone: '+201571001721',
    email: '',
    address: {
      street: 'Fifth Settlement',
      streetAr: 'التجمع الخامس',
      city: 'Cairo',
      cityAr: 'القاهرة',
      country: 'Egypt',
      countryAr: 'مصر',
    },
    isActive: true,
    specialty: 'Radiology',
    consultationFee: 480,
    openingHours: '٩ صباحاً – ٥ مساءً',
    rating: 4.7,
    reviewCount: 47,
    photoUrls: ['https://images.unsplash.com/photo-1559757148-5c350d0d3c56?auto=format&fit=crop&w=900&q=80'],
    createdAt: now,
    updatedAt: now,
  },
  {
    id: 'clinic-spec-radio-masr',
    clinicId: 'clinic-spec-radio-masr',
    name: 'Masr Ultrasound',
    nameAr: 'مركز مصر للموجات الصوتية',
    slug: 'clinic-spec-radio-masr',
    phone: '+201571001741',
    email: '',
    address: {
      street: 'Dokki',
      streetAr: 'الدقي',
      city: 'Cairo',
      cityAr: 'القاهرة',
      country: 'Egypt',
      countryAr: 'مصر',
    },
    isActive: true,
    specialty: 'Radiology',
    consultationFee: 350,
    openingHours: '٩ صباحاً – ٥ مساءً',
    rating: 4.5,
    reviewCount: 28,
    photoUrls: ['https://images.unsplash.com/photo-1666214280557-f1b5022eb634?auto=format&fit=crop&w=900&q=80'],
    createdAt: now,
    updatedAt: now,
  },
];

interface ClinicOrganization {
  id: string;
  name: string;
  ownerUserId: string;
}

const organizations: ClinicOrganization[] = [];

const userClinicIds: Record<string, string[]> = {
  'user-doctor-001': [MOCK_CLINIC_IDS.MAIN],
  'user-patient-001': [MOCK_CLINIC_IDS.MAIN],
  'user-admin-001': [MOCK_CLINIC_IDS.MAIN, MOCK_CLINIC_IDS.NORTH, MOCK_CLINIC_IDS.DOWNTOWN],
  'user-multi-001': [MOCK_CLINIC_IDS.MAIN, MOCK_CLINIC_IDS.NORTH, MOCK_CLINIC_IDS.DOWNTOWN],
  'user-secretary-001': [MOCK_CLINIC_IDS.MAIN],
  'user-doctor-007': [MOCK_CLINIC_IDS.MAIN],
};

function filterClinics(filters: ClinicFilters): Clinic[] {
  let result = mockClinics.filter((clinic) => clinic.isActive);

  if (filters.search) {
    const q = filters.search.toLowerCase();
    result = result.filter(
      (clinic) =>
        clinic.name.toLowerCase().includes(q) ||
        clinic.nameAr?.toLowerCase().includes(q) ||
        clinic.address.city.toLowerCase().includes(q),
    );
  }

  if (filters.city) {
    result = result.filter((clinic) => clinic.address.city === filters.city);
  }

  return result;
}

export function getMockClinicById(id: string): Clinic | undefined {
  return mockClinics.find((clinic) => clinic.id === id);
}

export function listMockClinicsMainFirst(): Clinic[] {
  const active = mockClinics.filter((clinic) => clinic.isActive);
  const main = active.filter((clinic) => clinic.id === MOCK_CLINIC_IDS.MAIN);
  const rest = active.filter((clinic) => clinic.id !== MOCK_CLINIC_IDS.MAIN);
  return [...main, ...rest];
}

export function assignUserClinic(userId: string, clinicId: string) {
  const current = userClinicIds[userId] ?? [];
  if (!current.includes(clinicId)) {
    userClinicIds[userId] = [...current, clinicId];
  }
}

export function listAssignedClinicIds(userId: string): string[] {
  return userClinicIds[userId] ?? [];
}

export function unassignUserClinic(userId: string, clinicId: string) {
  userClinicIds[userId] = (userClinicIds[userId] ?? []).filter((id) => id !== clinicId);
}

function ownerBranchClinics(userId: string): Clinic[] {
  return mockClinics.filter(
    (clinic) =>
      clinic.ownerUserId === userId &&
      (clinic.isActive || clinic.approvalStatus === 'pending') &&
      clinic.specialty !== 'Clinical Pathology' &&
      clinic.specialty !== 'Radiology',
  );
}

function syncOwnerPlaceKind(userId: string) {
  const owned = ownerBranchClinics(userId);
  const asCenter = owned.length > 2;
  let organization = organizations.find((item) => item.ownerUserId === userId);
  if (asCenter && !organization) {
    organization = {
      id: `org-${userId}`,
      name: owned[0]?.name ?? 'مركز',
      ownerUserId: userId,
    };
    organizations.push(organization);
  }
  for (const clinic of owned) {
    clinic.placeKind = asCenter ? 'center' : 'clinic';
    if (asCenter && organization) clinic.organizationId = organization.id;
  }
  if (!asCenter) {
    const index = organizations.findIndex((item) => item.ownerUserId === userId);
    if (index >= 0) organizations.splice(index, 1);
  }
}

export function ownerHasCenter(userId: string): boolean {
  return ownerBranchClinics(userId).length > 2;
}

function buildClinic(input: {
  ownerUserId: string;
  name: string;
  phone: string;
  street: string;
  city: string;
  locationUrl?: string;
  specialty: string;
  openingHours?: string;
  consultationFee?: number;
  organizationId?: string;
}): Clinic {
  const now = new Date().toISOString();
  const id = `clinic-${Date.now()}`;

  return {
    id,
    clinicId: id,
    name: input.name,
    nameAr: input.name,
    slug: id,
    phone: input.phone,
    email: '',
    address: {
      street: input.street,
      streetAr: input.street,
      city: input.city,
      cityAr: input.city,
      country: 'Egypt',
      countryAr: 'مصر',
    },
    isActive: true,
    approvalStatus: 'approved',
    specialty: input.specialty,
    openingHours: input.openingHours?.trim() || undefined,
    consultationFee: input.consultationFee,
    locationUrl: input.locationUrl?.trim() || undefined,
    organizationId: input.organizationId,
    ownerUserId: input.ownerUserId,
    createdAt: now,
    updatedAt: now,
  };
}

export function createOwnedPlace(input: {
  ownerUserId: string;
  placeKind: 'clinic' | 'center' | 'lab' | 'radiology';
  placeName: string;
  clinicName?: string;
  phone: string;
  street: string;
  city: string;
  locationUrl?: string;
  specialty: string;
  openingHours?: string;
  consultationFee?: number;
}): Clinic {
  const clinic = buildClinic({
    ownerUserId: input.ownerUserId,
    name: input.placeName,
    phone: input.phone,
    street: input.street,
    city: input.city,
    locationUrl: input.locationUrl,
    specialty: input.specialty,
    openingHours: input.openingHours,
    consultationFee: input.consultationFee,
  });

  clinic.placeKind = 'clinic';
  mockClinics.push(clinic);
  assignUserClinic(input.ownerUserId, clinic.id);
  syncOwnerPlaceKind(input.ownerUserId);
  return clinic;
}

export function addClinicForOwner(input: {
  ownerUserId: string;
  name: string;
  phone: string;
  street: string;
  city: string;
  locationUrl?: string;
  specialty: string;
}): Clinic {
  const ownsClinic = mockClinics.some((clinic) => clinic.ownerUserId === input.ownerUserId);
  if (!ownsClinic) {
    throw { code: 'NOT_A_CENTER', message: 'Only a clinic owner can add another branch' };
  }

  const clinic = buildClinic({
    ...input,
  });
  clinic.isActive = false;
  clinic.approvalStatus = 'pending';
  clinic.placeKind = 'clinic';
  mockClinics.push(clinic);
  assignUserClinic(input.ownerUserId, clinic.id);
  syncOwnerPlaceKind(input.ownerUserId);
  return clinic;
}

export function ownerClinicCount(ownerUserId: string): number {
  return mockClinics.filter(
    (clinic) => clinic.ownerUserId === ownerUserId && clinic.approvalStatus !== 'pending',
  ).length;
}

export function listPendingClinics(ownerUserId: string): Clinic[] {
  return mockClinics.filter(
    (clinic) => clinic.ownerUserId === ownerUserId && clinic.approvalStatus === 'pending',
  );
}

export function approveClinic(id: string): Clinic {
  const clinic = mockClinics.find((item) => item.id === id);
  if (!clinic) throw { code: 'NOT_FOUND', message: 'Clinic not found' };
  clinic.isActive = true;
  clinic.approvalStatus = 'approved';
  clinic.updatedAt = new Date().toISOString();
  if (clinic.ownerUserId) syncOwnerPlaceKind(clinic.ownerUserId);
  return clinic;
}

export function updateClinicListing(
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
): Clinic {
  const clinic = mockClinics.find((item) => item.id === clinicId);
  if (!clinic) throw { code: 'NOT_FOUND', message: 'Clinic not found' };
  if (patch.openingHours !== undefined) clinic.openingHours = patch.openingHours.trim() || undefined;
  if (patch.consultationFee !== undefined) clinic.consultationFee = patch.consultationFee ?? undefined;
  if (patch.locationUrl !== undefined) clinic.locationUrl = patch.locationUrl.trim() || undefined;
  if (patch.street !== undefined) clinic.address.street = patch.street.trim();
  if (patch.city !== undefined) clinic.address.city = patch.city.trim();
  if (patch.specialty !== undefined) clinic.specialty = patch.specialty.trim() || undefined;
  if (patch.photoUrl) clinic.photoUrls = [...(clinic.photoUrls ?? []), patch.photoUrl];
  if (patch.replacePhotoUrl && patch.replacePhotoIndex != null) {
    const photos = [...(clinic.photoUrls ?? [])];
    if (patch.replacePhotoIndex >= 0 && patch.replacePhotoIndex < photos.length) {
      photos[patch.replacePhotoIndex] = patch.replacePhotoUrl;
      clinic.photoUrls = photos;
    }
  }
  if (patch.removePhotoIndex != null) {
    const photos = [...(clinic.photoUrls ?? [])];
    if (patch.removePhotoIndex >= 0 && patch.removePhotoIndex < photos.length) {
      clinic.photoUrls = photos.filter((_, index) => index !== patch.removePhotoIndex);
    }
  }
  if (patch.clearLogo) clinic.logoUrl = undefined;
  if (patch.coverUrl) {
    const photos = clinic.photoUrls ?? [];
    clinic.photoUrls = photos.length ? [patch.coverUrl, ...photos.slice(1)] : [patch.coverUrl];
  }
  clinic.updatedAt = new Date().toISOString();
  return clinic;
}

export function setClinicLogo(clinicId: string, logoUrl: string): Clinic {
  const clinic = mockClinics.find((item) => item.id === clinicId);
  if (!clinic) throw { code: 'NOT_FOUND', message: 'Clinic not found' };
  clinic.logoUrl = logoUrl;
  clinic.updatedAt = new Date().toISOString();
  return clinic;
}

export function searchClinicsSync(filters: ClinicFilters = {}): PaginatedResponse<Clinic> {
  const filtered = filterClinics(filters);
  const page = filters.page ?? 1;
  const limit = filters.limit ?? 20;
  const start = (page - 1) * limit;
  return {
    data: filtered.slice(start, start + limit),
    meta: {
      page,
      limit,
      total: filtered.length,
      totalPages: Math.max(1, Math.ceil(filtered.length / limit)),
    },
  };
}

export const mockClinicsService = {
  async listForUser(userId: string): Promise<Clinic[]> {
    await sleep(300);
    syncOwnerPlaceKind(userId);
    const ids = listAssignedClinicIds(userId);
    return mockClinics.filter((clinic) => ids.includes(clinic.id) && clinic.isActive);
  },

  async search(filters: ClinicFilters = {}): Promise<PaginatedResponse<Clinic>> {
    return searchClinicsSync(filters);
  },

  async getById(id: string): Promise<Clinic | null> {
    return mockClinics.find((clinic) => clinic.id === id) ?? null;
  },

  getCities: (): string[] => [...new Set(mockClinics.map((clinic) => clinic.address.city))],
};
