# Boston Guide

A guide to Boston-area restaurants, cafes, stores and attractions, with short posts about trip ideas and day-by-day trip pages. A searchable list sits beside a map, grouped by neighborhood, each post is drawn on the map, and each trip day is drawn as a path from stop to stop. Live at <https://eddykang06.github.io/boston-guide/>, with posts at <https://eddykang06.github.io/boston-guide/writing/>.

## How it works

```text
places/*.md ──────┬─► loader ──► neighborhoods ──► one static page
(one file per     │    looks up     matched against     list + map, search,
 category)        │    address &    neighborhood        filters, shareable links
                  │    map pin      boundaries
photos/<place>/ ──┘
(any file names)

posts/*.md ──► places looked up ──► a page per post
(text, places)  in the guide         text beside a map
                                     of numbered stops

trips/*.md ──► places looked up ──► a page per trip
(days, stops)  in the guide         day chips, path from stop to stop,
               + routes.json        minutes and directions for each leg
```

Places live in one Markdown file per category in `src/content/places/`: `restaurants.md`, `cafes-and-desserts.md`, `stores.md` and `attractions.md`. To add a place, copy the blank place at the top of its file to the end and fill in the slots. Only `Name` is required.

```text
Name: Happy Lamb
Description: $20 AYCE hotpot from 2-5!
Tags: hotpot, ayce
Bucket list:
Region:
```

`Bucket list: yes` marks a place not yet visited, and its description says why. `Region: nyc` keeps a place off the guide list and map, so only trips use it by slug.

To add photos, drop them into a folder named after the place, such as `src/assets/photos/Happy Lamb/`, under any file name. iPhone HEIC, JPG, PNG and WebP all work, and the first two in name order show. A photo that matches no place stops the build and names the file. Older places name their photos in `src/assets/photos` on a `Photos` line, which still works.

On `pnpm dev` or `pnpm build`, the loader looks up each new place's address, website and coordinates by name and saves them in `src/data/places.json`, so builds call nothing. A wrong pin takes an `Address` line, and a `Neighborhood` line picks the neighborhood by hand. Otherwise the neighborhood comes from `src/data/neighborhoods-geo.json`. The same run turns photos in other formats, HEIC included, into JPGs in place, and the build resizes them to WebP.

A trip is one Markdown file in `src/content/trips/`, and its filename sets its URL, `/trips/<filename>/`. Its front matter has a `title`, a `start` and `end` date, and `days`. Each day has a `date` and `stops` in visiting order, each with a guide place `place` slug and an optional `part` (`Morning`, `Afternoon` or `Evening`) and `note`. A day may have no stops. Pick a day with its chip or `?day=YYYY-MM-DD`. The trip pages are hidden from search engines.

```yaml
days:
  - date: 2027-03-13
    stops:
      - place: joe-s-pizza
        part: Afternoon
        note: Lunch.
```

Each leg shows its minutes and a Google Maps directions link, and each day shows its total travel minutes. A leg walked in 20 minutes or less follows streets. A longer leg counts as transit and is drawn as a dashed straight line, with transit minutes for the trip date at 10 AM, 2 PM or 6 PM Eastern for a Morning, Afternoon or Evening stop (2 PM when unset). `pnpm dev` and `pnpm build` fetch any leg missing from `src/data/routes.json`, so visitors and CI call nothing. Walking comes from [routing.openstreetmap.de](https://routing.openstreetmap.de/) and transit from [Transitous](https://transitous.org/), whose [data sources](https://transitous.org/sources) are credited on the trip pages. If a service is down, the build still passes and those legs show no minutes until the next fetch.

Share a neighborhood with `?area=<slug>` or a single place with `#<slug>`.

A post is one Markdown file in `src/content/posts/`, and its filename sets its URL, `/writing/<filename>/`. Its front matter lists the places to map, in order, by their guide slug, or by name, `lat` and `lng` for a spot outside the guide. Linking a place in the text, such as `[Harvard Book Store](#harvard-book-store)`, opens it on the map. Set `draft: true` to see a post only in `pnpm dev`.

## Layout

| Path                | What it is for                                           |
| :------------------ | :------------------------------------------------------- |
| `src/content/`      | `places/` (one file of places per category), neighborhood names and taglines, `posts/` and `trips/` |
| `src/data/`         | Neighborhood boundaries (GeoJSON-style), `places.json` (the looked-up addresses and pins) and `routes.json` (the saved trip routes) |
| `src/assets/photos/`| Place photos, one folder per place, optimized by `astro:assets` |
| `src/lib/`          | Place loading, geocoding, neighborhood matching, post and trip stops, routing, category icons |
| `src/scripts/`      | Client code for the guide map, the post maps and the trip map          |
| `src/pages/`, `src/layouts/`, `src/components/` | The guide, the writing pages and their shared parts, plus the trip pages |
| `src/styles/`       | Global styles and the Source Serif 4 font                |
| `tests/`            | Playwright tests for the guide map, place files and photos, posts, post maps and trips |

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

## License

[MIT](LICENSE). Transitous serves open-source projects, so the code is MIT licensed.
