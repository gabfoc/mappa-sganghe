import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMessage, isPushEndpoint } from '../server/push.js';

test('testo della notifica', () => {
  assert.deepEqual(buildMessage('x', { author: 'Gigi', place: 'Bar', rating: 7.5 }), {
    id: 'x', title: '💩 Nuova sganga di Gigi', body: 'Bar · 7,5/10',
  });
});
test('si spedisce solo ai servizi push dei browser', () => {
  for (const ok of ['https://fcm.googleapis.com/fcm/send/a', 'https://web.push.apple.com/a', 'https://updates.push.services.mozilla.com/a', 'https://wns2-db5.notify.windows.com/w/a'])
    assert.ok(isPushEndpoint(ok), ok);
  for (const no of ['http://fcm.googleapis.com/a', 'https://127.0.0.1/a', 'https://evil.com/fcm.googleapis.com', 'https://fcm.googleapis.com.evil.com/a', 'https://fcm.googleapis.com:8443/a', 'x'])
    assert.ok(!isPushEndpoint(no), no);
});
