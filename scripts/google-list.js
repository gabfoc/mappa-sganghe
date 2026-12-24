// Lettura di una lista condivisa di Google Maps.
const GENERIC = new Set(['', 'Segnaposto inserito', 'Dropped pin']);
const NEARBY = /^(Nearby Address|Indirizzo vicino): */i;

// Un voto solo se la nota ne contiene esattamente uno, valido e a mezzi punti.
export function ratingFromNote(note) {
  const found = [...note.matchAll(/(?<![\d.,])(\d{1,2}(?:[.,]\d+)?)\s*\/\s*10(?![\d/])/g)];
  if (found.length !== 1) return null;
  const n = Number(found[0][1].replace(',', '.'));
  return n >= 1 && n <= 10 && Number.isInteger(n * 2) ? n : null;
}

export function placeName(name, address) {
  if (!GENERIC.has(name.trim())) return name.trim().slice(0, 120);
  if (NEARBY.test(address)) return `Vicino a ${address.replace(NEARBY, '').split(',')[0].trim()}`.slice(0, 120);
  return 'Punto sulla mappa';
}

const romeDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' });

export function parseList(text) {
  const [list] = JSON.parse(text.replace(/^\)\]\}'\s*/, ''));
  return list[8].map((entry) => {
    const [, location, name, note] = entry;
    const [, , lat, lng] = location[5];
    const [seconds, nanos] = entry[9];
    const added = new Date(seconds * 1000 + Math.floor(nanos / 1e6));
    const notes = (note ?? '').trim();
    return {
      // Un autore può aggiungere più posti nello stesso istante: servono anche le coordinate.
      import_key: [entry[12][2], seconds, nanos, lat, lng].join('|'),
      author_name: entry[12][0].slice(0, 120),
      place: placeName(name ?? '', location[4] ?? ''),
      lat,
      lng,
      rating: ratingFromNote(notes),
      notes: notes.slice(0, 2000),
      visited_on: romeDay.format(added),
      created_at: added.toISOString(),
    };
  });
}

const quote = (v) => (v === null ? 'null' : typeof v === 'number' ? String(v) : `'${v.replaceAll("'", "''")}'`);

export function toSql(rows) {
  const columns = ['import_key', 'author_name', 'place', 'lat', 'lng', 'rating', 'notes', 'visited_on', 'created_at'];
  return `insert into public.sganghe (user_id, ${columns.join(', ')}) values
${rows.map((r) => `  (null, ${columns.map((c) => quote(r[c])).join(', ')})`).join(',\n')}
on conflict (import_key) do nothing;

-- I posti nuovi di chi ha già collegato il proprio profilo vanno subito a lui.
update public.sganghe s set user_id = p.id from public.profiles p
where s.user_id is null and p.claimed_author = s.author_name;
`;
}

const headers = {
  'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131 Safari/537.36',
  cookie: 'SOCS=CAI', // evita la pagina di consenso ai cookie mostrata in Europa
};
async function get(url) {
  const res = await fetch(url, { headers, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`${new URL(url).host} ha risposto ${res.status}`);
  return res.text();
}

// Legge una lista condivisa. L'indirizzo dei dati non è documentato da Google e può cambiare.
export async function fetchList(link) {
  const page = await get(link);
  const path = page.match(/\/maps\/preview\/entitylist\/getlist[^"]*/)?.[0].replaceAll('&amp;', '&');
  if (!path) throw new Error('Lista non trovata: controlla che il link sia quello di una lista condivisa.');
  // La pagina ne chiede al massimo 500 (!4i500): alziamo il limite.
  return parseList(await get(`https://www.google.com${path.replace('%214i500', '%214i5000')}`));
}
