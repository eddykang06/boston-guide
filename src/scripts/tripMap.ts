import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

interface Pin {
  n: number;
  name: string;
  lat: number;
  lng: number;
  note: string;
  href: string;
}
interface Day {
  date: string;
  stops: Pin[];
  legs: { mode: 'walk' | 'transit'; path: [number, number][] | null }[];
}

const days: Day[] = JSON.parse(document.getElementById('trip-data')!.textContent!);
const chips = [...document.querySelectorAll<HTMLButtonElement>('.chip')];
const sections = [...document.querySelectorAll<HTMLElement>('.day')];

const map = L.map('map', { minZoom: 3 });
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  maxZoom: 19,
}).addTo(map);
const layer = L.layerGroup().addTo(map);
let markers: L.Marker[] = [];

const bounds = (pins: Pin[]) => L.latLngBounds(pins.map((p) => [p.lat, p.lng]));
const fit = (pins: Pin[]) => map.fitBounds(bounds(pins), { padding: [40, 40], maxZoom: 16 });
const everyStop = days.flatMap((d) => d.stops);

function popup(pin: Pin): HTMLElement {
  const box = document.createElement('div');
  box.className = 'stop-popup';
  box.appendChild(document.createElement('strong')).textContent = pin.name;
  if (pin.href) {
    const link = box.appendChild(document.createElement('a'));
    link.href = pin.href;
    link.textContent = 'Open in the guide';
  }
  return box;
}

function select(date: string) {
  const day = days.find((d) => d.date === date)!;
  layer.clearLayers();
  markers = day.stops.map((pin) =>
    L.marker([pin.lat, pin.lng], {
      title: pin.name,
      icon: L.divIcon({ className: 'stop-pin', html: `<span class="pin">${pin.n}</span>`, iconSize: [28, 28] }),
    })
      .bindPopup(popup(pin), { offset: [0, -8] })
      .on('popupopen', () => setActive(pin.n))
      .addTo(layer),
  );
  // Walking legs follow streets. Transit legs are drawn straight and dashed.
  day.legs.forEach((leg, i) => {
    const from = day.stops[i];
    const to = day.stops[i + 1];
    const line = leg.mode === 'walk' && leg.path ? leg.path : [[from.lat, from.lng], [to.lat, to.lng]];
    L.polyline(line as L.LatLngTuple[], {
      className: `route route-${leg.mode}`,
      color: getComputedStyle(document.body).getPropertyValue('--accent').trim() || '#111827',
      weight: 4,
      opacity: 0.85,
      dashArray: leg.mode === 'transit' || !leg.path ? '2 9' : undefined,
      lineCap: 'round',
    }).addTo(layer);
  });
  if (day.stops.length > 0) fit(day.stops);
  setActive(null);

  for (const chip of chips) chip.setAttribute('aria-pressed', String(chip.dataset.day === date));
  for (const section of sections) section.hidden = section.dataset.day !== date;
  const url = new URL(location.href);
  url.searchParams.set('day', date);
  history.replaceState(null, '', url);
}

function setActive(n: number | null) {
  markers.forEach((m, i) => m.getElement()?.classList.toggle('active', i + 1 === n));
  for (const row of document.querySelectorAll<HTMLElement>('.stop-row')) row.classList.toggle('active', Number(row.dataset.n) === n && !row.closest('[hidden]'));
}
map.on('popupclose', () => setActive(null));

for (const chip of chips) chip.addEventListener('click', () => select(chip.dataset.day!));
for (const row of document.querySelectorAll<HTMLElement>('.stop-row')) {
  row.addEventListener('click', () => markers[Number(row.dataset.n) - 1]?.openPopup());
}

if (everyStop.length > 0) fit(everyStop);
else map.setView([42.36, -71.06], 12);
const requested = new URLSearchParams(location.search).get('day');
select(days.some((d) => d.date === requested) ? requested! : (days.find((d) => d.stops.length > 0) ?? days[0]).date);
