## Development

When starting the dev server, use background mode:

```
astro dev --background
```

Manage the background server with `astro dev stop`, `astro dev status`, and `astro dev logs`.

## Adding a restaurant, cafe, store, or attraction

All spots live in one flat list: `src/content/places.yaml`. The minimum to add one:

```yaml
- name: Some Place
  category: restaurant        # restaurant | cafeDessert | store | attraction
```

`src/lib/placesLoader.ts` (the content collection loader for `places`) fills in the rest
automatically, live while `pnpm dev` is running and again on `pnpm build`, via the free
Nominatim API (rate-limited to about 1 request per second), and writes the results back into the file:

- no `address` yet: looks the place up by `name` alone and fills in `address`, `url`
  (when Nominatim has a `website` tag), and `lat`/`lng`. For chains and ambiguous names, it
  only accepts a match if a `neighborhood:` override is present and the match actually
  geocodes into that neighborhood. Otherwise it leaves the entry alone and logs a
  warning asking for an address by hand.
- `address` given but no `lat`/`lng`: geocodes just the address.
- either way, once real coordinates exist, `src/lib/geo.ts` determines which
  neighborhood the place belongs to by checking which boundary in
  `src/data/neighborhoods-geo.json` contains that point (falling back to the nearest
  boundary if it lands just outside one, since the shapes are hand-drawn).

So in practice you only need to hand-write the personal parts (`description`, `tags`,
`photos`) plus `name` and `category`. Only set `neighborhood: <slug>` yourself for a spot
the lookup can't find at all. That skips auto-detection and pins it directly.
Set `bucketList: true` and a `reason` for a place on the bucket list.

Photos live in `src/assets/photos` and `photos:` lists bare filenames such as `some-place-1.jpg`.
The page renders them through `astro:assets`, which resizes them to WebP at build time.
Never put photos in `public/`, where they would ship at full size.

## Page layout

The guide is one page, `src/pages/index.astro`. It renders every place into a list grouped by
neighborhood (headings come from `src/content/neighborhoods/*.yaml`, colors from the boundaries file).
`src/scripts/guide.ts` is its client code. It builds the Leaflet map and handles search
(a plain substring match), the category chips, Near me, the neighborhood filter (`?area=<slug>`),
place links (`#<slug>`), and the phone List and Map toggle with its bottom place card.
Colors and the serif font (Source Serif 4, self-hosted from `@fontsource-variable`) are set in `src/styles/global.css`.
Wide screens show the list beside the map. Below 900 px one of them shows at a time.

## Writing a post

Each post is one Markdown file in `src/content/posts/`. Its filename is its URL (`/writing/<filename>/`).

```md
---
title: An afternoon in Harvard Square
date: 2026-12-31
summary: One line for the writing index.
places:                      # in map order, numbered 1, 2, 3...
  - harvard-book-store       # a guide place, by its #link slug
  - name: Harvard Yard       # a spot outside the guide
    lat: 42.3744
    lng: -71.1169
draft: true                  # shows only in `pnpm dev` until removed
---

Text in plain Markdown. [Harvard Book Store](#harvard-book-store) links a place:
it gets its number and opens that place on the map.
```

A guide place's slug is its name in lowercase with hyphens, the same as its `#link` on the guide.
A slug that is not on the guide stops the build with a message naming the post.
`src/pages/writing/index.astro` lists posts newest first, and `src/pages/writing/[slug].astro` shows a post
beside a map of its stops (`src/scripts/postMap.ts`, styles in `src/styles/writing.css`).
The guide's Guide and Writing links (`src/components/SiteNav.astro`) appear once a post is published.

## Tests

`pnpm test` runs Playwright (`tests/`) against `astro dev`. Run `pnpm exec playwright install chromium` once first.

## Mobile support

This site must render cleanly on mobile, with no horizontal overflow, tap targets sized for
touch, and maps, tooltips and controls usable on a small screen. Check this for every UI change.
Don't add anything (maps, cards, tooltips, nav) that only works at desktop widths.
Check both a 390 px and a 1280 px viewport for sideways scroll.

## Documentation

Full documentation: https://docs.astro.build

Consult these guides before working on related tasks:

- [Adding pages, dynamic routes, or middleware](https://docs.astro.build/en/guides/routing/)
- [Working with Astro components](https://docs.astro.build/en/basics/astro-components/)
- [Using React, Vue, Svelte, or other framework components](https://docs.astro.build/en/guides/framework-components/)
- [Adding or managing content](https://docs.astro.build/en/guides/content-collections/)
- [Adding styles or using Tailwind](https://docs.astro.build/en/guides/styling/)
- [Supporting multiple languages](https://docs.astro.build/en/guides/internationalization/)
