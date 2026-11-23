export type RatedStaff = {
  id: string;
  name: string;
  rating: number;
  available: boolean;
};

export function roundRating(value: number): number {
  return Math.round(Number(value) * 10) / 10;
}

export function rankStaffAlternatives(preferred: RatedStaff | undefined, pool: RatedStaff[]): {
  preferred?: RatedStaff;
  sameRating: RatedStaff[];
  lowerRating: RatedStaff[];
} {
  const sameRating = pool
    .filter((item) => item.available && (!preferred || item.id !== preferred.id) && (!preferred || roundRating(item.rating) === roundRating(preferred.rating)))
    .sort((left, right) => right.rating - left.rating);
  const lowerRating = pool
    .filter((item) => {
      if (!item.available || (preferred && item.id === preferred.id)) return false;
      if (!preferred) return false;
      const rating = roundRating(item.rating);
      const target = roundRating(preferred.rating);
      return rating < target && rating >= roundRating(preferred.rating - 0.3);
    })
    .sort((left, right) => right.rating - left.rating);
  return { preferred, sameRating, lowerRating };
}
