import type { DoctorProfile } from '@/shared/types/models/doctor';

/** Sentinel stored inside `languages` so older APIs that strip `yearsExperience` still persist it. */
export const YEARS_LANGUAGE_PREFIX = '__years:';

export function stripYearsLanguageTag(languages: string[] | undefined): string[] {
  return (languages ?? []).filter((language) => !language.startsWith(YEARS_LANGUAGE_PREFIX));
}

export function readYearsFromLanguages(languages: string[] | undefined, fallback = 0): number {
  const tag = (languages ?? []).find((language) => language.startsWith(YEARS_LANGUAGE_PREFIX));
  if (!tag) return fallback;
  const years = Number(tag.slice(YEARS_LANGUAGE_PREFIX.length));
  if (!Number.isFinite(years)) return fallback;
  return Math.min(60, Math.max(0, Math.round(years)));
}

export function encodeLanguagesWithYears(languages: string[] | undefined, years: number): string[] {
  const cleaned = stripYearsLanguageTag(languages);
  const safeYears = Math.min(60, Math.max(0, Math.round(years)));
  return [...cleaned, `${YEARS_LANGUAGE_PREFIX}${safeYears}`];
}

export function normalizeDoctorProfile(doctor: DoctorProfile): DoctorProfile {
  const languages = stripYearsLanguageTag(doctor.languages);
  const encodedYears = readYearsFromLanguages(doctor.languages, 0);
  const yearsExperience =
    doctor.yearsExperience && doctor.yearsExperience > 0 ? doctor.yearsExperience : encodedYears;

  return {
    ...doctor,
    languages,
    yearsExperience,
    specialty: doctor.specialty?.trim() ? doctor.specialty : doctor.specialty,
  };
}

export function normalizeDoctorList(doctors: DoctorProfile[]): DoctorProfile[] {
  return doctors.map(normalizeDoctorProfile);
}
