import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { haversineMiles } from '../lib/distance';
import { categoryIcon, type PlaceCategory } from '../lib/placeCategories';

interface Place {
  slug: string;
  name: string;
  lat: number;
  lng: number;
  cat: string;
  bucket: boolean;
  area: string;
}
interface Area {
  slug: string;
  name: string;
  tagline: string;
  color: string;
  count: number;
  geometry: GeoJSON.Geometry;
}

const YOU = '#1a73e8';

const readJson = <T,>(id: string): T => JSON.parse(document.getElementById(id)!.textContent!);
const places = readJson<Place[]>('places-data');
const areas = readJson<Area[]>('areas-data');
const areaBySlug = new Map(areas.map((a) => [a.slug, a]));
const placeBySlug = new Map(places.map((p) => [p.slug, p]));

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const app = document.querySelector<HTMLElement>('.app')!;
const searchInput = $<HTMLInputElement>('search');
const list = $('list');
const nearest = $<HTMLUListElement>('nearest');
const empty = $('empty');
const status = $('status');
const areabar = $('areabar');
const card = $('card');
const cardBody = $('card-body');
const nearBtn = $<HTMLButtonElement>('near');
const chipButtons = [...document.querySelectorAll<HTMLButtonElement>('[data-cat]')];
const rows = new Map(
  [...document.querySelectorAll<HTMLLIElement>('.row')].map((row) => [row.dataset.slug!, row]),
);
const groups = [...document.querySelectorAll<HTMLElement>('.group')];
const narrow = window.matchMedia('(max-width: 899.98px)');

const state = {
  q: '',
  cat: 'all',
  near: false,
  area: null as string | null,
  selected: null as string | null,
  user: null as { lat: number; lng: number } | null,
};

// ---- Map ---------------------------------------------------------------

const map = L.map('map', { renderer: L.canvas({ padding: 0.5, tolerance: 8 }), minZoom: 10 });
// Canvas layers need a view before they are added, and the real fit waits until the map is visible.
map.setView([42.36, -71.1], 12);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  maxZoom: 19,
}).addTo(map);

const areaLayers = new Map<string, L.GeoJSON>();
for (const area of areas) {
  const layer = L.geoJSON(area.geometry, { style: () => areaStyle(area) });
  layer.bindTooltip(`${area.name} · ${area.count} ${area.count === 1 ? 'place' : 'places'}`, { sticky: true, className: 'area-tip' });
  layer.on('click', () => setArea(state.area === area.slug ? null : area.slug));
  layer.addTo(map);
  areaLayers.set(area.slug, layer);
}

function areaStyle(area: Area): L.PathOptions {
  const selected = state.area === area.slug;
  const dimmed = state.area !== null && !selected;
  return {
    color: area.color,
    weight: selected ? 2 : 1,
    opacity: dimmed ? 0.25 : 0.7,
    fillColor: area.color,
    fillOpacity: selected ? 0.22 : dimmed ? 0.07 : 0.2,
  };
}

function markerIcon(place: Place, selected: boolean): L.DivIcon {
  const pinClass = `pin cat-${place.cat}${place.bucket ? ' pin-bucket' : ''}${selected ? ' pin-selected' : ''}`;
  return L.divIcon({ className: '', html: `<span class="${pinClass}">${categoryIcon(place.cat as PlaceCategory)}</span>`, iconSize: [24, 24] });
}

// Shrinks pins at city zoom, where full-size icons pile on top of each other downtown.
const sizePins = () => map.getContainer().classList.toggle('zoomed-out', map.getZoom() < 13);
map.on('zoomend', sizePins);
sizePins();

const markers = new Map<string, L.Marker>();
for (const place of places) {
  const marker = L.marker([place.lat, place.lng], { icon: markerIcon(place, false), keyboard: false });
  marker.bindTooltip(place.name, { direction: 'top', offset: [0, -12], className: 'area-tip' });
  marker.on('click', () => select(place.slug, 'map'));
  markers.set(place.slug, marker);
}

const allBounds = L.featureGroup([...areaLayers.values()]).getBounds();
let needsFit = true;

function fitView() {
  if (!mapVisible()) {
    needsFit = true;
    return;
  }
  needsFit = false;
  map.invalidateSize();
  const areaLayer = state.area ? areaLayers.get(state.area) : null;
  if (areaLayer) {
    map.fitBounds(areaLayer.getBounds(), { padding: [24, 24] });
    return;
  }
  const visible = places.filter((p) => isVisible(p)).map((p) => [p.lat, p.lng] as L.LatLngTuple);
  if (visible.length > 0 && visible.length < places.length) map.fitBounds(L.latLngBounds(visible), { padding: [40, 40], maxZoom: 16 });
  else map.fitBounds(allBounds, { padding: [16, 16] });
}

const mapVisible = () => (document.getElementById('map') as HTMLElement).offsetWidth > 0;

// ---- Filtering ---------------------------------------------------------

function isVisible(place: Place): boolean {
  if (state.area && place.area !== state.area) return false;
  if (state.cat === 'bucket' ? !place.bucket : state.cat !== 'all' && place.cat !== state.cat) return false;
  const q = state.q.trim().toLowerCase();
  return !q || rows.get(place.slug)!.dataset.search!.includes(q);
}

function apply({ fit = true } = {}) {
  let shown = 0;
  for (const place of places) {
    const ok = isVisible(place);
    rows.get(place.slug)!.hidden = !ok;
    const marker = markers.get(place.slug)!;
    if (ok) {
      shown++;
      if (!map.hasLayer(marker)) marker.addTo(map);
    } else {
      marker.remove();
    }
  }
  for (const group of groups) group.hidden = !group.querySelector('.row:not([hidden])');
  nearest.hidden = !state.near;
  list.classList.toggle('is-near', state.near);
  empty.hidden = shown > 0;

  for (const [slug, layer] of areaLayers) layer.setStyle(areaStyle(areaBySlug.get(slug)!));

  const area = state.area ? areaBySlug.get(state.area) : null;
  areabar.hidden = !area;
  if (area) {
    $('area-name').textContent = area.name;
    $('area-tagline').textContent = area.tagline;
  }

  for (const btn of chipButtons) btn.setAttribute('aria-pressed', String(btn.dataset.cat === state.cat));
  nearBtn.setAttribute('aria-pressed', String(state.near));

  if (state.selected && !isVisible(placeBySlug.get(state.selected)!)) deselect();
  if (fit) fitView();
}

function setArea(slug: string | null) {
  state.area = slug && areaBySlug.has(slug) ? slug : null;
  const url = new URL(location.href);
  if (state.area) url.searchParams.set('area', state.area);
  else url.searchParams.delete('area');
  history.replaceState(history.state, '', url);
  apply();
  list.scrollTop = 0;
  if (narrow.matches && app.dataset.view === 'list') window.scrollTo({ top: list.offsetTop - 8 });
}

// ---- Near me -----------------------------------------------------------

function showStatus(message: string) {
  status.textContent = message;
  status.hidden = !message;
}

function sortByDistance() {
  const user = state.user!;
  const sorted = places
    .map((p) => ({ p, d: haversineMiles(user.lat, user.lng, p.lat, p.lng) }))
    .sort((a, b) => a.d - b.d);
  for (const { p, d } of sorted) {
    const row = rows.get(p.slug)!;
    row.querySelector('.dist')!.textContent = `${d < 0.1 ? '<0.1' : d.toFixed(1)} mi`;
    nearest.append(row);
  }
}

function restoreGrouping() {
  const byIndex = [...rows.values()].sort((a, b) => Number(a.dataset.i) - Number(b.dataset.i));
  for (const row of byIndex) {
    const p = placeBySlug.get(row.dataset.slug!)!;
    row.querySelector('.dist')!.textContent = '';
    document.querySelector(`.group[data-area="${p.area}"] ul`)!.append(row);
  }
}

function setNear(on: boolean) {
  if (on === state.near) return;
  state.near = on;
  if (on) sortByDistance();
  else restoreGrouping();
  apply({ fit: false });
  list.scrollTop = 0;
}

nearBtn.addEventListener('click', () => {
  if (state.near) {
    setNear(false);
    return;
  }
  if (state.user) {
    setNear(true);
    return;
  }
  if (!navigator.geolocation) {
    showStatus('This browser cannot share your location.');
    return;
  }
  showStatus('Finding your location…');
  nearBtn.disabled = true;
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      nearBtn.disabled = false;
      showStatus('');
      state.user = { lat: coords.latitude, lng: coords.longitude };
      L.circleMarker([coords.latitude, coords.longitude], { radius: 7, color: '#fff', weight: 2, fillColor: YOU, fillOpacity: 1, interactive: false }).addTo(map);
      setNear(true);
    },
    () => {
      nearBtn.disabled = false;
      showStatus('Could not get your location. Allow location access in your browser to sort by distance.');
    },
    { timeout: 15000 },
  );
});

// ---- Selection ---------------------------------------------------------

function collapse(slug: string) {
  const row = rows.get(slug)!;
  row.classList.remove('open');
  row.querySelector('.row-head')!.setAttribute('aria-expanded', 'false');
  row.querySelector<HTMLElement>('.row-detail')!.hidden = true;
  const marker = markers.get(slug)!;
  marker.setIcon(markerIcon(placeBySlug.get(slug)!, false));
  marker.setZIndexOffset(0);
}

function select(slug: string, from: 'row' | 'map' | 'hash') {
  const place = placeBySlug.get(slug);
  if (!place) return;
  if (!isVisible(place)) {
    state.q = '';
    searchInput.value = '';
    state.cat = 'all';
    if (state.area && state.area !== place.area) state.area = null;
    apply({ fit: false });
  }
  if (state.selected && state.selected !== slug) collapse(state.selected);
  state.selected = slug;

  const row = rows.get(slug)!;
  row.classList.add('open');
  row.querySelector('.row-head')!.setAttribute('aria-expanded', 'true');
  row.querySelector<HTMLElement>('.row-detail')!.hidden = false;
  const marker = markers.get(slug)!;
  marker.setIcon(markerIcon(place, true));
  marker.setZIndexOffset(1000);

  const url = new URL(location.href);
  url.hash = slug;
  if (from === 'map' && narrow.matches) {
    showCard(slug);
    history.pushState({ card: slug }, '', url);
  } else {
    history.replaceState(history.state, '', url);
  }

  if (from === 'hash' && mapVisible()) map.panTo([place.lat, place.lng]);
  if (from !== 'row' && !(narrow.matches && app.dataset.view === 'map')) {
    row.scrollIntoView({ block: 'center', behavior: reduceMotion() ? 'auto' : 'smooth' });
  }
}

function deselect() {
  if (state.selected) collapse(state.selected);
  state.selected = null;
  hideCard();
  if (location.hash) {
    const url = new URL(location.href);
    url.hash = '';
    history.replaceState(history.state, '', url);
  }
}

const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

for (const [slug, row] of rows) {
  row.querySelector('.row-head')!.addEventListener('click', () => {
    if (state.selected === slug) deselect();
    else select(slug, 'row');
  });
}

for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-area-btn]')) {
  btn.addEventListener('click', () => setArea(btn.dataset.areaBtn!));
}
$('area-clear').addEventListener('click', () => setArea(null));

// ---- Bottom place card (narrow screens) --------------------------------

function showCard(slug: string) {
  const row = rows.get(slug)!;
  cardBody.replaceChildren();
  const text = row.querySelector('.row-text')!.cloneNode(true) as HTMLElement;
  text.querySelector('.dist')?.remove();
  const detail = row.querySelector('.row-detail')!.cloneNode(true) as HTMLElement;
  detail.removeAttribute('id');
  detail.hidden = false;
  cardBody.append(text, detail);
  card.hidden = false;
  card.scrollTop = 0;
}

function hideCard() {
  card.hidden = true;
}

$('card-close').addEventListener('click', () => {
  if (history.state?.card) history.back();
  else deselect();
});

// Back closes the card, then the selection follows whatever hash history restored.
window.addEventListener('popstate', () => {
  hideCard();
  const slug = location.hash.slice(1);
  if (slug && placeBySlug.has(slug)) {
    if (slug !== state.selected) select(slug, 'row');
  } else if (state.selected) {
    deselect();
  }
});

window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !card.hidden) $('card-close').click();
});

window.addEventListener('hashchange', () => {
  const slug = location.hash.slice(1);
  if (slug && slug !== state.selected && placeBySlug.has(slug)) select(slug, 'hash');
});

// ---- Controls ----------------------------------------------------------

searchInput.addEventListener('input', () => {
  state.q = searchInput.value;
  apply();
});

for (const btn of chipButtons) {
  btn.addEventListener('click', () => {
    state.cat = btn.dataset.cat!;
    apply();
  });
}

for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-view-btn]')) {
  btn.addEventListener('click', () => {
    app.dataset.view = btn.dataset.viewBtn;
    for (const other of document.querySelectorAll('[data-view-btn]')) other.setAttribute('aria-pressed', String(other === btn));
    if (btn.dataset.viewBtn === 'map') {
      fitViewOnShow();
    } else {
      hideCard();
    }
  });
}

function fitViewOnShow() {
  map.invalidateSize();
  if (needsFit) fitView();
}

narrow.addEventListener('change', () => {
  map.invalidateSize();
  if (!narrow.matches) {
    app.dataset.view = 'list';
    hideCard();
  }
});

// ---- Start -------------------------------------------------------------

const initialArea = new URLSearchParams(location.search).get('area');
if (initialArea && areaBySlug.has(initialArea)) state.area = initialArea;
apply();
const initialSlug = location.hash.slice(1);
if (initialSlug && placeBySlug.has(initialSlug)) select(initialSlug, 'hash');
