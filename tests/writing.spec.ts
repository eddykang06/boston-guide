import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { parse } from 'yaml';

// Intent: each post's places are drawn on its map, and a place link opens that place there (the writing section ask).
// CLAUDE.md: pages work at 390 px and 1280 px with no sideways scroll.
const listedPlaces = (slug: string): unknown[] =>
  parse(readFileSync(`src/content/posts/${slug}.md`, 'utf8').split('---')[1]).places;

for (const width of [390, 1280]) {
  test(`the first post draws its places as numbered pins and opens one from its link at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('writing/');
    const first = page.locator('.post-list a').first();
    const slug = (await first.getAttribute('href'))!.split('/').filter(Boolean).pop()!;
    await first.click();

    const pins = page.locator('.leaflet-marker-pane .stop-pin');
    await expect(pins).toHaveText(listedPlaces(slug).map((_, i) => String(i + 1)));

    const lastStop = page.locator('.stops a').last();
    await lastStop.click();
    await expect(pins.last()).toContainClass('active');
    await expect(page.locator('.leaflet-popup-content strong')).toHaveText(await lastStop.locator('.stop-name').innerText());

    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
  });
}
