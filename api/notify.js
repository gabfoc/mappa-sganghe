// Funzione Vercel: avvisa il gruppo di una nuova sganga.
// Agisce con il token di chi l'ha inserita, quindi non serve la chiave segreta di Supabase.
import { sendNotification } from 'web-push';
import { buildMessage, pushAll, pushConfigured } from '../server/push.js';

const reply = (status, body) => Response.json(body, { status });

export async function handle(request, { env, send }) {
  const url = env.VITE_SUPABASE_URL;
  const key = env.VITE_SUPABASE_KEY;
  if (!url || !key || !pushConfigured(env)) return reply(503, { error: 'not_configured' });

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

  const sent = await pushAll(job.targets, buildMessage(id, job), {
    env,
    send,
    onExpired: (endpoint) => rpc('remove_push', { p_endpoint: endpoint }),
  });
  return reply(200, { sent });
}

export const POST = (request) => handle(request, { env: process.env, send: sendNotification });
