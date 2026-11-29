import { useEffect, useState } from 'react';
import { Alert, Image, Platform, Pressable, ScrollView, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import Toast from 'react-native-toast-message';

import { useActiveClinicQuery, useUserClinicsQuery } from '@/features/clinic/hooks/useClinicQueries';
import { DELETED_CLINIC_PHOTO, getClinicName, visibleClinicPhotos } from '@/features/clinic/lib/formatters';
import { clinicsService } from '@/features/clinic/services/clinics.service';
import { Button } from '@/shared/components/ui/Button';
import { Card } from '@/shared/components/ui/Card';
import { Icon } from '@/shared/components/ui/Icon';
import { Text } from '@/shared/components/ui/Text';
import { queryKeys } from '@/shared/api/query-keys';
import { useLayoutDirection } from '@/shared/hooks/useLayoutDirection';
import { pickGalleryImages, pickProfileImage } from '@/shared/lib/pick-profile-image';
import { useAuthStore, useLocaleStore } from '@/shared/stores';

function confirmDelete(onConfirm: () => void) {
  if (Platform.OS === 'web') {
    if (typeof globalThis.confirm === 'function' && globalThis.confirm('متأكد إنك عايز تحذف الصورة؟')) {
      onConfirm();
    }
    return;
  }
  Alert.alert('حذف الصورة', 'متأكد إنك عايز تحذف الصورة؟', [
    { text: 'إلغاء', style: 'cancel' },
    { text: 'حذف', style: 'destructive', onPress: () => onConfirm() },
  ]);
}

function ActionIcon({
  label,
  icon,
  color,
  onPress,
}: {
  label: string;
  icon: 'camera' | 'trash';
  color: string;
  onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={8} onPress={onPress}>
      <View className="h-9 w-9 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800">
        <Icon name={icon} size={16} color={color} />
      </View>
    </Pressable>
  );
}

export function ClinicCoverCard() {
  const clinicId = useAuthStore((state) => state.activeClinicId);
  const locale = useLocaleStore((state) => state.locale);
  const { rowStyle } = useLayoutDirection();
  const queryClient = useQueryClient();
  const clinicsQuery = useUserClinicsQuery();
  const activeClinicQuery = useActiveClinicQuery();
  const clinic =
    (clinicId && activeClinicQuery.data) ??
    clinicsQuery.data?.find((item) => item.id === clinicId) ??
    clinicsQuery.data?.[0];
  const loadingClinic =
    !clinic && (clinicsQuery.isLoading || (Boolean(clinicId) && activeClinicQuery.isLoading));
  const photos = visibleClinicPhotos(clinic?.photoUrls);
  const cover = photos[0];
  const gallery = photos.slice(1);
  const logo = clinic?.logoUrl;

  const syncClinic = (updated: { id: string }) => {
    queryClient.setQueryData(queryKeys.clinics.detail(updated.id), updated);
    queryClient.invalidateQueries({ queryKey: queryKeys.clinics.all });
  };

  const changeCover = async () => {
    if (!clinic) return;
    const coverUrl = await pickProfileImage([16, 9]);
    if (!coverUrl) return;
    const updated = await clinicsService.updateListing(clinic.id, { coverUrl });
    syncClinic(updated);
    Toast.show({ type: 'success', text1: 'غلاف العيادة اتسجل' });
  };

  const changeLogo = async () => {
    if (!clinic) return;
    const logoUrl = await pickProfileImage([3, 1]);
    if (!logoUrl) return;
    const updated = await clinicsService.setLogo(clinic.id, logoUrl);
    syncClinic(updated);
    Toast.show({ type: 'success', text1: 'لوجو العيادة اتسجل' });
  };

  const replaceGalleryPhoto = async (galleryIndex: number) => {
    if (!clinic) return;
    const replacePhotoUrl = await pickProfileImage([16, 9]);
    if (!replacePhotoUrl) return;
    const updated = await clinicsService.updateListing(clinic.id, {
      replacePhotoIndex: galleryIndex + 1,
      replacePhotoUrl,
    });
    syncClinic(updated);
    Toast.show({ type: 'success', text1: 'صورة العيادة اتغيرت' });
  };

  const addPhoto = async () => {
    if (!clinic) return;
    const picks = await pickGalleryImages();
    if (!picks.length) return;
    let updated = clinic;
    for (const photoUrl of picks) {
      updated = await clinicsService.updateListing(clinic.id, { photoUrl });
    }
    syncClinic(updated);
    Toast.show({
      type: 'success',
      text1: picks.length === 1 ? 'صورة العيادة اتضافت' : `اتضافت ${picks.length} صور للعيادة`,
    });
  };

  const removePhoto = async (visibleIndex: number) => {
    if (!clinic) return;
    const raw = clinic.photoUrls ?? [];
    const target = photos[visibleIndex];
    const rawIndex = raw.findIndex((url) => url === target);
    if (!target || rawIndex < 0) return;
    try {
      const updated = await clinicsService.updateListing(clinic.id, {
        removePhotoIndex: rawIndex,
        replacePhotoIndex: rawIndex,
        replacePhotoUrl: DELETED_CLINIC_PHOTO,
      });
      syncClinic(updated);
      Toast.show({ type: 'success', text1: 'الصورة اتحذفت' });
    } catch {
      Toast.show({ type: 'error', text1: 'مقدرناش نحذف الصورة' });
    }
  };

  const removeLogo = async () => {
    if (!clinic) return;
    try {
      const updated = await clinicsService.updateListing(clinic.id, { clearLogo: true });
      syncClinic(updated);
      Toast.show({ type: 'success', text1: 'اللوجو اتحذف' });
    } catch {
      Toast.show({ type: 'error', text1: 'مقدرناش نحذف اللوجو' });
    }
  };

  const [coverBroken, setCoverBroken] = useState(false);
  useEffect(() => {
    setCoverBroken(false);
  }, [cover, clinic?.id]);

  if (loadingClinic) {
    return (
      <Card className="gap-3 overflow-hidden p-0">
        <View className="h-40 bg-slate-200 dark:bg-slate-800" />
        <View className="gap-3 px-4 pb-4">
          <View className="h-4 w-32 rounded bg-slate-200 dark:bg-slate-800" />
          <View className="h-12 w-full rounded-xl bg-slate-100 dark:bg-slate-800/80" />
        </View>
      </Card>
    );
  }

  if (!clinic) {
    return (
      <Card className="gap-2">
        <Text variant="titleSm">غلاف ولوجو العيادة</Text>
        <Text variant="bodySm" muted className="text-right leading-5">
          اختار الفرع النشط من «الفروع» في القائمة تحت، عشان ترفع الغلاف واللوجو اللي بيظهروا للمرضى.
        </Text>
      </Card>
    );
  }

  return (
    <Card className="gap-3 overflow-hidden p-0">
      {cover && !coverBroken ? (
        <Image
          source={{ uri: cover }}
          style={{ width: '100%', height: 168 }}
          accessibilityIgnoresInvertColors
          onError={() => setCoverBroken(true)}
        />
      ) : (
        <View className="h-40 items-center justify-center gap-2 bg-primary-600 px-4">
          <Icon name="camera" size={28} color="#FFFFFF" />
          {coverBroken ? (
            <Text variant="caption" className="text-center text-white/90">
              الصورة مش موجودة على السيرفر — ارفع الغلاف من جديد
            </Text>
          ) : null}
        </View>
      )}
      <View className="gap-3 px-4 pb-4">
        <View className="items-center justify-between gap-3" style={rowStyle}>
          <View className="min-w-0 flex-1 gap-0.5">
            <Text variant="titleSm">غلاف العيادة</Text>
            <Text variant="caption" muted numberOfLines={1}>
              {getClinicName(clinic, locale)}
            </Text>
          </View>
          <View className="flex-row items-center gap-2">
            <ActionIcon label="تعديل الغلاف" icon="camera" color="#0F766E" onPress={() => void changeCover()} />
            {cover ? (
              <ActionIcon
                label="حذف الغلاف"
                icon="trash"
                color="#DC2626"
                onPress={() => confirmDelete(() => void removePhoto(0))}
              />
            ) : null}
          </View>
        </View>
        <View className="items-center gap-3 rounded-xl border border-slate-100 p-3 dark:border-slate-700" style={rowStyle}>
          <Pressable accessibilityRole="button" accessibilityLabel="لوجو العيادة" className="active:opacity-80" onPress={() => void changeLogo()}>
            <View className="h-12 w-24 items-center justify-center overflow-hidden rounded-lg bg-slate-50 dark:bg-slate-900">
              {logo ? (
                <Image
                  source={{ uri: logo }}
                  style={{ width: 88, height: 36 }}
                  resizeMode="contain"
                  accessibilityIgnoresInvertColors
                />
              ) : (
                <Icon name="clinic" size={20} color="#0D9488" />
              )}
            </View>
          </Pressable>
          <Pressable className="min-w-0 flex-1 active:opacity-80" onPress={() => void changeLogo()}>
            <View className="gap-0.5">
              <Text variant="titleSm">لوجو العيادة</Text>
              <Text variant="caption" muted>
                اضغط لتغيير اللوجو
              </Text>
            </View>
          </Pressable>
          {logo ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="حذف اللوجو"
              hitSlop={8}
              onPress={() => confirmDelete(() => void removeLogo())}
            >
              <View className="h-9 w-9 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800">
                <Icon name="trash" size={16} color="#DC2626" />
              </View>
            </Pressable>
          ) : null}
        </View>
        <View className="gap-2">
          <Text variant="titleSm">صور العيادة</Text>
          {gallery.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }}>
              <View
                style={{
                  flexDirection: 'row',
                  gap: 8,
                  width: gallery.length * 160 + Math.max(0, gallery.length - 1) * 8,
                }}
              >
                {gallery.map((photo, index) => (
                  <View
                    key={`${index}-${photo.slice(0, 24)}`}
                    style={{ width: 160, height: 96, borderRadius: 12, overflow: 'hidden' }}
                  >
                    <Image
                      source={{ uri: photo }}
                      style={{ width: 160, height: 96 }}
                      accessibilityIgnoresInvertColors
                    />
                    <View
                      style={{
                        position: 'absolute',
                        top: 5,
                        left: 5,
                        zIndex: 2,
                        flexDirection: 'row',
                        gap: 4,
                      }}
                    >
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="تعديل الصورة"
                        hitSlop={6}
                        onPress={() => void replaceGalleryPhoto(index)}
                        style={{
                          height: 22,
                          width: 22,
                          borderRadius: 11,
                          backgroundColor: 'rgba(0,0,0,0.55)',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Icon name="camera" size={11} color="#FFFFFF" />
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="حذف الصورة"
                        hitSlop={6}
                        onPress={() => confirmDelete(() => void removePhoto(index + 1))}
                        style={{
                          height: 22,
                          width: 22,
                          borderRadius: 11,
                          backgroundColor: 'rgba(0,0,0,0.55)',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Icon name="trash" size={11} color="#FECACA" />
                      </Pressable>
                    </View>
                  </View>
                ))}
              </View>
            </ScrollView>
          ) : null}
          <Button title="إضافة صور" variant="outline" fullWidth onPress={() => void addPhoto()} />
        </View>
      </View>
    </Card>
  );
}
