export const YEARS_LANGUAGE_PREFIX = '__years:';

export function stripYearsLanguageTag(languages: string[]): string[] {
  return languages.filter((language) => !language.startsWith(YEARS_LANGUAGE_PREFIX));
}

export function readYearsFromLanguages(languages: string[], fallback = 0): number {
  const tag = languages.find((language) => language.startsWith(YEARS_LANGUAGE_PREFIX));
  if (!tag) return fallback;
  const years = Number(tag.slice(YEARS_LANGUAGE_PREFIX.length));
  if (!Number.isFinite(years)) return fallback;
  return Math.min(60, Math.max(0, Math.round(years)));
}

export function encodeLanguagesWithYears(languages: string[], years: number): string[] {
  const cleaned = stripYearsLanguageTag(languages);
  const safeYears = Math.min(60, Math.max(0, Math.round(years)));
  return [...cleaned, `${YEARS_LANGUAGE_PREFIX}${safeYears}`];
}

export function resolveYearsExperience(columnYears: number, languages: string[]): number {
  if (columnYears > 0) return columnYears;
  return readYearsFromLanguages(languages, 0);
}
