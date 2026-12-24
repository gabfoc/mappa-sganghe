// Uso: node scripts/import-google-list.mjs "https://maps.app.goo.gl/..." > importa-lista.sql
import { fetchList, toSql } from './google-list.js';

const link = process.argv[2];
if (!link) {
  console.error('Uso: node scripts/import-google-list.mjs "<link della lista>" > importa-lista.sql');
  process.exit(1);
}

const rows = await fetchList(link);
process.stdout.write(toSql(rows));
console.error(`${rows.length} posti, ${rows.filter((r) => r.rating !== null).length} con voto.`);
