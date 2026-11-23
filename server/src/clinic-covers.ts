const COVERS = [
  'https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?auto=format&fit=crop&w=900&q=80',
  'https://images.unsplash.com/photo-1516549655169-df83a0774514?auto=format&fit=crop&w=900&q=80',
  'https://images.unsplash.com/photo-1629909613654-28e377c37b09?auto=format&fit=crop&w=900&q=80',
  'https://images.unsplash.com/photo-1579684385127-1ef15d508118?auto=format&fit=crop&w=900&q=80',
  'https://images.unsplash.com/photo-1666214280557-f1b5022eb634?auto=format&fit=crop&w=900&q=80',
  'https://images.unsplash.com/photo-1631217868264-e5b90bb7e133?auto=format&fit=crop&w=900&q=80',
];

const LAB_COVERS = [
  'https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?auto=format&fit=crop&w=900&q=80',
  'https://images.unsplash.com/photo-1579154204601-01588f351e67?auto=format&fit=crop&w=900&q=80',
  'https://images.unsplash.com/photo-1582719471384-894fbb16e074?auto=format&fit=crop&w=900&q=80',
  'https://images.unsplash.com/photo-1532187863486-abf9dbad1b69?auto=format&fit=crop&w=900&q=80',
];

const RADIOLOGY_COVERS = [
  'https://images.unsplash.com/photo-1516549655169-df83a0774514?auto=format&fit=crop&w=900&q=80',
  'https://images.unsplash.com/photo-1530497610245-94d3c16cda28?auto=format&fit=crop&w=900&q=80',
  'https://images.unsplash.com/photo-1559757148-5c350d0d3c56?auto=format&fit=crop&w=900&q=80',
  'https://images.unsplash.com/photo-1666214280557-f1b5022eb634?auto=format&fit=crop&w=900&q=80',
];

const COVER_BY_ID: Record<string, string> = {
  'clinic-spec-lab-nour': LAB_COVERS[0],
  'clinic-spec-lab-shifa': LAB_COVERS[1],
  'clinic-spec-lab-borg': LAB_COVERS[2],
  'clinic-spec-lab-mokhtabar': LAB_COVERS[3],
  'clinic-spec-radio-nour': RADIOLOGY_COVERS[0],
  'clinic-spec-radio-shorouk': RADIOLOGY_COVERS[1],
  'clinic-spec-radio-asema': RADIOLOGY_COVERS[2],
  'clinic-spec-radio-masr': RADIOLOGY_COVERS[3],
};

export function isDemoClinicId(id: string): boolean {
  return (
    id.startsWith('clinic-spec-') ||
    id.startsWith('clinic-test-') ||
    id.startsWith('clinic-00')
  );
}

export function isStockCoverUrl(url: string): boolean {
  return url.includes('images.unsplash.com');
}

function hashId(id: string): number {
  return [...id].reduce((sum, char) => sum + char.charCodeAt(0), 0);
}

export function defaultClinicCover(clinicId: string, specialty?: string | null): string {
  const pinned = COVER_BY_ID[clinicId];
  if (pinned) return pinned;
  const key = `${specialty ?? ''}`.toLowerCase();
  if (key.includes('patholog') || key.includes('lab') || key.includes('تحليل')) {
    return LAB_COVERS[hashId(clinicId) % LAB_COVERS.length];
  }
  if (key.includes('radio') || key.includes('أشعة') || key.includes('رنين')) {
    return RADIOLOGY_COVERS[hashId(clinicId) % RADIOLOGY_COVERS.length];
  }
  if (key.includes('gyn') || key.includes('obstetric') || key.includes('نسا')) return COVERS[3];
  if (key.includes('pedia') || key.includes('child') || key.includes('أطفال')) return COVERS[4];
  if (key.includes('urol') || key.includes('مسالك')) return COVERS[5];
  return COVERS[hashId(clinicId) % 3];
}

export function clinicCoverList(clinicId: string, specialty?: string | null): string[] {
  const first = defaultClinicCover(clinicId, specialty);
  const second = COVERS[(hashId(clinicId) + 2) % COVERS.length];
  return first === second ? [first] : [first, second];
}
