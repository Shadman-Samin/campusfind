import { icon } from '/js/art.js';
import { localizeValue, s } from '/js/core.js';

const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const defaultZoom = place => place?.id === 'diu' || place?.category === 'Campus' ? 17 : 18;
let leafletPromise;

function loadLeaflet() {
  if (leafletPromise) return leafletPromise;
  leafletPromise = new Promise((resolve, reject) => {
    if (window.L) return resolve(window.L);
    if (!document.querySelector('link[data-leaflet]')) {
      const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: '/vendor/leaflet/leaflet.css' });
      link.dataset.leaflet = '';
      document.head.append(link);
    }
    const script = document.querySelector('script[data-leaflet]') || Object.assign(document.createElement('script'), { src: '/vendor/leaflet/leaflet.js' });
    script.dataset.leaflet = '';
    script.onload = () => resolve(window.L);
    script.onerror = reject;
    if (!script.isConnected) document.head.append(script);
  });
  return leafletPromise;
}

function markerIcon(L, item) {
  const kind = item.type?.toLowerCase() === 'lost' ? 'lost' : item.type?.toLowerCase() === 'found' ? 'found' : 'sighting';
  return L.divIcon({ className: `venue-map-marker ${kind}`, html: `<span>${icon(kind, 16)}</span>`, iconSize: [32, 32], iconAnchor: [16, 16] });
}

export async function createPublicMap(container, { place, items = [], selectedItem = null, onItem, onNearby }) {
  const L = await loadLeaflet();
  const root = document.createElement('div');
  root.className = 'venue-map-root';
  root.innerHTML = `<div class="venue-map" aria-label="${escape(localizeValue(place?.name || 'OpenStreetMap'))}"></div>
    <div class="venue-map-toolbar" role="group" aria-label="${escape(s.mapFindCloseFindings)}">
      <label>${escape(s.mapRadius)} <select data-map-radius><option value="250">250 m</option><option value="500" selected>500 m</option><option value="1000">1 km</option></select></label>
      <button type="button" data-map-nearby disabled>${escape(s.mapFindCloseFindings)}</button>
      <span data-map-status class="small muted" role="status">${escape(s.mapChoosePoint)}</span>
    </div>`;
  container.replaceChildren(root);
  const map = L.map(root.querySelector('.venue-map'), { zoomControl: true, attributionControl: true, preferCanvas: true });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" rel="noreferrer">OpenStreetMap contributors</a>',
    referrerPolicy: 'strict-origin-when-cross-origin',
  }).addTo(map);
  const fallback = place?.lat && place?.lng ? [place.lat, place.lng] : [23.8768, 90.31998];
  map.setView(fallback, defaultZoom(place));
  const layers = new Map();
  let origin = null;
  let selectedMapItem = selectedItem;
  let disposed = false;
  const status = root.querySelector('[data-map-status]');
  const nearbyButton = root.querySelector('[data-map-nearby]');

  const originText = point => point?.precision === 'approximate' ? s.mapSelectedApproximate : s.mapSelectedExact;
  const clearLayers = () => { for (const layer of layers.values()) { map.removeLayer(layer.marker); if (layer.circle) map.removeLayer(layer.circle); } layers.clear(); };
  const render = (nextItems, preserveOrigin = false) => {
    clearLayers();
    for (const item of nextItems) {
      const point = item.mapLocation;
      if (!point || !Number.isFinite(point.lat) || !Number.isFinite(point.lng)) continue;
      const marker = L.marker([point.lat, point.lng], { icon: markerIcon(L, item), title: item.title || 'Report', keyboard: true }).addTo(map);
      marker.bindPopup(`<strong>${escape(item.title || item.text || 'Report')}</strong><br><span>${escape(item.distanceMeters != null ? (point.precision === 'approximate' ? s.mapMayBeNearby : s.mapExactDistance.replace('{distance}', String(Math.round(item.distanceMeters)))) : point.precision === 'approximate' ? s.copyApproximateArea : s.mapExactPublicPoint)}</span>`);
      marker.on('click', () => onItem?.(item));
      marker.on('keypress', event => { if (event.originalEvent.key === 'Enter') onItem?.(item); });
      layers.set(`${item.type || 'sighting'}:${item.id}`, { marker, circle: null });
      if (point.radiusMeters > 0) {
        const circle = L.circle([point.lat, point.lng], { radius: point.radiusMeters, color: 'var(--found)', fillColor: 'var(--found)', fillOpacity: .12, weight: 2 }).addTo(map);
        layers.get(`${item.type || 'sighting'}:${item.id}`).circle = circle;
      }
    }
    if (selectedMapItem && !preserveOrigin) selectItem(selectedMapItem);
  };
  const selectItem = item => {
    selectedMapItem = item || null;
    const point = item?.mapLocation;
    origin = point ? { ...point } : null;
    nearbyButton.disabled = !origin;
    status.textContent = origin ? originText(origin) : s.mapChoosePoint;
    if (point) map.setView([point.lat, point.lng], Math.max(map.getZoom(), defaultZoom(place)));
  };
  map.on('click', event => {
    selectedMapItem = null;
    origin = { lat: Number(event.latlng.lat.toFixed(6)), lng: Number(event.latlng.lng.toFixed(6)), precision: 'exact', radiusMeters: 0, source: 'report' };
    nearbyButton.disabled = false;
    status.textContent = s.mapPointSelected;
  });
  nearbyButton.addEventListener('click', async () => {
    if (!origin || disposed) return;
    nearbyButton.disabled = true;
    status.textContent = s.mapNearbyLoading;
    try {
      const radius = Number(root.querySelector('[data-map-radius]').value);
      const nearby = await onNearby?.(origin, radius);
      render(nearby || [], true);
      if (nearby?.length) {
        status.textContent = s.mapNearbyCount.replace('{count}', String(nearby.length));
      } else status.textContent = s.mapNearbyNone;
    } catch { status.textContent = s.mapNearbyUnavailable; }
    nearbyButton.disabled = false;
  });
  render(items);
  return {
    mode: '2d',
    setItems(nextItems) { render(nextItems); },
    selectItem,
    zoom(delta) { map.setZoom(Math.max(2, Math.min(19, map.getZoom() + (delta < 0 ? 1 : -1)))); },
    reset() { map.setView(fallback, defaultZoom(place)); },
    dispose() { disposed = true; map.remove(); root.remove(); },
  };
}

export async function createLocationPicker(container, { place, initial, precision = 'approximate', radiusMeters = 100, onChange }) {
  const L = await loadLeaflet();
  const origin = place?.lat && place?.lng ? [place.lat, place.lng] : [23.8768, 90.31998];
  const map = L.map(container, { zoomControl: true, attributionControl: true }).setView(initial ? [initial.lat, initial.lng] : origin, defaultZoom(place));
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" rel="noreferrer">OpenStreetMap contributors</a>',
    referrerPolicy: 'strict-origin-when-cross-origin',
  }).addTo(map);
  let marker = null, circle = null, selected = null, mode = precision, radius = radiusMeters;
  const normalize = ({ lat, lng }) => {
    if (mode === 'exact') return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
    const step = Math.max(.001, Math.floor(radius / 100) * .001);
    const lonStep = step / Math.max(.2, Math.cos(lat * Math.PI / 180));
    return { lat: Number((Math.round(lat / step) * step).toFixed(6)), lng: Number((Math.round(lng / lonStep) * lonStep).toFixed(6)) };
  };
  const render = point => {
    if (marker) map.removeLayer(marker);
    if (circle) map.removeLayer(circle);
    marker = circle = null;
    selected = point ? { ...normalize(point), precision: mode, radiusMeters: mode === 'exact' ? 0 : radius, source: 'report' } : null;
    if (selected) {
      marker = L.marker([selected.lat, selected.lng], { draggable: mode === 'exact', keyboard: true, title: mode === 'exact' ? 'Exact public location' : 'Approximate public area' }).addTo(map);
      if (mode === 'exact') marker.on('dragend', event => { render(event.target.getLatLng()); onChange?.(selected); });
      if (selected.radiusMeters) circle = L.circle([selected.lat, selected.lng], { radius: selected.radiusMeters, color: 'var(--found)', fillColor: 'var(--found)', fillOpacity: .12, weight: 2 }).addTo(map);
      map.setView([selected.lat, selected.lng], Math.max(map.getZoom(), defaultZoom(place)));
    }
    onChange?.(selected);
  };
  map.on('click', event => render(event.latlng));
  if (initial) render(initial);
  return {
    clear() { render(null); },
    setMode(next) { mode = next; if (!selected) return; render(mode === 'exact' ? null : selected); },
    setRadius(next) { radius = next; if (mode === 'approximate' && selected) render(selected); },
    getLocation() { return selected ? { ...selected } : null; },
    dispose() { map.remove(); container.replaceChildren(); },
  };
}
