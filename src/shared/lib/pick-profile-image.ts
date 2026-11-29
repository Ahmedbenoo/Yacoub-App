import * as ImagePicker from 'expo-image-picker';

const DEFAULT_GALLERY_LIMIT = 12;

function imageAssetToUrl(asset: ImagePicker.ImagePickerAsset): string | null {
  if (asset.base64) {
    const mime = asset.mimeType ?? 'image/jpeg';
    return `data:${mime};base64,${asset.base64}`;
  }
  return asset.uri ?? null;
}

/** صورة واحدة مع قص (لوجو، غلاف، أفاتار). */
export async function pickProfileImage(aspect: [number, number] = [1, 1]): Promise<string | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect,
    quality: 0.7,
    base64: true,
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
    base64: true,
    selectionLimit: limit,
  });

  if (result.canceled || !result.assets?.length) {
    return [];
  }

  return result.assets
    .map((asset) => imageAssetToUrl(asset))
    .filter((url): url is string => Boolean(url));
}
