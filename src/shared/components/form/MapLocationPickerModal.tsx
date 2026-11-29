import { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, Platform, Pressable, View } from 'react-native';
import { WebView } from 'react-native-webview';
import Toast from 'react-native-toast-message';

import { Button } from '@/shared/components/ui/Button';
import { Text } from '@/shared/components/ui/Text';
import { cn } from '@/shared/lib/utils';
import { useResolvedColorScheme } from '@/shared/hooks/useTheme';
import { buildMapPickerHtml } from '@/shared/lib/map-picker-html';
import { googleMapsLinkFor } from '@/shared/lib/current-location';

type Coords = { latitude: number; longitude: number };

interface MapLocationPickerModalProps {
  visible: boolean;
  initial: Coords;
  onClose: () => void;
  onConfirm: (url: string) => void;
}

function loadLeaflet(): Promise<void> {
  if (typeof document === 'undefined') return Promise.reject(new Error('no-document'));
  if ((globalThis as { L?: unknown }).L) return Promise.resolve();

  return new Promise((resolve, reject) => {
    if (!document.querySelector('link[data-leaflet-css]')) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      link.setAttribute('data-leaflet-css', '1');
      document.head.appendChild(link);
    }

    const existing = document.querySelector('script[data-leaflet-js]');
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
    script.setAttribute('data-leaflet-js', '1');
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('map-load'));
    document.head.appendChild(script);
  });
}

function WebLeafletMap({ center, onPick }: { center: Coords; onPick: (coords: Coords) => void }) {
  const containerRef = useRef<View>(null);
  const mapRef = useRef<{ remove: () => void } | null>(null);
  const onPickRef = useRef(onPick);
  onPickRef.current = onPick;

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    let disposed = false;

    void (async () => {
      try {
        await loadLeaflet();
        if (disposed) return;
        const node = containerRef.current as unknown as HTMLDivElement | null;
        if (!node) return;

        // Leaflet is injected from CDN on web only.
        const L = (globalThis as { L?: Record<string, unknown> }).L as {
          map: (el: HTMLElement) => {
            setView: (c: number[], z: number) => void;
            on: (e: string, h: (ev: { latlng: { lat: number; lng: number } }) => void) => void;
            remove: () => void;
          };
          tileLayer: (u: string, o: object) => { addTo: (m: unknown) => unknown };
          marker: (c: number[]) => { addTo: (m: unknown) => { setLatLng: (p: { lat: number; lng: number }) => void } };
        };
        if (!L) throw new Error('map-load');
        mapRef.current?.remove();
        const map = L.map(node);
        map.setView([center.latitude, center.longitude], 14);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
          attribution: '&copy; OpenStreetMap',
        }).addTo(map);
        const marker = L.marker([center.latitude, center.longitude]).addTo(map);
        map.on('click', (event) => {
          marker.setLatLng(event.latlng);
          onPickRef.current({ latitude: event.latlng.lat, longitude: event.latlng.lng });
        });
        mapRef.current = map;
      } catch {
        Toast.show({ type: 'error', text1: 'تعذر تحميل الخريطة' });
      }
    })();

    return () => {
      disposed = true;
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, [center.latitude, center.longitude]);

  return <View ref={containerRef} className="w-full overflow-hidden rounded-2xl" style={{ height: 320 }} />;
}

export function MapLocationPickerModal({ visible, initial, onClose, onConfirm }: MapLocationPickerModalProps) {
  const isDark = useResolvedColorScheme() === 'dark';
  const [picked, setPicked] = useState<Coords>(initial);
  const html = useMemo(
    () => buildMapPickerHtml(initial.latitude, initial.longitude),
    [initial.latitude, initial.longitude],
  );

  useEffect(() => {
    if (visible) setPicked(initial);
  }, [visible, initial.latitude, initial.longitude]);

  const confirm = () => {
    onConfirm(googleMapsLinkFor(picked.latitude, picked.longitude));
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable className="flex-1 justify-end bg-black/45" onPress={onClose}>
        <Pressable
          className={cn('rounded-t-3xl px-5 pb-8 pt-4', isDark ? 'bg-slate-900' : 'bg-white')}
          onPress={(event) => event.stopPropagation()}
        >
          <Text variant="titleSm" className="mb-1 text-center">
            اختيار الموقع على الخريطة
          </Text>
          <Text variant="caption" muted className="mb-3 text-center">
            اضغط على الخريطة لتحديد مكان العيادة
          </Text>

          {Platform.OS === 'web' ? (
            <WebLeafletMap center={initial} onPick={setPicked} />
          ) : (
            <View style={{ height: 320, borderRadius: 16, overflow: 'hidden' }}>
              <WebView
                originWhitelist={['*']}
                source={{ html }}
                onMessage={(event) => {
                  try {
                    const data = JSON.parse(event.nativeEvent.data) as { lat: number; lng: number };
                    if (Number.isFinite(data.lat) && Number.isFinite(data.lng)) {
                      setPicked({ latitude: data.lat, longitude: data.lng });
                    }
                  } catch {
                    /* ignore */
                  }
                }}
                style={{ flex: 1 }}
              />
            </View>
          )}

          <Text variant="caption" muted className="mt-2 text-center">
            {picked.latitude.toFixed(5)}, {picked.longitude.toFixed(5)}
          </Text>

          <View className="mt-4 flex-row gap-2">
            <Button title="إلغاء" variant="outline" className="flex-1" onPress={onClose} />
            <Button title="تأكيد الموقع" className="flex-1" onPress={confirm} />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}