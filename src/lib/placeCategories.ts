// Pure category metadata, deliberately with no dependency on Leaflet (unlike
// mapMarkers.ts) so it can be imported from server-side Astro frontmatter
// (e.g. PlaceSearch.astro) without pulling a browser-only library into the
// build/SSR context.

export type PlaceCategory = 'restaurant' | 'cafeDessert' | 'store' | 'attraction';

const CATEGORY_LABEL: Record<PlaceCategory, string> = {
  restaurant: 'Restaurant',
  cafeDessert: 'Cafe/Dessert',
  store: 'Store',
  attraction: 'Attraction',
};

/** Display order shared by every legend/select. */
export const CATEGORY_ORDER: PlaceCategory[] = ['restaurant', 'cafeDessert', 'store', 'attraction'];

export function categoryLabel(category: PlaceCategory): string {
  return CATEGORY_LABEL[category];
}
