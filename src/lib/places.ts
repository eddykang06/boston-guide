import { getCollection, type CollectionEntry } from 'astro:content';
import { findNeighborhoodSlug } from './geo';
import { slugify } from './slug';

export type ResolvedPlace = CollectionEntry<'places'>['data'] & { id: string; neighborhoodSlug: string };

/**
 * Every Boston-region place, with its neighborhood resolved (a Neighborhood line, by name or slug, if
 * present, otherwise auto-detected from lat/lng). Places that can't be resolved to a
 * known neighborhood are dropped, with a warning logged so it's easy to spot
 * during a build.
 */
export async function getResolvedPlaces(): Promise<ResolvedPlace[]> {
  const [neighborhoods, places] = await Promise.all([getCollection('neighborhoods'), getCollection('places')]);
  const validSlugs = new Set(neighborhoods.map((n) => n.id));
  const slugByName = new Map(neighborhoods.map((n) => [slugify(n.data.name), n.id]));

  const resolved: ResolvedPlace[] = [];
  // Out-of-town places skip neighborhood matching: findNeighborhoodSlug would
  // snap any point to the nearest Boston neighborhood.
  for (const place of places.filter((p) => p.data.region === 'boston')) {
    const { lat, lng, neighborhood, name } = place.data;
    const slug = neighborhood
      ? (slugByName.get(neighborhood) ?? neighborhood)
      : lat != null && lng != null
        ? findNeighborhoodSlug(lat, lng)
        : undefined;

    if (!slug || !validSlugs.has(slug)) {
      console.warn(
        `[places] "${name}" ${slug ? `resolved to unknown neighborhood "${slug}"` : 'has no address/coordinates and no Neighborhood line'} — it won't appear on the guide.`,
      );
      continue;
    }

    resolved.push({ ...place.data, id: place.id, neighborhoodSlug: slug });
  }

  return resolved;
}
