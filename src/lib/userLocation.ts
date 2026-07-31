/**
 * Tiny module-level store for the visitor's last-known location, shared
 * between whichever map is on the page (which already requests geolocation
 * via `setupLocateFeature`) and anything else that wants to react to it, e.g.
 * a "filter by distance" control - without requesting geolocation a second
 * time or racing to see which script runs first: subscribers get the
 * current value immediately if one's already known, then every update after.
 */
export interface UserLocation {
  lat: number;
  lng: number;
}

let current: UserLocation | null = null;
const listeners = new Set<(location: UserLocation) => void>();

export function setUserLocation(location: UserLocation): void {
  current = location;
  for (const listener of listeners) listener(location);
}

export function getUserLocation(): UserLocation | null {
  return current;
}

/** Returns an unsubscribe function. */
export function onUserLocation(listener: (location: UserLocation) => void): () => void {
  if (current) listener(current);
  listeners.add(listener);
  return () => listeners.delete(listener);
}
