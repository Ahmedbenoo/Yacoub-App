import { createElement } from 'react';
import { Platform, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { WebView } from 'react-native-webview';

import { Header } from '@/shared/components/layout/Header';
import { Screen } from '@/shared/components/layout/Screen';
import { Spinner } from '@/shared/components/feedback/Spinner';
import { getPrivacyPolicyUrl, getTermsOfUseUrl } from '@/shared/lib/legal-urls';

interface LegalWebDocumentScreenProps {
  title: string;
  url: string;
}

function LegalDocumentFrame({ title, url }: { title: string; url: string }) {
  if (Platform.OS === 'web') {
    return (
      <View className="min-h-0 w-full flex-1" style={{ minHeight: 480 }}>
        {createElement('iframe', {
          src: url,
          title,
          style: {
            width: '100%',
            height: '100%',
            minHeight: 480,
            border: 'none',
            backgroundColor: 'transparent',
          },
        })}
      </View>
    );
  }

  return (
    <WebView
      source={{ uri: url }}
      startInLoadingState
      renderLoading={() => <Spinner />}
      style={{ flex: 1, backgroundColor: 'transparent' }}
    />
  );
}

export function LegalWebDocumentScreen({ title, url }: LegalWebDocumentScreenProps) {
  return (
    <Screen scroll={false} className="pb-0">
      <Header showBack title={title} titleVariant="titleSm" />
      <View className="min-h-0 flex-1">
        <LegalDocumentFrame title={title} url={url} />
      </View>
    </Screen>
  );
}

export function PrivacyPolicyScreen() {
  const { t } = useTranslation('common');
  return <LegalWebDocumentScreen title={t('settings.privacyPolicy')} url={getPrivacyPolicyUrl()} />;
}

export function TermsOfUseScreen() {
  const { t } = useTranslation('common');
  return <LegalWebDocumentScreen title={t('settings.termsOfUse')} url={getTermsOfUseUrl()} />;
}