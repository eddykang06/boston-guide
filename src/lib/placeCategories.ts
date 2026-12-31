export type PlaceCategory = 'restaurant' | 'cafeDessert' | 'store' | 'attraction';

const CATEGORY_LABEL: Record<PlaceCategory, string> = {
  restaurant: 'Restaurant',
  cafeDessert: 'Cafe or dessert',
  store: 'Store',
  attraction: 'Attraction',
};

export function categoryLabel(category: PlaceCategory): string {
  return CATEGORY_LABEL[category];
}
