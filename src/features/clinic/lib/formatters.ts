import type { Clinic } from '@/shared/types/models';

/** Marker the live API already accepts via replacePhotoUrl until removePhotoIndex is deployed. */
export const DELETED_CLINIC_PHOTO = 'https://clinify.local/deleted-photo';

/**
 * Drop oversized inline images before Android decodes them.
 * Live Render can still return multi-MB Baby Clinic data URLs until slim-server deploy lands;
 * keep this under ~120KB. Uploads must compress to the same cap so galleries actually show.
 */
export const MAX_SAFE_CLINIC_DATA_IMAGE_CHARS = 120_000;

/** How many clinic photos patients may keep after sanitizing (cover + gallery). */
export const MAX_PATIENT_CLINIC_PHOTOS = 8;

export function isSafeClinicPhotoUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  if (url.includes('clinify.local/deleted-photo')) return false;
  if (url.startsWith('data:') && url.length > MAX_SAFE_CLINIC_DATA_IMAGE_CHARS) return false;
  return true;
}

export function visibleClinicPhotos(urls?: string[]): string[] {
  return (urls ?? []).filter((url) => isSafeClinicPhotoUrl(url));
}

/**
 * Strip fat `data:image/...` JSON string values from a raw HTTP body BEFORE JSON.parse.
 * Post-parse sanitizing is too late: Axios/RN already materialised multi-MB strings and OOM'd.
 */
export function stripOversizedDataImagesFromJsonText(
  text: string,
  maxChars = MAX_SAFE_CLINIC_DATA_IMAGE_CHARS,
): string {
  if (!text || text.length < maxChars || !text.includes('data:image/')) return text;

  const marker = '"data:image/';
  const parts: string[] = [];
  let cursor = 0;

  while (cursor < text.length) {
    const start = text.indexOf(marker, cursor);
    if (start < 0) {
      parts.push(text.slice(cursor));
      break;
    }

    parts.push(text.slice(cursor, start));
    const contentStart = start + 1; // skip opening quote
    const endQuote = text.indexOf('"', contentStart);
    if (endQuote < 0) {
      parts.push(text.slice(start));
      break;
    }

    const valueLength = endQuote - contentStart;
    if (valueLength > maxChars) {
      parts.push('""');
    } else {
      parts.push(text.slice(start, endQuote + 1));
    }
    cursor = endQuote + 1;
  }

  return parts.join('');
}

/** Deep-clean already-parsed payloads (fallback if a caller bypasses text transform). */
export function stripOversizedDataImagesFromJsonValue<T>(
  value: T,
  maxChars = MAX_SAFE_CLINIC_DATA_IMAGE_CHARS,
): T {
  if (typeof value === 'string') {
    if (value.startsWith('data:image/') && value.length > maxChars) return '' as T;
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => stripOversizedDataImagesFromJsonValue(item, maxChars)) as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      out[key] = stripOversizedDataImagesFromJsonValue(nested, maxChars);
    }
    return out as T;
  }
  return value;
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
