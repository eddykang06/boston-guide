import neighborhoodsGeo from '../data/neighborhoods-geo.json';

type Ring = number[][];
type PolygonCoords = Ring[];

function pointInRing(lng: number, lat: number, ring: Ring): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const crosses = yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
    if (crosses) inside = !inside;
  }
  return inside;
}

function pointInPolygon(lng: number, lat: number, coords: PolygonCoords): boolean {
  // First ring is the outer boundary; any further rings are holes. None of our
  // neighborhood shapes have holes today, but honor the GeoJSON spec anyway.
  if (!pointInRing(lng, lat, coords[0])) return false;
  for (let i = 1; i < coords.length; i++) {
    if (pointInRing(lng, lat, coords[i])) return false;
  }
  return true;
}

function pointInGeometry(lng: number, lat: number, geometry: GeoJSON.Geometry): boolean {
  if (geometry.type === 'Polygon') {
    return pointInPolygon(lng, lat, geometry.coordinates as PolygonCoords);
  }
  if (geometry.type === 'MultiPolygon') {
    return (geometry.coordinates as PolygonCoords[]).some((polygon) => pointInPolygon(lng, lat, polygon));
  }
  return false;
}

function distanceToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSquared));
  const closestX = ax + t * dx;
  const closestY = ay + t * dy;
  return Math.hypot(px - closestX, py - closestY);
}

function distanceToRing(lng: number, lat: number, ring: Ring): number {
  let min = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[j];
    const [bx, by] = ring[i];
    min = Math.min(min, distanceToSegment(lng, lat, ax, ay, bx, by));
  }
  return min;
}

function distanceToGeometry(lng: number, lat: number, geometry: GeoJSON.Geometry): number {
  const rings: Ring[] =
    geometry.type === 'Polygon'
      ? (geometry.coordinates as PolygonCoords)
      : geometry.type === 'MultiPolygon'
        ? (geometry.coordinates as PolygonCoords[]).flat()
        : [];
  return rings.reduce((min, ring) => Math.min(min, distanceToRing(lng, lat, ring)), Infinity);
}

const EARTH_RADIUS_MILES = 3958.8;

/** Great-circle distance between two lat/lng points, in miles. */
export function haversineMiles(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return EARTH_RADIUS_MILES * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Finds which neighborhood a coordinate falls within. If the point doesn't land
 * inside any drawn boundary (addresses geocode slightly outside our hand-drawn,
 * stylized shapes more often than you'd expect), falls back to whichever
 * neighborhood's boundary is closest.
 */
export function findNeighborhoodSlug(lat: number, lng: number): string | undefined {
  const contains = neighborhoodsGeo.filter((n) => pointInGeometry(lng, lat, n.geometry as GeoJSON.Geometry));
  if (contains.length > 0) return contains[0].slug;

  let closest: { slug: string; distance: number } | undefined;
  for (const n of neighborhoodsGeo) {
    const distance = distanceToGeometry(lng, lat, n.geometry as GeoJSON.Geometry);
    if (!closest || distance < closest.distance) closest = { slug: n.slug, distance };
  }
  return closest?.slug;
}
