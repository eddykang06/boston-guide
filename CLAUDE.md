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

The site is one page, `src/pages/index.astro`. It renders every place into a list grouped by
neighborhood (headings come from `src/content/neighborhoods/*.yaml`, colors from the boundaries file).
`src/scripts/guide.ts` is the only client code. It builds the Leaflet map and handles search
(a plain substring match), the category chips, Near me, the neighborhood filter (`?area=<slug>`),
place links (`#<slug>`), and the phone List and Map toggle with its bottom place card.
Colors and the serif font (Source Serif 4, self-hosted from `@fontsource-variable`) are set in `src/styles/global.css`.
Wide screens show the list beside the map. Below 900 px one of them shows at a time.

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
