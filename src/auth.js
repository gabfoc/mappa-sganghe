import { h, icon, withBusy } from './dom.js';

const field = (label, props, hint) =>
  h('label', { class: 'field' }, h('span', {}, label), h('input', { required: true, ...props }), hint && h('small', {}, hint));

const usernameField = () =>
  field('Nome utente', { name: 'username', autocomplete: 'nickname', minlength: 2, maxlength: 24 });
const codeField = () =>
  field('Codice invito', { name: 'code', autocomplete: 'off', autocapitalize: 'none' }, 'Te lo dà chi gestisce la mappa.');
const newPasswordField = (label) =>
  field(label, { name: 'password', type: 'password', autocomplete: 'new-password', minlength: 8 }, 'Almeno 8 caratteri.');

function form({ fields, submit, onsubmit, error = '' }) {
  const errorEl = h('p', { class: 'error', role: 'alert' }, error);
  const button = h('button', { class: 'primary', type: 'submit' }, submit);
  return h(
    'form',
    {
      onsubmit: (e) => {
        e.preventDefault();
        withBusy(button, errorEl, () => onsubmit(Object.fromEntries(new FormData(e.target))));
      },
    },
    fields,
    errorEl,
    button,
  );
}

const layout = (...children) =>
  h('main', { class: 'auth' }, h('div', { class: 'auth-brand' }, icon('poop'), h('h1', {}, 'Mappa Sganghe')), h('div', { class: 'auth-card' }, children));

export function authScreen({ backend, googleLogin }) {
  const card = h('div', { class: 'auth-body' });
  const link = (text, mode) => h('button', { type: 'button', class: 'link', onclick: () => render(mode) }, text);
  const email = () => field('Email', { name: 'email', type: 'email', autocomplete: 'email' });

  const google = () => {
    if (!googleLogin) return null;
    const errorEl = h('p', { class: 'error', role: 'alert' });
    const button = h(
      'button',
      { type: 'button', class: 'secondary', onclick: () => withBusy(button, errorEl, () => backend.signInWithGoogle()) },
      'Continua con Google',
    );
    return h('div', { class: 'google' }, button, errorEl);
  };

  const notice = (title, text) => card.replaceChildren(h('h2', {}, title), h('p', {}, text), link('Torna all’accesso', 'login'));

  const modes = {
    login: () => [
      h('h2', {}, 'Accedi'),
      form({
        fields: [
          email(),
          field('Password', { name: 'password', type: 'password', autocomplete: 'current-password' }),
        ],
        submit: 'Accedi',
        onsubmit: (v) => backend.signIn(v.email, v.password),
      }),
      google(),
      h('div', { class: 'auth-links' }, link('Crea un account', 'signup'), link('Password dimenticata?', 'reset')),
    ],
    signup: () => [
      h('h2', {}, 'Crea un account'),
      form({
        fields: [usernameField(), email(), newPasswordField('Password'), codeField()],
        submit: 'Crea account',
        onsubmit: async (v) => {
          const { needsConfirmation } = await backend.signUp({ ...v, username: v.username.trim() });
          if (needsConfirmation)
            notice('Controlla la posta', `Abbiamo mandato un link a ${v.email}. Aprilo per completare la registrazione.`);
        },
      }),
      google(),
      h('div', { class: 'auth-links' }, link('Ho già un account', 'login')),
    ],
    reset: () => [
      h('h2', {}, 'Password dimenticata'),
      form({
        fields: [email()],
        submit: 'Mandami il link',
        onsubmit: async (v) => {
          await backend.requestPasswordReset(v.email);
          notice('Controlla la posta', `Se ${v.email} ha un account, riceverà un link per scegliere una nuova password. Aprilo da questo stesso browser.`);
        },
      }),
      h('div', { class: 'auth-links' }, link('Torna all’accesso', 'login')),
    ],
  };
  const render = (mode) => card.replaceChildren(...modes[mode]().filter(Boolean));
  render('login');

  return {
    el: layout(
      backend.demo &&
        h('p', { class: 'demo-note' }, 'Modalità demo: entra con dati qualsiasi. Tutto resta solo in questo browser.'),
      card,
    ),
  };
}

export function joinScreen({ backend, user, error, onDone }) {
  const username = usernameField();
  username.querySelector('input').value = (user.meta.username ?? user.meta.name ?? '').slice(0, 24);
  return {
    el: layout(
      h('h2', {}, 'Ultimo passo'),
      h('p', {}, `Sei dentro come ${user.email}. Scegli il nome che vedranno gli amici e scrivi il codice invito.`),
      form({
        fields: [username, codeField()],
        submit: 'Entra nella mappa',
        error,
        onsubmit: async (v) => {
          await backend.join(v.username.trim(), v.code);
          await onDone();
        },
      }),
      h('div', { class: 'auth-links' }, h('button', { type: 'button', class: 'link', onclick: () => backend.signOut() }, 'Esci')),
    ),
  };
}

export function newPasswordScreen({ backend, onDone }) {
  return {
    el: layout(
      h('h2', {}, 'Nuova password'),
      form({
        fields: [newPasswordField('Nuova password')],
        submit: 'Salva password',
        onsubmit: async (v) => {
          await backend.updatePassword(v.password);
          onDone();
        },
      }),
    ),
  };
}

export function claimScreen({ backend, profiles, onDone }) {
  const choice = (value, name, detail) =>
    h('label', { class: 'choice' },
      h('input', { type: 'radio', name: 'author', value, required: true }),
      h('span', {}, name),
      detail && h('small', {}, detail));
  const el = layout(
    h('h2', {}, 'Quale sei tu?'),
    h('p', {}, 'Questi profili arrivano dalla nostra lista di Google Maps. Scegli il tuo per ritrovare i posti che avevi già aggiunto.'),
    form({
      fields: [
        h('fieldset', { class: 'choices' },
          h('legend', { class: 'sr' }, 'Profilo su Google Maps'),
          // Il prefisso distingue i profili dalla scelta "nessuno".
          profiles.map((p) => choice(`=${p.name}`, p.name, p.count === 1 ? '1 posto' : `${p.count} posti`)),
          choice('', 'Nessuno di questi')),
        h('small', {}, 'Controlla bene: un profilo collegato non si può cambiare da soli.'),
      ],
      submit: 'Continua',
      onsubmit: async ({ author }) => {
        await backend.claimImported(author ? author.slice(1) : null);
        await onDone();
      },
    }),
  );
  const button = el.querySelector('[type=submit]');
  el.addEventListener('change', (e) => {
    button.textContent = e.target.value ? `Sono ${e.target.value.slice(1)}` : 'Continua senza collegare';
  });
  return { el };
}
