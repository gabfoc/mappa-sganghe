export const EMPTY_FILTERS = { q: '', author: '', minRating: 0, from: '', to: '', sort: 'recent' };

// Chi ha inserito la sganga: un account oppure, per i posti importati, un nome di Google Maps.
export const authorKey = (s) => s.user_id ?? `import:${s.author_name}`;

// Inserite dagli altri dopo l'ultima visita, dalla più recente. Conta quando sono
// arrivate sul sito: la data della sganga, o del pin su Google Maps, può essere passata.
export const arrivedAt = (s) => s.added_at ?? s.created_at;
export function newsSince(items, lastSeen, userId) {
  const since = Date.parse(lastSeen);
  return items
    .filter((s) => s.user_id !== userId && Date.parse(arrivedAt(s)) > since)
    .sort((a, b) => Date.parse(arrivedAt(b)) - Date.parse(arrivedAt(a)));
}

// Profili di Google Maps non ancora collegati a un account, con quanti posti hanno.
export function importedAuthors(items) {
  const counts = new Map();
  for (const s of items) if (!s.user_id) counts.set(s.author_name, (counts.get(s.author_name) ?? 0) + 1);
  return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => a.name.localeCompare(b.name, 'it'));
}

export const formatRating = (n) => n.toLocaleString('it-IT');

const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

const SORTS = {
  recent: (a, b) => b.visited_on.localeCompare(a.visited_on) || b.created_at.localeCompare(a.created_at),
  oldest: (a, b) => -SORTS.recent(a, b),
  best: (a, b) => (b.rating ?? -1) - (a.rating ?? -1) || SORTS.recent(a, b),
  worst: (a, b) => (a.rating ?? 99) - (b.rating ?? 99) || SORTS.recent(a, b),
};

export function applyFilters(items, filters) {
  const f = { ...EMPTY_FILTERS, ...filters };
  const q = fold(f.q.trim());
  return items
    .filter(
      (s) =>
        (!q || fold(`${s.place} ${s.notes}`).includes(q)) &&
        (!f.author || authorKey(s) === f.author) &&
        (!f.minRating || s.rating >= f.minRating) &&
        (!f.from || s.visited_on >= f.from) &&
        (!f.to || s.visited_on <= f.to),
    )
    .sort(SORTS[f.sort]);
}

// Data locale in formato AAAA-MM-GG (toISOString userebbe UTC e sbaglierebbe giorno di notte).
export function today(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export const formatDate = (iso) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' });
