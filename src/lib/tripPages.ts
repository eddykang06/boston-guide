import { getCollection } from 'astro:content';
import { resolveStops } from './posts';
import { loadRoutes } from './routes';
import { dayTotal, legsOf, legView, type LegView, type TripStop } from './trips';

export interface DayView {
  date: string;
  stops: TripStop[];
  legs: LegView[];
  total?: number;
}

export async function loadTrips() {
  const [trips, places] = await Promise.all([getCollection('trips'), getCollection('places')]);
  const guide = places.map((p) => ({ id: p.id, name: p.data.name, lat: p.data.lat, lng: p.data.lng, category: p.data.category }));
  const regionOf = new Map(places.map((p) => [p.id, p.data.region]));

  const built = trips.map((trip) => {
    const { start, end, days } = trip.data;
    const iso = (d: Date) => d.toISOString().slice(0, 10);
    const seen = new Set<string>();
    const stopsByDay = days.map((day) => {
      const date = iso(day.date);
      if (date < iso(start) || date > iso(end) || seen.has(date)) {
        throw new Error(`Trip "${trip.id}" lists ${date}, which is outside ${iso(start)} to ${iso(end)} or listed twice.`);
      }
      seen.add(date);
      const resolved = resolveStops(trip.id, day.stops.map((s) => s.place), guide, 'Trip');
      const stops: TripStop[] = resolved.map((s, i) => ({
        ...s,
        inGuide: regionOf.get(s.slug) === 'boston',
        part: day.stops[i].part,
        note: day.stops[i].note,
      }));
      return { date, stops, legs: legsOf(date, stops) };
    });
    return { trip, stopsByDay };
  });

  const routes = await loadRoutes(built.flatMap((b) => b.stopsByDay.flatMap((d) => d.legs)));
  return built.map(({ trip, stopsByDay }) => ({
    trip,
    days: stopsByDay.map((d): DayView => {
      const legs = d.legs.map((leg) => legView(leg, routes));
      return { date: d.date, stops: d.stops, legs, total: dayTotal(legs) };
    }),
  }));
}

