import type { PlaceCategory } from './placeCategories';
import { slugify } from './slug';

export type PostPlace = string | { name: string; lat: number; lng: number };

interface GuidePlace {
  id: string;
  name: string;
  lat?: number;
  lng?: number;
  category: PlaceCategory;
}

export interface Stop {
  n: number;
  slug: string;
  name: string;
  lat: number;
  lng: number;
  category?: PlaceCategory;
}

/** A post's places as numbered map stops. A string is a guide place's slug (its `#link` on the guide). */
export function resolveStops(postId: string, places: PostPlace[], guide: GuidePlace[], kind = 'Post'): Stop[] {
  const bySlug = new Map(guide.map((p) => [p.id, p]));
  return places.map((ref, i) => {
    if (typeof ref !== 'string') return { n: i + 1, slug: slugify(ref.name), name: ref.name, lat: ref.lat, lng: ref.lng };
    const place = bySlug.get(ref);
    if (!place || place.lat == null || place.lng == null) {
      throw new Error(
        `${kind} "${postId}" lists "${ref}", which is not a place on the guide. Use the place's #link from the guide, or give a name, lat and lng.`,
      );
    }
    return { n: i + 1, slug: place.id, name: place.name, lat: place.lat, lng: place.lng, category: place.category };
  });
}

export function visiblePosts<T extends { data: { date: Date; draft: boolean } }>(posts: T[], showDrafts: boolean): T[] {
  return posts.filter((p) => showDrafts || !p.data.draft).sort((a, b) => b.data.date.getTime() - a.data.date.getTime());
}

export const formatDate = (date: Date) =>
  date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });
