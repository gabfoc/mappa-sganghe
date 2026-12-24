import test from 'node:test';
import assert from 'node:assert/strict';
import { handle, syncMessage } from '../api/sync.js';

const one = { id: 'x', author: 'Aldo', place: 'Bar', rating: null };
test('un pin solo: notifica normale; più pin: una sola con i nomi', () => {
  assert.deepEqual(syncMessage([one]), { id: 'x', title: '💩 Nuova sganga di Aldo', body: 'Bar' });
  assert.deepEqual(syncMessage([one, { ...one, id: 'y' }, { ...one, author: 'Bea' }]), {
    id: null, title: '💩 3 nuove sganghe da Google Maps', body: 'Di Aldo, Bea',
  });
});
test('senza il segreto giusto non legge nemmeno la lista', async () => {
  const env = { VITE_SUPABASE_URL: 'x', VITE_SUPABASE_KEY: 'x', CRON_SECRET: 'giusto', GOOGLE_LIST_URL: 'x' };
  const readList = () => assert.fail('lista letta');
  for (const headers of [{}, { authorization: 'Bearer sbagliato' }, { authorization: 'Bearer ' }])
    assert.equal((await handle(new Request('http://x', { headers }), { env, readList })).status, 401);
  assert.equal((await handle(new Request('http://x'), { env: { ...env, CRON_SECRET: '' }, readList })).status, 503);
});
