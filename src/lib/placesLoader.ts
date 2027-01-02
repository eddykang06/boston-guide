import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AstroIntegrationLogger } from 'astro';
import type { Loader } from 'astro/loaders';
import { findNeighborhoodSlug } from './geo';
import { preparePhotos } from './photos';
import { attachPhotos, readPlaces, type PlaceEntry } from './placeFiles';

const GEOCODE_USER_AGENT = 'boston-guide-geocoder/1.0 (personal project; https://github.com/eddykang06/boston-guide)';
// Soft geographic bias for name lookups, covering the neighborhoods this site
// maps (see src/data/neighborhoods-geo.json) plus a small buffer.
const AREA_VIEWBOX = '-71.20,42.43,-70.98,42.30';
const STATE_ABBREVIATIONS: Record<string, string> = { Massachusetts: 'MA', 'New York': 'NY' };

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function geocodeAddress(address: string): Promise<{ lat: number; lng: number } | null> {
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(address)}`;
  const res = await fetch(url, { headers: { 'User-Agent': GEOCODE_USER_AGENT } });
  if (!res.ok) return null;
  const [result] = await res.json();
  if (!result) return null;
  return { lat: Number(result.lat), lng: Number(result.lon) };
}

interface NominatimAddress {
  house_number?: string;
  road?: string;
  city?: string;
  town?: string;
  village?: string;
  suburb?: string;
  state?: string;
  postcode?: string;
}

interface NominatimResult {
  lat: string;
  lon: string;
  address?: NominatimAddress;
  extratags?: Record<string, string>;
}

function formatAddress(addr: NominatimAddress): string | null {
  const line1 = [addr.house_number, addr.road].filter(Boolean).join(' ');
  const city = addr.city ?? addr.town ?? addr.village ?? addr.suburb;
  const state = addr.state ? (STATE_ABBREVIATIONS[addr.state] ?? addr.state) : undefined;
  const parts = [line1 || undefined, city, [state, addr.postcode].filter(Boolean).join(' ') || undefined].filter(
    Boolean,
  );
  return parts.length > 0 ? parts.join(', ') : null;
}

/**
 * Looks up a place by name alone (no address yet). Tries to disambiguate
 * chains/multiple branches using a `Neighborhood` line as a hint: with
 * `Neighborhood: Harvard Square`, we only accept a candidate that actually
 * geocodes to harvard-square. Without a hint, we take the top match and log
 * where it landed so it's easy to sanity-check. New York places search New
 * York instead, with no Boston bias or neighborhood.
 */
async function lookupByName(
  { name, region, neighborhood: neighborhoodHint }: PlaceEntry,
): Promise<{ address: string; lat: number; lng: number; url?: string; resolvedNeighborhood?: string } | null> {
  const nyc = region === 'nyc';
  const area = nyc ? `q=${encodeURIComponent(`${name}, New York`)}` : `viewbox=${AREA_VIEWBOX}&bounded=0&q=${encodeURIComponent(`${name}, Massachusetts`)}`;
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=8&addressdetails=1&extratags=1&countrycodes=us&${area}`;
  const res = await fetch(url, { headers: { 'User-Agent': GEOCODE_USER_AGENT } });
  if (!res.ok) return null;
  const results: NominatimResult[] = await res.json();
  if (results.length === 0) return null;

  for (const result of results) {
    const lat = Number(result.lat);
    const lng = Number(result.lon);
    const resolvedNeighborhood = nyc ? undefined : findNeighborhoodSlug(lat, lng);
    if (neighborhoodHint && resolvedNeighborhood !== neighborhoodHint) continue;

    const address = result.address ? formatAddress(result.address) : null;
    if (!address) continue;

    return {
      address,
      lat,
      lng,
      url: result.extratags?.website ?? result.extratags?.['contact:website'],
      resolvedNeighborhood,
    };
  }

  return null;
}

interface Lookup {
  address: string;
  lat: number;
  lng: number;
  url?: string;
}

// Relative to the project root, like src/data/routes.json: bundled code has no source-relative path.
const LOOKUPS_FILE = 'src/data/places.json';

/**
 * Looks up the address, website and coordinates of a place that has none yet in src/data/places.json
 * (by its Address line if it has one, otherwise by name) and saves them there, so each place is looked up
 * once and builds call nothing. A changed Address line looks the place up again.
 */
async function lookUpMissing(places: PlaceEntry[], lookups: Record<string, Lookup>, logger: AstroIntegrationLogger): Promise<boolean> {
  let changed = false;
  for (const place of places) {
    const known = lookups[place.id];
    if (known && (!place.address || place.address === known.address)) continue;

    // Per-attempt noise is on the debug channel: a place that stays unresolvable would otherwise re-print
    // the same line on every sync. Run with `DEBUG=astro:places-loader` to see it.
    logger.debug(`Looking up "${place.name}"...`);
    try {
      if (place.address) {
        const coords = await geocodeAddress(place.address);
        if (coords) {
          lookups[place.id] = { ...known, address: place.address, ...coords };
          changed = true;
          logger.info(`"${place.name}" -> ${coords.lat}, ${coords.lng}`);
        } else {
          logger.debug(`No geocoding match for "${place.name}" (${place.address})`);
        }
      } else {
        const found = await lookupByName(place);
        if (found) {
          const { resolvedNeighborhood, ...lookup } = found;
          lookups[place.id] = lookup;
          changed = true;
          logger.info(`"${place.name}" -> ${found.address}${resolvedNeighborhood ? ` (${resolvedNeighborhood})` : ''}`);
        } else {
          logger.debug(`No confident match for "${place.name}". Add an Address line to it.`);
        }
      }
    } catch (err) {
      logger.warn(`Network error looking up "${place.name}", skipping (${(err as Error).message})`);
      continue;
    }
    // Nominatim's usage policy caps public requests at 1/second.
    await sleep(1100);
  }

  const ids = new Set(places.map((p) => p.id));
  for (const id of Object.keys(lookups)) {
    if (!ids.has(id)) {
      delete lookups[id];
      changed = true;
    }
  }
  return changed;
}

/**
 * Loads places from one Markdown file per category in `dir` (see src/lib/placeFiles.ts), adding each
 * place's looked-up address, website and coordinates from src/data/places.json.
 */
export function placesLoader(dir: string): Loader {
  return {
    name: 'places-loader',
    load: async ({ store, parseData, config, watcher, logger }) => {
      const root = fileURLToPath(config.root);
      const dirPath = path.join(root, dir);
      const lookupsPath = path.join(root, LOOKUPS_FILE);
      const photosDir = path.join(root, 'src/assets/photos');

      async function sync() {
        const places = attachPhotos(readPlaces(dirPath), await preparePhotos(photosDir, logger));
        const lookups: Record<string, Lookup> = JSON.parse(await fs.readFile(lookupsPath, 'utf8').catch(() => '{}'));
        if (await lookUpMissing(places, lookups, logger)) {
          const sorted = Object.fromEntries(Object.entries(lookups).sort(([a], [b]) => a.localeCompare(b)));
          await fs.writeFile(lookupsPath, `${JSON.stringify(sorted, null, 2)}\n`);
        }

        store.clear();
        for (const { id, category, file, ...slots } of places) {
          const filePath = path.join(dir, file).split(path.sep).join('/');
          const data = await parseData({ id, data: { ...lookups[id], ...slots, category }, filePath });
          store.set({ id, data, filePath });
        }
      }

      await sync();

      // In `astro dev`, a broken edit or a stray photo logs its message and keeps the last good places.
      // Syncs run one at a time, so a photo being converted is never converted twice, and the events that
      // arrive during a sync (a dropped batch of photos, or a conversion's own files) share one next sync.
      let syncing = Promise.resolve();
      let queued = false;
      const resync = () => {
        if (queued) return;
        queued = true;
        syncing = syncing
          .then(() => {
            queued = false;
            return sync();
          })
          .catch((err) => logger.error((err as Error).message));
      };
      watcher?.add(dirPath);
      watcher?.add(photosDir);
      watcher?.on('change', (changedPath) => {
        if (path.dirname(changedPath) !== dirPath) return;
        logger.info(`Reloading places from ${path.basename(changedPath)}`);
        resync();
      });
      watcher?.on('all', (event, changedPath) => {
        if ((event === 'add' || event === 'unlink') && changedPath.startsWith(photosDir + path.sep)) resync();
      });
    },
  };
}
