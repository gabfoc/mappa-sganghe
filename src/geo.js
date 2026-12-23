// Ricerca indirizzi con Nominatim (OpenStreetMap): gratuito e senza chiave.
// Le sue regole vietano il completamento automatico, quindi si cerca solo su richiesta.
const BASE = 'https://nominatim.openstreetmap.org';

async function call(path, params) {
  const query = new URLSearchParams({ format: 'jsonv2', 'accept-language': 'it', ...params });
  const res = await fetch(`${BASE}/${path}?${query}`, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error(`Nominatim ${res.status}`);
  return res.json();
}

const shortName = (r) =>
  (r.name || r.display_name.split(',').slice(0, 2).join(',')).trim().slice(0, 120);

export async function searchPlaces(q) {
  const results = await call('search', { q, limit: '5' }).catch(() => {
    throw new Error('La ricerca non risponde. Riprova oppure tocca la mappa.');
  });
  return results.map((r) => ({ name: shortName(r), label: r.display_name, lat: +r.lat, lng: +r.lon }));
}

// Suggerimento facoltativo: se fallisce, il nome si scrive a mano.
export async function placeNameAt(lat, lng) {
  try {
    const r = await call('reverse', { lat, lon: lng, zoom: '18' });
    return r.display_name ? shortName(r) : '';
  } catch {
    return '';
  }
}

export function currentPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('Questo dispositivo non ha il GPS.'));
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lng: coords.longitude }),
      (err) =>
        reject(
          new Error(
            err.code === err.PERMISSION_DENIED
              ? 'Posizione bloccata: consentila nelle impostazioni del browser, oppure tocca la mappa.'
              : 'Posizione non trovata. Riprova oppure tocca la mappa.',
          ),
        ),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  });
}
