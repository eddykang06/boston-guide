import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { parse } from 'yaml';
import { readPlaces } from '../src/lib/placeFiles';

// Intent: clicking a day draws its stops in visiting order, and each leg links Google Maps with the right
// origin and destination (the trip pages ask).
const trip = parse(readFileSync('src/content/trips/spring-break-2027.md', 'utf8').split('---')[1]);
const lookups: Record<string, { lat: number; lng: number }> = JSON.parse(readFileSync('src/data/places.json', 'utf8'));
const places = new Map(readPlaces('src/content/places').map((p) => [p.id, { name: p.name, ...lookups[p.id] }]));
const dayOf = (date: string) => trip.days.find((d: { date: string }) => d.date === date);
const stopsOf = (date: string): { name: string; lat: number; lng: number }[] =>
  dayOf(date).stops.map((s: { place: string }) => places.get(s.place)!);

test('clicking a day draws its stops in order and joins them', async ({ page }) => {
  await page.goto('trips/spring-break-2027/');
  await page.getByRole('button', { name: 'Sun 14' }).click();

  const stops = stopsOf('2027-03-14');
  await expect(page.locator('.leaflet-marker-pane .stop-pin')).toHaveText(stops.map((_, i) => String(i + 1)));
  await expect(page.locator('.day:not([hidden]) .stop-name')).toHaveText(stops.map((s: { name: string }) => s.name));
  await expect(page.locator('path.route')).toHaveCount(stops.length - 1);
  await expect(page).toHaveURL(/\?day=2027-03-14$/);
});

test('each leg links Google Maps from the stop before it to the stop after it', async ({ page }) => {
  await page.goto('trips/spring-break-2027/?day=2027-03-14');
  const stops = stopsOf('2027-03-14');
  const links = page.locator('.day:not([hidden]) .leg a');
  await expect(links).toHaveCount(stops.length - 1);

  for (let i = 0; i < stops.length - 1; i++) {
    const url = new URL((await links.nth(i).getAttribute('href'))!);
    expect(url.origin + url.pathname).toBe('https://www.google.com/maps/dir/');
    expect(url.searchParams.get('origin')).toBe(`${stops[i].lat},${stops[i].lng}`);
    expect(url.searchParams.get('destination')).toBe(`${stops[i + 1].lat},${stops[i + 1].lng}`);
  }
});

test('a day with no stops says so, and the day total sums the legs', async ({ page }) => {
  await page.goto('trips/spring-break-2027/?day=2027-03-15');
  await expect(page.locator('.day:not([hidden]) .empty')).toBeVisible();
  await page.getByRole('button', { name: 'Sat 13' }).click();
  await expect(page.locator('.day:not([hidden]) .day-total')).toHaveText('3 min of travel');
});
