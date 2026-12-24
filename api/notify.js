// Funzione Vercel: avvisa il gruppo di una nuova sganga.
// Agisce con il token di chi l'ha inserita, quindi non serve la chiave segreta di Supabase.
import { sendNotification } from 'web-push';

// Solo i servizi push dei browser: gli indirizzi li registrano gli utenti e
// la funzione non deve poter essere usata per chiamare siti qualsiasi.
const PUSH_HOSTS = /^(fcm\.googleapis\.com|.+\.push\.services\.mozilla\.com|.+\.push\.apple\.com|.+\.notify\.windows\.com)$/;

export function isPushEndpoint(endpoint) {
  try {
    const url = new URL(endpoint);
    return url.protocol === 'https:' && !url.port && PUSH_HOSTS.test(url.hostname);
  } catch {
    return false;
  }
}

export function buildMessage(id, { author, place, rating }) {
  const vote = rating == null ? '' : ` · ${rating.toLocaleString('it-IT')}/10`;
  return { id, title: `💩 Nuova sganga di ${author}`, body: `${place}${vote}` };
}

const reply = (status, body) => Response.json(body, { status });

export async function handle(request, { env, send }) {
  const url = env.VITE_SUPABASE_URL;
  const key = env.VITE_SUPABASE_KEY;
  if (!url || !key || !env.VITE_VAPID_PUBLIC_KEY || !env.VAPID_PRIVATE_KEY) return reply(503, { error: 'not_configured' });

  const authorization = request.headers.get('authorization');
  const { id } = await request.json().catch(() => ({}));
  if (!authorization || typeof id !== 'string') return reply(400, { error: 'bad_request' });

  const rpc = (name, args) =>
    fetch(`${url}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: { apikey: key, authorization, 'content-type': 'application/json' },
      body: JSON.stringify(args),
    });

  const res = await rpc('push_job', { p_sganga: id });
  if (!res.ok) return reply(res.status === 401 ? 401 : 502, { error: 'job_failed' });
  const job = await res.json();
  if (!job) return reply(200, { sent: 0 }); // già notificata, vecchia o di un altro

  const payload = JSON.stringify(buildMessage(id, job));
  const options = {
    TTL: 24 * 60 * 60,
    timeout: 8000,
    vapidDetails: {
      subject: `https://${env.VERCEL_PROJECT_PRODUCTION_URL ?? 'localhost'}`,
      publicKey: env.VITE_VAPID_PUBLIC_KEY,
      privateKey: env.VAPID_PRIVATE_KEY,
    },
  };
  const results = await Promise.allSettled(
    job.targets.filter((t) => isPushEndpoint(t.endpoint)).map(async (target) => {
      try {
        await send(target, payload, options);
      } catch (err) {
        // 404 e 410: il dispositivo ha disattivato le notifiche o non esiste più.
        if (err.statusCode === 404 || err.statusCode === 410) await rpc('remove_push', { p_endpoint: target.endpoint });
        else console.error('Notifica non inviata:', err.statusCode ?? err.message);
        throw err;
      }
    }),
  );
  return reply(200, { sent: results.filter((r) => r.status === 'fulfilled').length });
}

export const POST = (request) => handle(request, { env: process.env, send: sendNotification });
