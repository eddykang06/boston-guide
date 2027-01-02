import { expect, test } from '@playwright/test';
import { resolveStops, visiblePosts } from '../src/lib/posts';

// Intent: a post is one Markdown file whose listed places are drawn on the map (the writing section ask).
// Guide places as the places files and src/data/places.json record them. Their ids are the guide's #links.
const guide = [
  { id: 'harvard-book-store', name: 'Harvard Book Store', lat: 42.3725414, lng: -71.1163631, category: 'store' as const },
  { id: 'berryline', name: 'BerryLine', lat: 42.3711977, lng: -71.1146057, category: 'cafeDessert' as const },
];

test('guide places become numbered stops at their guide coordinates, in the order the post lists them', () => {
  expect(resolveStops('harvard-square-afternoon', ['berryline', 'harvard-book-store'], guide)).toEqual([
    { n: 1, slug: 'berryline', name: 'BerryLine', lat: 42.3711977, lng: -71.1146057, category: 'cafeDessert' },
    { n: 2, slug: 'harvard-book-store', name: 'Harvard Book Store', lat: 42.3725414, lng: -71.1163631, category: 'store' },
  ]);
});

test('a spot outside the guide keeps its own name and coordinates', () => {
  expect(resolveStops('harvard-square-afternoon', [{ name: 'Harvard Yard', lat: 42.3744, lng: -71.1169 }], guide)).toEqual([
    { n: 1, slug: 'harvard-yard', name: 'Harvard Yard', lat: 42.3744, lng: -71.1169 },
  ]);
});

test('a place missing from the guide stops the build and names the post and the place', () => {
  expect(() => resolveStops('harvard-square-afternoon', ['harvard-bookstore'], guide)).toThrow(
    'Post "harvard-square-afternoon" lists "harvard-bookstore"',
  );
});

test('drafts show only while writing, and posts run newest first', () => {
  const older = { id: 'older', data: { date: new Date('2026-06-01'), draft: false } };
  const newer = { id: 'newer', data: { date: new Date('2026-12-01'), draft: false } };
  const draft = { id: 'draft', data: { date: new Date('2026-12-31'), draft: true } };
  expect(visiblePosts([older, draft, newer], false).map((p) => p.id)).toEqual(['newer', 'older']);
  expect(visiblePosts([older, draft, newer], true).map((p) => p.id)).toEqual(['draft', 'newer', 'older']);
});
