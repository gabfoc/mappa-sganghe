export const EMPTY_FILTERS = { q: '', userId: '', minRating: 0, from: '', to: '', sort: 'recent' };

const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

const SORTS = {
  recent: (a, b) => b.visited_on.localeCompare(a.visited_on) || b.created_at.localeCompare(a.created_at),
  oldest: (a, b) => -SORTS.recent(a, b),
  best: (a, b) => b.rating - a.rating || SORTS.recent(a, b),
  worst: (a, b) => a.rating - b.rating || SORTS.recent(a, b),
};

export function applyFilters(items, filters) {
  const f = { ...EMPTY_FILTERS, ...filters };
  const q = fold(f.q.trim());
  return items
    .filter(
      (s) =>
        (!q || fold(`${s.place} ${s.notes}`).includes(q)) &&
        (!f.userId || s.user_id === f.userId) &&
        s.rating >= f.minRating &&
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
