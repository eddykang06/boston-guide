import { promises as fs } from 'node:fs';
import path from 'node:path';
import { miles, WALK_FETCH_MAX_MILES, WALK_LIMIT_MIN, type Leg, type RouteCache, type Transit, type Walk } from './trips';

// Relative to the project root, as the places loader does: bundled code has no source-relative path.
const ROUTES_FILE = path.resolve('src/data/routes.json');
const USER_AGENT = 'boston-guide-routes/1.0 (personal project; https://github.com/eddykang06/boston-guide)';
const FOOT_URL = 'https://routing.openstreetmap.de/routed-foot/route/v1/foot';
const TRANSITOUS_URL = 'https://api.transitous.org/api/v5/plan';
// The OpenStreetMap routing service allows one request a second.
const MIN_GAP_MS = 1100;
const TIMEOUT_MS = 30_000;

let lastRequest = 0;

async function getJson(url: string): Promise<any> {
  const wait = lastRequest + MIN_GAP_MS - Date.now();
  if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  lastRequest = Date.now();
  const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return res.json();
}

async function fetchWalk(leg: Leg): Promise<Walk> {
  const at = (p: { lat: number; lng: number }) => `${p.lng},${p.lat}`;
  const data = await getJson(`${FOOT_URL}/${at(leg.from)};${at(leg.to)}?overview=full&geometries=geojson`);
  const route = data.routes?.[0];
  if (!route) throw new Error(`no route (${data.code})`);
  const minutes = Math.max(1, Math.round(route.duration / 60));
  const walk: Walk = { minutes, km: Math.round(route.distance / 100) / 10 };
  if (minutes <= WALK_LIMIT_MIN) walk.path = route.geometry.coordinates.map(([lng, lat]: number[]) => [Number(lat.toFixed(5)), Number(lng.toFixed(5))]);
  return walk;
}

async function fetchTransit(leg: Leg): Promise<Transit> {
  const params = new URLSearchParams({
    fromPlace: `${leg.from.lat},${leg.from.lng}`,
    toPlace: `${leg.to.lat},${leg.to.lng}`,
    time: leg.transitAt,
  });
  const data = await getJson(`${TRANSITOUS_URL}?${params}`);
  const first = data.itineraries?.[0];
  if (!first) throw new Error('no itinerary');
  return { minutes: Math.round(first.duration / 60) };
}

/**
 * Routes for every leg, read from src/data/routes.json. Legs missing there are fetched and written back,
 * like place lookups in src/data/places.json, so a build with a full cache calls nothing. A routing outage only logs a
 * warning: legs without routes render without minutes, and the next build tries again.
 */
export async function loadRoutes(legs: Leg[]): Promise<RouteCache> {
  const cache: RouteCache = JSON.parse(await fs.readFile(ROUTES_FILE, 'utf8').catch(() => '{}'));
  const down = new Set<string>();
  let changed = false;

  async function ensure(key: string, service: 'walking' | 'transit', fetcher: () => Promise<Walk | Transit>) {
    if (cache[key] || down.has(service)) return;
    try {
      cache[key] = await fetcher();
      changed = true;
    } catch (error) {
      down.add(service);
      console.warn(`[routes] ${service} routing failed (${(error as Error).message}), so legs it covers show no minutes this build.`);
    }
  }

  for (const leg of legs) {
    const far = miles(leg) > WALK_FETCH_MAX_MILES;
    if (!far) await ensure(leg.key, 'walking', () => fetchWalk(leg));
    const walk = cache[leg.key] as Walk | undefined;
    const byTransit = far || (walk != null && walk.minutes > WALK_LIMIT_MIN);
    if (byTransit) await ensure(leg.transitKey, 'transit', () => fetchTransit(leg));
  }

  if (changed) {
    const sorted = Object.fromEntries(Object.entries(cache).sort(([a], [b]) => a.localeCompare(b)));
    await fs.writeFile(ROUTES_FILE, `${JSON.stringify(sorted)}\n`);
  }
  return cache;
}
