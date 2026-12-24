import { createClient } from '@supabase/supabase-js';

const MESSAGES = {
  invalid_credentials: 'Email o password sbagliate.',
  user_already_exists: 'Esiste già un account con questa email: accedi.',
  email_exists: 'Esiste già un account con questa email: accedi.',
  email_not_confirmed: 'Prima conferma la tua email dal link che ti abbiamo mandato.',
  email_address_invalid: 'Questo indirizzo email non è valido.',
  weak_password: 'Password troppo debole: usane una più lunga.',
  same_password: 'La nuova password deve essere diversa da quella attuale.',
  over_email_send_rate_limit: 'Troppe email inviate: riprova tra un po’.',
  over_request_rate_limit: 'Troppi tentativi: aspetta qualche minuto.',
  signup_disabled: 'Le registrazioni sono chiuse.',
  23505: 'Questo nome utente è già preso: scegline un altro.',
};

function check({ data, error }) {
  if (!error) return data;
  let text = MESSAGES[error.code];
  if (error.message?.includes('invalid_code')) text = 'Codice invito sbagliato.';
  if (error.message?.includes('not_available')) text = 'Questo profilo è appena stato preso da qualcun altro.';
  if (error.message?.includes('already_claimed')) text = 'Hai già collegato un profilo.';
  if (!text && /fetch|network/i.test(error.message)) text = 'Connessione assente. Riprova.';
  throw new Error(text ?? `Qualcosa è andato storto (${error.message}).`, { cause: error });
}

export function createBackend({ url, key }) {
  const db = createClient(url, key, { auth: { flowType: 'pkce' } });
  const home = location.origin + location.pathname;

  // L'API restituisce al massimo 1000 righe per volta.
  async function fetchAll(table, columns) {
    const rows = [];
    for (;;) {
      const page = check(
        await db.from(table).select(columns).order('created_at').order('id').range(rows.length, rows.length + 999),
      );
      rows.push(...page);
      if (page.length < 1000) return rows;
    }
  }

  return {
    demo: false,
    // Supabase vieta di richiamarlo dentro questo callback, da qui il setTimeout.
    onAuth(callback) {
      db.auth.onAuthStateChange((event, session) => {
        const u = session?.user;
        const user = u && { id: u.id, email: u.email, meta: u.user_metadata ?? {} };
        setTimeout(() => callback(user ?? null, event === 'PASSWORD_RECOVERY'), 0);
      });
    },
    async signUp({ email, password, username, code }) {
      const data = check(
        await db.auth.signUp({
          email,
          password,
          options: { data: { username, invite_code: code }, emailRedirectTo: home },
        }),
      );
      return { needsConfirmation: !data.session };
    },
    signIn: async (email, password) => check(await db.auth.signInWithPassword({ email, password })),
    signInWithGoogle: async () =>
      check(await db.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: home } })),
    signOut: async () => check(await db.auth.signOut({ scope: 'local' })),
    requestPasswordReset: async (email) =>
      check(await db.auth.resetPasswordForEmail(email, { redirectTo: home })),
    updatePassword: async (password) => check(await db.auth.updateUser({ password })),

    join: async (username, code) =>
      check(await db.rpc('join_group', { p_username: username, p_code: code })),
    claimImported: async (author) => check(await db.rpc('claim_imported', { p_author: author })),
    // Chi non è ancora nel gruppo riceve una lista vuota.
    members: () => fetchAll('profiles', '*'),
    list: () => fetchAll('sganghe', '*'),
    lastSeen: async () => check(await db.rpc('last_seen')),
    markSeen: async (until) => check(await db.rpc('mark_seen', { p_until: until })),
    savePush: async (endpoint, p256dh, auth) =>
      check(await db.rpc('save_push', { p_endpoint: endpoint, p_p256dh: p256dh, p_auth: auth })),
    removePush: async (endpoint) => check(await db.rpc('remove_push', { p_endpoint: endpoint })),
    async notify(id) {
      const { session } = check(await db.auth.getSession());
      const res = await fetch('./api/notify', {
        method: 'POST',
        keepalive: true, // arriva anche se la pagina viene chiusa subito
        headers: { authorization: `Bearer ${session.access_token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      if (!res.ok) throw new Error(`Notifiche non inviate (${res.status})`);
    },
    create: async (values) => check(await db.from('sganghe').insert(values).select().single()),
    update: async (id, values) =>
      check(await db.from('sganghe').update(values).eq('id', id).select().single()),
    remove: async (id) => check(await db.from('sganghe').delete().eq('id', id)),
  };
}
