// Paese di ogni sganga, ricavato dalle coordinate con i confini inclusi nel sito.
// Caricato solo quando si apre la pagina Statistiche, perché i confini pesano.
import { iso1A2Code } from '@rapideditor/country-coder';

const names = new Intl.DisplayNames('it', { type: 'region' });

// "country": i territori (Canarie, Riunione, Groenlandia…) contano come lo Stato a cui appartengono.
export const countryAt = ({ lat, lng }) => iso1A2Code([lng, lat], { level: 'country' });

// Paesi diversi con quante sganghe ha ognuno, dal più frequentato.
export function countriesOf(items) {
  const counts = new Map();
  for (const s of items) {
    const code = countryAt(s);
    if (code) counts.set(code, (counts.get(code) ?? 0) + 1);
  }
  return [...counts]
    .map(([code, count]) => ({ name: names.of(code), count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'it'));
}
