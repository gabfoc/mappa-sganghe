// Uso: node scripts/import-google-list.mjs "https://maps.app.goo.gl/..." > importa-lista.sql
import { parseList, toSql } from './google-list.js';

const link = process.argv[2];
if (!link) {
  console.error('Uso: node scripts/import-google-list.mjs "<link della lista>" > importa-lista.sql');
  process.exit(1);
}

const headers = {
  'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131 Safari/537.36',
  cookie: 'SOCS=CAI', // evita la pagina di consenso ai cookie mostrata in Europa
};
async function get(url) {
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`${new URL(url).host} ha risposto ${res.status}`);
  return res.text();
}

const page = await get(link);
const path = page.match(/\/maps\/preview\/entitylist\/getlist[^"]*/)?.[0].replaceAll('&amp;', '&');
if (!path) throw new Error('Lista non trovata: controlla che il link sia quello di una lista condivisa.');
// Google restituisce al massimo !4i500 posti: ne chiediamo di più.
const rows = parseList(await get(`https://www.google.com${path.replace('%214i500', '%214i5000')}`));

process.stdout.write(toSql(rows));
console.error(`${rows.length} posti, ${rows.filter((r) => r.rating !== null).length} con voto.`);
