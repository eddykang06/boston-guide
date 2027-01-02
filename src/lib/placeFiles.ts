import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { PlaceCategory } from './placeCategories';
import { slugify } from './slug';

// One Markdown file per category in src/content/places/. The file name sets the category.
export const PLACE_FILES: Record<string, PlaceCategory> = {
  'restaurants.md': 'restaurant',
  'cafes-and-desserts.md': 'cafeDessert',
  'stores.md': 'store',
  'attractions.md': 'attraction',
};

export interface PlaceSlots {
  name: string;
  description: string;
  tags: string[];
  photos: string[];
  bucketList: boolean;
  region?: string;
  address?: string;
  neighborhood?: string;
}

const SLOT = /^(name|description|tags|photos|bucket list|region|address|neighborhood)\s*:(.*)$/i;
const list = (value = '') => value.split(',').map((s) => s.trim()).filter(Boolean);
// The loader turns every photo into a .jpg, so any image name in the slot points at that file.
const photoFile = (name: string) => `${name.replace(/\.(jpe?g|png|webp|avif|gif|bmp|tiff?)$/i, '')}.jpg`;

/**
 * Reads one category file. Each `Name:` line starts a place, and the `Slot: value` lines under it fill it in.
 * Headings and the text above the first place are notes for the writer, and any other line continues the
 * slot above it. A place with every slot empty is the blank one to copy, so it is skipped.
 */
export function parsePlaceFile(text: string, file: string): PlaceSlots[] {
  const blocks: { line: number; slots: Map<string, string> }[] = [];
  let lastSlot = '';

  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line || line.startsWith('#')) return;
    const match = SLOT.exec(line);
    if (match?.[1].toLowerCase() === 'name') blocks.push({ line: i + 1, slots: new Map() });
    const block = blocks.at(-1);
    if (!block) return;
    if (!match) {
      block.slots.set(lastSlot, `${block.slots.get(lastSlot)} ${line}`.trim());
      return;
    }
    lastSlot = match[1].toLowerCase();
    if (block.slots.has(lastSlot)) {
      throw new Error(`${file} line ${i + 1}: this place already has ${match[1]}. Start each new place with a Name line.`);
    }
    block.slots.set(lastSlot, match[2].trim());
  });

  return blocks
    .filter((b) => [...b.slots.values()].some(Boolean))
    .map(({ line, slots }) => {
      const name = slots.get('name');
      if (!name) throw new Error(`${file} line ${line}: this place has no Name.`);
      const place: PlaceSlots = {
        name,
        description: slots.get('description') ?? '',
        tags: list(slots.get('tags')),
        photos: list(slots.get('photos')).map(photoFile),
        bucketList: /^y(es)?$/i.test(slots.get('bucket list') ?? ''),
      };
      const region = slots.get('region')?.toLowerCase();
      if (region) place.region = region;
      const address = slots.get('address');
      if (address) place.address = address;
      const neighborhood = slots.get('neighborhood');
      if (neighborhood) place.neighborhood = slugify(neighborhood);
      return place;
    });
}

export type PlaceEntry = PlaceSlots & { id: string; category: PlaceCategory; file: string };

/** Every place in `dir`, with its category and an id from its name that posts, trips and links use. */
export function readPlaces(dir: string): PlaceEntry[] {
  const seen = new Map<string, number>();
  return Object.entries(PLACE_FILES).flatMap(([file, category]) =>
    parsePlaceFile(readFileSync(path.join(dir, file), 'utf8'), file).map((place) => {
      const base = slugify(place.name);
      const count = (seen.get(base) ?? 0) + 1;
      seen.set(base, count);
      return { ...place, id: count === 1 ? base : `${base}-${count}`, category, file };
    }),
  );
}
