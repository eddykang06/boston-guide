# Boston Guide

An interactive map and searchable guide to Boston restaurants, cafes, desserts and attractions, grouped by neighborhood. Live at <https://eddykang06.github.io/boston-guide/>.

## How it works

```text
places.yaml ──► loader ──► neighborhoods ──► static site
(name, category)  geocodes     matched against     map, search
                  & fills in   neighborhood        and place cards
                  the rest     boundaries
```

Each place needs only a `name` and a `category` in `src/content/places.yaml`. On `pnpm dev` or `pnpm build`, the loader looks up its address, link and coordinates, assigns a neighborhood from `src/data/neighborhoods-geo.json`, and writes the results back to the file.

## Layout

| Path                      | What it is for                                       |
| :------------------------ | :--------------------------------------------------- |
| `src/content/`            | `places.yaml`, the single list of places             |
| `src/data/`               | Neighborhood boundaries (GeoJSON-style)              |
| `src/lib/`                | Place loading, geocoding, neighborhood matching      |
| `src/components/`         | Map, search and place card components                |
| `src/pages/`, `src/layouts/` | Site page and shared layout                       |
| `src/styles/`             | Global styles                                        |
| `public/`                 | Static assets, including place photos in `photos/`   |

## Quick start

Requires Node 22.12 or newer and pnpm 10.

```sh
git clone https://github.com/eddykang06/boston-guide.git
cd boston-guide
pnpm install
pnpm dev
```

Open <http://localhost:4321/boston-guide/>. Build a production site into `dist/` with `pnpm build` and preview it with `pnpm preview`.
