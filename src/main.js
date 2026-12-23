import '@fontsource-variable/bricolage-grotesque';
import { h, icon, toast } from './dom.js';
import { authScreen, joinScreen, newPasswordScreen, claimScreen } from './auth.js';
import { appScreen } from './app.js';
import { importedAuthors } from './filters.js';
import './style.css'; // per ultimo: sovrascrive gli stili di Leaflet

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_KEY;
const googleLogin = import.meta.env.VITE_GOOGLE_LOGIN === 'true';

const root = document.getElementById('app');
let teardown;
function show(screen) {
  teardown?.();
  document.querySelectorAll('dialog').forEach((d) => d.close());
  teardown = screen.destroy;
  root.replaceChildren(screen.el);
  screen.ready?.();
}

const message = (text, action) => ({
  el: h('main', { class: 'splash' }, icon('poop'), h('p', {}, text), action),
});

async function start() {
  // Errore facile da fare: copiare l'indirizzo della dashboard al posto di quello del progetto.
  if (url?.includes('supabase.com/dashboard')) {
    show(message('VITE_SUPABASE_URL è sbagliato: deve essere del tipo https://xxxx.supabase.co. Correggilo e ripubblica il sito.'));
    return;
  }
  const { createBackend } = await (url && key ? import('./backend/supabase.js') : import('./backend/demo.js'));
  const backend = createBackend({ url, key });

  let currentId; // undefined finché non sappiamo se c'è una sessione
  let recovering = false;

  async function enter(user, { claim = false } = {}) {
    show(message('Un attimo…'));
    try {
      let members = await backend.members();
      const inGroup = () => members.some((m) => m.id === user.id);
      let joinError = '';
      // Chi si è registrato con email ha già scritto nome e codice nel modulo.
      if (!inGroup() && user.meta.invite_code) {
        await backend.join(user.meta.username, user.meta.invite_code).catch((e) => (joinError = e.message));
        members = await backend.members();
      }
      const items = inGroup() ? await backend.list() : [];
      if (currentId !== user.id || recovering) return;
      if (!inGroup()) {
        show(joinScreen({ backend, user, error: joinError, onDone: () => enter(user) }));
        return;
      }
      const askProfile = () =>
        show(claimScreen({ backend, profiles: importedAuthors(items), onDone: () => enter(user) }));
      const me = members.find((m) => m.id === user.id);
      // `=== false`: se il database non è ancora aggiornato la colonna manca e non si chiede nulla.
      if ((claim || me.import_answered === false) && importedAuthors(items).length) askProfile();
      else show(appScreen({ backend, user, members, items, onClaim: () => enter(user, { claim: true }) }));
    } catch (err) {
      console.error(err);
      if (currentId !== user.id || recovering) return;
      show(message(err.message, h('button', { class: 'primary', onclick: () => enter(user) }, 'Riprova')));
    }
  }

  backend.onAuth((user, isRecovery) => {
    if (isRecovery) {
      recovering = true;
      currentId = user.id;
      show(
        newPasswordScreen({
          backend,
          onDone: () => {
            recovering = false;
            toast('Password cambiata.');
            enter(user);
          },
        }),
      );
      return;
    }
    // Supabase ripete l'evento a ogni ritorno sulla scheda: conta solo se cambia la persona.
    const id = user?.id ?? null;
    if (id === currentId) return;
    currentId = id;
    if (user) enter(user);
    else {
      recovering = false;
      show(authScreen({ backend, googleLogin: googleLogin || backend.demo }));
    }
  });

  // Errori di ritorno da Google o da un link email scaduto.
  const params = new URLSearchParams(location.search);
  if (params.has('error')) {
    toast('Accesso non riuscito: il link è scaduto o è stato annullato. Riprova.');
    history.replaceState(null, '', location.pathname);
  }
}

start();
