import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

interface Pin {
  n: number;
  slug: string;
  name: string;
  lat: number;
  lng: number;
  note: string;
  href: string;
  link: string;
}

const pins: Pin[] = JSON.parse(document.getElementById('stops-data')!.textContent!);

const map = L.map('map', { minZoom: 10 });
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  maxZoom: 19,
}).addTo(map);

const markers = new Map<string, L.Marker>();
for (const pin of pins) {
  const marker = L.marker([pin.lat, pin.lng], {
    title: pin.name,
    icon: L.divIcon({ className: 'stop-pin', html: `<span class="pin">${pin.n}</span>`, iconSize: [28, 28] }),
  });
  marker.bindPopup(popup(pin), { offset: [0, -8] });
  marker.on('popupopen', () => setActive(pin.slug));
  marker.addTo(map);
  markers.set(pin.slug, marker);
}
map.on('popupclose', () => setActive(null));
map.fitBounds(L.latLngBounds(pins.map((p) => [p.lat, p.lng])), { padding: [40, 40], maxZoom: 16 });

function popup(pin: Pin): HTMLElement {
  const box = document.createElement('div');
  box.className = 'stop-popup';
  const name = box.appendChild(document.createElement('strong'));
  name.textContent = pin.name;
  if (pin.note) box.appendChild(document.createElement('span')).textContent = pin.note;
  const link = box.appendChild(document.createElement('a'));
  link.href = pin.href;
  link.textContent = pin.link;
  if (/^https?:/.test(pin.href)) {
    link.target = '_blank';
    link.rel = 'noopener';
  }
  return box;
}

function setActive(slug: string | null) {
  for (const [s, marker] of markers) marker.getElement()?.classList.toggle('active', s === slug);
  for (const el of document.querySelectorAll<HTMLElement>('[data-stop]')) el.classList.toggle('active', el.dataset.stop === slug);
}

// Place links (#slug) in the stop list and the post text open that place on the map.
for (const link of document.querySelectorAll<HTMLAnchorElement>('.post-body a[href^="#"]')) {
  const slug = decodeURIComponent(link.hash.slice(1));
  const marker = markers.get(slug);
  if (!marker) continue;
  link.dataset.stop = slug;
  link.dataset.n = String(pins.find((p) => p.slug === slug)!.n);
  link.addEventListener('click', (event) => {
    event.preventDefault();
    marker.openPopup();
  });
}
