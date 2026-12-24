// Backend finto per provare il sito senza Supabase: tutto resta in questo browser.
const KEY = 'mappa-sganghe-demo-3';

const MEMBERS = [
  { id: 'demo-1', username: 'Esempio Uno', created_at: '2025-01-01' },
  { id: 'demo-2', username: 'Esempio Due', created_at: '2025-01-02' },
];
const row = (n, user_id, place, lat, lng, rating, visited_on, notes) => ({
  id: `demo-s${n}`, user_id, place, lat, lng, rating, visited_on, notes, created_at: `${visited_on}T12:00:00Z`,
});
const SEED = [
  row(1, 'demo-1', 'Bar in centro', 43.7696, 11.2558, 7.5, '2026-05-02', 'Pulito, sapone buono. Chiedere la chiave al banco.'),
  row(2, 'demo-2', 'Area di servizio', 44.4949, 11.3426, 3, '2026-06-18', 'Niente carta. Portarsela da casa.'),
  row(3, 'demo-1', 'Rifugio in quota', 46.4102, 11.844, 9.5, '2026-08-11', 'Vista sulle montagne dalla finestrella.'),
  row(4, 'demo-2', 'Museo', 48.8606, 2.3376, 6, '2025-10-04', 'Venti minuti di fila.'),
  row(5, 'demo-1', 'Stazione', 35.6812, 139.7671, 10, '2025-04-21', 'Tavoletta riscaldata.'),
  { ...row(6, null, 'Punto sulla mappa', 41.9028, 12.4964, null, '2024-07-14', ''), author_name: 'Importato da Maps' },
];

export function createBackend() {
  const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null');
  const state = saved ?? { user: null, members: MEMBERS, rows: SEED };
  const save = () => localStorage.setItem(KEY, JSON.stringify(state));
  let notify = () => {};

  const enter = async (username, email) => {
    state.user = { id: 'demo-me', email, meta: {} };
    const me = state.members.find((m) => m.id === 'demo-me') ?? {
      id: 'demo-me', created_at: '2025-01-03', claimed_author: null, import_answered: false,
    };
    state.members = [...MEMBERS, { ...me, username }];
    save();
    notify(state.user, false);
  };

  return {
    demo: true,
    onAuth(callback) {
      notify = callback;
      callback(state.user, false);
    },
    async signUp({ username, email }) {
      await enter(username, email);
      return { needsConfirmation: false };
    },
    signIn: (email) => enter(email.split('@')[0].slice(0, 24), email),
    signInWithGoogle: () => enter('Ospite Google', 'ospite@example.com'),
    async signOut() {
      state.user = null;
      save();
      notify(null, false);
    },
    async requestPasswordReset() {},
    async updatePassword() {},
    async join() {},
    async claimImported(author) {
      const me = state.members.find((m) => m.id === state.user.id);
      me.import_answered = true;
      if (author) {
        me.claimed_author = author;
        for (const r of state.rows) if (!r.user_id && r.author_name === author) r.user_id = me.id;
      }
      save();
    },
    members: async () => [...state.members],
    list: async () => [...state.rows],
    lastSeen: async () => state.lastSeen ?? '2026-06-01T00:00:00Z',
    async markSeen(until) {
      state.lastSeen = until;
      save();
    },
    async notify() {},
    async create(values) {
      const item = { ...values, id: crypto.randomUUID(), user_id: state.user.id, created_at: new Date().toISOString() };
      state.rows.push(item);
      save();
      return item;
    },
    async update(id, values) {
      const i = state.rows.findIndex((r) => r.id === id);
      state.rows[i] = { ...state.rows[i], ...values };
      save();
      return state.rows[i];
    },
    async remove(id) {
      state.rows = state.rows.filter((r) => r.id !== id);
      save();
    },
  };
}
