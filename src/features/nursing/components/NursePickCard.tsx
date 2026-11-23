import { Pressable, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Avatar } from '@/shared/components/ui/Avatar';
import { Card } from '@/shared/components/ui/Card';
import { Icon } from '@/shared/components/ui/Icon';
import { Text } from '@/shared/components/ui/Text';
import { HrefPressable } from '@/shared/navigation/HrefPressable';
import type { Href } from 'expo-router';
import type { NurseProfile } from '@/shared/types/models/nursing';

export function NursePickCard({
  nurse,
  href,
  selected,
  onPress,
}: {
  nurse: NurseProfile;
  href?: Href;
  selected?: boolean;
  onPress?: () => void;
}) {
  const { t } = useTranslation('nursing');
  const rating = nurse.rating ? nurse.rating.toFixed(1) : '—';
  const body = (
    <View className="flex-row items-center gap-3">
      <Avatar firstName={nurse.firstName} lastName={nurse.lastName} size="md" />
      <View className="min-w-0 flex-1 gap-1">
        <Text variant="titleSm" numberOfLines={1}>
          {nurse.firstName} {nurse.lastName}
        </Text>
        <Text variant="caption" muted numberOfLines={2}>
          {nurse.bio ?? t('trustedNurse')}
        </Text>
        <View className="flex-row items-center gap-3">
          <View className="flex-row items-center gap-1">
            <Icon name="star" size={14} color="#F59E0B" />
            <Text variant="caption">
              {rating}
              {nurse.reviewCount ? ` (${nurse.reviewCount})` : ''}
            </Text>
          </View>
          {nurse.yearsExperience ? (
            <Text variant="caption" muted>
              {t('yearsExperience', { years: nurse.yearsExperience })}
            </Text>
          ) : null}
        </View>
      </View>
    </View>
  );

  if (href) {
    return (
      <Card className="p-0">
        <HrefPressable href={href} className="p-4 active:opacity-80">
          {body}
        </HrefPressable>
      </Card>
    );
  }

  return (
    <Pressable accessibilityRole="button" onPress={onPress}>
      <Card className={selected ? 'border-2 border-primary-600' : undefined}>{body}</Card>
    </Pressable>
  );
}
