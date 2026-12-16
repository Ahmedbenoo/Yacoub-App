import { Pressable, type PressableProps } from 'react-native';
import { type Href } from 'expo-router';

import { usePushOnce } from '@/shared/navigation/push-once';

interface HrefPressableProps extends Omit<PressableProps, 'onPress'> {
  href?: Href;
  onPress?: PressableProps['onPress'];
}

export function HrefPressable({
  href,
  onPress,
  disabled,
  accessibilityRole,
  ...props
}: HrefPressableProps) {
  const interactive = Boolean(href || onPress);
  const pushOnce = usePushOnce();

  return (
    <Pressable
      {...props}
      disabled={disabled ?? !interactive}
      accessibilityRole={accessibilityRole ?? (interactive ? 'button' : undefined)}
      onPress={(event) => {
        onPress?.(event);
        if (href) {
          pushOnce(href);
        }
      }}
    />
  );
}
