// Invio delle notifiche push, condiviso dalle funzioni in api/.

// Solo i servizi push dei browser: gli indirizzi li registrano gli utenti e
// le funzioni non devono poter essere usate per chiamare siti qualsiasi.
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

export const pushConfigured = (env) => Boolean(env.VITE_VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY);

// Restituisce quante notifiche sono partite. onExpired riceve i dispositivi da dimenticare.
export async function pushAll(targets, message, { env, send, onExpired = () => {} }) {
  const payload = JSON.stringify(message);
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
    targets.filter((t) => isPushEndpoint(t.endpoint)).map(async ({ endpoint, keys }) => {
      try {
        await send({ endpoint, keys }, payload, options);
      } catch (err) {
        // 404 e 410: il dispositivo ha disattivato le notifiche o non esiste più.
        if (err.statusCode === 404 || err.statusCode === 410) await onExpired(endpoint);
        else console.error('Notifica non inviata:', err.statusCode ?? err.message);
        throw err;
      }
    }),
  );
  return results.filter((r) => r.status === 'fulfilled').length;
}
