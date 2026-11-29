import * as Location from 'expo-location';
import { Platform } from 'react-native';

import { DEFAULT_MAP_CENTER } from '@/shared/lib/map-picker-html';

export { DEFAULT_MAP_CENTER };

export async function getCurrentCoordinates(): Promise<{ latitude: number; longitude: number }> {
  if (Platform.OS !== 'web') {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') throw new Error('denied');
    const position = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.High,
    });
    return {
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
    };
  }

  const geo = globalThis.navigator?.geolocation;
  if (!geo?.getCurrentPosition) {
    throw new Error('unavailable');
  }

  return new Promise((resolve, reject) => {
    geo.getCurrentPosition(
      (position) =>
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        }),
      () => reject(new Error('denied')),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30_000 },
    );
  });
}

export function googleMapsLinkFor(latitude: number, longitude: number) {
  return `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;
}

export function mapsLinkFor(latitude: number, longitude: number) {
  return googleMapsLinkFor(latitude, longitude);
}

export function parseLocationUrl(url: string): { latitude: number; longitude: number } | null {
  const trimmed = url.trim();
  if (!trimmed) return null;

  const queryMatch = trimmed.match(/[?&]query=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/i);
  if (queryMatch) {
    const latitude = Number(queryMatch[1]);
    const longitude = Number(queryMatch[2]);
    if (Number.isFinite(latitude) && Number.isFinite(longitude)) return { latitude, longitude };
  }

  const qMatch = trimmed.match(/[?&]q=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/i);
  if (qMatch) {
    const latitude = Number(qMatch[1]);
    const longitude = Number(qMatch[2]);
    if (Number.isFinite(latitude) && Number.isFinite(longitude)) return { latitude, longitude };
  }

  const atMatch = trimmed.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (atMatch) {
    const latitude = Number(atMatch[1]);
    const longitude = Number(atMatch[2]);
    if (Number.isFinite(latitude) && Number.isFinite(longitude)) return { latitude, longitude };
  }

  return null;
}

export function resolveMapCenter(url: string) {
  return parseLocationUrl(url) ?? DEFAULT_MAP_CENTER;
}

export function formatLocationAddress(latitude: number, longitude: number, currentLabel: string) {
  return `${currentLabel} (${latitude.toFixed(5)}, ${longitude.toFixed(5)})\n${mapsLinkFor(latitude, longitude)}`;
}
