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
  const map = L.map(el, { center: [30, 12], zoom: 2, zoomSnap: 0.5, worldCopyJump: true, zoomControl: false,
    // Non si trascina oltre i poli; in orizzontale il mondo si ripete.
    maxBounds: [[-85.05, -36000], [85.05, 36000]], maxBoundsViscosity: 1, ...options });
  // Lo zoom minimo fa sì che il mondo riempia il riquadro in altezza, senza bande vuote.
  // Dev'essere intero: con i decimali markercluster perde dei pin.
  const fill = () => {
    const { y } = map.getSize();
    if (y) map.setMinZoom(Math.max(0, Math.ceil(Math.log2(y / 256))));
  };
  fill();
  map.on('resize', fill);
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
    const bounds = L.latLngBounds(items.map((s) => [s.lat, s.lng]));
    const padding = L.point(60, 60);
    const size = map.getSize().subtract(padding.multiplyBy(2));
    const min = map.getMinZoom();
    const span = map.project(bounds.getSouthEast(), min).subtract(map.project(bounds.getNorthWest(), min));
    if (span.x <= size.x && span.y <= size.y) {
      map.fitBounds(bounds, { padding, maxZoom: 13, animate: false });
      return;
    }
    // Troppo sparse per vederle tutte: si parte da dove ce ne sono di più.
    const middle = (key) => items.map((s) => s[key]).sort((a, b) => a - b)[Math.floor(items.length / 2)];
    map.setView([middle('lat'), middle('lng')], min, { animate: false });
  };

  let markers = [];
  const draw = () => {
    cluster.clearLayers();
    cluster.addLayers(markers);
  };
  // I gruppi sono calcolati a partire dallo zoom minimo: se cambia vanno rifatti.
  map.on('zoomlevelschange', draw);

  return {
    map,
    render(items, describe) {
      markers = items.map((s) => {
        const { color, label } = describe(s);
        return L.marker([s.lat, s.lng], { icon: pinIcon(color), title: label, alt: label }).on('click', () =>
          onSelect(s.id),
        );
      });
      draw();
      if (!fitted && items.length) {
        fit(items);
        fitted = true;
      }
    },
    fit,
    // Tutto il mondo, centrato su una sganga.
    world: (s) => map.setView([s.lat, s.lng], map.getMinZoom(), { animate: false }),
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
