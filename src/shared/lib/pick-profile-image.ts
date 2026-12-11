import { Platform } from 'react-native';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

const DEFAULT_GALLERY_LIMIT = 12;
/** Keep clinic cover/gallery data URLs phone-safe for Render Postgres + list JSON. */
const MAX_DATA_IMAGE_CHARS = 350_000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

async function compressOnWeb(uri: string): Promise<string> {
  if (typeof document === 'undefined') return uri;

  const image = await withTimeout(
    new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new window.Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error('Could not read the photo'));
      element.src = uri;
    }),
    6000,
  );

  const scale = Math.min(1, 1280 / Math.max(image.width, image.height, 1));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Could not prepare the photo');
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.55);
}

async function compressProfileImage(uri: string): Promise<string | null> {
  if (uri.startsWith('data:image/') && uri.length <= MAX_DATA_IMAGE_CHARS) return uri;

  try {
    if (Platform.OS === 'web') {
      const compressed = await compressOnWeb(uri);
      return compressed.length <= MAX_DATA_IMAGE_CHARS * 1.2 ? compressed : null;
    }

    const result = await withTimeout(
      manipulateAsync(uri, [{ resize: { width: 1280 } }], {
        compress: 0.55,
        format: SaveFormat.JPEG,
        base64: true,
      }),
      8000,
    );

    if (!result.base64) return null;
    const dataUrl = `data:image/jpeg;base64,${result.base64}`;
    return dataUrl.length <= MAX_DATA_IMAGE_CHARS * 1.2 ? dataUrl : null;
  } catch {
    return null;
  }
}

async function imageAssetToUrl(asset: ImagePicker.ImagePickerAsset): Promise<string | null> {
  const source = asset.uri ?? (asset.base64 ? `data:${asset.mimeType ?? 'image/jpeg'};base64,${asset.base64}` : null);
  if (!source) return null;
  return compressProfileImage(source);
}

/** صورة واحدة مع قص (لوجو، غلاف، أفاتار). */
export async function pickProfileImage(aspect: [number, number] = [1, 1]): Promise<string | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect,
    quality: 0.7,
    base64: false,
  });

  if (result.canceled || !result.assets[0]) {
    return null;
  }

  return imageAssetToUrl(result.assets[0]);
}

/** أكثر من صورة للمعرض (من غير قص — القص مع التعدد مش مدعوم في المعرض). */
export async function pickGalleryImages(limit = DEFAULT_GALLERY_LIMIT): Promise<string[]> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: true,
    allowsEditing: false,
    quality: 0.7,
    base64: false,
    selectionLimit: limit,
  });

  if (result.canceled || !result.assets?.length) {
    return [];
  }

  const urls: string[] = [];
  for (const asset of result.assets) {
    const url = await imageAssetToUrl(asset);
    if (url) urls.push(url);
  }
  return urls;
}
