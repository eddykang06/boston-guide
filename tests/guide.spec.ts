import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { readPlaces } from '../src/lib/placeFiles';

// Intent: the guide map marks each place with its category's icon instead of plain black and white dots,
// and bucket-list places stay told apart (the category icons ask).
// The site must work at 390 px and 1280 px with no sideways scroll.
// The page lists only places the loader could place on the map, and none from the New York region (trips use those).
const lookups: Record<string, { lat: number }> = JSON.parse(readFileSync('src/data/places.json', 'utf8'));
const places = readPlaces('src/content/places').filter((p) => lookups[p.id] && (p.region ?? 'boston') === 'boston');
const countOf = (category: string) => places.filter((p) => p.category === category).length;

for (const width of [390, 1280]) {
  test(`every place shows its category icon pin on the map at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('');
    if (width < 900) await page.getByRole('button', { name: 'Map' }).click();

    for (const category of ['restaurant', 'cafeDessert', 'store', 'attraction']) {
      await expect(page.locator(`.leaflet-marker-pane .pin.cat-${category}:has(svg)`)).toHaveCount(countOf(category));
    }
    await expect(page.locator('.leaflet-marker-pane .pin-bucket')).toHaveCount(places.filter((p) => p.bucketList).length);

    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  });
}

// Intent: photos already named on a Photos line keep showing once photos can also live in a folder per place
// (the add photos without renaming ask). Happy Lamb's Photos line names two photos that are on disk.
test('a place shows the photos its Photos line names when its row opens', async ({ page }) => {
  await page.goto('');
  await page.locator('#happy-lamb .row-head').click();
  const photos = page.locator('#detail-happy-lamb .photos img');
  await expect(photos).toHaveCount(2);
  for (const photo of await photos.all()) {
    await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth)).toBeGreaterThan(0);
  }
});
