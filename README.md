# Boston Guide

A guide to Boston-area restaurants, cafes, stores and attractions, with short posts about trip ideas. A searchable list sits beside a map, grouped by neighborhood, and each post is drawn on the map. Live at <https://eddykang06.github.io/boston-guide/>, with posts at <https://eddykang06.github.io/boston-guide/writing/>.

## How it works

```text
places.yaml ──► loader ──► neighborhoods ──► one static page
(name, category)  geocodes     matched against     list + map, search,
                  & fills in   neighborhood        filters, shareable links
                  the rest     boundaries

posts/*.md ──► places looked up ──► a page per post
(text, places)  in the guide         text beside a map
                                     of numbered stops
```

Each place needs only a `name` and a `category` in `src/content/places.yaml`. On `pnpm dev` or `pnpm build`, the loader looks up its address, link and coordinates, assigns a neighborhood from `src/data/neighborhoods-geo.json`, and writes the results back to the file. Photos in `src/assets/photos` are resized to WebP at build time.

A place outside Boston, such as in New York City, sets `region: nyc` (the default is `boston`). It skips neighborhood matching and stays off the guide list and map, so only trips can use it by slug.

Share a neighborhood with `?area=<slug>` or a single place with `#<slug>`.

A post is one Markdown file in `src/content/posts/`, and its filename sets its URL, `/writing/<filename>/`. Its front matter lists the places to map, in order, by their guide slug, or by name, `lat` and `lng` for a spot outside the guide. Linking a place in the text, such as `[Harvard Book Store](#harvard-book-store)`, opens it on the map. Set `draft: true` to see a post only in `pnpm dev`.

## Layout

| Path                | What it is for                                           |
| :------------------ | :------------------------------------------------------- |
| `src/content/`      | `places.yaml` (the list of places), neighborhood names and taglines, and `posts/` |
| `src/data/`         | Neighborhood boundaries (GeoJSON-style)                  |
| `src/assets/photos/`| Place photos, optimized by `astro:assets`                |
| `src/lib/`          | Place loading, geocoding, neighborhood matching, post stops, category icons |
| `src/scripts/`      | Client code for the guide map and the post maps          |
| `src/pages/`, `src/layouts/`, `src/components/` | The guide, the writing pages and their shared parts |
| `src/styles/`       | Global styles and the Source Serif 4 font                |
| `tests/`            | Playwright tests for the guide map, posts and post maps  |

## Quick start

Requires Node 22.12 or newer and pnpm 10.

```sh
git clone https://github.com/eddykang06/boston-guide.git
cd boston-guide
pnpm install
pnpm dev
```

Open <http://localhost:4321/boston-guide/>, and its writing section at <http://localhost:4321/boston-guide/writing/>. Build a production site into `dist/` with `pnpm build` and preview it with `pnpm preview`.

Run the tests with `pnpm exec playwright install chromium` once, then `pnpm test`.
