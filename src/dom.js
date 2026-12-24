// Piccolo costruttore di elementi. I testi passano sempre da nodi di testo,
// mai da innerHTML, quindi note e nomi degli utenti non possono iniettare codice.
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'value') el.value = value;
    else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.flat().filter((c) => c != null && c !== false));
  return el;
}

const PATHS = {
  poop: '<path fill="currentColor" d="M12 3c1 2 4 2.5 4 5 0 .7-.2 1.2-.5 1.6 1.8.3 3 1.5 3 3.2 0 .7-.2 1.3-.6 1.8 1.9.3 3.1 1.6 3.1 3.2 0 1.9-1.5 3.2-3.6 3.2H6.6C4.5 21 3 19.7 3 17.8c0-1.6 1.2-2.9 3.1-3.2-.4-.5-.6-1.1-.6-1.8 0-1.7 1.3-3 3.2-3.2C8.2 9.1 8 8.6 8 8c0-2 4-2.2 4-5z"/>',
  // Pannello con la colonna a destra: è da lì che si apre il menu.
  menu: '<rect x="3" y="4.5" width="18" height="15" rx="3.5"/><path d="M14.5 4.5v15M17.2 8.5h1M17.2 12h1"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  // Il simbolo del sito con un + dentro.
  add: '<path class="shape" stroke-linejoin="round" d="M12 3c1 2 4 2.5 4 5 0 .7-.2 1.2-.5 1.6 1.8.3 3 1.5 3 3.2 0 .7-.2 1.3-.6 1.8 1.9.3 3.1 1.6 3.1 3.2 0 1.9-1.5 3.2-3.6 3.2H6.6C4.5 21 3 19.7 3 17.8c0-1.6 1.2-2.9 3.1-3.2-.4-.5-.6-1.1-.6-1.8 0-1.7 1.3-3 3.2-3.2C8.2 9.1 8 8.6 8 8c0-2 4-2.2 4-5z"/><path d="M12 12.2v6M9 15.2h6"/>',
  gps: '<circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="1.5"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
};

// `name` è sempre una costante del codice, mai un dato degli utenti.
export const iconMarkup = (name) =>
  `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="${
    name === 'poop' ? 'none' : 'currentColor'
  }" stroke-width="2" stroke-linecap="round">${PATHS[name]}</svg>`;

export function icon(name) {
  const t = document.createElement('template');
  t.innerHTML = iconMarkup(name);
  return t.content.firstChild;
}

let toastTimer;
export function toast(message) {
  const el = document.getElementById('toast');
  // Dentro un <dialog> modale il resto della pagina è coperto: il messaggio va nel più recente.
  const host = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document.body;
  if (el.parentNode !== host) host.append(el);
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 4000);
}

// Finestra modale: Esc e il clic fuori la chiudono, poi sparisce dal DOM.
export function openDialog(className, label, children, onclose) {
  const dialog = h('dialog', { class: className, 'aria-label': label }, children);
  let pressedOutside = false;
  dialog.addEventListener('pointerdown', (e) => (pressedOutside = e.target === dialog));
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog && pressedOutside) dialog.close();
  });
  dialog.addEventListener('close', () => {
    const el = document.getElementById('toast');
    if (dialog.contains(el)) document.body.append(el);
    dialog.remove();
    onclose?.();
  });
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}

// Disabilita il pulsante mentre l'operazione è in corso e mostra l'eventuale errore.
export async function withBusy(button, errorEl, task) {
  button.disabled = true;
  if (errorEl) errorEl.textContent = '';
  try {
    return await task();
  } catch (err) {
    console.error(err);
    if (errorEl) errorEl.textContent = err.message;
    else toast(err.message);
  } finally {
    button.disabled = false;
  }
}
