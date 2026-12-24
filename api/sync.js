// Funzione Vercel, avviata ogni giorno da "crons" in vercel.json:
// porta sul sito i pin nuovi della lista di Google Maps.
import { timingSafeEqual } from 'node:crypto';
import { sendNotification } from 'web-push';
import { fetchList } from '../scripts/google-list.js';
import { buildMessage, pushAll, pushConfigured } from '../server/push.js';

const reply = (status, body) => Response.json(body, { status });

function sameSecret(a, b) {
  const [x, y] = [Buffer.from(a), Buffer.from(b)];
  return x.length === y.length && timingSafeEqual(x, y);
}

// Un pin: la notifica normale. Più pin insieme: una sola, con i nomi.
export function syncMessage(added) {
  if (added.length === 1) return buildMessage(added[0].id, added[0]);
  const authors = [...new Set(added.map((a) => a.author))];
  return { id: null, title: `💩 ${added.length} nuove sganghe da Google Maps`, body: `Di ${authors.join(', ')}` };
}

export async function handle(request, { env, send, readList }) {
  const { VITE_SUPABASE_URL: url, VITE_SUPABASE_KEY: key, CRON_SECRET: secret, GOOGLE_LIST_URL: list } = env;
  if (!url || !key || !secret || !list) return reply(503, { error: 'not_configured' });
  if (!sameSecret(request.headers.get('authorization') ?? '', `Bearer ${secret}`)) return reply(401, { error: 'unauthorized' });

  let rows;
  try {
    rows = await readList(list);
  } catch (err) {
    console.error('Lista di Google Maps non letta:', err.message);
    return reply(502, { error: 'list_failed' });
  }

  const res = await fetch(`${url}/rest/v1/rpc/sync_imported`, {
    method: 'POST',
    headers: { apikey: key, 'content-type': 'application/json' },
    body: JSON.stringify({ p_secret: secret, p_rows: rows }),
  });
  if (!res.ok) {
    console.error('Sincronizzazione rifiutata dal database:', res.status, await res.text());
    return reply(502, { error: 'sync_failed' });
  }
  const { added, targets } = await res.json();

  let sent = 0;
  if (added.length && pushConfigured(env)) {
    // A nessuno arriva una notifica che riguarda solo i propri pin.
    const others = targets.filter((t) => added.some((a) => a.user_id !== t.user_id));
    sent = await pushAll(others, syncMessage(added), { env, send });
  }
  console.log(`Lista letta: ${rows.length} pin, ${added.length} nuovi, ${sent} notifiche.`);
  return reply(200, { read: rows.length, added: added.length, sent });
}

export const GET = (request) => handle(request, { env: process.env, send: sendNotification, readList: fetchList });
