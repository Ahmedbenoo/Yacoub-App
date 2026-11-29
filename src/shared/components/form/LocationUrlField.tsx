import { useMemo, useState } from 'react';
import { View } from 'react-native';
import Toast from 'react-native-toast-message';

import { MapLocationPickerModal } from '@/shared/components/form/MapLocationPickerModal';
import { Button } from '@/shared/components/ui/Button';
import { Input } from '@/shared/components/ui/Input';
import { getCurrentCoordinates, googleMapsLinkFor, resolveMapCenter } from '@/shared/lib/current-location';

interface LocationUrlFieldProps {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
}

export function LocationUrlField({ label, value, onChangeText, placeholder }: LocationUrlFieldProps) {
  const [mapOpen, setMapOpen] = useState(false);
  const [locating, setLocating] = useState(false);
  const mapCenter = useMemo(() => resolveMapCenter(value), [value]);

  const useCurrentLocation = async () => {
    setLocating(true);
    try {
      const coords = await getCurrentCoordinates();
      onChangeText(googleMapsLinkFor(coords.latitude, coords.longitude));
      Toast.show({ type: 'success', text1: 'تم تحديد موقعك الحالي' });
    } catch {
      Toast.show({ type: 'error', text1: 'لم نتمكن من الوصول لموقعك — تأكد من السماح بالموقع' });
    } finally {
      setLocating(false);
    }
  };

  return (
    <View className="gap-2">
      <Input
        label={label}
        value={value}
        onChangeText={onChangeText}
        autoCapitalize="none"
        placeholder={placeholder ?? 'https://maps.google.com/...'}
        style={{ writingDirection: 'ltr' }}
      />
      <View className="flex-row gap-2">
        <Button
          title="موقعي الحالي"
          variant="outline"
          className="flex-1"
          loading={locating}
          onPress={() => void useCurrentLocation()}
        />
        <Button title="اختيار على الخريطة" variant="outline" className="flex-1" onPress={() => setMapOpen(true)} />
      </View>
      {mapOpen ? (
        <MapLocationPickerModal
          visible={mapOpen}
          initial={mapCenter}
          onClose={() => setMapOpen(false)}
          onConfirm={(url) => {
            onChangeText(url);
            Toast.show({ type: 'success', text1: 'تم اختيار الموقع من الخريطة' });
          }}
        />
      ) : null}
    </View>
  );
}