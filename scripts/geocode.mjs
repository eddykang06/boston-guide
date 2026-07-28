#!/usr/bin/env node
// Fills in missing `lat`/`lng` for any place that has an `address` but no coordinates yet,
// using OpenStreetMap's free Nominatim geocoder. Runs automatically before dev/build.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseDocument } from 'yaml';

const CONTENT_DIR = 'src/content/neighborhoods';
const CATEGORIES = ['restaurants', 'cafesDesserts', 'attractions'];
const USER_AGENT = 'boston-guide-geocoder/1.0 (personal project; https://github.com/eddykang06/boston-guide)';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function geocode(address) {
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(address)}`;
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
  if (!res.ok) return null;
  const [result] = await res.json();
  if (!result) return null;
  return { lat: Number(result.lat), lng: Number(result.lon) };
}

const files = readdirSync(CONTENT_DIR).filter((f) => f.endsWith('.yaml'));

for (const file of files) {
  const path = join(CONTENT_DIR, file);
  const doc = parseDocument(readFileSync(path, 'utf8'));
  let changed = false;

  for (const category of CATEGORIES) {
    const places = doc.getIn([category]);
    if (!places) continue;

    for (let i = 0; i < places.items.length; i++) {
      const address = doc.getIn([category, i, 'address']);
      const lat = doc.getIn([category, i, 'lat']);
      const lng = doc.getIn([category, i, 'lng']);
      if (!address || (lat != null && lng != null)) continue;

      const name = doc.getIn([category, i, 'name']);
      process.stdout.write(`Geocoding ${name} (${file})... `);

      let coords = null;
      try {
        coords = await geocode(address);
      } catch (err) {
        console.log(`network error, skipping (${err.message})`);
        continue;
      }

      if (coords) {
        doc.setIn([category, i, 'lat'], coords.lat);
        doc.setIn([category, i, 'lng'], coords.lng);
        changed = true;
        console.log(`${coords.lat}, ${coords.lng}`);
      } else {
        console.log('no match found, skipping');
      }

      // Nominatim's usage policy caps public requests at 1/second.
      await sleep(1100);
    }
  }

  if (changed) {
    writeFileSync(path, doc.toString(), 'utf8');
  }
}
