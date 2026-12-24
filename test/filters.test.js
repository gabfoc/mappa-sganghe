import test from 'node:test';
import assert from 'node:assert/strict';
import { applyFilters, importedAuthors, newsSince, today } from '../src/filters.js';

const make = (id, user_id, place, notes, rating, visited_on) => ({
  id, user_id, place, notes, rating, visited_on, created_at: `${visited_on}T10:00:00Z`,
});
const items = [
  make('a', 'u1', 'Caffè Roma', 'pulito', 5, '2026-01-10'),
  make('b', 'u2', 'Autogrill', 'niente carta', 1, '2026-03-05'),
  make('c', 'u1', 'Rifugio', 'vista perché sì', 4, '2025-08-20'),
  { ...make('d', null, 'Importata', '', null, '2024-01-01'), author_name: 'Pippo' },
];
const ids = (f) => applyFilters(items, f).map((s) => s.id).join('');

test('senza filtri: dalla più recente', () => assert.equal(ids({}), 'bacd'));
test('la ricerca ignora accenti e maiuscole e guarda anche le note', () => {
  assert.equal(ids({ q: 'CAFFE' }), 'a');
  assert.equal(ids({ q: 'perche' }), 'c');
});
test('i filtri si combinano', () => assert.equal(ids({ author: 'u1', minRating: 5 }), 'a'));
test('gli estremi delle date sono inclusi', () =>
  assert.equal(ids({ from: '2026-01-10', to: '2026-03-05' }), 'ba'));
test('le importate si filtrano per nome', () => assert.equal(ids({ author: 'import:Pippo' }), 'd'));
test('il voto minimo esclude chi non ha voto', () => assert.equal(ids({ minRating: 1 }), 'bac'));
test('ordinamento per voto', () => {
  assert.equal(ids({ sort: 'best' }), 'acbd');
  assert.equal(ids({ sort: 'worst' }), 'bcad');
});
test('profili importati: solo quelli non collegati', () => {
  const linked = { ...items[3], user_id: 'u1', author_name: 'Pluto' };
  assert.deepEqual(importedAuthors([...items, items[3], linked]), [{ name: 'Pippo', count: 2 }]);
});
test('novità: solo degli altri e solo dopo l’ultima visita', () => {
  const news = newsSince(items, '2026-01-10T10:00:00+00:00', 'u1');
  assert.deepEqual(news.map((s) => s.id), ['b']);
  assert.deepEqual(newsSince(items, '2025-08-01T00:00:00Z', 'u2').map((s) => s.id), ['a', 'c']);
});
test('today usa il giorno locale', () => assert.equal(today(new Date(2026, 0, 2, 0, 30)), '2026-01-02'));
