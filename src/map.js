import L from 'leaflet';
import 'leaflet.markercluster';
import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import { iconMarkup } from './dom.js';

// Colori distinguibili tra loro e leggibili con l'icona bianca sopra.
const COLORS = ['#a3480f', '#1f5fa8', '#8a2f7d', '#2f7a2c', '#b3203a', '#5a4bb5', '#0b7480', '#75620b', '#5c4033', '#48566a', '#c2185b', '#3d6b00', '#00507e', '#7a0048'];
export const memberColor = (index) => COLORS[Math.max(index, 0) % COLORS.length];

export function pinIcon(color) {
  return L.divIcon({
    className: 'pin',
    html: `<span style="background:${color}">${iconMarkup('poop')}</span>`,
    iconSize: [36, 44],
    iconAnchor: [18, 44],
  });
}

export function createMap(el, options = {}) {
  const map = L.map(el, { center: [30, 12], zoom: 2, minZoom: 0, zoomSnap: 0.5, worldCopyJump: true, zoomControl: false, ...options });
  map.attributionControl.setPrefix(false);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  }).addTo(map);
  return map;
}

export function createMainMap(el, onSelect) {
  const map = createMap(el);
  const cluster = L.markerClusterGroup({
    showCoverageOnHover: false,
    maxClusterRadius: 44,
    iconCreateFunction: (c) =>
      L.divIcon({ className: 'cluster', html: `<span>${c.getChildCount()}</span>`, iconSize: [44, 44] }),
  }).addTo(map);
  let fitted = false;
  const fit = (items) => {
    if (!items.length) return;
    map.fitBounds(L.latLngBounds(items.map((s) => [s.lat, s.lng])), { padding: [60, 60], maxZoom: 13, animate: false });
  };

  return {
    map,
    render(items, describe) {
      cluster.clearLayers();
      cluster.addLayers(
        items.map((s) => {
          const { color, label } = describe(s);
          return L.marker([s.lat, s.lng], { icon: pinIcon(color), title: label, alt: label }).on('click', () =>
            onSelect(s.id),
          );
        }),
      );
      if (!fitted && items.length) {
        fit(items);
        fitted = true;
      }
    },
    fit,
    focus: (s) => map.setView([s.lat, s.lng], 17, { animate: false }),
  };
}

// Mappa piccola del modulo: toccare o trascinare il pin sceglie il punto.
export function createPicker(el, { center, zoom, value, color, onPick }) {
  const map = createMap(el, { center, zoom, zoomControl: true });
  let marker;
  function set({ lat, lng }, recenter) {
    if (marker) marker.setLatLng([lat, lng]);
    else {
      marker = L.marker([lat, lng], { icon: pinIcon(color), draggable: true, alt: 'Punto scelto' }).addTo(map);
      marker.on('dragend', () => pick(marker.getLatLng()));
    }
    if (recenter) map.setView([lat, lng], Math.max(map.getZoom(), 16), { animate: false });
  }
  function pick(latlng) {
    const p = latlng.wrap();
    set(p);
    onPick({ lat: p.lat, lng: p.lng });
  }
  map.on('click', (e) => pick(e.latlng));
  if (value) set(value);
  return { set: (p) => set(p, true), destroy: () => map.remove() };
}
