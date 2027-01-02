import { expect, test } from '@playwright/test';
import { dayTotal, easternInstant, googleDirections, legView, legsOf } from '../src/lib/trips';

// Intent: legs over 20 minutes on foot count as transit, and transit is timed at 10 AM, 2 PM or 6 PM Eastern
// by part of day, 2 PM when unset (the trip pages ask).
test('Eastern times follow daylight saving, which began on Mar 14, 2027', () => {
  expect(easternInstant('2027-03-13', 14)).toBe('2027-03-13T19:00:00.000Z');
  expect(easternInstant('2027-03-14', 14)).toBe('2027-03-14T18:00:00.000Z');
});

const church = { lat: 42.3744512, lng: -71.1170828 };
const plaza = { lat: 42.3444574, lng: -71.0833719 };
const garden = { lat: 42.3540901, lng: -71.0700402 };

test('a leg is timed by the part of day of the stop it arrives at', () => {
  const [morning, none, evening] = [
    legsOf('2027-03-14', [church, { ...plaza, part: 'Morning' as const }])[0],
    legsOf('2027-03-14', [church, plaza])[0],
    legsOf('2027-03-14', [church, { ...plaza, part: 'Evening' as const }])[0],
  ];
  expect([morning.transitAt, none.transitAt, evening.transitAt]).toEqual([
    '2027-03-14T14:00:00.000Z',
    '2027-03-14T18:00:00.000Z',
    '2027-03-14T22:00:00.000Z',
  ]);
});

test('a 64 minute walk counts as transit and a 12 minute walk stays a walk', () => {
  const [long] = legsOf('2027-03-14', [church, plaza]);
  const [short] = legsOf('2027-03-14', [plaza, garden]);
  const routes = {
    [long.key]: { minutes: 64, km: 4.8 },
    [long.transitKey]: { minutes: 34 },
    [short.key]: { minutes: 12, km: 0.9, path: [[42.3444, -71.0833]] as [number, number][] },
  };
  expect(legView(long, routes)).toMatchObject({ mode: 'transit', minutes: 34, label: '34 min by transit · or 64 min walk' });
  expect(legView(short, routes)).toMatchObject({ mode: 'walk', minutes: 12, label: '12 min walk' });
  expect(dayTotal([legView(long, routes), legView(short, routes)])).toBe(46);
});

test('with no transit time, a long leg shows its walk minutes and links transit directions', () => {
  const [long] = legsOf('2027-03-14', [church, plaza]);
  const view = legView(long, { [long.key]: { minutes: 64, km: 4.8 } });
  expect(view).toMatchObject({ mode: 'transit', minutes: 64, label: '64 min walk · transit time in Google Maps' });
  expect(view.href).toBe(
    'https://www.google.com/maps/dir/?api=1&origin=42.3744512,-71.1170828&destination=42.3444574,-71.0833719&travelmode=transit',
  );
});

test('a routing outage leaves a leg without minutes and the day without a total', () => {
  const [short] = legsOf('2027-03-14', [plaza, garden]);
  const view = legView(short, {});
  expect(view.minutes).toBeUndefined();
  expect(dayTotal([view])).toBeUndefined();
  expect(googleDirections(plaza, garden, 'walking')).toContain('travelmode=walking');
});
