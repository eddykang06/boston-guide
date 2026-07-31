import { existsSync, promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { parseDocument } from 'yaml';
import type { AstroIntegrationLogger } from 'astro';
import type { Loader } from 'astro/loaders';
import { findNeighborhoodSlug } from './geo';

const GEOCODE_USER_AGENT = 'boston-guide-geocoder/1.0 (personal project; https://github.com/eddykang06/boston-guide)';
// Soft geographic bias for name lookups, covering the neighborhoods this site
// maps (see src/data/neighborhoods-geo.json) plus a small buffer.
const AREA_VIEWBOX = '-71.20,42.43,-70.98,42.30';
const STATE_ABBREVIATIONS: Record<string, string> = { Massachusetts: 'MA' };

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

const PHOTO_FILENAME_STOPWORDS = new Set(['the', 'a', 'an']);

/** `name` split into lowercase, punctuation-stripped words, dropping a
 * leading filler word ("the"/"a"/"an") so that word isn't what disambiguates
 * the photo filename — unless it's literally the only word. */
function significantWords(name: string): string[] {
  const words = name
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.replace(/[^a-z0-9]/g, ''))
    .filter(Boolean);
  while (words.length > 1 && PHOTO_FILENAME_STOPWORDS.has(words[0])) words.shift();
  return words.length > 0 ? words : ['place'];
}

/** Extracts the `foo-bar` out of `/photos/foo-bar-1.jpg`, if it matches that shape. */
function photoPrefixFromPath(photoPath: string): string | null {
  const match = /^\/photos\/(.+)-\d+\.[a-z0-9]+$/i.exec(photoPath);
  return match ? match[1] : null;
}

/**
 * `doc.getIn([i, 'photos'])` returns yaml's own `YAMLSeq` AST node, not a
 * plain array — `Array.isArray()` on it is always false. This pulls the
 * actual values out of either a `YAMLSeq` (via its `.items`, unwrapping each
 * Scalar's `.value`) or an already-plain array, so callers don't have to care
 * which one they got.
 */
function seqValues(node: unknown): unknown[] {
  if (Array.isArray(node)) return node;
  const items = (node as { items?: unknown[] } | null)?.items;
  if (!Array.isArray(items)) return [];
  return items.map((item) => (item != null && typeof item === 'object' && 'value' in item ? (item as { value: unknown }).value : item));
}

/**
 * Picks a filename prefix for a new place's photos: just the first
 * significant word of its name, e.g. "Spring Shabu Shabu" -> "spring". Only
 * pulls in more words (or, failing that, a numeric suffix) if that would
 * collide with a prefix some other place is already using — two unrelated
 * places should never end up pointing at the same photo files.
 */
function pickUniquePhotoSlug(name: string, usedPrefixes: Set<string>): string {
  const words = significantWords(name);
  for (let take = 1; take <= words.length; take++) {
    const candidate = words.slice(0, take).join('-');
    if (!usedPrefixes.has(candidate)) return candidate;
  }
  const fullSlug = words.join('-');
  let n = 2;
  while (usedPrefixes.has(`${fullSlug}-${n}`)) n++;
  return `${fullSlug}-${n}`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif', '.gif', '.bmp', '.tiff', '.tif']);

/**
 * Every photo under public/photos should end in exactly `.jpg`, so entries in
 * places.yaml never have to care what format an image was dropped in as (see
 * the mismatch this caught: places.yaml pointed at cafe-2.jpg/dumpling-1.jpg,
 * but the actual files on disk were still cafe-2.jpeg/dumpling-1.jpeg,
 * silently breaking those two images). Files already stored as real JPEG
 * bytes just get renamed; anything else gets transcoded through sharp.
 */
async function ensurePhotoIsJpg(photosDir: string, filename: string, logger: AstroIntegrationLogger): Promise<void> {
  const ext = path.extname(filename);
  if (ext === '.jpg') return;
  if (!IMAGE_EXTENSIONS.has(ext.toLowerCase())) return;

  const sourcePath = path.join(photosDir, filename);
  const targetName = `${filename.slice(0, -ext.length)}.jpg`;
  const targetPath = path.join(photosDir, targetName);

  if (existsSync(targetPath)) {
    logger.warn(`Can't convert photos/${filename} -> photos/${targetName}: that name is already taken.`);
    return;
  }

  if (ext.toLowerCase() === '.jpg') {
    // Already real JPEG bytes, just non-lowercase extension - a plain rename
    // avoids a pointless lossy re-encode.
    await removeWithRetry(() => fs.rename(sourcePath, targetPath));
  } else {
    await sharp(sourcePath).flatten({ background: '#ffffff' }).jpeg({ quality: 90 }).toFile(targetPath);
    // On Windows, a file just written by another process (or still open in
    // an editor/antivirus scan/Explorer preview) can briefly fail to unlink
    // with EBUSY/EPERM - retry instead of letting that reject and take down
    // the whole dev server.
    await removeWithRetry(() => fs.unlink(sourcePath));
  }
  logger.info(`photos/${filename} -> photos/${targetName}`);
}

function isTransientFsError(err: unknown): boolean {
  const code = (err as { code?: string } | null)?.code;
  return code === 'EBUSY' || code === 'EPERM' || code === 'EACCES';
}

async function removeWithRetry(op: () => Promise<void>, attempts = 5, delayMs = 200): Promise<void> {
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      await op();
      return;
    } catch (err) {
      if (!isTransientFsError(err) || attempt === attempts) throw err;
      await sleep(delayMs);
    }
  }
}

async function normalizePhotosDirectory(photosDir: string, logger: AstroIntegrationLogger): Promise<void> {
  if (!existsSync(photosDir)) return;
  const entries = await fs.readdir(photosDir);
  for (const entry of entries) {
    try {
      await ensurePhotoIsJpg(photosDir, entry, logger);
    } catch (err) {
      // One locked/broken file shouldn't take down the whole dev server or
      // build - log it and keep going.
      logger.warn(`Couldn't normalize photos/${entry}: ${(err as Error).message}`);
    }
  }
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
 * chains/multiple branches using an existing `neighborhood` override as a
 * hint — if the entry says `neighborhood: harvard-square`, we only accept a
 * candidate that actually geocodes to harvard-square. Without a hint, we take
 * the top match and log where it landed so it's easy to sanity-check.
 */
async function lookupByName(
  name: string,
  neighborhoodHint?: string,
): Promise<{ address: string; lat: number; lng: number; url?: string; resolvedNeighborhood?: string } | null> {
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=8&addressdetails=1&extratags=1&countrycodes=us&viewbox=${AREA_VIEWBOX}&bounded=0&q=${encodeURIComponent(`${name}, Massachusetts`)}`;
  const res = await fetch(url, { headers: { 'User-Agent': GEOCODE_USER_AGENT } });
  if (!res.ok) return null;
  const results: NominatimResult[] = await res.json();
  if (results.length === 0) return null;

  for (const result of results) {
    const lat = Number(result.lat);
    const lng = Number(result.lon);
    const resolvedNeighborhood = findNeighborhoodSlug(lat, lng);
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

/**
 * Loads every place from a single flat YAML file (an array of entries) instead
 * of requiring each entry to carry its own unique id/slug — ids are derived
 * automatically from `name`, so adding a new spot is just adding a list item.
 *
 * Also fills in missing details right here at load time, writing the results
 * back to the file so lookups only happen once per place:
 *  - entry has `address` but no `lat`/`lng` -> geocode the address
 *  - entry has neither -> look up by `name` alone, filling in address, url,
 *    and coordinates (and dropping any manual `neighborhood` override, since
 *    real coordinates make auto-detection reliable)
 */
export function placesLoader(fileName: string): Loader {
  return {
    name: 'places-loader',
    load: async ({ store, parseData, config, watcher, logger }) => {
      const url = new URL(fileName, config.root);
      const filePath = fileURLToPath(url);

      async function fillMissingDetails(doc: ReturnType<typeof parseDocument>): Promise<boolean> {
        const items = (doc.contents as unknown as { items: unknown[] } | null)?.items ?? [];
        let changed = false;

        // Collect every photo-filename prefix already in use, so newly
        // generated ones for other entries never collide with them.
        const usedPhotoPrefixes = new Set<string>();
        for (let i = 0; i < items.length; i++) {
          for (const photo of seqValues(doc.getIn([i, 'photos']))) {
            if (typeof photo !== 'string') continue;
            const prefix = photoPrefixFromPath(photo);
            if (prefix) usedPhotoPrefixes.add(prefix);
          }
        }

        for (let i = 0; i < items.length; i++) {
          const name = doc.getIn([i, 'name']);
          const address = doc.getIn([i, 'address']);
          const lat = doc.getIn([i, 'lat']);
          const lng = doc.getIn([i, 'lng']);

          // Photo filenames only depend on the name, not on geocoding, so
          // this runs for every entry regardless of address/coordinate state.
          const hasPhotos = seqValues(doc.getIn([i, 'photos'])).length > 0;
          if (typeof name === 'string' && !hasPhotos) {
            const slug = pickUniquePhotoSlug(name, usedPhotoPrefixes);
            usedPhotoPrefixes.add(slug);
            doc.setIn([i, 'photos'], [`/photos/${slug}-1.jpg`, `/photos/${slug}-2.jpg`]);
            changed = true;
            logger.debug(`"${name}" -> photos/${slug}-{1,2}.jpg`);
          }

          if (lat != null && lng != null) continue;

          if (typeof address === 'string') {
            // Per-attempt progress/failure noise is on the debug channel, not
            // shown by default — otherwise every entry that's permanently
            // unresolvable (or just hasn't been given an address yet) would
            // re-print the same line on every single sync. Run with
            // `DEBUG=astro:places-loader` (or `astro dev --verbose`) to see it.
            logger.debug(`Geocoding "${name}"...`);
            let coords: { lat: number; lng: number } | null = null;
            try {
              coords = await geocodeAddress(address);
            } catch (err) {
              logger.warn(`Network error geocoding "${name}", skipping (${(err as Error).message})`);
              continue;
            }
            if (coords) {
              doc.setIn([i, 'lat'], coords.lat);
              doc.setIn([i, 'lng'], coords.lng);
              changed = true;
              logger.info(`"${name}" -> ${coords.lat}, ${coords.lng}`);
            } else {
              logger.debug(`No geocoding match for "${name}" (${address})`);
            }
          } else if (typeof name === 'string') {
            const neighborhoodHint = doc.getIn([i, 'neighborhood']);
            logger.debug(`Looking up "${name}"...`);
            let found: Awaited<ReturnType<typeof lookupByName>> = null;
            try {
              found = await lookupByName(name, typeof neighborhoodHint === 'string' ? neighborhoodHint : undefined);
            } catch (err) {
              logger.warn(`Network error looking up "${name}", skipping (${(err as Error).message})`);
              continue;
            }
            if (found) {
              doc.setIn([i, 'address'], found.address);
              doc.setIn([i, 'lat'], found.lat);
              doc.setIn([i, 'lng'], found.lng);
              if (found.url && doc.getIn([i, 'url']) == null) doc.setIn([i, 'url'], found.url);
              if (neighborhoodHint != null) doc.deleteIn([i, 'neighborhood']);
              changed = true;
              logger.info(`"${name}" -> ${found.address} (${found.resolvedNeighborhood})`);
            } else {
              logger.debug(
                `No confident match for "${name}"${neighborhoodHint ? ` in "${neighborhoodHint}"` : ''} — add an address by hand.`,
              );
            }
          } else {
            continue;
          }

          // Nominatim's usage policy caps public requests at 1/second.
          await sleep(1100);
        }

        return changed;
      }

      async function sync() {
        if (!existsSync(filePath)) {
          logger.error(`File not found: ${fileName}`);
          return;
        }

        const contents = await fs.readFile(filePath, 'utf-8');
        const doc = parseDocument(contents);

        if (!Array.isArray(doc.toJS())) {
          logger.error(`Invalid data in ${fileName}. Expected a top-level array of places.`);
          return;
        }

        const changed = await fillMissingDetails(doc);
        if (changed) {
          await fs.writeFile(filePath, doc.toString(), 'utf-8');
        }

        // Populate the store from `doc` directly (already updated in memory
        // above) rather than re-reading the file — this needs to work the
        // same in `astro build`, where there's no watcher to re-trigger sync.
        const data = doc.toJS() ?? [];
        store.clear();
        const seen = new Map<string, number>();
        const relativePath = path.relative(fileURLToPath(config.root), filePath).split(path.sep).join('/');

        for (const rawItem of data) {
          const base = slugify(String(rawItem?.name ?? 'place'));
          const count = (seen.get(base) ?? 0) + 1;
          seen.set(base, count);
          const id = count === 1 ? base : `${base}-${count}`;

          const parsedData = await parseData({ id, data: rawItem, filePath });
          store.set({ id, data: parsedData, filePath: relativePath });
        }
      }

      const photosDir = path.join(fileURLToPath(config.publicDir), 'photos');
      await normalizePhotosDirectory(photosDir, logger);
      await sync();

      watcher?.add(filePath);
      watcher?.on('change', async (changedPath) => {
        if (changedPath === filePath) {
          logger.info(`Reloading data from ${fileName}`);
          await sync();
        }
      });

      // Keeps normalizing photos dropped into public/photos while `astro
      // dev` stays running, not just at startup.
      watcher?.add(photosDir);
      watcher?.on('add', async (addedPath) => {
        if (path.dirname(addedPath) !== photosDir) return;
        const filename = path.basename(addedPath);
        try {
          await ensurePhotoIsJpg(photosDir, filename, logger);
        } catch (err) {
          logger.warn(`Couldn't normalize photos/${filename}: ${(err as Error).message}`);
        }
      });
    },
  };
}
