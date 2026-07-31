import L from 'leaflet';
import { setUserLocation } from './userLocation';
import { CATEGORY_ORDER, categoryLabel, type PlaceCategory } from './placeCategories';

export { CATEGORY_ORDER, categoryLabel, type PlaceCategory };

// Simple single-color glyphs (drawn for a 24x24 box) — kept intentionally
// minimal so they stay legible at marker size on both maps.
const CATEGORY_ICON_GLYPH: Record<PlaceCategory, string> = {
  restaurant: `
    <g fill="none" stroke="white" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
      <line x1="8" y1="3" x2="8" y2="10"/>
      <line x1="10.5" y1="3" x2="10.5" y2="10"/>
      <line x1="13" y1="3" x2="13" y2="10"/>
      <path d="M8,10 C8,12 13,12 13,10"/>
      <line x1="10.5" y1="11" x2="10.5" y2="21"/>
      <path d="M16,3 C15,7 15,10 16.5,11.5 C17,12 17,12.5 17,13 L17,21" stroke-width="1.8"/>
    </g>`,
  cafeDessert: `
    <g fill="none" stroke="white" stroke-linecap="round" stroke-linejoin="round">
      <path d="M6,11 h10 v5.5 a3.5,3.5 0 0 1 -3.5,3.5 h-3 a3.5,3.5 0 0 1 -3.5,-3.5 Z" stroke-width="1.7"/>
      <path d="M16,12.5 h1.6 a2.2,2.2 0 0 1 0,4.4 h-1.6" stroke-width="1.5"/>
      <path d="M8.7,8.3 C8,7 9.3,6.3 8.7,5" stroke-width="1.3"/>
      <path d="M12,8.3 C11.3,7 12.6,6.3 12,5" stroke-width="1.3"/>
    </g>`,
  store: `
    <g>
      <path d="M9,10 v-2.5 a3,3.2 0 0 1 6,0 v2.5" fill="none" stroke="white" stroke-width="1.5" stroke-linecap="round"/>
      <path d="M6,10 h12 l-1.1,10 a1.8,1.8 0 0 1 -1.8,1.6 h-6.2 a1.8,1.8 0 0 1 -1.8,-1.6 Z" fill="white"/>
    </g>`,
  attraction: `
    <path fill="white" d="M12,3.5 L13.998,9.249 L20.084,9.373 L15.234,13.051 L16.996,18.877 L12,15.4 L7.004,18.877 L8.766,13.051 L3.916,9.373 L10.002,9.249 Z"/>`,
};

/** The same colored-circle-plus-glyph badge used for both marker icons and legend rows. */
function categoryIconSvg(category: PlaceCategory, color: string, size = 28): string {
  const glyph = CATEGORY_ICON_GLYPH[category] ?? CATEGORY_ICON_GLYPH.attraction;
  return `
    <svg width="${size}" height="${size}" viewBox="0 0 28 28" xmlns="http://www.w3.org/2000/svg">
      <circle cx="14" cy="14" r="13" fill="${color}" stroke="white" stroke-width="1.6"/>
      <g transform="translate(2,2)">${glyph}</g>
    </svg>`;
}

/** A small colored badge with a category glyph, used for both map views. */
export function createCategoryIcon(category: PlaceCategory, color: string): L.DivIcon {
  return L.divIcon({
    html: categoryIconSvg(category, color),
    className: 'category-marker',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    tooltipAnchor: [0, -14],
  });
}

/**
 * A minimal "icon → label" key for a map, one row per category. Color is a
 * single neutral accent (not tied to any specific neighborhood) since the
 * legend is explaining shape, not color.
 */
export function createMapLegend(color: string): HTMLElement {
  const legend = document.createElement('div');
  legend.className = 'map-legend';

  for (const category of CATEGORY_ORDER) {
    const row = document.createElement('div');
    row.className = 'map-legend-row';

    const icon = document.createElement('span');
    icon.className = 'map-legend-icon';
    icon.innerHTML = categoryIconSvg(category, color, 18);

    const label = document.createElement('span');
    label.textContent = categoryLabel(category);

    row.append(icon, label);
    legend.appendChild(row);
  }

  return legend;
}

export interface PlaceMarkerData {
  name: string;
  lat: number;
  lng: number;
  category: PlaceCategory;
  blurb?: string;
  photos?: string[];
  bucketList?: boolean;
  /** Neighborhood slug to navigate to when this marker is clicked. */
  neighborhoodSlug?: string;
}

/** Builds the hover/tap preview card shown for a place marker on either map. */
export function createPlacePreview(place: PlaceMarkerData): HTMLElement {
  const preview = document.createElement('div');
  preview.className = 'place-preview';

  const photos = place.photos ?? [];
  if (photos.length > 0) {
    const photosEl = document.createElement('div');
    photosEl.className = 'place-preview-photos';
    photosEl.style.gridTemplateColumns = `repeat(${photos.length}, 1fr)`;
    for (const src of photos) {
      const img = document.createElement('img');
      img.src = src;
      img.alt = '';
      img.className = 'place-preview-photo';
      photosEl.appendChild(img);
    }
    preview.appendChild(photosEl);
  }

  const body = document.createElement('div');
  body.className = 'place-preview-body';

  const title = document.createElement('div');
  title.className = 'place-preview-title';
  title.textContent = place.name;
  body.appendChild(title);

  if (place.bucketList) {
    const bucketList = document.createElement('div');
    bucketList.className = 'place-preview-bucket-list';
    bucketList.textContent = '🔖 Bucket list';
    body.appendChild(bucketList);
  }

  const category = document.createElement('div');
  category.className = 'place-preview-category';
  category.textContent = categoryLabel(place.category);
  body.appendChild(category);

  if (place.blurb) {
    const blurb = document.createElement('div');
    blurb.className = 'place-preview-blurb';
    blurb.textContent = place.blurb;
    body.appendChild(blurb);
  }

  preview.appendChild(body);
  return preview;
}

/**
 * Wires up "show my location" for a map: a control button, a blue dot +
 * accuracy ring with a permanent "You are here" label, and an automatic
 * first attempt on load. `recenter` controls whether finding the user's
 * location also pans/zooms the map to it — on the citywide map that's
 * wanted, but on a single neighborhood's map it would pull the view away
 * from the neighborhood being shown if the user isn't physically there.
 */
export function setupLocateFeature(map: L.Map, { recenter }: { recenter: boolean }): { locate: () => void } {
  let locationMarker: L.CircleMarker | null = null;
  let accuracyRing: L.CircleMarker | null = null;

  function locate(onSettled?: () => void) {
    if (!navigator.geolocation) {
      onSettled?.();
      return;
    }

    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const latLng: L.LatLngTuple = [coords.latitude, coords.longitude];
        setUserLocation({ lat: coords.latitude, lng: coords.longitude });

        if (locationMarker && accuracyRing) {
          locationMarker.setLatLng(latLng);
          accuracyRing.setLatLng(latLng);
        } else {
          // Fixed pixel radius (not L.circle's meter-based radius) so this ring
          // stays the same visual size at any zoom level.
          accuracyRing = L.circleMarker(latLng, {
            radius: 16,
            color: '#2563eb',
            weight: 1,
            fillColor: '#2563eb',
            fillOpacity: 0.15,
          }).addTo(map);
          locationMarker = L.circleMarker(latLng, {
            radius: 8,
            color: '#fff',
            weight: 2,
            fillColor: '#2563eb',
            fillOpacity: 1,
          }).addTo(map);
          locationMarker.bindTooltip('You are here', {
            permanent: true,
            direction: 'top',
            offset: [0, -10],
            className: 'you-are-here-tooltip',
          });
        }

        if (recenter) {
          map.setView(latLng, Math.max(map.getZoom(), 15));
        }
        onSettled?.();
      },
      () => onSettled?.(),
    );
  }

  // "⌖" alone doesn't explain itself on a first visit, and a mouseover title
  // never shows on a touch device anyway - so the button starts with a
  // "Locate me" label and collapses to the icon alone (its title tooltip
  // still covers desktop hover) once its purpose has been demonstrated, i.e.
  // right after the first time a location lookup settles.
  let locateButtonEl: HTMLButtonElement | null = null;
  function collapseLocateLabel() {
    locateButtonEl?.classList.remove('locate-control--labeled');
  }

  const LocateControl = L.Control.extend({
    options: { position: 'topright' },
    onAdd() {
      const button = L.DomUtil.create('button', 'locate-control locate-control--labeled');
      button.type = 'button';
      button.title = 'Show my location';
      button.setAttribute('aria-label', 'Show my location');

      const icon = document.createElement('span');
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = '⌖';
      const label = document.createElement('span');
      label.className = 'locate-control-label';
      label.textContent = 'Locate me';
      button.append(icon, label);

      L.DomEvent.disableClickPropagation(button);

      button.addEventListener('click', () => {
        button.disabled = true;
        locate(() => {
          button.disabled = false;
          collapseLocateLabel();
        });
      });

      locateButtonEl = button;
      return button;
    },
  });

  map.addControl(new LocateControl());

  // Browsers increasingly refuse to show a geolocation permission prompt for
  // a request that isn't tied to a real user gesture - iOS Safari silently
  // ignores it, and Chrome's "quiet permissions" heuristic suppresses the
  // prompt UI for low-engagement sites - so calling locate() unconditionally
  // on load meant mobile visitors often never saw a prompt at all. Firing it
  // on the first genuine interaction instead still feels immediate but
  // reliably triggers the prompt everywhere.
  //
  // Two things matter for that gesture to actually count on mobile:
  //  - it has to be `click`/`keydown`, not `touchstart`/`pointerdown`. Those
  //    fire the instant a finger touches the screen, before the browser
  //    knows it's a tap rather than the start of a scroll or map drag, and
  //    engines like iOS Safari don't credit that moment as "real" user
  //    activation for permission-gated APIs - only the completed gesture is.
  //  - it has to be registered on the capture phase. Leaflet's own controls
  //    (zoom, attribution, and our own legend/locate buttons) call
  //    `stopPropagation` on their container so map clicks don't leak through
  //    to the page underneath, which would otherwise stop a bubble-phase
  //    listener on `document` from ever seeing a tap that lands on them.
  //    Capture-phase listeners run top-down before any of that, so they
  //    fire regardless of what the target does afterward.
  let hasAutoRequested = false;
  function requestLocationOnce() {
    if (hasAutoRequested) return;
    hasAutoRequested = true;
    locate(collapseLocateLabel);
  }
  for (const eventName of ['click', 'keydown']) {
    document.addEventListener(eventName, requestLocationOnce, { once: true, capture: true });
  }

  return { locate: () => locate() };
}

/** Creates a Leaflet marker for a place, with its category icon and hover preview bound. */
export function createPlaceMarker(place: PlaceMarkerData, color: string): L.Marker {
  const marker = L.marker([place.lat, place.lng], { icon: createCategoryIcon(place.category, color) });
  marker.bindTooltip(createPlacePreview(place), {
    direction: 'top',
    offset: [0, -8],
    className: 'place-preview-tooltip',
  });

  if (place.neighborhoodSlug) {
    const slug = place.neighborhoodSlug;
    marker.on('click', () => {
      window.location.href = `${import.meta.env.BASE_URL}neighborhoods/${slug}/`;
    });
  }

  return marker;
}
