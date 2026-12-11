import type { Clinic } from '@/shared/types/models';

/** Marker the live API already accepts via replacePhotoUrl until removePhotoIndex is deployed. */
export const DELETED_CLINIC_PHOTO = 'https://clinify.local/deleted-photo';

/** Drop multi-MB data URLs that OOM Android when decoded into Image views. */
export const MAX_SAFE_CLINIC_DATA_IMAGE_CHARS = 400_000;

export function isSafeClinicPhotoUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  if (url.includes('clinify.local/deleted-photo')) return false;
  if (url.startsWith('data:') && url.length > MAX_SAFE_CLINIC_DATA_IMAGE_CHARS) return false;
  return true;
}

export function visibleClinicPhotos(urls?: string[]): string[] {
  return (urls ?? []).filter((url) => isSafeClinicPhotoUrl(url));
}

function localized(locale: string, arabic: string | undefined, fallback: string): string {
  return locale === 'ar' && arabic ? arabic : fallback;
}

export function listingText(value?: string | null): string {
  const text = value?.trim() ?? '';
  if (!text || text === '—' || text === '-') return '';
  return text;
}

export function getClinicName(clinic: Clinic, locale: string): string {
  return localized(locale, clinic.nameAr, clinic.name);
}

export function getClinicDescription(clinic: Clinic, locale: string): string | undefined {
  return localized(locale, clinic.descriptionAr, clinic.description ?? '') || undefined;
}

export function getClinicStreet(clinic: Clinic, locale: string): string {
  return listingText(localized(locale, clinic.address.streetAr, clinic.address.street));
}

export function getClinicAddressLine(clinic: Clinic, locale = 'en'): string {
  const city = listingText(localized(locale, clinic.address.cityAr, clinic.address.city));
  const country = listingText(localized(locale, clinic.address.countryAr, clinic.address.country));
  if (!city) return country;
  if (!country) return city;
  return locale === 'ar' ? `${city}، ${country}` : `${city}, ${country}`;
}
