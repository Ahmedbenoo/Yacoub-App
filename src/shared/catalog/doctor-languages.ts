/** Canonical language values stored on doctor profiles (English keys). */
export const DOCTOR_LANGUAGES = ['Arabic', 'English', 'French'] as const;

export type DoctorLanguage = (typeof DOCTOR_LANGUAGES)[number];
