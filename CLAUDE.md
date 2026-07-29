## Development

When starting the dev server, use background mode:

```
astro dev --background
```

Manage the background server with `astro dev stop`, `astro dev status`, and `astro dev logs`.

## Adding a restaurant, cafe, or attraction

All spots live in one flat list: `src/content/places.yaml`. The minimum to add one:

```yaml
- name: Some Place
  category: restaurant        # restaurant | cafeDessert | attraction
```

`src/lib/placesLoader.ts` (the content collection loader for `places`) fills in the rest
automatically, live while `pnpm dev` is running and again on `pnpm build`, via the free
Nominatim API (rate-limited to ~1 req/sec) and writes the results back into the file:

- no `address` yet → looks the place up by `name` alone and fills in `address`, `url`
  (when Nominatim has a `website` tag), and `lat`/`lng`. For chains/ambiguous names, it
  only accepts a match if a `neighborhood:` override is present and the match actually
  geocodes into that neighborhood — otherwise it leaves the entry alone and logs a
  warning asking for an address by hand.
- `address` given but no `lat`/`lng` → geocodes just the address.
- either way, once real coordinates exist, `src/lib/geo.ts` determines which
  neighborhood page the place belongs on by checking which boundary in
  `src/data/neighborhoods-geo.json` contains that point (falling back to the nearest
  boundary if it lands just outside one, since the shapes are hand-drawn, not precise).

So in practice you only need to hand-write the personal parts — `description`, `tags`,
`photos` — plus `name`/`category`. Only set `neighborhood: <slug>` yourself for a spot
the lookup can't find at all; that skips auto-detection and pins it directly.

## Mobile support

This site must render cleanly on mobile — no horizontal overflow, tap targets sized for
touch, maps/tooltips/nav usable on a small screen. Check this for every UI change; don't
add anything (maps, cards, tooltips, nav) that only works at desktop widths.

## Documentation

Full documentation: https://docs.astro.build

Consult these guides before working on related tasks:

- [Adding pages, dynamic routes, or middleware](https://docs.astro.build/en/guides/routing/)
- [Working with Astro components](https://docs.astro.build/en/basics/astro-components/)
- [Using React, Vue, Svelte, or other framework components](https://docs.astro.build/en/guides/framework-components/)
- [Adding or managing content](https://docs.astro.build/en/guides/content-collections/)
- [Adding styles or using Tailwind](https://docs.astro.build/en/guides/styling/)
- [Supporting multiple languages](https://docs.astro.build/en/guides/internationalization/)
