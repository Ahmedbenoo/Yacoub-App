import { z } from 'zod';

const envSchema = z.object({
  apiUrl: z.string().url(),
  useMockApi: z.boolean(),
  sentryDsn: z.string().optional(),
  enableMonitoring: z.boolean(),
  whatsappOtpEnabled: z.boolean(),
  privacyPolicyUrl: z.string().url(),
  termsOfUseUrl: z.string().url(),
});

function apiSiteOrigin(apiUrl: string): string {
  return apiUrl.replace(/\/api\/v1\/?$/, '');
}

function parseEnv() {
  const apiUrl = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000/api/v1';
  const siteOrigin = apiSiteOrigin(apiUrl);
  const raw = {
    apiUrl,
    useMockApi: process.env.EXPO_PUBLIC_USE_MOCK_API !== 'false',
    sentryDsn: process.env.EXPO_PUBLIC_SENTRY_DSN || undefined,
    enableMonitoring: process.env.EXPO_PUBLIC_ENABLE_MONITORING === 'true',
    whatsappOtpEnabled: process.env.EXPO_PUBLIC_WHATSAPP_OTP_ENABLED === 'true',
    privacyPolicyUrl: process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL ?? `${siteOrigin}/site/privacy.html`,
    termsOfUseUrl: process.env.EXPO_PUBLIC_TERMS_URL ?? `${siteOrigin}/site/terms.html`,
  };

  return envSchema.parse(raw);
}

export const env = parseEnv();
