# Boston Guide

A one-page guide to Boston-area restaurants, cafes, stores and attractions. A searchable list sits beside a map, grouped by neighborhood. Live at <https://eddykang06.github.io/boston-guide/>.

## How it works

```text
places.yaml ──► loader ──► neighborhoods ──► one static page
(name, category)  geocodes     matched against     list + map, search,
                  & fills in   neighborhood        filters, shareable links
                  the rest     boundaries
```

Each place needs only a `name` and a `category` in `src/content/places.yaml`. On `pnpm dev` or `pnpm build`, the loader looks up its address, link and coordinates, assigns a neighborhood from `src/data/neighborhoods-geo.json`, and writes the results back to the file. Photos in `src/assets/photos` are resized to WebP at build time.

Share a neighborhood with `?area=<slug>` or a single place with `#<slug>`.

## Layout

| Path                | What it is for                                           |
| :------------------ | :------------------------------------------------------- |
| `src/content/`      | `places.yaml` (the list of places) and neighborhood names and taglines |
| `src/data/`         | Neighborhood boundaries (GeoJSON-style)                  |
| `src/assets/photos/`| Place photos, optimized by `astro:assets`                |
| `src/lib/`          | Place loading, geocoding, neighborhood matching          |
| `src/scripts/`      | Client code for the map, search, filters and place card  |
| `src/pages/`, `src/layouts/` | The single page and its layout                  |
| `src/styles/`       | Global styles and the Source Serif 4 font                |

## Quick start

Requires Node 22.12 or newer and pnpm 10.

```sh
git clone https://github.com/eddykang06/boston-guide.git
cd boston-guide
pnpm install
pnpm dev
```

Open <http://localhost:4321/boston-guide/>. Build a production site into `dist/` with `pnpm build` and preview it with `pnpm preview`.
