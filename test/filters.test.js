import test from 'node:test';
import assert from 'node:assert/strict';
import { applyFilters, today } from '../src/filters.js';

const make = (id, user_id, place, notes, rating, visited_on) => ({
  id, user_id, place, notes, rating, visited_on, created_at: `${visited_on}T10:00:00Z`,
});
const items = [
  make('a', 'u1', 'Caffè Roma', 'pulito', 5, '2026-01-10'),
  make('b', 'u2', 'Autogrill', 'niente carta', 1, '2026-03-05'),
  make('c', 'u1', 'Rifugio', 'vista perché sì', 4, '2025-08-20'),
];
const ids = (f) => applyFilters(items, f).map((s) => s.id).join('');

test('senza filtri: dalla più recente', () => assert.equal(ids({}), 'bac'));
test('la ricerca ignora accenti e maiuscole e guarda anche le note', () => {
  assert.equal(ids({ q: 'CAFFE' }), 'a');
  assert.equal(ids({ q: 'perche' }), 'c');
});
test('i filtri si combinano', () => assert.equal(ids({ userId: 'u1', minRating: 5 }), 'a'));
test('gli estremi delle date sono inclusi', () =>
  assert.equal(ids({ from: '2026-01-10', to: '2026-03-05' }), 'ba'));
test('ordinamento per voto', () => {
  assert.equal(ids({ sort: 'best' }), 'acb');
  assert.equal(ids({ sort: 'worst' }), 'bca');
});
test('today usa il giorno locale', () => assert.equal(today(new Date(2026, 0, 2, 0, 30)), '2026-01-02'));
