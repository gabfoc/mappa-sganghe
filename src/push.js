// Notifiche push su questo dispositivo.
const PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY;

const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isInstalled = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

async function currentSubscription() {
  const registration = await navigator.serviceWorker.getRegistration();
  return registration?.pushManager.getSubscription();
}

const save = (backend, subscription) => {
  const { endpoint, keys } = subscription.toJSON();
  return backend.savePush(endpoint, keys.p256dh, keys.auth);
};

// 'hidden' non configurate o non disponibili · 'install' iPhone fuori dalla schermata Home
// 'denied' bloccate nel browser · 'off' · 'on'
export async function pushState(backend) {
  if (backend.demo || !PUBLIC_KEY) return 'hidden';
  if (!supported) return isIOS && !isInstalled ? 'install' : 'hidden';
  if (Notification.permission === 'denied') return 'denied';
  return Notification.permission === 'granted' && (await currentSubscription()) ? 'on' : 'off';
}

export async function enablePush(backend) {
  // La richiesta va fatta subito dopo il tocco, altrimenti Safari la rifiuta.
  if ((await Notification.requestPermission()) !== 'granted')
    throw new Error('Notifiche non consentite. Puoi cambiare idea dalle impostazioni del browser.');
  await navigator.serviceWorker.register('./sw.js');
  const registration = await navigator.serviceWorker.ready;
  let subscription;
  try {
    subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: PUBLIC_KEY });
  } catch (err) {
    throw new Error('Questo browser non riesce ad attivare le notifiche. Prova con un altro.', { cause: err });
  }
  await save(backend, subscription);
}

export async function disablePush(backend) {
  if (!supported) return;
  const subscription = await currentSubscription();
  if (!subscription) return;
  await backend.removePush(subscription.endpoint);
  await subscription.unsubscribe();
}

// A ogni apertura riallinea il database: il browser può aver cambiato indirizzo.
export async function syncPush(backend) {
  if ((await pushState(backend)) === 'on') await save(backend, await currentSubscription());
}
