import { haversineMiles } from './distance';
import type { PlaceCategory } from './placeCategories';

export const PARTS = ['Morning', 'Afternoon', 'Evening'] as const;
export type Part = (typeof PARTS)[number];

/** Eastern wall-clock hour a leg is timed at, by the part of day its destination stop falls in. */
const PART_HOURS: Record<Part, number> = { Morning: 10, Afternoon: 14, Evening: 18 };
const DEFAULT_HOUR = PART_HOURS.Afternoon;

/** A leg walked in more minutes than this counts as transit. */
export const WALK_LIMIT_MIN = 20;
/** About WALK_LIMIT_MIN on foot. Decides walk or transit when no walking time was fetched. */
const WALK_LIMIT_MILES = 1;
/** Farther than this, no walking route is requested: the foot router would only answer with a multi-day walk. */
export const WALK_FETCH_MAX_MILES = 15;

export interface Point {
  lat: number;
  lng: number;
}

export interface TripStop extends Point {
  n: number;
  slug: string;
  name: string;
  category?: PlaceCategory;
  /** Only guide places in the Boston region have a page on the guide map to link to. */
  inGuide: boolean;
  part?: Part;
  note?: string;
}

export interface Leg {
  from: Point;
  to: Point;
  /** Cache key of the walking route. */
  key: string;
  /** Cache key of the transit time: the walking key plus the Eastern departure time. */
  transitKey: string;
  /** The transit query time as a UTC instant. */
  transitAt: string;
}

export interface Walk {
  minutes: number;
  km: number;
  /** Street path as [lat, lng]. Kept only for walks short enough to draw, since transit legs are drawn straight. */
  path?: [number, number][];
}

export interface Transit {
  minutes: number;
}

export type RouteCache = Record<string, Walk | Transit>;

export interface LegView {
  mode: 'walk' | 'transit';
  /** Minutes the leg counts for in the day's total. Missing when routing has no answer for it. */
  minutes?: number;
  walkMinutes?: number;
  /** Street path, present only for a walk. */
  path?: [number, number][];
  label: string;
  href: string;
}

const coord = (p: Point) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`;

/** The UTC instant of `hour`:00 Eastern on `date` (YYYY-MM-DD), whichever side of daylight saving it falls. */
export function easternInstant(date: string, hour: number): string {
  const [y, m, d] = date.split('-').map(Number);
  for (const offset of [4, 5]) {
    const instant = new Date(Date.UTC(y, m - 1, d, hour + offset));
    const wall = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/New_York',
      hour: 'numeric',
      hourCycle: 'h23',
      day: 'numeric',
    }).formatToParts(instant);
    const read = (t: string) => Number(wall.find((x) => x.type === t)!.value);
    if (read('hour') === hour && read('day') === d) return instant.toISOString();
  }
  throw new Error(`No Eastern time ${hour}:00 on ${date}`);
}

export function legsOf(date: string, stops: { lat: number; lng: number; part?: Part }[]): Leg[] {
  return stops.slice(1).map((to, i) => {
    const from = stops[i];
    const hour = to.part ? PART_HOURS[to.part] : DEFAULT_HOUR;
    const key = `${coord(from)}>${coord(to)}`;
    return { from, to, key, transitKey: `${key}@${date}T${String(hour).padStart(2, '0')}:00`, transitAt: easternInstant(date, hour) };
  });
}

export const miles = (leg: Leg) => haversineMiles(leg.from.lat, leg.from.lng, leg.to.lat, leg.to.lng);

export function googleDirections(from: Point, to: Point, mode: 'walking' | 'transit'): string {
  const params = new URLSearchParams({ api: '1', origin: `${from.lat},${from.lng}`, destination: `${to.lat},${to.lng}`, travelmode: mode });
  return `https://www.google.com/maps/dir/?${params.toString().replaceAll('%2C', ',')}`;
}

export function legView(leg: Leg, routes: RouteCache): LegView {
  const walk = routes[leg.key] as Walk | undefined;
  const transit = routes[leg.transitKey] as Transit | undefined;
  const byTransit = walk ? walk.minutes > WALK_LIMIT_MIN : miles(leg) > WALK_LIMIT_MILES;

  if (!byTransit) {
    return {
      mode: 'walk',
      minutes: walk?.minutes,
      walkMinutes: walk?.minutes,
      path: walk?.path,
      label: walk ? `${walk.minutes} min walk` : '',
      href: googleDirections(leg.from, leg.to, 'walking'),
    };
  }
  const walked = walk ? `${walk.minutes} min walk` : '';
  const label = transit
    ? `${transit.minutes} min by transit${walk ? ` · or ${walked}` : ''}`
    : walk
      ? `${walked} · transit time in Google Maps`
      : 'Transit time in Google Maps';
  return {
    mode: 'transit',
    minutes: transit?.minutes ?? walk?.minutes,
    walkMinutes: walk?.minutes,
    label,
    href: googleDirections(leg.from, leg.to, 'transit'),
  };
}

/** Total travel minutes of a day, or undefined when routing left any leg without minutes. */
export function dayTotal(legs: LegView[]): number | undefined {
  if (legs.length === 0 || legs.some((l) => l.minutes == null)) return undefined;
  return legs.reduce((sum, l) => sum + l.minutes!, 0);
}
