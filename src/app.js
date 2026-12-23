import { h, icon, toast, openDialog, withBusy } from './dom.js';
import { createMainMap, createPicker, memberColor } from './map.js';
import { applyFilters, EMPTY_FILTERS, formatDate, today } from './filters.js';
import { currentPosition, placeNameAt, searchPlaces } from './geo.js';

const count = (n) => (n === 1 ? '1 sganga' : `${n} sganghe`);

const ratingView = (n) =>
  h('span', { class: 'rating', role: 'img', 'aria-label': `Voto ${n} su 5` },
    [1, 2, 3, 4, 5].map((i) => h('span', { class: i <= n ? 'on' : '' }, icon('poop'))));

export function appScreen({ backend, user, members, items }) {
  const filters = { ...EMPTY_FILTERS };
  let route;

  const author = (id) => {
    const index = members.findIndex((m) => m.id === id);
    return { name: members[index]?.username ?? 'Sconosciuto', color: memberColor(index) };
  };
  const authorTag = (id) => {
    const { name, color } = author(id);
    return h('span', { class: 'author' }, h('i', { style: `background:${color}` }), name);
  };

  // --- struttura ---
  const title = h('h1', {});
  const mapEl = h('div', { class: 'map', 'aria-label': 'Mappa delle sganghe' });
  const historyEl = h('section', { class: 'history' });
  const emptyMap = h('p', { class: 'map-empty' }, 'La mappa è vuota. Aggiungi la prima sganga con il tasto +.');
  const el = h(
    'div',
    { class: 'app' },
    h('header', { class: 'topbar' },
      h('button', { class: 'round', 'aria-label': 'Apri il menu', onclick: openMenu }, icon('menu')),
      title,
      backend.demo && h('span', { class: 'demo-tag' }, 'Demo')),
    h('main', {}, mapEl, emptyMap, historyEl),
    h('button', { class: 'fab', 'aria-label': 'Aggiungi una sganga', title: 'Aggiungi una sganga', onclick: () => openForm() }, icon('plus')),
  );
  let mainMap;

  function refresh() {
    emptyMap.hidden = items.length > 0 || route !== 'mappa';
    mainMap.render(items, (s) => ({ color: author(s.user_id).color, label: `${s.place}, ${author(s.user_id).name}` }));
    renderResults();
  }

  function navigate() {
    route = location.hash === '#/storico' ? 'storico' : 'mappa';
    title.textContent = route === 'storico' ? 'Storico' : 'Mappa Sganghe';
    mapEl.hidden = route !== 'mappa';
    historyEl.hidden = route !== 'storico';
    emptyMap.hidden = items.length > 0 || route !== 'mappa';
    if (route === 'mappa') mainMap.map.invalidateSize();
  }

  async function reload() {
    try {
      const [newMembers, newItems] = await Promise.all([backend.members(), backend.list()]);
      members = newMembers;
      items = newItems;
      refresh();
      renderMemberOptions();
    } catch (err) {
      console.error(err); // aggiornamento in sottofondo: restano i dati già a schermo
    }
  }
  const onVisible = () => document.visibilityState === 'visible' && reload();

  // --- menu a scomparsa ---
  function openMenu() {
    const close = () => dialog.close();
    const link = (href, text, name) =>
      h('a', { href, onclick: close, 'aria-current': route === name ? 'page' : null }, text);
    const dialog = openDialog('drawer', 'Menu', [
      h('div', { class: 'drawer-head' },
        h('strong', {}, author(user.id).name),
        h('button', { class: 'round', 'aria-label': 'Chiudi il menu', onclick: close }, icon('close'))),
      h('nav', {}, link('#/', 'Mappa', 'mappa'), link('#/storico', 'Storico', 'storico')),
      h('h2', {}, 'Il gruppo'),
      h('ul', { class: 'members' },
        members.map((m) => h('li', {}, authorTag(m.id), h('span', {}, items.filter((s) => s.user_id === m.id).length)))),
      h('button', {
        class: 'secondary',
        onclick: (e) => withBusy(e.currentTarget, null, () => backend.signOut()),
      }, 'Esci dall’account'),
    ]);
  }

  // --- dettaglio ---
  function openDetail(id) {
    const s = items.find((i) => i.id === id);
    if (!s) return;
    const close = () => dialog.close();
    const actions = [
      route === 'storico' &&
        h('button', {
          class: 'secondary',
          onclick: () => {
            close();
            location.hash = '#/';
            navigate();
            mainMap.focus(s);
          },
        }, 'Vedi sulla mappa'),
      h('a', {
        class: 'button secondary', target: '_blank', rel: 'noopener',
        href: `https://www.google.com/maps/search/?api=1&query=${s.lat},${s.lng}`,
      }, 'Apri in Google Maps'),
    ];
    if (s.user_id === user.id) {
      actions.push(
        h('button', { class: 'secondary', onclick: () => { close(); openForm(s); } }, 'Modifica'),
        h('button', {
          class: 'danger',
          onclick: (e) => {
            const button = e.currentTarget;
            // Primo clic: chiede conferma. Secondo clic: elimina.
            if (!button.dataset.armed) {
              button.dataset.armed = '1';
              button.textContent = 'Confermi? Elimina per sempre';
              return;
            }
            withBusy(button, null, async () => {
              await backend.remove(s.id);
              items = items.filter((i) => i.id !== s.id);
              close();
              refresh();
              toast('Sganga eliminata.');
            });
          },
        }, 'Elimina'),
      );
    }
    const dialog = openDialog('sheet', s.place, [
      h('div', { class: 'sheet-head' },
        h('h2', {}, s.place),
        h('button', { class: 'round', 'aria-label': 'Chiudi', onclick: close }, icon('close'))),
      ratingView(s.rating),
      h('p', { class: 'meta' }, authorTag(s.user_id), h('time', { datetime: s.visited_on }, formatDate(s.visited_on))),
      s.notes ? h('p', { class: 'notes' }, s.notes) : h('p', { class: 'notes muted' }, 'Nessuna nota.'),
      h('div', { class: 'actions' }, actions),
    ]);
  }

  // --- modulo nuova / modifica ---
  function openForm(existing) {
    let position = existing ? { lat: existing.lat, lng: existing.lng } : null;
    let suggested = ''; // ultimo nome proposto da noi: si può sostituire, quello scritto a mano no
    let picker;
    let lookup = 0;

    const place = h('input', { name: 'place', required: true, maxlength: 120, value: existing?.place ?? '' });
    const pickerEl = h('div', { class: 'picker', 'aria-label': 'Tocca la mappa per scegliere il punto' });
    const status = h('p', { class: 'hint', 'aria-live': 'polite' }, existing ? 'Tocca la mappa o trascina il pin per spostarlo.' : 'Usa il GPS, cerca un indirizzo o tocca la mappa.');
    const results = h('ul', { class: 'results' });
    const errorEl = h('p', { class: 'error', role: 'alert' });
    const submit = h('button', { class: 'primary', type: 'submit' }, existing ? 'Salva modifiche' : 'Aggiungi alla mappa');

    const suggest = (name) => {
      if (name && (!place.value.trim() || place.value === suggested)) place.value = suggested = name;
    };
    async function choose(p, { name, recenter } = {}) {
      position = { lat: p.lat, lng: p.lng };
      const mine = ++lookup;
      if (recenter) picker.set(position);
      status.textContent = `Punto scelto: ${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}`;
      const found = name ?? (await placeNameAt(p.lat, p.lng));
      if (mine === lookup) suggest(found);
    }

    const gps = h('button', {
      type: 'button', class: 'secondary',
      onclick: () =>
        withBusy(gps, errorEl, async () => {
          status.textContent = 'Cerco la tua posizione…';
          try {
            const p = await currentPosition();
            if (dialog.open) choose(p, { recenter: true });
          } catch (err) {
            status.textContent = '';
            throw err;
          }
        }),
    }, icon('gps'), 'Usa la mia posizione');

    const query = h('input', {
      type: 'search', placeholder: 'Bar, via, città…', 'aria-label': 'Cerca un indirizzo o un luogo',
      onkeydown: (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault(); // Invio cerca, non invia il modulo
        searchButton.click();
      },
    });
    const searchButton = h('button', {
      type: 'button', class: 'secondary',
      onclick: () => {
        if (!query.value.trim()) return query.focus();
        withBusy(searchButton, errorEl, async () => {
          const found = await searchPlaces(query.value.trim());
          results.replaceChildren(
            ...(found.length
              ? found.map((r) =>
                  h('li', {}, h('button', {
                    type: 'button',
                    onclick: () => { results.replaceChildren(); choose(r, { name: r.name, recenter: true }); },
                  }, r.label)))
              : [h('li', { class: 'hint' }, 'Nessun risultato. Prova con altre parole o tocca la mappa.')]),
          );
        });
      },
    }, 'Cerca');

    const form = h('form', {
      onsubmit: (e) => {
        e.preventDefault();
        if (!position) {
          errorEl.textContent = 'Manca il punto sulla mappa: usa il GPS, cerca un indirizzo o tocca la mappa.';
          return;
        }
        const data = new FormData(form);
        const values = {
          ...position,
          place: data.get('place').trim(),
          rating: Number(data.get('rating')),
          visited_on: data.get('visited_on'),
          notes: data.get('notes').trim(),
        };
        if (!values.place) {
          errorEl.textContent = 'Scrivi il nome del posto.';
          return;
        }
        withBusy(submit, errorEl, async () => {
          if (existing) {
            const saved = await backend.update(existing.id, values);
            items = items.map((i) => (i.id === saved.id ? saved : i));
          } else {
            items = [...items, await backend.create(values)];
          }
          dialog.close();
          refresh();
          if (route === 'mappa') mainMap.focus(values);
          toast(existing ? 'Modifiche salvate.' : 'Sganga aggiunta.');
        });
      },
    },
      h('fieldset', {}, h('legend', {}, 'Dove'),
        gps,
        h('div', { class: 'search' }, query, searchButton),
        results, pickerEl, status),
      h('label', { class: 'field' }, h('span', {}, 'Nome del posto'), place),
      h('fieldset', { class: 'rating-input' }, h('legend', {}, 'Voto al bagno'),
        h('div', {}, [1, 2, 3, 4, 5].map((n) =>
          h('label', {},
            h('input', { type: 'radio', name: 'rating', value: n, required: true, checked: existing?.rating === n }),
            icon('poop'), h('span', { class: 'sr' }, `${n} su 5`))))),
      h('label', { class: 'field' }, h('span', {}, 'Quando'),
        h('input', { type: 'date', name: 'visited_on', required: true, max: today(), value: existing?.visited_on ?? today() })),
      h('label', { class: 'field' }, h('span', {}, 'Note (facoltative)'),
        h('textarea', { name: 'notes', rows: 3, maxlength: 2000, value: existing?.notes ?? '' })),
      errorEl, submit);

    const heading = existing ? 'Modifica sganga' : 'Nuova sganga';
    const dialog = openDialog('sheet form-sheet', heading, [
      h('div', { class: 'sheet-head' },
        h('h2', {}, heading),
        h('button', { class: 'round', 'aria-label': 'Chiudi', onclick: () => dialog.close() }, icon('close'))),
      form,
    ], () => picker.destroy());

    picker = createPicker(pickerEl, {
      center: position ?? mainMap.map.getCenter(),
      zoom: existing ? 16 : mainMap.map.getZoom(),
      value: position,
      color: author(user.id).color,
      onPick: (p) => choose(p),
    });
  }

  // --- storico ---
  const resultsEl = h('div', {});
  const memberSelect = h('select', { name: 'userId' });
  function renderMemberOptions() {
    memberSelect.replaceChildren(
      h('option', { value: '' }, 'Tutti'),
      ...members.map((m) => h('option', { value: m.id }, m.username)),
    );
    memberSelect.value = filters.userId;
  }
  const option = (value, text) => h('option', { value }, text);
  const labelled = (text, control, cls = '') => h('label', { class: `field ${cls}` }, h('span', {}, text), control);
  const filterForm = h('form', {
    class: 'filters',
    onsubmit: (e) => e.preventDefault(),
    oninput: updateFilters,
    onreset: () => setTimeout(updateFilters),
  },
    labelled('Cerca', h('input', { type: 'search', name: 'q', placeholder: 'Posto o note' }), 'wide'),
    labelled('Chi', memberSelect),
    labelled('Voto minimo', h('select', { name: 'minRating' }, option(0, 'Qualsiasi'), [2, 3, 4].map((n) => option(n, `Da ${n} in su`)), option(5, 'Solo 5'))),
    labelled('Dal', h('input', { type: 'date', name: 'from' })),
    labelled('Al', h('input', { type: 'date', name: 'to' })),
    labelled('Ordina', h('select', { name: 'sort' }, option('recent', 'Più recenti'), option('oldest', 'Più vecchie'), option('best', 'Voto più alto'), option('worst', 'Voto più basso'))),
    h('button', { type: 'reset', class: 'secondary' }, 'Azzera filtri'));
  // Sul telefono i filtri occuperebbero tutto lo schermo: partono chiusi.
  const filterBox = h('details', { open: matchMedia('(min-width: 720px)').matches }, h('summary', {}, 'Filtri'), filterForm);
  historyEl.append(filterBox, resultsEl);

  function updateFilters() {
    Object.assign(filters, Object.fromEntries(new FormData(filterForm)));
    filters.minRating = Number(filters.minRating);
    renderResults();
  }
  function renderResults() {
    const found = applyFilters(items, filters);
    const summary = found.length === items.length ? count(items.length) : `${found.length} su ${count(items.length)}`;
    resultsEl.replaceChildren(
      h('p', { class: 'hint', role: 'status' }, summary),
      found.length
        ? h('ul', { class: 'list' }, found.map((s) =>
            h('li', {}, h('button', { onclick: () => openDetail(s.id) },
              h('span', { class: 'list-main' }, h('strong', {}, s.place), ratingView(s.rating)),
              h('span', { class: 'meta' }, authorTag(s.user_id), h('time', { datetime: s.visited_on }, formatDate(s.visited_on))),
              s.notes && h('span', { class: 'list-notes' }, s.notes)))))
        : h('p', { class: 'empty' }, items.length ? 'Nessuna sganga corrisponde ai filtri.' : 'Ancora nessuna sganga. Aggiungi la prima con il tasto +.'),
    );
  }

  return {
    el,
    ready() {
      mainMap = createMainMap(mapEl, openDetail);
      renderMemberOptions();
      refresh();
      navigate();
      addEventListener('hashchange', navigate);
      document.addEventListener('visibilitychange', onVisible);
    },
    destroy() {
      removeEventListener('hashchange', navigate);
      document.removeEventListener('visibilitychange', onVisible);
      mainMap.map.remove();
    },
  };
}
